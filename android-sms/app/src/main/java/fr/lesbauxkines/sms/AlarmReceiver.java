package fr.lesbauxkines.sms;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Réveil régulier : une tournée d'envoi, puis le réveil suivant (1 min s'il reste des SMS, sinon 5 min). */
public class AlarmReceiver extends BroadcastReceiver {
    static final long NORMAL = 5 * 60 * 1000L, RAPIDE = 60 * 1000L;

    @Override
    public void onReceive(Context c, Intent i) {
        final Context app = c.getApplicationContext();
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try { Liaison.demarrer(app); Envoi.tourner(app, false); }
            finally { planifier(app, Envoi.reste ? RAPIDE : NORMAL); pr.finish(); }
        }).start();
    }

    static void planifier(Context c, long dans) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, AlarmReceiver.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        if (!Config.actif(c)) { am.cancel(pi); return; }
        long t = System.currentTimeMillis() + dans;
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
        else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
        Config.setEtat(c, "planifie", String.valueOf(t));
    }
}
