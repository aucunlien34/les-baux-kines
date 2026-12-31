package fr.lesbauxkines.sms;

import java.io.IOException;
import java.io.Reader;
import java.util.HashMap;
import java.util.Map;

/**
 * Lit un fichier XML de « SMS Backup & Restore » au fil de l'eau, sans rien garder du texte des messages : seuls le numéro, la date,
 * la SIM (sub_id), l'état de remise (status) et la nature (SMS ou RCS) des messages ENVOYÉS sont rendus.
 * Lecteur maison : ces fichiers contiennent des émojis codés en deux morceaux (&#55357;&#56898;), refusés par les lecteurs XML d'Android,
 * et des images de plusieurs Mo qu'il faut sauter sans les mettre en mémoire.
 */
final class LecteurSms {
    private LecteurSms() {}

    interface Sortie { void message(String tel, long date, int sim, int statut, boolean rcs); }

    /** Date de la sauvegarde (ms, 0 si absente) ; -1 : fichier incomplet, ou qui n'en est pas un. */
    static long lire(Reader r, Sortie s) throws IOException {
        long le = 0;
        boolean racine = false, fini = false;
        int c;
        while (true) {
            while ((c = r.read()) != -1 && c != '<') { }
            if (c == -1) break;
            StringBuilder nom = new StringBuilder();
            while ((c = r.read()) != -1 && c != '>' && !Character.isWhitespace(c) && !(c == '/' && nom.length() > 0)) {
                if (nom.length() < 20) nom.append((char) c);
                if (nom.length() == 3 && nom.toString().equals("!--")) break;
            }
            String n = nom.toString();
            if (n.equals("!--")) { if (!finCommentaire(r)) break; continue; }
            if (n.equals("/smses")) { fini = true; continue; }
            if (c == '>' || c == -1) continue;
            boolean utile = n.equals("sms") || n.equals("mms") || n.equals("smses");
            Map<String, String> a = attributs(r, c, utile);
            if (a == null) break; // coupé en plein milieu
            if (n.equals("smses")) { racine = true; le = nombre(a.get("backup_date"), 0); }
            else if (n.equals("sms")) { if ("2".equals(a.get("type"))) rendre(s, a, "1".equals(a.get("s_chat"))); }
            else if (n.equals("mms")) {
                String t = a.get("tr_id"), tel = a.get("address");
                boolean rcs = t != null && t.startsWith("proto:") || "1".equals(a.get("restricted")) || tel != null && tel.contains("rcs.google.com");
                if (rcs && "2".equals(a.get("msg_box"))) rendre(s, a, true);
            }
        }
        return racine && fini ? le : -1;
    }

    private static void rendre(Sortie s, Map<String, String> a, boolean rcs) {
        String tel = numero(a.get("address"));
        long d = nombre(a.get("date"), 0);
        if (d > 0 && d < 100000000000L) d *= 1000; // en secondes
        if (tel != null && d > 0) s.message(tel, d, (int) nombre(a.get("sub_id"), -1), (int) nombre(a.get("status"), -1), rcs);
    }

    private static boolean finCommentaire(Reader r) throws IOException {
        int c, traits = 0;
        while ((c = r.read()) != -1) { if (c == '>' && traits >= 2) return true; traits = c == '-' ? traits + 1 : 0; }
        return false;
    }

    /** Jusqu'à la fin de la balise. Un « > » ou un « < » dans une valeur ne la termine pas. */
    private static Map<String, String> attributs(Reader r, int c, boolean garder) throws IOException {
        Map<String, String> m = new HashMap<>();
        StringBuilder nom = new StringBuilder(), val = new StringBuilder();
        while (c != -1) {
            if (c == '>') return m;
            if (c == '"' || c == '\'') {
                String n = nom.toString();
                boolean g = garder && UTILES.contains("," + n + ",");
                val.setLength(0);
                int fin = c;
                while ((c = r.read()) != -1 && c != fin) if (g && val.length() < 120) val.append((char) c);
                if (c == -1) return null;
                if (g) m.put(n, val.toString());
                nom.setLength(0);
            } else if (c != '=' && c != '/' && !Character.isWhitespace(c)) { if (nom.length() < 40) nom.append((char) c); }
            c = r.read();
        }
        return null;
    }
    private static final String UTILES = ",address,date,type,status,sub_id,s_chat,msg_box,tr_id,restricted,backup_date,";

    private static long nombre(String s, long sinon) { try { return Long.parseLong(s.trim()); } catch (Exception e) { return sinon; } }

    /** Même numéro, même écriture : 0612345678. null : service à numéro court, nom d'expéditeur, groupe. */
    static String numero(String t) {
        if (t == null || t.contains("@") || t.contains("~") || t.matches(".*[A-Za-z].*")) return null;
        String n = t.replaceAll("[^0-9+]", "").replaceFirst("^00", "+");
        if (n.startsWith("+330")) n = n.substring(3);
        else if (n.startsWith("+33")) n = "0" + n.substring(3);
        return n.replace("+", "").length() < 8 ? null : n;
    }
}
