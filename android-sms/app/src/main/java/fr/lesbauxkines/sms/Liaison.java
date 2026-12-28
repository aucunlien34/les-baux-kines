package fr.lesbauxkines.sms;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import org.json.JSONObject;

/**
 * Liaison directe avec le PC : une demande reste ouverte (/api/attendre), le PC y répond dès qu'un SMS est prêt.
 * Les réveils réguliers (AlarmReceiver) restent en place si la liaison est coupée.
 */
public class Liaison extends Service {
    static final String CANAL = "liaison";
    // Plusieurs PC : attentes courtes, pour s'apercevoir en moins d'une minute qu'un PC s'est arrêté net (il ne prévient pas)
    static final int NOTIF = 4202, ATTENTE_S = 240, ATTENTE_RELAIS_S = 30;
    static volatile boolean connecte = false;
    private final Object pause = new Object();
    private volatile boolean fin = false;
    private Thread fil;
    private ConnectivityManager.NetworkCallback reseau;
    private Network actuel;

    /** Démarre (ou arrête) le service selon les réglages. Android peut refuser depuis l'arrière-plan : le prochain réveil réessaie. */
    static void demarrer(Context c) {
        Intent i = new Intent(c, Liaison.class);
        try {
            if (Config.pret(c) && Config.actif(c)) c.startForegroundService(i); else c.stopService(i);
        } catch (Exception ignore) { }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int f, int id) {
        afficher(connecte);
        if (!Config.pret(this) || !Config.actif(this)) { stopSelf(); return START_NOT_STICKY; }
        if (fil == null) {
            fil = new Thread(this::boucle, "liaison");
            fil.start();
            // Changement de réseau (Wi-Fi ↔ 4G) : la demande en cours est perdue, on se reconnecte tout de suite
            ConnectivityManager cm = getSystemService(ConnectivityManager.class);
            reseau = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) { if (!n.equals(actuel)) { boolean premier = actuel == null; actuel = n; if (!premier) reprendre(); else reveiller(); } }
                @Override public void onLost(Network n) { actuel = null; Api.couperAttente(); }
            };
            try { cm.registerDefaultNetworkCallback(reseau); } catch (Exception ignore) { reseau = null; }
        }
        return START_STICKY;
    }

    private void reveiller() { synchronized (pause) { pause.notifyAll(); } }
    private void reprendre() { Api.couperAttente(); reveiller(); }

    private void boucle() {
        Context app = getApplicationContext();
        long vu = 0, attente = 5000;
        while (!fin) {
            try {
                JSONObject r = Api.attendre(app, vu, Config.adresses(app).contains(",") ? ATTENTE_RELAIS_S : ATTENTE_S);
                attente = 5000;
                changer(true);
                long n = r.optLong("n", vu);
                if (n != vu) {
                    vu = n;
                    PowerManager.WakeLock w = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lbk:envoi");
                    w.acquire(3 * 60 * 1000L);
                    try { Envoi.tourner(app, false); AlarmReceiver.planifier(app, Envoi.reste ? AlarmReceiver.RAPIDE : AlarmReceiver.NORMAL); }
                    finally { if (w.isHeld()) w.release(); }
                }
            } catch (Api.Refus e) {
                changer(false); // PC trop ancien ou téléphone retiré : les réveils réguliers suffisent
                dormir(5 * 60 * 1000L);
            } catch (Exception e) {
                changer(false);
                dormir(attente);
                attente = Math.min(60000, attente * 2);
            }
        }
    }

    private void dormir(long ms) { synchronized (pause) { if (!fin) try { pause.wait(ms); } catch (InterruptedException ignore) { } } }

    private void changer(boolean ok) { if (connecte != ok && !fin) { connecte = ok; afficher(ok); } }

    private void afficher(boolean ok) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CANAL, "Liaison avec le PC", NotificationManager.IMPORTANCE_MIN);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
        PendingIntent pi = PendingIntent.getActivity(this, 9, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new Notification.Builder(this, CANAL).setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle(ok ? "Relié au PC du cabinet" : "PC du cabinet recherché…").setContentIntent(pi).setOngoing(true).build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIF, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING);
            else startForeground(NOTIF, n);
        } catch (Exception ignore) { }
    }

    @Override
    public void onDestroy() {
        fin = true;
        connecte = false;
        if (reseau != null) try { getSystemService(ConnectivityManager.class).unregisterNetworkCallback(reseau); } catch (Exception ignore) { }
        reprendre();
        super.onDestroy();
    }
}
