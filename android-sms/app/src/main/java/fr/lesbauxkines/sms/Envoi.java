package fr.lesbauxkines.sms;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Une tournée : demande au PC les SMS libérés (paquets à heure fixe, premiers rendez-vous d'abord),
 * marque chaque rendez-vous « envoyé » sur le PC AVANT d'envoyer (jamais de double envoi),
 * puis envoie le SMS. Un échec d'envoi est signalé au PC, qui le remet dans la liste.
 */
final class Envoi {
    private Envoi() {}

    /** Au plus N SMS par tournée. Le PC ne libère que 30 SMS par 30 minutes, sauf « Envoyer maintenant ». */
    static final int MAX_PAR_TOURNEE = 15;
    static volatile boolean reste = false;

    /** File d'attente par paquets (affichée sur l'écran de l'appli) : paquet 0 = envois demandés depuis une fiche patient. */
    static void enregistrerFile(Context c, JSONArray l, HashSet<String> partis) {
        try {
            LinkedHashMap<Integer, JSONObject> g = new LinkedHashMap<>();
            for (int i = 0; i < l.length(); i++) {
                JSONObject x = l.getJSONObject(i);
                int p = x.optInt("paquet", 0);
                JSONObject q = g.get(p);
                if (q == null) {
                    q = new JSONObject().put("paquet", p).put("heure", x.optString("heurePaquet")).put("libere", x.optBoolean("libere")).put("total", 0).put("envoyes", 0).put("patients", new JSONArray());
                    g.put(p, q);
                }
                boolean fait = !x.optString("fait").isEmpty() || partis.contains(x.optString("id"));
                q.put("total", q.getInt("total") + 1);
                if (fait) q.put("envoyes", q.getInt("envoyes") + 1);
                String quand = x.optString("date").isEmpty() ? "envoi demandé" : x.optString("jour") + " " + x.optString("heure");
                q.getJSONArray("patients").put((fait ? "✓ " : "• ") + x.optString("patient") + " — " + quand);
            }
            JSONArray a = new JSONArray();
            for (Map.Entry<Integer, JSONObject> e : g.entrySet()) a.put(e.getValue());
            Config.setEtat(c, "file", a.toString());
            Config.setEtat(c, "fileLe", Config.maintenant());
        } catch (Exception ignore) { }
    }

    private static String dernierEssai = "";
    /** Deux petits coups sur du bois, comme sur le PC (mono, 16 bits, 44,1 kHz). */
    private static short[] tocToc() {
        final int hz = 44100;
        short[] s = new short[(int) (hz * 0.45)];
        double[][] notes = {{230, 0.5, 0.09}, {610, 0.22, 0.045}};
        for (double d : new double[]{0.02, 0.20}) for (double[] n : notes) {
            double phase = 0;
            for (int i = 0; i < n[2] * hz; i++) {
                double t = (double) i / hz, x = t / n[2];
                phase += 2 * Math.PI * n[0] * Math.pow(0.72, x) / hz;
                double vol = n[1] * Math.min(1, t / 0.004) * Math.exp(-7 * x);
                int k = (int) (d * hz) + i;
                s[k] = (short) Math.max(-32767, Math.min(32767, s[k] + Math.sin(phase) * vol * 26000));
            }
        }
        return s;
    }

    /** « Tester l'appli » sur le PC : « toc toc » ici, et réponse au PC (coche). */
    private static void essai(Context c, String id) {
        if (id.isEmpty() || id.equals(dernierEssai)) return;
        dernierEssai = id;
        try { Api.agenda(c, new JSONObject().put("action", "rappelsTest").put("id", id)); } catch (Exception ignore) { }
        Config.journal(c, "✓ Test demandé par le PC");
        new Thread(() -> {
            // Volume des alarmes : audible même en silencieux
            AudioTrack t = null;
            try {
                short[] s = tocToc();
                t = new AudioTrack.Builder()
                        .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                        .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(44100).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                        .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(s.length * 2).build();
                t.write(s, 0, s.length);
                t.play();
                Thread.sleep(900);
            }
            catch (Exception ignore) { }
            finally { if (t != null) t.release(); }
        }).start();
    }

    // ---------- Mémoire des SMS partis : jamais deux fois le même, même si le PC est tombé en panne avant de le noter ----------
    /** « id|tour|date heure » → instant du départ, 8 jours. */
    private static synchronized JSONObject lireJson(Context c, String cle) {
        try { return new JSONObject(Config.prefs(c).getString(cle, "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    /** Écrit tout de suite (commit) : l'appli peut être arrêtée juste après. */
    private static void ecrireJson(Context c, String cle, JSONObject o) { Config.prefs(c).edit().putString(cle, o.toString()).commit(); }
    static synchronized long partiLe(Context c, String cle) { return lireJson(c, "partis").optLong(cle, 0); }
    static synchronized void noterParti(Context c, String cle) {
        JSONObject o = lireJson(c, "partis"), n = new JSONObject();
        long t = System.currentTimeMillis();
        try {
            for (java.util.Iterator<String> i = o.keys(); i.hasNext(); ) { String k = i.next(); if (t - o.optLong(k) < 8 * 86400000L) n.put(k, o.optLong(k)); }
            n.put(cle, t);
        } catch (Exception ignore) { }
        ecrireJson(c, "partis", n);
    }
    /** Échec d'envoi : ce SMS a le droit de repartir. */
    static synchronized void oublierParti(Context c, String cle) {
        if (cle == null) return;
        JSONObject o = lireJson(c, "partis");
        if (o.remove(cle) != null) ecrireJson(c, "partis", o);
    }

    // ---------- Réservation en cours : si la réponse du PC se perd, elle est redemandée avec la même référence ----------
    private static void garderReserve(Context c, JSONObject x) { Config.prefs(c).edit().putString("reserve", x == null ? "" : x.toString()).commit(); }

    /**
     * Confie le SMS à Android (découpé si le texte dépasse un SMS). essayees : SIM déjà utilisées pour ce message ; fautives : celles qui ont échoué.
     * Chaque essai a son propre numéro : les réponses tardives d'un essai abandonné sont ignorées.
     */
    static void partir(Context c, String id, String cle, String patient, String tel, String texte, String quand, int sim, String essayees, String fautives) {
        ArrayList<String> parts = Sim.gestionnaire(c, sim).divideMessage(texte);
        ArrayList<PendingIntent> envois = new ArrayList<>(), accuses = new ArrayList<>();
        int nb = parts.size();
        String essai = java.util.UUID.randomUUID().toString();
        for (int p = 0; p < nb; p++) {
            Intent it = new Intent(c, SentReceiver.class).setAction("fr.lesbauxkines.sms.ENVOYE." + essai + "." + p)
                    .putExtra("id", id).putExtra("cle", cle).putExtra("patient", patient).putExtra("tel", tel).putExtra("part", p).putExtra("nb", nb)
                    .putExtra("essai", essai).putExtra("texte", texte).putExtra("quand", quand).putExtra("sim", sim).putExtra("essayees", essayees + sim + ",").putExtra("fautives", fautives);
            envois.add(PendingIntent.getBroadcast(c, 0, it, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT));
            // Accusé de réception demandé sur la dernière partie seulement
            if (p == nb - 1) {
                Intent ar = new Intent(c, DeliveryReceiver.class).setAction("fr.lesbauxkines.sms.RECU." + essai)
                        .putExtra("id", id).putExtra("cle", cle).putExtra("patient", patient).putExtra("place", Sim.place(c, sim)).putExtra("essai", essai);
                // Pas « ONE_SHOT » : téléphone éteint, le réseau envoie « en attente » puis « remis »
                accuses.add(PendingIntent.getBroadcast(c, 0, ar, PendingIntent.FLAG_MUTABLE));
            } else accuses.add(null);
        }
        // Au-delà de la limite d'Android : un message à la fois, le suivant part après la réponse
        Alerte.noter(c, id, Compteur.pris(c, sim) + nb > Compteur.LIMITE);
        Sim.envoyer(c, sim, tel, parts, envois, accuses);
        Compteur.ajouter(c, sim, nb);
        String nom = Sim.toutes(c).size() > 1 ? " [" + Sim.nom(c, sim) + "]" : "";
        Config.journal(c, "→ " + patient + " (" + quand + ") " + tel + nom);
    }

    /** Réserve sur le PC puis envoie. Rend vrai si le SMS est parti. */
    private static boolean envoyer(Context c, JSONObject x) throws Exception {
        String id = x.getString("id"), tel = x.getString("tel"), texte = x.getString("texte"), patient = x.optString("patient"), cle = x.optString("cle", "");
        long deja = cle.isEmpty() ? 0 : partiLe(c, cle);
        if (deja > 0) {
            // Parti par un PC tombé en panne avant d'avoir prévenu les autres : on le dit à celui-ci, sans renvoyer
            Api.agenda(c, new JSONObject().put("action", "rappelSmsFait").put("id", id).put("deja", deja));
            Config.journal(c, "= déjà envoyé : " + patient);
            garderReserve(c, null);
            return false;
        }
        // 1. Réservation sur le PC : si quelqu'un l'a déjà envoyé (appli web), on passe
        if (!cle.isEmpty()) { if (x.optString("ref").isEmpty()) x.put("ref", java.util.UUID.randomUUID().toString()).put("refLe", System.currentTimeMillis()); garderReserve(c, x); }
        int sim = Sim.pour(c, x.optInt("sim", 0));
        JSONObject m = Api.agenda(c, new JSONObject().put("action", "rappelSmsFait").put("id", id).put("ref", x.optString("ref")).put("sim", Sim.place(c, sim)));
        if (m.optInt("n", 0) == 0) { garderReserve(c, null); return false; }
        // 2. Envoi, par la SIM du patient
        try {
            if (!cle.isEmpty()) noterParti(c, cle);
            partir(c, id, cle, patient, tel, texte, x.optString("jour") + " " + x.optString("heure"), sim, ",", ",");
            garderReserve(c, null);
            return true;
        } catch (Exception e) {
            Alerte.oublier(id);
            oublierParti(c, cle);
            garderReserve(c, null);
            Config.journal(c, "ÉCHEC " + patient + " : " + e.getMessage());
            JSONObject ko = new JSONObject().put("action", "rappelSmsEchec").put("id", id).put("erreur", String.valueOf(e.getMessage()));
            try { Api.agenda(c, ko); } catch (Api.Refus r) { /* rendez-vous supprimé */ } catch (Exception r) { Rapport.garder(c, ko); }
            return false;
        }
    }

    /** Réservation restée sans réponse (PC arrêté à cet instant) : reprise avant tout le reste, pendant 30 minutes. */
    private static void reprendre(Context c) throws Exception {
        String s = Config.prefs(c).getString("reserve", "");
        if (s.isEmpty()) return;
        JSONObject x = new JSONObject(s);
        if (System.currentTimeMillis() - x.optLong("refLe") > 30 * 60000L) { garderReserve(c, null); return; }
        try { envoyer(c, x); } catch (Api.Refus r) { garderReserve(c, null); }
    }

    static synchronized String tourner(Context c, boolean manuel) {
        reste = false;
        if (!Config.pret(c)) return "Pas encore connecté au PC.";
        if (!Config.actif(c) && !manuel) return "Envoi automatique en pause.";
        if (c.checkSelfPermission(android.Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            Config.setEtat(c, "erreur", "Autorisation d'envoyer des SMS non accordée.");
            return "Autorisation d'envoyer des SMS non accordée.";
        }
        // Android attend une réponse pour un SMS au-delà de sa limite : rien d'autre ne part en attendant
        if (Alerte.confirmationAttendue()) { reste = true; return "Un SMS attend votre confirmation sur ce téléphone."; }
        try {
            Rapport.rattraper(c);
            reprendre(c);
            // Nombre de SIM utilisables : le PC libère autant de SMS que toutes les SIM réunies peuvent en envoyer
            java.util.List<Sim.Carte> sims = Sim.bonnes(c);
            StringBuilder noms = new StringBuilder();
            for (Sim.Carte s : sims) noms.append(noms.length() > 0 ? ", " : "").append(s.nom.isEmpty() ? s.libelle() : s.nom);
            JSONObject r = Api.agenda(c, new JSONObject().put("action", "rappelsSms").put("version", Maj.nomLocal(c)).put("sims", Math.max(1, sims.size())).put("simNoms", noms.toString()).put("cartes", Sim.cartes(c)).put("contacts", Envois.pourPc(c)));
            Api.apprendre(c, r.optString("adresses"));
            Config.setEtat(c, "contact", Config.maintenant());
            Config.setEtat(c, "erreur", "");
            essai(c, r.optString("test"));
            Nettoyage.demande(c, r.optJSONObject("nettoyage"));
            if (!r.optBoolean("actif")) { Config.setEtat(c, "resume", "Rappels SMS désactivés sur le PC."); Maj.verifier(c, true); return "Rappels SMS désactivés sur le PC."; }
            JSONArray l = r.optJSONArray("liste");
            if (l == null) l = new JSONArray();
            int envoyes = 0, prets = 0;
            HashSet<String> partis = new HashSet<>();
            for (int i = 0; i < l.length(); i++) {
                JSONObject x = l.getJSONObject(i);
                if (!x.optBoolean("libere") || !x.optString("fait").isEmpty()) continue;
                prets++;
                if (envoyes >= MAX_PAR_TOURNEE || Alerte.confirmationAttendue()) { reste = true; continue; }
                if (!envoyer(c, x)) continue;
                partis.add(x.getString("id"));
                envoyes++;
                try { Thread.sleep(700); } catch (InterruptedException ignore) { }
            }
            enregistrerFile(c, l, partis);
            if (!reste) Sauvegarde.verifier(c, false, null);
            // Mise à jour proposée par le PC (installée seule si possible, jamais en plein envoi)
            if (!reste) Maj.verifier(c, true);
            String prochain = r.optString("prochain");
            String resume = (envoyes > 0 ? envoyes + " SMS envoyé" + (envoyes > 1 ? "s" : "") + ". " : "")
                    + (reste ? "D'autres suivent dans une minute. " : prets == 0 ? "Rien à envoyer. " : "")
                    + (!prochain.isEmpty() ? "Prochain paquet à " + prochain + "." : "");
            Config.setEtat(c, "resume", resume.trim());
            return resume.trim();
        } catch (Exception e) {
            Config.setEtat(c, "erreur", e.getMessage());
            if (manuel) Config.journal(c, "Erreur : " + e.getMessage());
            return "Erreur : " + e.getMessage();
        }
    }
}
