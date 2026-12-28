package fr.lesbauxkines.sms;

import android.app.PendingIntent;
import android.content.Context;
import android.os.Build;
import android.telephony.SmsManager;
import android.telephony.SubscriptionManager;
import android.telephony.TelephonyManager;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * SIM du téléphone, sans aucun réglage : le PC indique celle de chaque patient, toujours la même ; à défaut, celle qui a envoyé le moins
 * de SMS dans les 30 dernières minutes. Android compte sa limite par SIM (AOSP : un SmsUsageMonitor par Phone), deux SIM en permettent donc le double.
 * La SIM est toujours indiquée à Android : sans SIM par défaut pour les SMS, un envoi fait en arrière-plan échoue.
 * Aucune autorisation supplémentaire (numéro d'abonnement par emplacement, nom de l'opérateur).
 */
final class Sim {
    private Sim() {}

    static final int INCONNUE = -1;
    /** Une SIM qui échoue deux fois de suite, là où l'autre réussit, est laissée de côté une heure. */
    private static final int FAUTES = 2;
    private static final long REPOS = 60 * 60000L;

    static final class Carte {
        final int id, place; final String nom;
        Carte(int id, int place, String nom) { this.id = id; this.place = place; this.nom = nom; }
        String libelle() { return "SIM " + (place + 1) + (nom.isEmpty() ? "" : " " + nom); }
    }

    /** SIM en service, dans l'ordre des emplacements ; vide si Android ne les donne pas (la SIM par défaut sert alors). */
    static List<Carte> toutes(Context c) {
        List<Carte> l = new ArrayList<>();
        try {
            TelephonyManager t = c.getSystemService(TelephonyManager.class);
            int n = Build.VERSION.SDK_INT >= 30 ? t.getActiveModemCount() : t.getPhoneCount();
            for (int i = 0; i < n; i++) {
                int id = abonnement(c, i);
                if (id < 0 || t.getSimState(i) != TelephonyManager.SIM_STATE_READY) continue;
                String nom = "";
                try { nom = String.valueOf(t.createForSubscriptionId(id).getSimOperatorName()).trim(); } catch (Exception ignore) { }
                l.add(new Carte(id, i, nom));
            }
        } catch (Exception ignore) { }
        return l;
    }

    private static int abonnement(Context c, int place) {
        try {
            if (Build.VERSION.SDK_INT >= 34) return SubscriptionManager.getSubscriptionId(place);
            int[] ids = Build.VERSION.SDK_INT >= 29 ? c.getSystemService(SubscriptionManager.class).getSubscriptionIds(place)
                    : (int[]) SubscriptionManager.class.getMethod("getSubId", int.class).invoke(null, place); // non publiée avant Android 10
            return ids == null || ids.length == 0 ? INCONNUE : ids[0];
        } catch (Throwable e) { return INCONNUE; }
    }

    /** SIM utilisables : toutes, sauf celles mises au repos ; si toutes le sont, on les réessaie. */
    static List<Carte> bonnes(Context c) {
        List<Carte> l = toutes(c), b = new ArrayList<>();
        JSONObject o = fautes(c);
        long t = System.currentTimeMillis();
        for (Carte s : l) { JSONObject f = o.optJSONObject(String.valueOf(s.id)); if (f == null || f.optLong("repos") <= t) b.add(s); }
        return b.isEmpty() ? l : b;
    }

    /** SIM demandée par le PC (emplacement 1, 2…) si elle est utilisable ; sinon la moins chargée. */
    static int pour(Context c, int place) {
        for (Carte s : bonnes(c)) if (s.place + 1 == place) return s.id;
        return choisir(c, "");
    }

    static int place(Context c, int id) { for (Carte s : toutes(c)) if (s.id == id) return s.place + 1; return 0; }

    /** Annoncées au PC, qui répartit les patients : [{ p, nom, ok }]. */
    static org.json.JSONArray cartes(Context c) {
        org.json.JSONArray l = new org.json.JSONArray();
        List<Carte> b = bonnes(c);
        try {
            for (Carte s : toutes(c)) {
                boolean ok = false;
                for (Carte x : b) if (x.id == s.id) ok = true;
                l.put(new JSONObject().put("p", s.place + 1).put("nom", s.nom).put("ok", ok));
            }
        } catch (Exception ignore) { }
        return l;
    }

    /** SIM la moins chargée, hors celles déjà essayées pour ce message (« ,3,5, ») ; INCONNUE s'il n'y en a pas. */
    static int choisir(Context c, String essayees) {
        List<Carte> l = bonnes(c);
        if (!essayees.isEmpty()) l = toutes(c); // secours : même une SIM au repos
        int mieux = INCONNUE, moins = Integer.MAX_VALUE;
        for (Carte s : l) {
            if (essayees.contains("," + s.id + ",")) continue;
            int p = Compteur.pris(c, s.id);
            if (p < moins) { moins = p; mieux = s.id; }
        }
        return mieux;
    }

    static SmsManager gestionnaire(Context c, int id) {
        if (Build.VERSION.SDK_INT >= 31) { SmsManager m = c.getSystemService(SmsManager.class); return id < 0 ? m : m.createForSubscriptionId(id); }
        return id < 0 ? SmsManager.getDefault() : SmsManager.getSmsManagerForSubscriptionId(id);
    }

    static void envoyer(Context c, int id, String tel, ArrayList<String> parts, ArrayList<PendingIntent> envois, ArrayList<PendingIntent> accuses) {
        gestionnaire(c, id).sendMultipartTextMessage(tel, null, parts, envois, accuses);
    }

    static String nom(Context c, int id) { for (Carte s : toutes(c)) if (s.id == id) return s.libelle(); return ""; }

    private static JSONObject fautes(Context c) { try { return new JSONObject(Config.prefs(c).getString("simFautes", "{}")); } catch (Exception e) { return new JSONObject(); } }

    /** SMS accepté par cette SIM ; « fautives » : celles qui venaient d'échouer pour le même message. */
    static synchronized void reussi(Context c, int id, String fautives) {
        try {
            JSONObject o = fautes(c);
            boolean change = o.remove(String.valueOf(id)) != null;
            for (String s : fautives.split(",")) {
                if (s.isEmpty()) continue;
                JSONObject f = o.optJSONObject(s);
                int n = (f == null ? 0 : f.optInt("n")) + 1;
                o.put(s, new JSONObject().put("n", n).put("repos", n >= FAUTES ? System.currentTimeMillis() + REPOS : 0));
                if (n >= FAUTES) Config.journal(c, "⚠ " + nom(c, Integer.parseInt(s)) + " n'envoie pas : laissée de côté une heure");
                change = true;
            }
            if (change) Config.prefs(c).edit().putString("simFautes", o.toString()).apply();
        } catch (Exception ignore) { }
    }
}
