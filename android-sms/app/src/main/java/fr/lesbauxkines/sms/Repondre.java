package fr.lesbauxkines.sms;

import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

/** Exigé d'une application SMS par défaut ; n'existe que pendant un nettoyage. */
public class Repondre extends Service {
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int f, int id) { stopSelf(); return START_NOT_STICKY; }
}
