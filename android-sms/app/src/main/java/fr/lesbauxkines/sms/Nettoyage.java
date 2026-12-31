package fr.lesbauxkines.sms;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.role.RoleManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Telephony;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Efface les SMS envoyés par cette appli avant une date, et seulement ceux-là (Android note l'appli qui a envoyé chaque SMS).
 * Android réserve l'effacement à l'application SMS par défaut : l'appli prend ce rôle (une confirmation), efface, puis le rend.
 */
final class Nettoyage {
    private Nettoyage() {}
    static final String CANAL = "nettoyage";
    static final int NOTIF = 4210;

    static String jour(long t) { return new SimpleDateFormat("dd/MM/yyyy", Locale.FRANCE).format(new Date(t)); }

    /** Demande du PC : une notification, l'écran s'ouvre au toucher. Chaque demande n'est montrée qu'une fois. */
    static void demande(Context c, JSONObject d) {
        if (d == null) return;
        String id = d.optString("id");
        long avant = d.optLong("avant", 0);
        if (id.isEmpty() || avant <= 0 || id.equals(Config.etat(c, "nettVu"))) return;
        Config.setEtat(c, "nettVu", id);
        Config.setEtat(c, "nettId", id);
        Config.setEtat(c, "nettAvant", String.valueOf(avant));
        Config.journal(c, "Nettoyage demandé par le PC (avant le " + jour(avant) + ")");
        Intent i = new Intent(c, NettoyageActivity.class).putExtra("avant", avant).putExtra("id", id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        notifier(c, NOTIF, "Nettoyer les SMS envoyés", "Envoyés par cette appli avant le " + jour(avant) + " : touchez pour confirmer.", i);
        rapport(c, id, "attente", 0);
    }
    static void oublier(Context c) {
        Config.setEtat(c, "nettId", ""); Config.setEtat(c, "nettAvant", "");
        try { c.getSystemService(NotificationManager.class).cancel(NOTIF); } catch (Exception ignore) { }
    }

    static void rapport(Context c, String id, String etat, int n) {
        if (id == null || id.isEmpty() || !Config.pret(c)) return;
        try { Rapport.envoyer(c, new JSONObject().put("action", "rappelNettoyage").put("id", id).put("etat", etat).put("n", n), null); } catch (Exception ignore) { }
    }

    /** Le gestionnaire de rôles répond tout de suite ; getDefaultSmsPackage peut encore dire « non » juste après l'accord. */
    static boolean parDefaut(Context c) {
        if (Build.VERSION.SDK_INT >= 29) return c.getSystemService(RoleManager.class).isRoleHeld(RoleManager.ROLE_SMS);
        return c.getPackageName().equals(Telephony.Sms.getDefaultSmsPackage(c));
    }

    /** Les quatre composants exigés d'une application SMS : allumés pour le nettoyage, éteints ensuite. */
    static void composants(Context c, boolean oui) {
        PackageManager pm = c.getPackageManager();
        for (Class<?> k : new Class<?>[]{SmsRecu.class, MmsRecu.class, Repondre.class, Ecrire.class})
            pm.setComponentEnabledSetting(new ComponentName(c, k), oui ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT, PackageManager.DONT_KILL_APP);
    }

    private static final String OU = Telephony.Sms.CREATOR + "=? AND " + Telephony.Sms.DATE + "<? AND " + Telephony.Sms.TYPE + " IN (" + Telephony.Sms.MESSAGE_TYPE_SENT + "," + Telephony.Sms.MESSAGE_TYPE_FAILED + ")";
    static int effacer(Context c, long avant) {
        int n = c.getContentResolver().delete(Telephony.Sms.CONTENT_URI, OU, new String[]{c.getPackageName(), String.valueOf(avant)});
        if (n > 0) Envois.de(c).effaces(avant);
        return n;
    }

    static void notifier(Context c, int id, String titre, String texte, Intent i) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CANAL, "Nettoyage des SMS", NotificationManager.IMPORTANCE_HIGH));
            Notification.Builder b = new Notification.Builder(c, CANAL).setSmallIcon(android.R.drawable.ic_menu_delete)
                    .setContentTitle(titre).setContentText(texte).setStyle(new Notification.BigTextStyle().bigText(texte)).setAutoCancel(true);
            if (i != null) b.setContentIntent(PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            nm.notify(id, b.build());
        } catch (Exception ignore) { }
    }
}
