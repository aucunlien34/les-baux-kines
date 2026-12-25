package fr.lesbauxkines.sms;

import android.content.Context;

import org.json.JSONArray;

/** SMS partis de cette appli dans les 30 dernières minutes, comptés comme Android : une unité par partie d'un message long. */
final class Compteur {
    private Compteur() {}
    static final int LIMITE = 30;
    static final long FENETRE = 30 * 60000L;

    static synchronized int pris(Context c) { return lire(c, 0); }
    static synchronized void ajouter(Context c, int nb) { lire(c, nb); }

    private static int lire(Context c, int ajout) {
        int n = ajout;
        try {
            JSONArray a = new JSONArray(Config.prefs(c).getString("partis", "[]")), r = new JSONArray();
            long t = System.currentTimeMillis();
            for (int i = 0; i < a.length(); i++) {
                JSONArray x = a.getJSONArray(i);
                if (t - x.getLong(0) < FENETRE && x.getLong(0) <= t) { r.put(x); n += x.getInt(1); }
            }
            if (ajout > 0) r.put(new JSONArray().put(t).put(ajout));
            Config.prefs(c).edit().putString("partis", r.toString()).apply();
        } catch (Exception ignore) { }
        return n;
    }
}
