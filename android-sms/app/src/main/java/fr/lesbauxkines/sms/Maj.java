package fr.lesbauxkines.sms;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Mise à jour de l'appli par le PC du cabinet : le PC sert /lbk-sms.json (numéro de version) et /lbk-sms.apk.
 * Android demande une confirmation (« Mettre à jour ») sauf quand l'appli s'est déjà mise à jour elle-même
 * (Android 12 et plus) : les mises à jour suivantes s'installent alors seules, entre deux tournées d'envoi.
 */
final class Maj {
    private Maj() {}
    static final String CANAL = "maj";
    static final int NOTIF = 4201;

    static long versionLocale(Context c) {
        try {
            android.content.pm.PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) { return 0; }
    }
    static String nomLocal(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    /** Version proposée par le PC, ou "" si l'appli est à jour. Format enregistré : « code|nom ». */
    static String disponible(Context c) {
        String d = Config.etat(c, "majDispo");
        if (d.isEmpty()) return "";
        try { if (Long.parseLong(d.split("\\|")[0]) <= versionLocale(c)) return ""; } catch (Exception e) { return ""; }
        return d;
    }
    static String nomDisponible(Context c) { String d = disponible(c); return d.isEmpty() ? "" : d.substring(d.indexOf('|') + 1); }

    /** Appelé à chaque tournée : demande au PC sa version de l'appli. */
    static void verifier(Context c, boolean auto) {
        try {
            JSONObject v = new JSONObject(new String(lire(c, "/lbk-sms.json"), "UTF-8"));
            long code = v.optLong("versionCode", 0);
            if (code <= versionLocale(c)) { Config.setEtat(c, "majDispo", ""); annulerNotif(c); return; }
            String nom = v.optString("versionName", String.valueOf(code));
            boolean nouvelle = !Config.etat(c, "majDispo").equals(code + "|" + nom);
            Config.setEtat(c, "majDispo", code + "|" + nom);
            if (nouvelle) Config.journal(c, "Mise à jour " + nom + " disponible sur le PC.");
            if (auto && Build.VERSION.SDK_INT >= 31 && installeeParElleMeme(c)) installer(c, false);
            else if (nouvelle) notifier(c, nom);
        } catch (Exception ignore) { }
    }

    static boolean installeeParElleMeme(Context c) {
        try {
            if (Build.VERSION.SDK_INT < 30) return false;
            String p = c.getPackageManager().getInstallSourceInfo(c.getPackageName()).getInstallingPackageName();
            return c.getPackageName().equals(p);
        } catch (Exception e) { return false; }
    }

    /** Depuis l'écran de l'appli (bouton ou notification). */
    static void depuisEcran(Activity a) {
        if (!a.getPackageManager().canRequestPackageInstalls()) {
            Config.setEtat(a, "majApresAutorisation", "1");
            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            return;
        }
        Context c = a.getApplicationContext();
        new Thread(() -> installer(c, true)).start();
    }

    /** Télécharge l'appli depuis le PC et l'installe (Android affiche « Mettre à jour » si besoin). */
    static synchronized void installer(Context c, boolean ecran) {
        PackageInstaller.Session s = null;
        try {
            byte[] apk = lire(c, "/lbk-sms.apk");
            PackageInstaller pi = c.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            sp.setAppPackageName(c.getPackageName());
            if (Build.VERSION.SDK_INT >= 31) sp.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = pi.createSession(sp);
            s = pi.openSession(id);
            try (OutputStream o = s.openWrite("lbk-sms.apk", 0, apk.length)) { o.write(apk); s.fsync(o); }
            Intent it = new Intent(c, MajReceiver.class).setAction("fr.lesbauxkines.sms.MAJ").putExtra("ecran", ecran);
            PendingIntent retour = PendingIntent.getBroadcast(c, 7, it, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
            s.commit(retour.getIntentSender());
            s.close(); s = null;
            Config.journal(c, "Mise à jour téléchargée depuis le PC (" + apk.length / 1024 + " Ko).");
        } catch (Exception e) {
            if (s != null) try { s.abandon(); } catch (Exception ignore) { }
            Config.journal(c, "Mise à jour impossible : " + e.getMessage());
            if (ecran) MajReceiver.toast(c, "Mise à jour impossible : " + e.getMessage());
        }
    }

    // ---------- notification « mise à jour disponible » ----------
    static void notifier(Context c, String nom) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
            nm.createNotificationChannel(new NotificationChannel(CANAL, "Mises à jour de l'appli", NotificationManager.IMPORTANCE_DEFAULT));
            Intent ouvrir = new Intent(c, MainActivity.class).putExtra("maj", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent pi = PendingIntent.getActivity(c, 8, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(c, CANAL)
                    .setSmallIcon(android.R.drawable.stat_sys_download_done)
                    .setContentTitle("Mise à jour de LBK Rappels SMS")
                    .setContentText("Version " + nom + " disponible sur le PC du cabinet : touchez pour l'installer.")
                    .setContentIntent(pi).setAutoCancel(true).build();
            nm.notify(NOTIF, n);
        } catch (Exception ignore) { }
    }
    static void annulerNotif(Context c) {
        try { NotificationManager nm = c.getSystemService(NotificationManager.class); if (nm != null) nm.cancel(NOTIF); } catch (Exception ignore) { }
    }

    // ---------- lecture d'un fichier servi par le PC (essaie chaque adresse connue) ----------
    static byte[] lire(Context c, String chemin) throws Exception {
        Exception derniere = new Exception("Adresse du PC inconnue.");
        for (String h : Config.adresses(c).split(",")) {
            String hote = h.trim();
            if (hote.isEmpty()) continue;
            HttpURLConnection x = null;
            try {
                x = (HttpURLConnection) new URL("http://" + hote + chemin).openConnection();
                x.setConnectTimeout(6000); x.setReadTimeout(60000);
                if (x.getResponseCode() != 200) throw new Exception("Erreur " + x.getResponseCode() + " (" + chemin + ")");
                try (InputStream in = x.getInputStream()) {
                    ByteArrayOutputStream b = new ByteArrayOutputStream();
                    byte[] t = new byte[16384]; int n;
                    while ((n = in.read(t)) > 0) b.write(t, 0, n);
                    return b.toByteArray();
                }
            } catch (Exception e) { derniere = e; }
            finally { if (x != null) x.disconnect(); }
        }
        throw derniere;
    }
}
