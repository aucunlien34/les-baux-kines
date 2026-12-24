package fr.lesbauxkines.sms;

import android.content.Context;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Échanges avec le PC du cabinet (même serveur et même jeton que l'appli web du téléphone). */
final class Api {
    private Api() {}

    /** Erreur renvoyée par le PC (refus, téléphone non associé…) : inutile d'essayer une autre adresse. */
    static final class Refus extends Exception { Refus(String m) { super(m); } }

    static JSONObject agenda(Context c, JSONObject corps) throws Exception {
        corps.put("client", "android");
        return post(c, "/api/agenda", corps, true);
    }

    /** Demande gardée ouverte par le PC jusqu'à ce qu'un SMS soit prêt (n change) ou que le délai passe. */
    static JSONObject attendre(Context c, long n, int secondes) throws Exception {
        return post(c, "/api/attendre", new JSONObject().put("n", n).put("s", secondes), true, secondes * 1000 + 30000);
    }
    private static volatile HttpURLConnection enAttente;
    static void couperAttente() { final HttpURLConnection h = enAttente; if (h != null) new Thread(h::disconnect).start(); }

    static JSONObject post(Context c, String chemin, JSONObject corps, boolean avecJeton) throws Exception { return post(c, chemin, corps, avecJeton, 0); }

    /** Essaie chaque adresse connue ; la première qui répond passe en tête de liste. */
    static JSONObject post(Context c, String chemin, JSONObject corps, boolean avecJeton, int lecture) throws Exception {
        String[] liste = Config.adresses(c).split(",");
        Exception derniere = new Exception("Adresse du PC inconnue.");
        for (int i = 0; i < liste.length; i++) {
            String hote = liste[i].trim();
            if (hote.isEmpty()) continue;
            try {
                JSONObject r = postA(hote, chemin, corps, avecJeton ? Config.token(c) : null, lecture);
                if (i > 0) {
                    StringBuilder b = new StringBuilder(hote);
                    for (int j = 0; j < liste.length; j++) if (j != i && !liste[j].trim().isEmpty()) b.append(',').append(liste[j].trim());
                    Config.setAdresses(c, b.toString());
                }
                Config.setEtat(c, "hote", hote);
                return r;
            } catch (Refus e) {
                throw e;
            } catch (Exception e) {
                derniere = e;
            }
        }
        // Message court et utile : adresses essayées (le détail technique de la dernière erreur reste dans le journal)
        StringBuilder essais = new StringBuilder();
        for (String h : liste) if (!h.trim().isEmpty()) essais.append(essais.length() > 0 ? ", " : "").append(h.trim());
        throw new Exception("PC injoignable (" + (essais.length() > 0 ? essais : derniere.getMessage()) + "). Vérifiez que le PC est allumé, l’application ouverte, et que ce téléphone est sur le Wi-Fi du cabinet.");
    }

    static JSONObject postA(String hote, String chemin, JSONObject corps, String jeton) throws Exception { return postA(hote, chemin, corps, jeton, 0); }

    /** lecture : délai de réponse en ms (0 = 20 s) ; au-delà, la connexion peut être coupée par couperAttente(). */
    static JSONObject postA(String hote, String chemin, JSONObject corps, String jeton, int lecture) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL("http://" + hote + chemin).openConnection();
        try {
            h.setConnectTimeout(6000);
            h.setReadTimeout(lecture > 0 ? lecture : 20000);
            if (lecture > 0) enAttente = h;
            h.setRequestMethod("POST");
            h.setDoOutput(true);
            h.setRequestProperty("Content-Type", "application/json");
            if (jeton != null && !jeton.isEmpty()) h.setRequestProperty("X-LBK-Token", jeton);
            byte[] b = corps.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream o = h.getOutputStream()) { o.write(b); }
            int code = h.getResponseCode();
            InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
            String txt = "";
            if (in != null) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] t = new byte[8192];
                int n;
                while ((n = in.read(t)) > 0) buf.write(t, 0, n);
                in.close();
                txt = buf.toString("UTF-8");
            }
            JSONObject r = txt.isEmpty() ? new JSONObject() : new JSONObject(txt);
            if (r.has("err")) throw new Refus(r.getString("err"));
            if (code >= 400) throw new Refus("Erreur " + code);
            return r;
        } finally {
            if (enAttente == h) enAttente = null;
            h.disconnect();
        }
    }
}
