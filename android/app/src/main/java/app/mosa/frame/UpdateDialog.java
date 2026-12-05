package app.mosa.frame;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import android.widget.Button;
import android.widget.TextView;
import java.text.DateFormat;
import java.util.Date;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

final class UpdateDialog {
    private final Activity activity;
    private final SharedPreferences prefs;
    private AlertDialog dialog;
    private TextView message;
    private final ExecutorService lookup = Executors.newSingleThreadExecutor();
    private String lookupState = "checking", offeredName = "";
    private int offeredCode;
    private long checkedAt;
    private boolean downloadRequested;
    UpdateDialog(Activity activity) { this.activity = activity; prefs = FrameUpdater.prefs(activity); }
    private String t(String fr, String en) { return "en".equals(activity.getSharedPreferences("mosa", 0).getString("locale", "fr")) ? en : fr; }
    void show() {
        message = new TextView(activity); message.setTextSize(18); message.setPadding(32, 20, 32, 20);
        dialog = new AlertDialog.Builder(activity).setTitle(t("Mises Ã  jour Mosa", "Mosa updates")).setView(message)
            .setPositiveButton(t("Rechercher maintenant", "Check now"), null).setNegativeButton(t("Fermer", "Close"), null).create();
        SharedPreferences.OnSharedPreferenceChangeListener changes = (p, key) -> activity.runOnUiThread(this::refresh);
        dialog.setOnShowListener(d -> {
            prefs.registerOnSharedPreferenceChangeListener(changes);
            dialog.getButton(-1).setOnClickListener(v -> action());
            checkLatest();
        });
        dialog.setOnDismissListener(d -> {
            prefs.unregisterOnSharedPreferenceChangeListener(changes);
            lookup.shutdownNow();
        });
        dialog.show();
    }
    private void checkLatest() {
        lookupState = "checking";
        downloadRequested = false;
        refresh();
        lookup.execute(() -> {
            try {
                JSONObject release = new FrameUpdater(activity).latest();
                int code = release.getInt("versionCode");
                String name = release.getString("versionName");
                activity.runOnUiThread(() -> {
                    if (!dialog.isShowing()) return;
                    offeredCode = code;
                    offeredName = name;
                    checkedAt = System.currentTimeMillis();
                    lookupState = UpdatePolicy.updateAvailable(code, BuildConfig.VERSION_CODE) ? "available" : "up_to_date";
                    refresh();
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> {
                    if (!dialog.isShowing()) return;
                    lookupState = "unconfirmed";
                    refresh();
                });
            }
        });
    }

    private String displayState() {
        String service = prefs.getString("state", "idle");
        if ("installing".equals(service)) return service;
        if ("unconfirmed".equals(lookupState) && "ready".equals(service)
            && prefs.getInt("pendingVersion", 0) > BuildConfig.VERSION_CODE) return "cached_ready";
        if (!"available".equals(lookupState)) return lookupState;
        if ("ready".equals(service) && prefs.getInt("pendingVersion", 0) == offeredCode) return service;
        if ("downloading".equals(service) && offeredName.equals(prefs.getString("latestVersion", ""))) return service;
        if (downloadRequested && ("checking".equals(service) || "error".equals(service))) return service;
        return "available";
    }

    private void refresh() {
        if (dialog == null || !dialog.isShowing()) return;
        String state = displayState(); String detail;
        switch (state) {
            case "checking": detail = t("Recherche en coursâ€¦", "Checkingâ€¦"); break;
            case "unconfirmed": detail = t("Impossible de vÃ©rifier la version en ligne. VÃ©rifiez le Wi-Fi et rÃ©essayez.", "Could not check the version online. Check Wi-Fi and try again."); break;
            case "available": detail = t("Nouvelle version disponible : ", "New version available: ") + offeredName; break;
            case "downloading": detail = t("TÃ©lÃ©chargement sÃ©curisÃ© en coursâ€¦", "Downloading securelyâ€¦"); break;
            case "cached_ready": detail = t("Impossible de vérifier en ligne. Version déjà téléchargée : ", "Could not check online. Previously downloaded version: ") + prefs.getString("latestVersion", ""); break;
            case "ready": detail = t("La version ", "Version ") + prefs.getString("latestVersion", "") + (MosaDeviceAdmin.isOwner(activity) ? t(" est prÃªte pour lâ€™installation automatique cette nuit.", " is ready to install automatically tonight.") : t(" est prÃªte. Android demandera de confirmer lâ€™installation.", " is ready. Android will ask you to confirm installation.")); break;
            case "up_to_date": detail = t("Mosa est Ã  jour.", "Mosa is up to date."); break;
            case "installing": detail = t("PrÃ©paration de lâ€™installationâ€¦", "Preparing installationâ€¦"); break;
            case "error":
                String error = prefs.getString("error", "offline");
                detail = "invalid_update".equals(error) ? t("Ce fichier nâ€™a pas pu Ãªtre vÃ©rifiÃ©. Mosa ne lâ€™installera pas.", "This file could not be verified. Mosa will not install it.")
                    : "storage_full".equals(error) ? t("Il manque dâ€™espace pour la mise Ã  jour. Contactez Kev.", "There is not enough room for the update. Contact Kev.")
                    : t("VÃ©rifiez le Wi-Fi, puis rÃ©essayez. Vos photos restent disponibles.", "Check Wi-Fi and try again. Your photos are still available."); break;
            default: detail = t("Recherchez la derniÃ¨re version de Mosa.", "Check for the latest version of Mosa.");
        }
        DateFormat format = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT); format.setTimeZone(TimeZone.getTimeZone(UpdateScheduler.zone(activity)));
        long last = checkedAt;
        message.setText(t("Version installÃ©e : ", "Installed version: ") + BuildConfig.VERSION_NAME + "\n\n" + detail + "\n\n"
            + (MosaDeviceAdmin.isOwner(activity) ? t("Mises Ã  jour automatiques Ã  minuit. Mosa se relance seul et garde vos photos. Une reprise peut se faire jusquâ€™Ã  5 h.", "Automatic updates at midnight. Mosa restarts itself and keeps your photos. Missed updates can be applied until 5 a.m.") : t("Recherche et tÃ©lÃ©chargement chaque nuit Ã  minuit. Lâ€™installation attend votre confirmation.", "Checks and downloads every night at midnight. Installation waits for your confirmation."))
            + (last > 0 ? "\n\n" + t("DerniÃ¨re vÃ©rification : ", "Last checked: ") + format.format(new Date(last)) : ""));
        Button action = dialog.getButton(-1);
        action.setText(("ready".equals(state) || "cached_ready".equals(state)) ? t("Installer la mise Ã  jour", "Install update")
            : "available".equals(state) ? t("TÃ©lÃ©charger la derniÃ¨re version", "Download latest version")
            : t("VÃ©rifier Ã  nouveau", "Check again"));
        action.setEnabled(!"checking".equals(state) && !"downloading".equals(state) && !"installing".equals(state));
    }
    private void action() {
        String state = displayState();
        if ("available".equals(state)) {
            downloadRequested = true;
            UpdateScheduler.start(activity);
            return;
        }
        if (!"ready".equals(state) && !"cached_ready".equals(state)) { checkLatest(); return; }
        if (!MosaDeviceAdmin.isOwner(activity) && !activity.getPackageManager().canRequestPackageInstalls()) {
            if (!Settings.canDrawOverlays(activity)) {
                new AlertDialog.Builder(activity).setTitle("Mosa").setMessage(t("Kev doit terminer la prÃ©paration du bouton de retour avant dâ€™ouvrir les rÃ©glages Android.", "Kev needs to finish preparing the return button before opening Android settings.")).setPositiveButton("OK", null).show(); return;
            }
            new AlertDialog.Builder(activity).setTitle(t("Autoriser les mises Ã  jour", "Allow updates"))
                .setMessage(t("Dans le prochain Ã©cran Android, autorisez Mosa Ã  installer ses mises Ã  jour, puis revenez aux photos. Mosa nâ€™accepte que ses propres versions signÃ©es.", "On the next Android screen, allow Mosa to install its updates, then return to photos. Mosa only accepts its own signed versions."))
                .setPositiveButton(t("Ouvrir le rÃ©glage", "Open setting"), (d, which) -> {
                    activity.startForegroundService(new Intent(activity, WifiReturnService.class));
                    try { activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName()))); }
                    catch (Exception e) { activity.stopService(new Intent(activity, WifiReturnService.class)); FrameUpdater.state(activity, "error"); }
                }).setNegativeButton(t("Annuler", "Cancel"), null).show(); return;
        }
        FrameUpdater.state(activity, "installing");
        new Thread(() -> {
            try { new FrameUpdater(activity).install(); }
            catch (Exception e) { prefs.edit().putString("state", "error").putString("error", "invalid_update").apply(); }
        }, "Mosa install").start();
    }
}
