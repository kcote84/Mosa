package app.mosa.frame;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import java.util.LinkedHashMap;
import java.util.Map;

final class FrameSync {
    interface Listener {
        void onComplete(JSONObject manifest, String message);
        void onError(String code);
        default boolean needsRefresh() { return false; }
        default void onProgress(JSONObject manifest) { }
        default void onUpdateRequest(JSONObject request) { }
    }
    private final FrameStore store;
    FrameSync(FrameStore store) { this.store = store; }
    private static class ApiError extends IOException { final int status; ApiError(int status) { super("HTTP " + status); this.status = status; } }
    static void validateBase(String base) throws Exception {
        URL url = new URL(base);
        boolean debugLocal = BuildConfig.DEBUG && "http".equals(url.getProtocol()) && ("127.0.0.1".equals(url.getHost()) || "localhost".equals(url.getHost()));
        if (!("https".equals(url.getProtocol()) || debugLocal) || url.getUserInfo() != null || url.getQuery() != null || url.getRef() != null) throw new IOException("Secure origin required");
    }
    private HttpURLConnection connection(String base, String path, String token) throws Exception {
        validateBase(base);
        if (!path.startsWith("/api/") || path.contains("..")) throw new IOException("Invalid API path");
        HttpURLConnection connection = (HttpURLConnection) new URL(base + path).openConnection();
        connection.setConnectTimeout(15000); connection.setReadTimeout(30000); connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Accept", "application/json");
        if (token != null) connection.setRequestProperty("Authorization", "Bearer " + token);
        return connection;
    }
    private JSONObject json(String base, String path, String token, JSONObject payload) throws Exception {
        HttpURLConnection conn = connection(base, path, token);
        try {
            if (payload != null) {
                conn.setRequestMethod("POST"); conn.setDoOutput(true); conn.setRequestProperty("Content-Type", "application/json");
                try (OutputStream out = conn.getOutputStream()) { out.write(payload.toString().getBytes("UTF-8")); }
            }
            int status = conn.getResponseCode(); if (status < 200 || status >= 300) throw new ApiError(status);
            try (InputStream in = conn.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[16384]; int n;
                while ((n = in.read(buffer)) != -1) { out.write(buffer, 0, n); if (out.size() > 10 * 1024 * 1024) throw new IOException("Manifest too large"); }
                return new JSONObject(out.toString("UTF-8"));
            }
        } finally { conn.disconnect(); }
    }
    private static String digest(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) { byte[] bytes = new byte[16384]; int n; while ((n = in.read(bytes)) != -1) md.update(bytes, 0, n); }
        StringBuilder result = new StringBuilder(); for (byte b : md.digest()) result.append(String.format("%02x", b & 255)); return result.toString();
    }
    private void download(String base, String token, JSONObject photo) throws Exception {
        File destination = store.photo(photo.getString("id")); String expected = photo.getString("sha256");
        if (!expected.matches("[a-f0-9]{64}")) throw new IOException("Invalid checksum");
        if (store.photosDir.getUsableSpace() < 150L * 1024 * 1024) throw new IOException("storage_full");
        File temporary = new File(store.photosDir, photo.getString("id") + ".part");
        HttpURLConnection conn = connection(base, photo.getString("path"), token);
        try {
            int status = conn.getResponseCode(); if (status != 200) throw new ApiError(status);
            try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(temporary)) {
                byte[] bytes = new byte[16384]; int n; long total = 0;
                while ((n = in.read(bytes)) != -1) { total += n; if (total > 12 * 1024 * 1024) throw new IOException("Photo too large"); out.write(bytes, 0, n); }
                out.getFD().sync();
            }
            if (!digest(temporary).equals(expected)) throw new IOException("Checksum mismatch");
            if (!temporary.renameTo(destination)) throw new IOException("Cannot commit photo");
        } finally { temporary.delete(); conn.disconnect(); }
    }
    JSONObject realtimeSession() throws Exception {
        JSONObject credentials = store.credentials();
        if (credentials == null) throw new IOException("not_prepared");
        return json(credentials.getString("apiBase"), "/api/frame/realtime-session", credentials.getString("token"), new JSONObject());
    }
    void heartbeat() throws Exception {
        JSONObject credentials = store.credentials(); if (credentials == null) return;
        JSONObject current = store.manifest();
        android.content.SharedPreferences updates = FrameUpdater.prefs(store.context);
        json(credentials.getString("apiBase"), "/api/frame/heartbeat", credentials.getString("token"), new JSONObject()
            .put("cachedPhotos", current.optJSONArray("photos") == null ? 0 : current.getJSONArray("photos").length())
            .put("appVersion", BuildConfig.VERSION_NAME).put("appVersionCode", BuildConfig.VERSION_CODE)
            .put("managed", MosaDeviceAdmin.isOwner(store.context)).put("remoteUpdates", true)
            .put("realtimeState", store.context.getSharedPreferences("mosa", 0).getString("realtimeState", "not_started"))
            .put("updateRequestId", updates.getString("remoteRequestId", "")).put("updateState", updates.getString("state", "idle")));
    }
    private static JSONObject snapshot(JSONObject metadata, Map<String, JSONObject> target, Set<String> verified) throws Exception {
        JSONObject result = new JSONObject(metadata.toString());
        result.remove("version");
        JSONArray available = new JSONArray();
        for (Map.Entry<String, JSONObject> item : target.entrySet()) {
            if (verified.contains(item.getKey())) available.put(item.getValue());
        }
        return result.put("photos", available);
    }
    private static String validatedVersion = "";
    void sync(Listener listener) {
        synchronized (FrameSync.class) { syncExclusive(listener); }
    }
    private void syncExclusive(Listener listener) {
        try {
            JSONObject credentials = store.credentials(); File provisioning = store.provisioningFile();
            if (provisioning != null) {
                JSONObject setup = new JSONObject(new String(FrameStore.read(provisioning), "UTF-8"));
                String base = setup.getString("apiBase").replaceAll("/+$", ""); validateBase(base);
                JSONObject enrolled = json(base, "/api/frame/enroll", null, new JSONObject().put("token", setup.getString("enrollmentToken")));
                enrolled.put("apiBase", base); enrolled.put("appUrl", setup.optString("appUrl", base));
                store.clearPhotos(); store.saveCredentials(enrolled); credentials = enrolled; provisioning.delete();
            }
            if (credentials == null) { listener.onError("not_prepared"); return; }
            String base = credentials.getString("apiBase"), token = credentials.getString("token");
            JSONObject previous = store.manifest(); String previousVersion = previous.optString("version", "");
            JSONObject next = json(base, "/api/frame/manifest" + (previousVersion.equals(validatedVersion) && previousVersion.matches("[a-f0-9]{64}") ? "?version=" + previousVersion : ""), token, null);
            // An urgent fix must not wait for (or depend on) successful image downloads.
            listener.onUpdateRequest((next.optBoolean("unchanged") ? previous : next).optJSONObject("updateRequest"));
            if (next.optBoolean("unchanged")) {
                store.context.getSharedPreferences("mosa", 0).edit().putLong("lastSync", System.currentTimeMillis()).apply();
                heartbeat();
                listener.onComplete(previous, "up_to_date"); return;
            }
            JSONArray remotePhotos = next.getJSONArray("photos");
            Map<String, JSONObject> target = new LinkedHashMap<>();
            long bytes = 0;
            boolean limited = false;
            for (int i = 0; i < remotePhotos.length(); i++) {
                JSONObject photo = remotePhotos.getJSONObject(i);
                bytes += Math.max(0, photo.optLong("bytes"));
                if (bytes > 5L * 1024 * 1024 * 1024) { limited = true; break; }
                target.put(photo.getString("id"), photo);
            }
            String version = next.getString("version");
            next.remove("photos");
            File[] existing = store.photosDir.listFiles();
            if (existing != null) for (File file : existing) {
                String name = file.getName();
                if (name.endsWith(".jpg") && !target.containsKey(name.substring(0, name.length() - 4))) file.delete();
            }
            boolean complete = AlbumProgress.reconcile(target.keySet(), new AlbumProgress.Files() {
                public boolean verified(String id) throws Exception {
                    File file = store.photo(id);
                    return file.isFile() && digest(file).equals(target.get(id).getString("sha256"));
                }
                public void fetch(String id) throws Exception { download(base, token, target.get(id)); }
                public boolean albumChanged() { return listener.needsRefresh(); }
                public void checkpoint(Set<String> available, boolean initial) throws Exception {
                    JSONObject local = snapshot(next, target, available);
                    store.saveManifest(local);
                    if (initial) listener.onComplete(local, "downloading");
                    else listener.onProgress(local);
                }
            });
            JSONObject finished = store.manifest();
            if (!complete) { listener.onComplete(finished, "refresh_needed"); return; }
            if (limited) { listener.onError("storage_full"); return; }
            finished.put("version", version);
            store.saveManifest(finished);
            validatedVersion = version;
            store.context.getSharedPreferences("mosa", 0).edit().putLong("lastSync", System.currentTimeMillis()).apply();
            heartbeat();
            listener.onComplete(finished, "up_to_date");
        } catch (ApiError e) {
            if ((e.status == 401 || e.status == 403) && store.provisioningFile() == null) { store.revoke(); listener.onError("access_revoked"); }
            else listener.onError(e.status == 401 ? "setup_expired" : "offline");
        } catch (Exception e) { listener.onError("storage_full".equals(e.getMessage()) ? "storage_full" : "offline"); }
    }
}
