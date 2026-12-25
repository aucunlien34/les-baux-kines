package fr.lesbauxkines.sms;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.PowerManager;

import org.json.JSONObject;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * SMS confiés à Android et sans réponse. Au-delà de sa limite (30 SMS, chaque partie d'un message long comptant pour un),
 * Android affiche une demande de confirmation pour CHAQUE message en trop, sans son et sans prévenir l'appli.
 * Un message resté sans réponse est donc signalé ici : notification sonore, écran allumé, et information au PC.
 */
final class Alerte {
    private Alerte() {}

    static final String CANAL = "action";
    static final int NOTIF = 4205;
    private static final long DEPASSE = 5000, NORMAL = 30000, RAPPEL = 60000, OUBLI = 30 * 60000L;
    private static final Map<String, long[]> attente = new ConcurrentHashMap<>(); // id → { envoyé à, délai avant alerte }
    private static boolean suivi = false;

    static void noter(Context c, String id, boolean depasse) {
        attente.put(id, new long[]{System.currentTimeMillis(), depasse ? DEPASSE : NORMAL});
        suivre(c.getApplicationContext());
    }
    static void oublier(String id) { attente.remove(id); }

    /** Un message au-delà de la limite attend une réponse : un seul à la fois (Android en refuse plus de 5). */
    static boolean confirmationAttendue() {
        for (long[] v : attente.values()) if (v[1] == DEPASSE) return true;
        return false;
    }
    /** Au moins un message attend depuis plus longtemps que prévu. */
    static boolean actionRequise() {
        long t = System.currentTimeMillis();
        for (long[] v : attente.values()) if (t - v[0] > v[1]) return true;
        return false;
    }

    /** Réponse d'Android (envoyé ou refusé) : la suite de la file repart aussitôt. */
    static void resultat(Context c, String id) {
        long[] v = attente.remove(id);
        if (v == null || v[1] != DEPASSE || !Envoi.reste) return;
        final Context app = c.getApplicationContext();
        new Thread(() -> { Envoi.tourner(app, false); AlarmReceiver.planifier(app, Envoi.reste ? AlarmReceiver.RAPIDE : AlarmReceiver.NORMAL); }).start();
    }

    private static synchronized void suivre(Context c) {
        if (suivi) return;
        suivi = true;
        new Thread(() -> {
            PowerManager.WakeLock w = c.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lbk:alerte");
            w.acquire(5 * 60 * 1000L);
            long derniere = 0;
            int n = 0;
            try {
                while (true) {
                    synchronized (Alerte.class) { if (attente.isEmpty()) { suivi = false; break; } }
                    try { Thread.sleep(1000); } catch (InterruptedException ignore) { }
                    long t = System.currentTimeMillis();
                    for (Map.Entry<String, long[]> e : attente.entrySet()) if (t - e.getValue()[0] > OUBLI) attente.remove(e.getKey());
                    if (!actionRequise()) { if (n > 0) { fermer(c); n = 0; derniere = 0; } continue; }
                    if (n < 5 && t - derniere > RAPPEL) {
                        montrer(c, confirmationAttendue());
                        if (n == 0) prevenirPc(c);
                        n++; derniere = t;
                    }
                }
            } finally {
                fermer(c);
                if (w.isHeld()) w.release();
            }
        }, "alerte").start();
    }

    private static void prevenirPc(Context c) {
        Config.journal(c, "⚠ Action requise sur le téléphone");
        try { Rapport.envoyer(c, new JSONObject().put("action", "rappelsAlerte").put("n", attente.size()), null); } catch (Exception ignore) { }
    }

    static final String TITRE = "Action requise : SMS en attente";
    static String texte(boolean depasse) {
        return depasse ? "Android demande une confirmation pour envoyer un SMS : touchez « Envoyer » (ou « Autoriser ») dans la fenêtre affichée."
                : "Un SMS n'est pas encore parti. Regardez si une fenêtre d'Android attend une réponse, et si le téléphone a du réseau.";
    }

    static void montrer(Context c, boolean depasse) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            NotificationChannel ch = new NotificationChannel(CANAL, "Action requise pour envoyer", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Son et fenêtre quand Android attend une confirmation");
            // Son d'alarme : audible même si le téléphone est en silencieux
            ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 400, 200, 400, 200, 400});
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
            Intent i = new Intent(c, AlerteActivity.class).putExtra("depasse", depasse).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent pi = PendingIntent.getActivity(c, 10, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            nm.cancel(NOTIF); // le son est rejoué à chaque rappel
            nm.notify(NOTIF, new Notification.Builder(c, CANAL).setSmallIcon(android.R.drawable.stat_notify_error)
                    .setContentTitle(TITRE).setContentText(texte(depasse)).setStyle(new Notification.BigTextStyle().bigText(texte(depasse)))
                    .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setContentIntent(pi).setFullScreenIntent(pi, true).setAutoCancel(true).build());
        } catch (Exception ignore) { }
    }
    static void fermer(Context c) { try { c.getSystemService(NotificationManager.class).cancel(NOTIF); } catch (Exception ignore) { } }
}
