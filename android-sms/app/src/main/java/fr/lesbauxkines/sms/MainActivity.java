package fr.lesbauxkines.sms;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Switch;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;

/** Accueil : état de l'envoi, SIM, file d'attente. Le reste est derrière « Historique » et « Réglages ». */
public class MainActivity extends Ecran {
    private TextView version, grand, detail, manque;
    private LinearLayout sims, file;
    private Switch actif;
    private Button btnSms, btnBatterie, btnMaj, btnAlerte;
    private String dessine = "";
    private TreeMap<Integer, TreeMap<String, Envois.Mois>> contacts = new TreeMap<>();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        construire();
        Connexion.lireLien(this, getIntent(), false, this::rafraichir);
        if (Config.pret(this)) AlarmReceiver.planifier(this, 5000);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 2);
        if (getIntent() != null && getIntent().getBooleanExtra("maj", false)) Maj.depuisEcran(this);
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); Connexion.lireLien(this, i, false, this::rafraichir); if (i.getBooleanExtra("maj", false)) Maj.depuisEcran(this); }

    @Override
    protected void onResume() {
        super.onResume();
        Liaison.demarrer(this);
        // Nettoyage interrompu : l'application SMS habituelle est remise en place
        if (Nettoyage.parDefaut(this)) startActivity(new Intent(this, NettoyageActivity.class));
        ui.removeCallbacks(suivre); ui.postDelayed(suivre, 3000);
        // Retour de l'écran « Installer des applis inconnues » : la mise à jour reprend si l'autorisation est donnée
        if (!Config.etat(this, "majApresAutorisation").isEmpty() && getPackageManager().canRequestPackageInstalls()) {
            Config.setEtat(this, "majApresAutorisation", "");
            Maj.depuisEcran(this);
        }
        rafraichir();
        compter();
        Sauvegarde.verifier(this, true, this::compter);
        if (Config.pret(this)) new Thread(() -> { Maj.verifier(getApplicationContext(), false); ui.post(this::rafraichir); }).start();
    }

    /** Écran ouvert : état relu toutes les 3 secondes, contacts toutes les 30. */
    private int tours = 0;
    private final Runnable suivre = new Runnable() { public void run() { rafraichir(); if (++tours % 10 == 0) compter(); ui.postDelayed(this, 3000); } };
    @Override protected void onPause() { super.onPause(); ui.removeCallbacks(suivre); }

    private void compter() {
        new Thread(() -> { TreeMap<Integer, TreeMap<String, Envois.Mois>> r = Envois.compter(getApplicationContext()); ui.post(() -> { contacts = r; dessine = ""; rafraichir(); }); }).start();
    }

    private void construire() {
        LinearLayout l = page(null);
        version = texte("Version " + Maj.nomLocal(this), 13, a.gris, true);
        l.addView(version);
        l.addView(titre("Rappels SMS", 30));

        // État, en grand
        LinearLayout h = colonne();
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{a.accent, a.accent2});
        g.setCornerRadius(dp(26));
        h.setBackground(g); h.setPadding(dp(22), dp(20), dp(22), dp(20)); h.setElevation(dp(3));
        grand = texte("", 23, Color.WHITE, false);
        grand.setTypeface(Typeface.create(Typeface.SERIF, Typeface.BOLD));
        h.addView(grand);
        detail = texte("", 15, Color.argb(235, 255, 255, 255), false);
        h.addView(detail, marge(6));
        l.addView(h, marge(16));

        manque = texte("", 14, ROUGE, false);
        l.addView(manque, marge());
        btnMaj = bouton("Mettre à jour l'appli", true);
        btnMaj.setOnClickListener(v -> { toast("Téléchargement de la mise à jour depuis le PC…"); Maj.depuisEcran(this); });
        l.addView(btnMaj, marge());
        btnSms = bouton("Autoriser l'envoi de SMS", true);
        btnSms.setOnClickListener(v -> requestPermissions(new String[]{android.Manifest.permission.SEND_SMS}, 1));
        l.addView(btnSms, marge());
        btnBatterie = bouton("Ne jamais mettre cette appli en veille", false);
        btnBatterie.setOnClickListener(v -> {
            try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
        });
        l.addView(btnBatterie, marge());
        btnAlerte = bouton("Autoriser l'alerte sonore et plein écran", false);
        btnAlerte.setOnClickListener(v -> {
            boolean notifs = getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
            try { startActivity(notifs && Build.VERSION.SDK_INT >= 34 ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())) : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())); }
            catch (Exception e) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); }
        });
        l.addView(btnAlerte, marge());

        LinearLayout c = carte(l);
        actif = new Switch(this);
        actif.setText("Envoi automatique"); actif.setTextSize(17); actif.setTextColor(a.texte); actif.setMinHeight(dp(36));
        int[][] etats = {{android.R.attr.state_checked}, {}};
        actif.setThumbTintList(new android.content.res.ColorStateList(etats, new int[]{a.accent, Color.WHITE}));
        actif.setTrackTintList(new android.content.res.ColorStateList(etats, new int[]{a.accent, a.gris}));
        actif.setChecked(Config.actif(this));
        actif.setOnCheckedChangeListener((v, on) -> { if (on == Config.actif(this)) return; Config.setActif(this, on); Liaison.demarrer(this); AlarmReceiver.planifier(this, 5000); rafraichir(); });
        c.addView(actif, new LinearLayout.LayoutParams(-1, -2));
        Button maint = bouton("Vérifier et envoyer maintenant", true);
        maint.setOnClickListener(v -> { toast("Vérification…"); Connexion.verifier(this, true, this::rafraichir); });
        c.addView(maint, marge());

        sims = colonne();
        l.addView(sims);
        l.addView(titre("File d'attente", 20), marge(22));
        file = colonne();
        l.addView(file);

        LinearLayout bas = ligne();
        Button histo = bouton("Historique", false), regl = bouton("Réglages", false);
        histo.setOnClickListener(v -> startActivity(new Intent(this, HistoriqueActivity.class)));
        regl.setOnClickListener(v -> startActivity(new Intent(this, ReglagesActivity.class)));
        LinearLayout.LayoutParams p1 = new LinearLayout.LayoutParams(0, -2, 1), p2 = new LinearLayout.LayoutParams(0, -2, 1);
        p2.leftMargin = dp(12);
        bas.addView(histo, p1); bas.addView(regl, p2);
        l.addView(bas, marge(20));
    }

    private void rafraichir() {
        boolean sms = checkSelfPermission(android.Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
        PowerManager pm = getSystemService(PowerManager.class);
        boolean veille = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
        android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
        boolean alerte = nm.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
        voir(btnSms, !sms); voir(btnBatterie, !veille); voir(btnAlerte, !alerte);

        String e = Config.etat(this, "erreur"), r = Config.etat(this, "resume"), pl = Config.etat(this, "planifie"), contact = Config.etat(this, "contact");
        boolean pret = Config.pret(this), on = Config.actif(this);
        grand.setText(!pret ? "Pas encore relié au PC" : !sms ? "Envoi de SMS non autorisé" : Alerte.actionRequise() ? "Un SMS attend votre confirmation" : !on ? "Envoi en pause" : !e.isEmpty() ? "Le PC ne répond pas" : "Tout est prêt");
        StringBuilder d = new StringBuilder();
        if (!pret) d.append("Ouvrez « Réglages », puis scannez le QR code affiché par le PC.");
        else {
            if (on) d.append(Liaison.connecte ? "Relié au PC : les SMS partent aussitôt." : "Liaison directe coupée : vérification toutes les 5 minutes.");
            if (e.isEmpty() && !r.isEmpty()) d.append(d.length() > 0 ? "\n" : "").append(r);
            d.append(d.length() > 0 ? "\n" : "").append("Dernier contact : ").append(contact.isEmpty() ? "—" : contact);
            if (!pl.isEmpty() && on) d.append(" · prochain : ").append(new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date(Long.parseLong(pl))));
        }
        detail.setText(d.toString());
        String m = pret && !e.isEmpty() ? e : "";
        manque.setText(m); voir(manque, !m.isEmpty());
        actif.setChecked(on);
        dessinerSims();
        dessinerFile();
        String nv = Maj.nomDisponible(this);
        voir(btnMaj, !nv.isEmpty());
        btnMaj.setText("Mettre à jour vers la version " + nv);
    }
    private static void voir(View v, boolean oui) { v.setVisibility(oui ? View.VISIBLE : View.GONE); }

    /** Une carte par SIM : contacts différents du mois, et SMS des 30 dernières minutes (limite d'Android). */
    private void dessinerSims() {
        List<Sim.Carte> l = Sim.toutes(this), bonnes = Sim.bonnes(this);
        boolean lu = Sauvegarde.couvert(this) > 0;
        StringBuilder cle = new StringBuilder(lu + "|" + Sauvegarde.enCours);
        for (Sim.Carte s : l) cle.append('|').append(s.id).append(':').append(Compteur.pris(this, s.id)).append(bonnes.size());
        if (cle.toString().equals(dessine)) return;
        dessine = cle.toString();
        sims.removeAllViews();
        String mois = new SimpleDateFormat("MMMM", Locale.FRANCE).format(new Date());
        for (Sim.Carte s : l) {
            boolean ok = false;
            for (Sim.Carte x : bonnes) if (x.id == s.id) ok = true;
            TreeMap<String, Envois.Mois> t = contacts.get(s.place + 1);
            Envois.Mois m = t == null ? null : t.get(Envois.mois());
            int n = m == null ? 0 : m.n;
            LinearLayout c = carte(sims);
            LinearLayout haut = ligne();
            haut.addView(texte(s.libelle(), 16, a.texte, true), new LinearLayout.LayoutParams(0, -2, 1));
            TextView nb = titre(String.valueOf(n), 24);
            nb.setTextColor(n >= Envois.ALERTE ? ROUGE : a.accent);
            haut.addView(nb);
            haut.addView(texte(" / " + Envois.LIMITE, 15, a.gris, false));
            c.addView(haut);
            ProgressBar b = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            b.setMax(Envois.LIMITE); b.setProgress(Math.min(n, Envois.LIMITE));
            b.setProgressTintList(android.content.res.ColorStateList.valueOf(n >= Envois.ALERTE ? ROUGE : a.accent));
            b.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(a.trait));
            b.setScaleY(2f);
            c.addView(b, marge(4));
            c.addView(texte("Contacts différents en " + mois + (lu ? "" : ", SMS de cette appli seulement") + "\n" + Compteur.pris(this, s.id) + " / " + Compteur.LIMITE + " SMS en 30 minutes" + (ok ? "" : "\n⚠ N'envoie pas : laissée de côté"), 13, a.gris, false), marge(4));
            c.setBackground(touche(c.getBackground(), a.accent));
            c.setOnClickListener(v -> startActivity(new Intent(this, HistoriqueActivity.class).putExtra("onglet", 1)));
        }
    }

    @Override
    public void onRequestPermissionsResult(int rc, String[] p, int[] g) { rafraichir(); }

    /** Paquets de SMS : heure, avancement ; toucher un paquet affiche ses patients. */
    private void dessinerFile() {
        JSONArray q0;
        try { q0 = new JSONArray(Config.etat(this, "file").isEmpty() ? "[]" : Config.etat(this, "file")); } catch (Exception e) { q0 = new JSONArray(); }
        String cle = q0.toString();
        if (cle.equals(file.getTag())) return;
        file.setTag(cle);
        file.removeAllViews();
        if (q0.length() == 0) { file.addView(texte("Aucun SMS en attente.", 15, a.gris, false), marge(6)); return; }
        for (int i = 0; i < q0.length(); i++) {
            JSONObject q = q0.optJSONObject(i);
            if (q == null) continue;
            int p = q.optInt("paquet"), total = q.optInt("total"), env = q.optInt("envoyes");
            boolean fini = env >= total, libere = q.optBoolean("libere");
            final String t = p == 0 ? "Envois demandés" : "Paquet de " + q.optString("heure");
            LinearLayout c = carte(file), h = ligne();
            LinearLayout x = colonne();
            x.addView(texte(t, 16, a.texte, true));
            x.addView(texte(env + " / " + total + " envoyé" + (env > 1 ? "s" : ""), 14, a.gris, false));
            h.addView(x, new LinearLayout.LayoutParams(0, -2, 1));
            h.addView(fini ? puce("✓ terminé", a.secondDoux, a.second) : libere ? puce("en cours", a.accent, Color.WHITE) : puce("en attente", a.doux, a.accent2));
            c.addView(h);
            JSONArray pats = q.optJSONArray("patients");
            final String liste = pats == null ? "" : joindre(pats);
            c.setBackground(touche(c.getBackground(), a.accent));
            c.setOnClickListener(v -> new android.app.AlertDialog.Builder(this).setTitle(t).setMessage(liste.isEmpty() ? "—" : liste).setPositiveButton("Fermer", null).show());
        }
    }
    private static String joindre(JSONArray a) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < a.length(); i++) b.append(a.optString(i)).append('\n');
        return b.toString().trim();
    }
}
