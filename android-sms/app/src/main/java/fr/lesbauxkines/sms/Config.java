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
    /** Adresse d'un PC du cabinet : réseau local, Tailscale, ou nom sans domaine Internet. Jamais un serveur d'Internet. */
    static boolean adresseLocale(String h) {
        String x = h == null ? "" : h.trim();
        return x.matches("(10\\.\\d{1,3}|192\\.168|172\\.(1[6-9]|2\\d|3[01])|100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7]))\\.\\d{1,3}\\.\\d{1,3}(:\\d{2,5})?")
                || x.matches("(?i)(?=[a-z0-9-]*[a-z])[a-z0-9-]+(\\.local)?(:\\d{2,5})?") && !x.toLowerCase(java.util.Locale.ROOT).startsWith("localhost");
    }
    /** Seulement les adresses acceptées, port compris. */
    static String adressesLocales(String liste) {
        StringBuilder b = new StringBuilder();
        for (String h : (liste == null ? "" : liste).split(",")) if (adresseLocale(h)) b.append(b.length() > 0 ? "," : "").append(h.trim()).append(h.contains(":") ? "" : ":47812");
        return b.toString();
    }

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
