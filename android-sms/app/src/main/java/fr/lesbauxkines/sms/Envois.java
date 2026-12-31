package fr.lesbauxkines.sms;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/**
 * Messages envoyés par ce téléphone, toutes applis confondues : numéro, date, SIM, remise. Jamais le texte. Gardés 100 jours, ici seulement.
 * Deux origines : la sauvegarde des SMS (Sauvegarde), qui fait foi, et les SMS de cette appli, en attendant la sauvegarde suivante.
 */
final class Envois extends SQLiteOpenHelper {
    static final int LIMITE = 250, ALERTE = 230;
    static final long GARDE = 100 * 86400000L, ECART = 3 * 60000L;
    static final int REMIS = 0, ECHEC = 64;
    private static Envois un;
    static synchronized Envois de(Context c) { if (un == null) un = new Envois(c.getApplicationContext()); return un; }
    private Envois(Context c) { super(c, "envois.db", null, 1); }

    @Override public void onCreate(SQLiteDatabase d) {
        d.execSQL("CREATE TABLE envois (tel TEXT NOT NULL, date INTEGER NOT NULL, sim INTEGER NOT NULL, statut INTEGER NOT NULL, rcs INTEGER NOT NULL DEFAULT 0, appli INTEGER NOT NULL DEFAULT 0, nom TEXT, essai TEXT, PRIMARY KEY (tel, date, sim, appli))");
        d.execSQL("CREATE INDEX parDate ON envois (date)");
    }
    @Override public void onUpgrade(SQLiteDatabase d, int a, int b) { }

    // ---------- SMS de cette appli ----------
    void parti(String tel, int sim, String nom, String essai) {
        String n = LecteurSms.numero(tel);
        if (n == null) return;
        try {
            ContentValues v = valeurs(n, System.currentTimeMillis(), sim, -1, false);
            v.put("appli", 1); v.put("nom", nom); v.put("essai", essai);
            getWritableDatabase().insertWithOnConflict("envois", null, v, SQLiteDatabase.CONFLICT_IGNORE);
        } catch (Exception ignore) { } // le comptage ne doit jamais gêner un envoi
    }
    void remise(String essai, boolean remis) {
        if (essai == null) return;
        try { ContentValues v = new ContentValues(); v.put("statut", remis ? REMIS : ECHEC); getWritableDatabase().update("envois", v, "essai=?", new String[]{essai}); } catch (Exception ignore) { }
    }

    // ---------- Sauvegarde ----------
    void ajouter(SQLiteDatabase d, String tel, long date, int sim, int statut, boolean rcs) {
        ContentValues v = valeurs(tel, date, sim, statut, rcs);
        if (d.insertWithOnConflict("envois", null, v, SQLiteDatabase.CONFLICT_IGNORE) == -1) {
            // Déjà connu : la remise a pu arriver depuis ; un « remis » ne s'efface pas
            v = new ContentValues(); v.put("statut", statut);
            d.update("envois", v, "tel=? AND date=? AND sim=? AND appli=0 AND statut<>0", new String[]{tel, "" + date, "" + sim});
        }
    }
    private static ContentValues valeurs(String tel, long date, int sim, int statut, boolean rcs) {
        ContentValues v = new ContentValues();
        v.put("tel", tel); v.put("date", date); v.put("sim", sim); v.put("statut", statut); v.put("rcs", rcs ? 1 : 0);
        return v;
    }
    /** SMS de cette appli effacés du téléphone : absents des sauvegardes suivantes, ils restent comptés. */
    void effaces(long avant) {
        ContentValues v = new ContentValues();
        v.put("appli", 2);
        getWritableDatabase().update("envois", v, "appli=1 AND rcs=0 AND date<?", new String[]{"" + avant});
    }
    /** SMS de cette appli couverts par la sauvegarde : réunis au message sauvegardé ; absent des SMS sauvegardés, il est parti en RCS. */
    void rapprocher(SQLiteDatabase d, long couvert) {
        List<Object[]> l = new ArrayList<>();
        try (Cursor k = d.rawQuery("SELECT rowid, tel, date, statut, nom FROM envois WHERE appli=1 AND rcs=0 AND date<?", new String[]{"" + (couvert - ECART)})) {
            while (k.moveToNext()) l.add(new Object[]{k.getLong(0), k.getString(1), k.getLong(2), k.getInt(3), k.getString(4)});
        }
        for (Object[] x : l) {
            long date = (Long) x[2], ligne = -1;
            try (Cursor k = d.rawQuery("SELECT rowid FROM envois WHERE appli=0 AND nom IS NULL AND tel=? AND date BETWEEN ? AND ? ORDER BY abs(date-?) LIMIT 1", new String[]{(String) x[1], "" + (date - ECART), "" + (date + ECART), "" + date})) {
                if (k.moveToNext()) ligne = k.getLong(0);
            }
            ContentValues v = new ContentValues();
            if (ligne < 0 && (Integer) x[3] == REMIS) continue; // accusé reçu : un vrai SMS, effacé depuis
            if (ligne < 0) { v.put("rcs", 1); d.update("envois", v, "rowid=?", new String[]{"" + x[0]}); continue; }
            v.put("nom", x[4] == null ? "" : (String) x[4]);
            if ((Integer) x[3] == REMIS) v.put("statut", REMIS);
            d.update("envois", v, "rowid=?", new String[]{"" + ligne});
            d.delete("envois", "rowid=?", new String[]{"" + x[0]});
        }
        d.delete("envois", "date<?", new String[]{"" + (System.currentTimeMillis() - GARDE)});
    }

