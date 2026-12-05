package app.mosa.frame;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.Handler;
import android.os.Looper;

/** Quiet check and, on managed frames, installation without opening confirmation screens. */
public final class UpdateService extends Service {
    static volatile boolean running;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final UpdateRequestQueue queue = new UpdateRequestQueue();
    private int latestStartId;
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel("mosa-updates", "Mosa", NotificationManager.IMPORTANCE_LOW);
        channel.setSound(null, null); manager.createNotificationChannel(channel);
        boolean en = "en".equals(getSharedPreferences("mosa", MODE_PRIVATE).getString("locale", "fr"));
        Intent open = new Intent(this, MainActivity.class).putExtra("showUpdates", true);
        PendingIntent pending = PendingIntent.getActivity(this, 20, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        startForeground(20, new Notification.Builder(this, "mosa-updates").setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(en ? "Checking Mosa updates" : "Recherche des mises à jour Mosa").setContentIntent(pending).setOngoing(true).build());
        latestStartId = startId;
        if (!running && "installing".equals(FrameUpdater.prefs(this).getString("state", ""))) { stopForeground(true); stopSelfResult(startId); return START_NOT_STICKY; }
        UpdateRequestQueue.Request request = queue.offer(intent != null && intent.getBooleanExtra("installNow", false), intent != null && intent.getBooleanExtra("onWifiConnection", false),
            intent != null && UpdateScheduler.MIDNIGHT.equals(intent.getAction()));
        if (request != null) execute(request);
        return START_NOT_STICKY;
    }
    private void execute(UpdateRequestQueue.Request request) {
        running = true;
        if (request.connection) {
            android.content.SharedPreferences p = FrameUpdater.prefs(this);
            p.edit().putLong("lastWifiCheck", System.currentTimeMillis()).putInt("wifiCheckCount", p.getInt("wifiCheckCount", 0) + 1).apply();
        }
        new Thread(() -> {
            PowerManager.WakeLock lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Mosa:Update");
            lock.acquire(10 * 60 * 1000L);
            try {
                FrameUpdater updater = new FrameUpdater(this); updater.check();
                updater.installAutomatically(request.forceNow, request.connection);
                if (request.forceNow || request.connection) report();
            }
            finally {
                if (lock.isHeld()) lock.release();
                handler.post(() -> {
                    UpdateRequestQueue.Request next = queue.finish("installing".equals(FrameUpdater.prefs(this).getString("state", "")));
                    if (next != null) execute(next);
                    else { running = false; stopForeground(true); stopSelfResult(latestStartId); }
                });
            }
        }, "Mosa update").start();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    private void report() { try { new FrameSync(new FrameStore(this)).heartbeat(); } catch (Exception ignored) { } }
}
