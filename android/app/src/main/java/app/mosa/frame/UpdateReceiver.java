package app.mosa.frame;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class UpdateReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!UpdateScheduler.MIDNIGHT.equals(action) && !Intent.ACTION_TIME_CHANGED.equals(action) && !Intent.ACTION_TIMEZONE_CHANGED.equals(action)) return;
        UpdateScheduler.schedule(context);
        if (UpdateScheduler.MIDNIGHT.equals(action)) {
            // An actual alarm always requests a fresh check, even after a late delivery.
            context.startForegroundService(new Intent(context, UpdateService.class).setAction(action));
        } else {
            UpdateScheduler.checkIfDue(context);
        }
    }
}
