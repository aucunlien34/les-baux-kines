package fr.lesbauxkines.sms;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Réglages de l'appli : adresses du PC, jeton d'association, envoi actif, journal. */
final class Config {
    private Config() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("lbk", Context.MODE_PRIVATE); }

    /** Adresses du PC (« hôte:port »), séparées par des virgules ; la dernière qui a répondu en premier. */
    static String adresses(Context c) { return prefs(c).getString("pc", ""); }
    static void setAdresses(Context c, String v) { prefs(c).edit().putString("pc", v == null ? "" : v.trim()).apply(); }
    static String token(Context c) { return prefs(c).getString("token", ""); }
    static void setToken(Context c, String v) { prefs(c).edit().putString("token", v == null ? "" : v).apply(); }
    static boolean actif(Context c) { return prefs(c).getBoolean("actif", true); }
    static void setActif(Context c, boolean v) { prefs(c).edit().putBoolean("actif", v).apply(); }
    static boolean pret(Context c) { return !adresses(c).isEmpty() && !token(c).isEmpty(); }

    static void setEtat(Context c, String cle, String v) { prefs(c).edit().putString(cle, v == null ? "" : v).apply(); }
    static String etat(Context c, String cle) { return prefs(c).getString(cle, ""); }

    static String maintenant() { return new SimpleDateFormat("dd/MM HH:mm", Locale.FRANCE).format(new Date()); }

    /** Journal des 150 dernières lignes (la plus récente en premier). */
    static synchronized void journal(Context c, String ligne) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("journal", "[]"));
            JSONArray n = new JSONArray();
            n.put(maintenant() + "  " + ligne);
            for (int i = 0; i < a.length() && i < 149; i++) n.put(a.getString(i));
            prefs(c).edit().putString("journal", n.toString()).apply();
        } catch (Exception ignore) { }
    }

    static String journalTexte(Context c) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("journal", "[]"));
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < a.length(); i++) b.append(a.getString(i)).append('\n');
            return b.length() == 0 ? "(vide)" : b.toString();
        } catch (Exception e) { return "(vide)"; }
    }
}
