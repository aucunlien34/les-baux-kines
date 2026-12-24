package fr.lesbauxkines.sms;

import android.content.BroadcastReceiver;
import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Renvoi au PC de l'état d'un SMS (envoyé, reçu, échec). Si le PC est injoignable à ce moment-là,
 * le rapport est gardé et renvoyé à la tournée suivante : le PC finit toujours par savoir.
 */
final class Rapport {
    private Rapport() {}

    static void envoyer(Context c, final JSONObject corps, final BroadcastReceiver.PendingResult pr) {
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try { Api.agenda(app, corps); }
            catch (Exception e) { garder(app, corps); }
            finally { if (pr != null) pr.finish(); }
        }).start();
    }

    static synchronized void garder(Context c, JSONObject corps) {
        try {
            JSONArray a = new JSONArray(Config.prefs(c).getString("rapports", "[]"));
            if (a.length() < 500) a.put(corps);
            Config.prefs(c).edit().putString("rapports", a.toString()).apply();
        } catch (Exception ignore) { }
    }

    /** Renvoie les rapports en attente (appelé au début de chaque tournée). */
    static synchronized void rattraper(Context c) {
        try {
            JSONArray a = new JSONArray(Config.prefs(c).getString("rapports", "[]"));
            if (a.length() == 0) return;
            JSONArray reste = new JSONArray();
            for (int i = 0; i < a.length(); i++) {
                try { Api.agenda(c, a.getJSONObject(i)); }
                catch (Api.Refus r) { /* refusé par le PC (rendez-vous supprimé…) : on abandonne */ }
                catch (Exception e) { reste.put(a.getJSONObject(i)); }
            }
            Config.prefs(c).edit().putString("rapports", reste.toString()).apply();
        } catch (Exception ignore) { }
    }
}
