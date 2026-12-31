package fr.lesbauxkines.sms;

import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

/** Messages envoyés (jour par jour), contacts de chaque SIM (jour par jour), journal technique. */
public class HistoriqueActivity extends Ecran {
    /** Numéro → patient, donné par le PC. En mémoire seulement : aucun annuaire de patients sur ce téléphone. */
    private static final Map<String, String> NOMS = new ConcurrentHashMap<>();
    private static final String[] ONGLETS = {"Messages", "Contacts", "Journal"};
    private int onglet = 0, jours = 7;
    private final HashSet<String> ouverts = new HashSet<>();
    private LinearLayout tete, corps;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        onglet = b != null ? b.getInt("onglet") : getIntent().getIntExtra("onglet", 0);
        LinearLayout l = page("Historique");
        tete = ligne();
        tete.setBackground(forme(a.doux, 24, 0)); tete.setPadding(dp(4), dp(4), dp(4), dp(4));
        l.addView(tete, marge(18));
        corps = colonne();
        l.addView(corps);
        ouverts.add(jour(System.currentTimeMillis()));
        dessiner();
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putInt("onglet", onglet); }
    @Override protected void onResume() { super.onResume(); Sauvegarde.verifier(this, true, () -> ui.post(this::dessiner)); }

    private static String jour(long t) { return new SimpleDateFormat("yyyy-MM-dd", Locale.FRANCE).format(new Date(t)); }

    private void dessiner() {
        if (isDestroyed()) return;
        tete.removeAllViews();
        for (int i = 0; i < ONGLETS.length; i++) {
            final int k = i;
            TextView v = texte(ONGLETS[i], 15, i == onglet ? Color.WHITE : a.accent2, true);
            v.setGravity(Gravity.CENTER); v.setPadding(0, dp(10), 0, dp(10));
            v.setBackground(touche(forme(i == onglet ? a.accent : Color.TRANSPARENT, 20, 0), a.accent));
            v.setSelected(i == onglet);
            v.setOnClickListener(x -> { onglet = k; dessiner(); });
            tete.addView(v, new LinearLayout.LayoutParams(0, -2, 1));
        }
        if (onglet == 0) messages(); else if (onglet == 1) contacts(); else journal();
    }

    // ---------- Messages ----------
    private void messages() {
        final int n = jours;
        new Thread(() -> {
            List<Envois.Ligne> l = Envois.de(this).depuis(System.currentTimeMillis() - n * 86400000L);
            ui.post(() -> { if (onglet == 0 && !isDestroyed()) { montrer(l); noms(l); } });
        }).start();
    }
    private void montrer(List<Envois.Ligne> l) {
        corps.removeAllViews();
        if (l.isEmpty()) corps.addView(texte("Aucun message envoyé ces " + jours + " derniers jours.", 15, a.gris, false), marge(18));
        java.util.LinkedHashMap<String, java.util.ArrayList<Envois.Ligne>> parJour = new java.util.LinkedHashMap<>();
        for (Envois.Ligne x : l) parJour.computeIfAbsent(jour(x.date), k -> new java.util.ArrayList<>()).add(x);
        SimpleDateFormat titreJour = new SimpleDateFormat("EEEE d MMMM", Locale.FRANCE), heure = new SimpleDateFormat("HH:mm", Locale.FRANCE);
        TreeMap<Integer, Integer> places = new TreeMap<>();
        for (Sim.Carte s : Sim.toutes(this)) places.put(s.id, s.place + 1);
        for (Map.Entry<String, java.util.ArrayList<Envois.Ligne>> j : parJour.entrySet()) {
            final LinearLayout c = carte(corps);
            String t = titreJour.format(new Date(j.getValue().get(0).date));
            LinearLayout h = ligne();
            h.setMinimumHeight(dp(32));
            h.addView(texte(t.substring(0, 1).toUpperCase(Locale.FRANCE) + t.substring(1), 16, a.texte, true), new LinearLayout.LayoutParams(0, -2, 1));
            h.addView(puce(j.getValue().size() + " message" + (j.getValue().size() > 1 ? "s" : ""), a.doux, a.accent2));
            c.addView(h);
            final LinearLayout dedans = colonne();
            final String cle = j.getKey();
            // Lignes créées à l'ouverture du jour : une semaine chargée ne ralentit pas l'écran
            final Runnable remplir = () -> { if (dedans.getChildCount() == 0) for (Envois.Ligne x : j.getValue()) dedans.addView(ligneMessage(x, heure, places), marge(10)); };
            dedans.setVisibility(ouverts.contains(cle) ? View.VISIBLE : View.GONE);
            if (ouverts.contains(cle)) remplir.run();
            c.addView(dedans);
            h.setOnClickListener(v -> { boolean o = !ouverts.remove(cle); if (o) { ouverts.add(cle); remplir.run(); } dedans.setVisibility(o ? View.VISIBLE : View.GONE); });
        }
        if (jours < 90) { Button p = bouton("Voir plus ancien", false); p.setOnClickListener(v -> { jours = jours < 30 ? 30 : 100; messages(); }); corps.addView(p, marge(16)); }
    }
    private View ligneMessage(Envois.Ligne x, SimpleDateFormat heure, TreeMap<Integer, Integer> places) {
        LinearLayout r = ligne();
        TextView h = texte(heure.format(new Date(x.date)), 14, a.gris, false);
        r.addView(h, new LinearLayout.LayoutParams(dp(50), -2));
        LinearLayout m = colonne();
        String nom = nom(x), tel = x.tel.length() == 10 ? x.tel.replaceAll("(..)(?=.)", "$1 ") : x.tel;
        m.addView(texte(nom.isEmpty() ? tel : nom, 15, a.texte, !nom.isEmpty()));
        if (!nom.isEmpty()) m.addView(texte(tel, 13, a.gris, false));
        r.addView(m, new LinearLayout.LayoutParams(0, -2, 1));
        TextView e = x.rcs ? puce("RCS", a.trait, a.texte) : x.statut == Envois.REMIS ? puce("✓ remis", a.secondDoux, a.second) : x.statut == Envois.ECHEC ? puce("non remis", ROUGE, Color.WHITE) : puce("sans accusé", a.trait, a.gris);
        r.addView(e);
        if (places.containsKey(x.sim)) { TextView s = puce(String.valueOf(places.get(x.sim)), a.carte, a.texte); s.setBackground(forme(a.carte, 6, a.gris)); s.setContentDescription("SIM " + places.get(x.sim)); LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2); lp.leftMargin = dp(8); r.addView(s, lp); }
        return r;
    }
    private static String nom(Envois.Ligne x) { String n = NOMS.get(x.tel); return n != null && !n.isEmpty() ? n : x.nom == null ? "" : x.nom; }

    /** Numéros pas encore rapprochés : demandés au PC, puis l'écran se redessine. */
    private void noms(List<Envois.Ligne> l) {
        if (!Config.pret(this)) return;
        final HashSet<String> inconnus = new HashSet<>();
        for (Envois.Ligne x : l) if (!NOMS.containsKey(x.tel)) inconnus.add(x.tel);
        if (inconnus.isEmpty()) return;
        new Thread(() -> {
            try {
                JSONObject r = Api.agenda(getApplicationContext(), new JSONObject().put("action", "nomsNumeros").put("tels", new JSONArray(inconnus))).optJSONObject("noms");
                if (r == null) return; // PC plus ancien : numéros seulement
                for (String t : inconnus) NOMS.put(t, r.optString(t)); // vide : inconnu du logiciel, pas redemandé
                ui.post(() -> { if (onglet == 0 && !isDestroyed()) montrer(l); });
            } catch (Exception ignore) { }
        }).start();
    }

    // ---------- Contacts ----------
    private void contacts() {
        new Thread(() -> {
            TreeMap<Integer, TreeMap<String, Envois.Mois>> r = Envois.compter(getApplicationContext());
            ui.post(() -> { if (onglet == 1 && !isDestroyed()) montrerContacts(r); });
        }).start();
    }
    private void montrerContacts(TreeMap<Integer, TreeMap<String, Envois.Mois>> r) {
        corps.removeAllViews();
        if (Sauvegarde.couvert(this) == 0) corps.addView(texte("Seuls les SMS de cette appli sont comptés. Pour compter ceux des autres applis : Réglages › Comptage des contacts.", 14, a.gris, false), marge(16));
        if (r.isEmpty()) corps.addView(texte("Aucun SMS envoyé ce mois-ci.", 15, a.gris, false), marge(16));
        SimpleDateFormat lire = new SimpleDateFormat("yyyy-MM-dd", Locale.FRANCE), moisLong = new SimpleDateFormat("MMMM yyyy", Locale.FRANCE), court = new SimpleDateFormat("EEE d", Locale.FRANCE), date = new SimpleDateFormat("EEEE d MMMM", Locale.FRANCE);
        TreeMap<String, Integer> mois = new TreeMap<>(java.util.Comparator.reverseOrder());
        for (TreeMap<String, Envois.Mois> s : r.values()) for (String m : s.keySet()) mois.put(m, 1);
        for (String m : mois.keySet()) {
            try { String t = moisLong.format(lire.parse(m + "-01")); corps.addView(titre(t.substring(0, 1).toUpperCase(Locale.FRANCE) + t.substring(1), 20), marge(22)); } catch (Exception ignore) { }
            for (Map.Entry<Integer, TreeMap<String, Envois.Mois>> s : r.entrySet()) {
                Envois.Mois x = s.getValue().get(m);
                if (x == null) continue;
                final LinearLayout c = carte(corps);
                LinearLayout h = ligne();
                h.addView(texte(s.getKey() == 0 ? "Autre SIM" : "SIM " + s.getKey(), 16, a.texte, true), new LinearLayout.LayoutParams(0, -2, 1));
                TextView nb = titre(String.valueOf(x.n), 22); nb.setTextColor(x.n >= Envois.ALERTE ? ROUGE : a.accent);
                h.addView(nb); h.addView(texte(" / " + Envois.LIMITE, 14, a.gris, false));
                c.addView(h);
                if (!x.plein.isEmpty()) try { c.addView(texte("250e contact : " + date.format(lire.parse(x.plein)), 14, ROUGE, true), marge(4)); } catch (Exception ignore) { }
                c.addView(rang("", "Nouveaux", "Total", "SMS", "Remis", true), marge(10));
                for (Map.Entry<String, Envois.Jour> j : x.jours.descendingMap().entrySet()) {
                    Envois.Jour y = j.getValue(); String d = j.getKey();
                    try { d = court.format(lire.parse(d)); } catch (Exception ignore) { }
                    c.addView(rang(d, "" + y.nouveaux, "" + y.total, "" + y.sms, "" + y.remis, false), marge(5));
                }
            }
        }
    }
    private LinearLayout rang(String j, String n, String t, String s, String r, boolean tete) {
        LinearLayout l = ligne();
        String[] v = {j, n, t, s, r};
        for (int i = 0; i < v.length; i++) {
            TextView x = texte(v[i], tete ? 12 : 14, tete ? a.gris : a.texte, i == 1 && !tete);
            x.setGravity(i == 0 ? Gravity.START : Gravity.END); x.setSingleLine(true);
            l.addView(x, new LinearLayout.LayoutParams(0, -2, i == 0 ? 1.25f : 1));
        }
        return l;
    }

    // ---------- Journal technique ----------
    private void journal() {
        corps.removeAllViews();
        TextView j = texte(Config.journalTexte(this), 12, a.gris, false);
        j.setTypeface(Typeface.MONOSPACE); j.setTextIsSelectable(true);
        carte(corps).addView(j);
    }
}
