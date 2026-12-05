package app.mosa.frame;

import android.app.admin.DevicePolicyManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONObject;

/** Local USB maintenance only. The signature-level DUMP permission excludes ordinary apps. */
public final class MaintenanceReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        try {
            String action = intent.getAction();
            if ("app.mosa.frame.CHECK_UPDATES".equals(action)) {
                context.startForegroundService(new Intent(context, UpdateService.class).putExtra("installNow", intent.getBooleanExtra("installNow", false)));
                setResultData("Update check requested");
            } else if ("app.mosa.frame.RELEASE_MANAGEMENT".equals(action)) {
                if (MosaDeviceAdmin.isOwner(context)) context.getSystemService(DevicePolicyManager.class).clearDeviceOwnerApp(context.getPackageName());
                setResultData("Device ownership removed; photos retained");
            } else if ("app.mosa.frame.UPDATE_STATUS".equals(action)) {
                SharedPreferences p = FrameUpdater.prefs(context);
                FrameStore store = new FrameStore(context);
                JSONObject manifest = store.manifest(), credentials = store.credentials();
                int photoFiles = 0, missingPhotos = 0;
                java.io.File[] files = store.photosDir.listFiles();
                if (files != null) for (java.io.File file : files) if (file.getName().endsWith(".jpg") && file.length() > 0) photoFiles++;
                org.json.JSONArray photos = manifest.optJSONArray("photos");
                if (photos != null) for (int i = 0; i < photos.length(); i++) if (!store.photo(photos.getJSONObject(i).getString("id")).isFile()) missingPhotos++;
                setResultData(new JSONObject().put("version", BuildConfig.VERSION_NAME).put("versionCode", BuildConfig.VERSION_CODE)
                    .put("enrolled", credentials != null).put("provisioningPending", store.provisioningFile() != null)
                    .put("frameId", credentials == null ? "" : credentials.optString("frameId"))
                    .put("householdId", credentials == null ? "" : credentials.optString("householdId"))
                    .put("householdName", credentials == null ? "" : credentials.optString("householdName"))
                    .put("photoFiles", photoFiles).put("missingPhotos", missingPhotos)
                    .put("wifiConnected", !WifiConnection.networks(context).isEmpty())
                    .put("managed", MosaDeviceAdmin.isOwner(context)).put("state", p.getString("state", "idle"))
                    .put("lastCheck", p.getLong("lastSuccess", 0)).put("lastInstallStatus", p.getInt("lastInstallStatus", -999))
                    .put("lastWifiCheck", p.getLong("lastWifiCheck", 0)).put("wifiCheckCount", p.getInt("wifiCheckCount", 0))
                    .put("automaticAttemptVersion", p.getInt("automaticAttemptVersion", 0)).put("automaticAttemptAt", p.getLong("automaticAttemptAt", 0))
                    .put("photoCount", manifest.optJSONArray("photos") == null ? 0 : manifest.getJSONArray("photos").length())
                    .put("intervalSeconds", manifest.optJSONObject("settings") == null ? 60 : manifest.getJSONObject("settings").optInt("intervalSeconds", 60))
                    .put("transitionMs", PhotoDisplay.FADE_MS)
                    .put("night", FrameNight.active(context, System.currentTimeMillis()))
                    .put("realtimeState", context.getSharedPreferences("mosa", 0).getString("realtimeState", "not_started"))
                    .put("lastRealtimeSignal", context.getSharedPreferences("mosa", 0).getLong("lastRealtimeSignal", 0)).toString());
            } else { setResultCode(1); return; }
            setResultCode(0);
        } catch (Exception e) { setResultCode(1); setResultData(e.getClass().getSimpleName()); }
    }
}