    // ---------- Historique ----------
    static final class Ligne { String tel, nom; long date; int sim, statut; boolean rcs; }
    /** Du plus récent au plus ancien, depuis cette date. */
    List<Ligne> depuis(long debut) {
        List<Ligne> l = new ArrayList<>();
        try (Cursor k = getReadableDatabase().rawQuery("SELECT tel, nom, date, sim, statut, rcs FROM envois WHERE date>=? ORDER BY date DESC", new String[]{"" + debut})) {
            while (k.moveToNext()) {
                Ligne x = new Ligne();
                x.tel = k.getString(0); x.nom = k.getString(1); x.date = k.getLong(2); x.sim = k.getInt(3); x.statut = k.getInt(4); x.rcs = k.getInt(5) == 1;
                l.add(x);
            }
        } catch (Exception ignore) { }
        return l;
    }

    // ---------- Contacts différents par SIM et par mois ----------
    static final class Jour { int nouveaux, total, sms, remis, rcs; }
    static final class Mois { int n; String plein = ""; final TreeMap<String, Jour> jours = new TreeMap<>(); final HashSet<String> vus = new HashSet<>(); }

    /** Emplacement de la SIM (1, 2 ; 0 : SIM qui n'est plus dans le téléphone) → « 2027-01 » → compte. Mois en cours et mois précédent. */
    static TreeMap<Integer, TreeMap<String, Mois>> compter(List<Ligne> recentes, Map<Integer, Integer> places) {
        TreeMap<Integer, TreeMap<String, Mois>> r = new TreeMap<>();
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.FRANCE);
        for (int i = recentes.size() - 1; i >= 0; i--) { // du plus ancien au plus récent
            Ligne x = recentes.get(i);
            String jour = f.format(x.date), mois = jour.substring(0, 7);
            int p = places.containsKey(x.sim) ? places.get(x.sim) : 0;
            Mois m = r.computeIfAbsent(p, k -> new TreeMap<>()).computeIfAbsent(mois, k -> new Mois());
            Jour j = m.jours.computeIfAbsent(jour, k -> new Jour());
            if (x.rcs) j.rcs++; // ne passe pas par le réseau SMS : hors du compte
            else {
                j.sms++;
                if (x.statut == REMIS) j.remis++;
                if (m.vus.add(x.tel)) { j.nouveaux++; m.n++; if (m.n == LIMITE) m.plein = jour; }
            }
            j.total = m.n;
        }
        return r;
    }
    static long debutMoisPrecedent() {
        Calendar k = Calendar.getInstance();
        k.set(Calendar.DAY_OF_MONTH, 1); k.set(Calendar.HOUR_OF_DAY, 0); k.set(Calendar.MINUTE, 0); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        k.add(Calendar.MONTH, -1);
        return k.getTimeInMillis();
    }
    static String mois() { return new SimpleDateFormat("yyyy-MM", Locale.FRANCE).format(System.currentTimeMillis()); }
    static TreeMap<Integer, TreeMap<String, Mois>> compter(Context c) {
        Map<Integer, Integer> places = new java.util.HashMap<>();
        for (Sim.Carte s : Sim.toutes(c)) places.put(s.id, s.place + 1);
        return compter(de(c).depuis(debutMoisPrecedent()), places);
    }

    /** Pour le PC : des totaux, aucun numéro. null tant qu'aucune sauvegarde n'est lue. */
    static JSONObject pourPc(Context c) {
        long le = Sauvegarde.couvert(c);
        if (le <= 0) return null;
        try {
            JSONArray sims = new JSONArray();
            for (Map.Entry<Integer, TreeMap<String, Mois>> s : compter(c).entrySet()) {
                JSONObject mois = new JSONObject();
                for (Map.Entry<String, Mois> m : s.getValue().entrySet()) {
                    JSONArray jours = new JSONArray();
                    for (Map.Entry<String, Jour> j : m.getValue().jours.entrySet()) {
                        Jour x = j.getValue();
                        jours.put(new JSONArray().put(Integer.parseInt(j.getKey().substring(8))).put(x.nouveaux).put(x.total).put(x.sms).put(x.remis).put(x.rcs));
                    }
                    mois.put(m.getKey(), new JSONObject().put("n", m.getValue().n).put("plein", m.getValue().plein).put("jours", jours));
                }
                sims.put(new JSONObject().put("p", s.getKey()).put("mois", mois));
            }
            return new JSONObject().put("le", le).put("sims", sims);
        } catch (Exception e) { return null; }
    }
}
