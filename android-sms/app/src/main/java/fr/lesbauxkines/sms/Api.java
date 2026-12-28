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

    /** Erreur renvoyée par le PC (refus…) : inutile d'essayer une autre adresse. */
    static final class Refus extends Exception { Refus(String m) { super(m); } }
    /** Ce PC-là ne peut pas répondre (téléphone pas encore connu de lui, application bloquée) : un autre PC le pourra peut-être. */
    private static final class Ailleurs extends Exception { Ailleurs(String m) { super(m); } }

    static JSONObject agenda(Context c, JSONObject corps) throws Exception {
        corps.put("client", "android");
        return post(c, "/api/agenda", corps, true);
    }

    /** Demande gardée ouverte par le PC jusqu'à ce qu'un SMS soit prêt (n change) ou que le délai passe. */
    static JSONObject attendre(Context c, long n, int secondes) throws Exception {
        return post(c, "/api/attendre", new JSONObject().put("n", n).put("s", secondes), true, secondes * 1000 + (secondes < 60 ? 10000 : 30000));
    }
    private static volatile HttpURLConnection enAttente;
    static void couperAttente() { final HttpURLConnection h = enAttente; if (h != null) new Thread(h::disconnect).start(); }

    static JSONObject post(Context c, String chemin, JSONObject corps, boolean avecJeton) throws Exception { return post(c, chemin, corps, avecJeton, 0); }

    /** Adresses données par le PC à chaque tournée (les siennes et celles des autres PC du cabinet) ; celle qui sert reste en tête. */
    static synchronized void apprendre(Context c, String liste) {
        if (liste == null || liste.isEmpty()) return;
        java.util.LinkedHashSet<String> l = new java.util.LinkedHashSet<>();
        String tete = Config.adresses(c).split(",")[0].trim();
        if (!tete.isEmpty()) l.add(tete);
        for (String h : liste.split(",")) if (h.trim().matches("[A-Za-z0-9.-]+:\\d{2,5}") && l.size() < 12) l.add(h.trim());
        String v = String.join(",", l);
        if (!v.equals(Config.adresses(c))) Config.setAdresses(c, v);
    }

    /** Adresses dans l'ordre d'essai : celle qui sert, puis les autres, celles qui répondent d'abord (interrogées toutes à la fois, 3 s au plus). */
    private static java.util.List<String> autres(String[] liste, int de) {
        java.util.List<String> bons = new java.util.ArrayList<>(), muets = new java.util.ArrayList<>();
        java.util.List<Thread> fils = new java.util.ArrayList<>();
        final boolean[] ok = new boolean[liste.length];
        for (int i = de; i < liste.length; i++) {
            final int k = i; final String h = liste[i].trim();
            if (h.isEmpty()) continue;
            Thread t = new Thread(() -> {
                try {
                    HttpURLConnection x = (HttpURLConnection) new URL("http://" + h + "/api/bonjour").openConnection();
                    x.setConnectTimeout(3000); x.setReadTimeout(3000);
                    try { ok[k] = x.getResponseCode() == 200; } finally { x.disconnect(); }
                } catch (Exception ignore) { }
            });
            t.start(); fils.add(t);
        }
        long fin = System.currentTimeMillis() + 3500;
        for (Thread t : fils) try { t.join(Math.max(1, fin - System.currentTimeMillis())); } catch (InterruptedException e) { break; }
        for (int i = de; i < liste.length; i++) if (!liste[i].trim().isEmpty()) (ok[i] ? bons : muets).add(liste[i].trim());
        // Réseau du cabinet avant Tailscale
        java.util.Collections.sort(bons, (a, b) -> Boolean.compare(a.startsWith("100."), b.startsWith("100.")));
        if (bons.isEmpty()) return muets;
        return bons;
    }

    /** Essaie l'adresse qui sert, puis les autres ; la première qui répond passe en tête de liste. */
    static JSONObject post(Context c, String chemin, JSONObject corps, boolean avecJeton, int lecture) throws Exception {
        String[] liste = Config.adresses(c).split(",");
        Exception derniere = new Exception("Adresse du PC inconnue.");
        String refus = null;
        java.util.List<String> suite = new java.util.ArrayList<>();
        suite.add(liste[0].trim());
        for (int i = 0; i < suite.size(); i++) {
            String hote = suite.get(i);
            try {
                if (hote.isEmpty()) throw derniere;
                JSONObject r = postA(hote, chemin, corps, avecJeton ? Config.token(c) : null, lecture);
                if (i > 0) {
                    StringBuilder b = new StringBuilder(hote);
                    for (String h : liste) if (!h.trim().isEmpty() && !h.trim().equals(hote)) b.append(',').append(h.trim());
                    Config.setAdresses(c, b.toString());
                    Config.journal(c, "Relié à un autre PC (" + hote + ")");
                }
                Config.setEtat(c, "hote", hote);
                return r;
            } catch (Refus e) {
                throw e;
            } catch (Exception e) {
                derniere = e;
                if (e instanceof Ailleurs) refus = e.getMessage();
            }
            if (i == 0 && liste.length > 1) suite.addAll(autres(liste, 1));
        }
        if (refus != null) throw new Refus(refus);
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
            if (code == 401 || code == 503 || (code == 500 && r.optString("err").endsWith("à temps."))) throw new Ailleurs(r.optString("err", "Erreur " + code));
            if (r.has("err")) throw new Refus(r.getString("err"));
            if (code >= 400) throw new Refus("Erreur " + code);
            return r;
        } finally {
            if (enAttente == h) enAttente = null;
            h.disconnect();
        }
    }
}
