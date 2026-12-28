package fr.lesbauxkines.sms;

import android.content.Context;

import org.json.JSONArray;

/** SMS partis de cette appli dans les 30 dernières minutes, comptés comme Android : par SIM, une unité par partie d'un message long. */
final class Compteur {
    private Compteur() {}
    static final int LIMITE = 30;
    static final long FENETRE = 30 * 60000L;
    private static final int TOUTES = Integer.MIN_VALUE;
    // « partis » sert à la mémoire des SMS envoyés (Envoi) : jamais la même clé
    private static final String CLE = "compteurSim";

    static synchronized int pris(Context c, int sim) { return lire(c, sim, 0); }
    static synchronized int total(Context c) { return lire(c, TOUTES, 0); }
    static synchronized void ajouter(Context c, int sim, int nb) { lire(c, sim, nb); }

    private static int lire(Context c, int sim, int ajout) {
        int n = ajout;
        JSONArray a, r = new JSONArray();
        try { a = new JSONArray(Config.prefs(c).getString(CLE, "[]")); } catch (Exception e) { a = new JSONArray(); }
        long t = System.currentTimeMillis();
        for (int i = 0; i < a.length(); i++) {
            JSONArray x = a.optJSONArray(i);
            if (x == null || t - x.optLong(0) >= FENETRE || x.optLong(0) > t) continue;
            r.put(x);
            if (sim == TOUTES || x.optInt(2, Sim.INCONNUE) == sim) n += x.optInt(1);
        }
        if (ajout > 0) { r.put(new JSONArray().put(t).put(ajout).put(sim)); Config.prefs(c).edit().putString(CLE, r.toString()).apply(); }
        return n;
    }
}
