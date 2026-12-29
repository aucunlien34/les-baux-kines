package fr.lesbauxkines.sms;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Écran unique : état, connexion au PC, autorisations, envoi manuel, journal. */
public class MainActivity extends Activity {
    static final int ACCENT = Color.rgb(47, 111, 115), FOND = Color.rgb(246, 243, 238), TEXTE = Color.rgb(42, 40, 37), GRIS = Color.rgb(107, 101, 92), ROUGE = Color.rgb(166, 61, 50);
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView etat, journal, autorisations, fileInfo;
    private LinearLayout file;
    private EditText champPc, champCode;
    private CheckBox actif;
    private Button btnSms, btnBatterie, btnMaj, btnAlerte;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        construire();
        lireLien(getIntent(), false);
        if (Config.pret(this)) AlarmReceiver.planifier(this, 5000);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 2);
        if (getIntent() != null && getIntent().getBooleanExtra("maj", false)) Maj.depuisEcran(this);
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); lireLien(i, false); if (i.getBooleanExtra("maj", false)) Maj.depuisEcran(this); }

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
        if (Config.pret(this)) new Thread(() -> { Maj.verifier(getApplicationContext(), false); ui.post(this::rafraichir); }).start();
    }

    /** Écran ouvert : état relu toutes les 3 secondes. */
    private final Runnable suivre = new Runnable() { public void run() { rafraichir(); ui.postDelayed(this, 3000); } };
    @Override protected void onPause() { super.onPause(); ui.removeCallbacks(suivre); }

    /**
     * lbksms://config?pc=hote1:port,hote2:port&k=jeton : connexion en un appui depuis l'appli web du PC.
     * N'importe quelle page web peut ouvrir ce lien : adresses du cabinet seulement, et une appli déjà reliée demande avant de changer de PC.
     * scanne : QR code lu dans l'appli, geste volontaire.
     */
    private void lireLien(Intent i, boolean scanne) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"lbksms".equals(u.getScheme())) return;
        i.setData(null); // écran recréé (rotation…) : le lien ne sert qu'une fois
        final String recu = u.getQueryParameter("pc"), pc = Config.adressesLocales(recu), k = u.getQueryParameter("k"), code = u.getQueryParameter("code");
        boolean parCode = code != null && code.matches("\\d{5}");
        if (recu == null || recu.isEmpty() || !parCode && (k == null || k.isEmpty())) { toast("Lien de connexion incomplet."); return; }
        if (pc.isEmpty()) { Config.journal(this, "Lien refusé : adresse extérieure au cabinet (" + (recu.length() > 80 ? recu.substring(0, 80) : recu) + ")"); toast("Lien refusé : ce n'est pas un PC du cabinet."); return; }
        final Runnable relier = () -> { if (parCode) associerAvec(pc, code); else connecter(pc, k); };
        if (scanne || !Config.pret(this)) { relier.run(); return; }
        new android.app.AlertDialog.Builder(this).setTitle("Changer de PC ?")
                .setMessage("Un lien demande de relier cette appli à :\n" + pc.replace(",", "\n") + "\n\nCe PC décidera des SMS envoyés par ce téléphone. Acceptez seulement si vous venez de le demander.")
                .setPositiveButton("Relier", (d, w) -> relier.run())
                .setNegativeButton("Refuser", (d, w) -> Config.journal(this, "Lien refusé (" + pc + ")"))
                .setCancelable(false).show();
    }

    private void connecter(String pc, String k) {
        Config.setAdresses(this, pc);
        Config.setToken(this, k);
        Config.setActif(this, true);
        Config.journal(this, "Connecté au PC (" + pc + ")");
        champPc.setText(pc);
        toast("Appli connectée au PC du cabinet.");
        Liaison.demarrer(this);
        verifier(false);
        AlarmReceiver.planifier(this, 5000);
    }

    private void construire() {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(FOND);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        int p = dp(18);
        l.setPadding(p, dp(28), p, dp(64)); // au-dessus de la barre d'Android
        sv.addView(l);
        // Android 15 et plus : l'écran passe sous la barre d'état, la version doit rester visible
        l.setOnApplyWindowInsetsListener((v, in) -> { v.setPadding(p, in.getSystemWindowInsetTop() + dp(14), p, in.getSystemWindowInsetBottom() + dp(64)); return in; });

        l.addView(texte("Version " + Maj.nomLocal(this), 14, GRIS, true));
        TextView titre = texte("Rappels SMS", 24, TEXTE, true);
        l.addView(titre);
        l.addView(texte("Les Baux Kinés — envoi automatique des rappels de rendez-vous depuis ce téléphone.", 14, GRIS, false));

        etat = carte(l);
        btnMaj = bouton("Mettre à jour l'appli", true);
        btnMaj.setOnClickListener(v -> { toast("Téléchargement de la mise à jour depuis le PC…"); Maj.depuisEcran(this); });
        l.addView(btnMaj, marge());
        autorisations = texte("", 14, TEXTE, false);
        l.addView(autorisations, marge());
        btnSms = bouton("Autoriser l'envoi de SMS", false);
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

        actif = new CheckBox(this);
        actif.setText("Envoi automatique activé");
        actif.setTextSize(16);
        actif.setTextColor(TEXTE);
        actif.setChecked(Config.actif(this));
        actif.setOnCheckedChangeListener((v, on) -> { Config.setActif(this, on); Liaison.demarrer(this); AlarmReceiver.planifier(this, 5000); rafraichir(); });
        l.addView(actif, marge());

        Button maint = bouton("Vérifier et envoyer maintenant", true);
        maint.setOnClickListener(v -> verifier(true));
        l.addView(maint, marge());

        l.addView(texte("File d'attente", 18, TEXTE, true), marge());
        fileInfo = texte("", 13, GRIS, false);
        l.addView(fileInfo);
        file = new LinearLayout(this);
        file.setOrientation(LinearLayout.VERTICAL);
        l.addView(file, marge());

        l.addView(texte("Connexion au PC", 18, TEXTE, true), marge());
        l.addView(texte("Sur le PC : Agenda → Rappels → « Installer ou connecter l'appli SMS », puis scannez le QR code affiché.", 13, GRIS, false));
        Button scan = bouton("Scanner le QR code du PC", true);
        scan.setOnClickListener(v -> scanner());
        l.addView(scan, marge());
        l.addView(texte("Autres façons : dans l'appli « Les Baux Kinés » de ce téléphone (navigateur), écran Rappels SMS → « Connecter l'appli SMS » ; ou bien sur le PC, Paramètres → Application mobile → Associer un téléphone, puis saisissez ici l'adresse et le code.", 13, GRIS, false), marge());
        champPc = champ("Adresse du PC, ex. 192.168.1.20:47812", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        champPc.setText(Config.adresses(this));
        l.addView(champPc, marge());
        champCode = champ("Code à 5 chiffres", InputType.TYPE_CLASS_NUMBER);
        l.addView(champCode, marge());
        Button assoc = bouton("Associer avec le code", false);
        assoc.setOnClickListener(v -> associer());
        l.addView(assoc, marge());

        l.addView(texte("Nettoyer les SMS de ce téléphone", 18, TEXTE, true), marge());
        l.addView(texte("Efface les SMS envoyés par cette appli, jamais vos autres messages.", 13, GRIS, false));
        Button net = bouton("Effacer les SMS envoyés…", false);
        net.setOnClickListener(v -> choisirNettoyage());
        l.addView(net, marge());
        l.addView(texte("Journal", 18, TEXTE, true), marge());
        journal = texte("", 12, GRIS, false);
        journal.setTypeface(Typeface.MONOSPACE);
        l.addView(journal, marge());
        l.addView(texte("Android compte chaque partie d'un message long comme un SMS et demande une confirmation, message par message, au-delà de sa limite. Le PC attend donc de lui-même (30 SMS par 30 minutes et par SIM ; avec deux SIM, chaque patient garde la sienne). Ce téléphone sonne si une confirmation est nécessaire.", 12, GRIS, false), marge());
        Button essai = bouton("Tester l'alerte sonore", false);
        essai.setOnClickListener(v -> Alerte.montrer(this, true));
        l.addView(essai, marge());
        setContentView(sv);
    }

    private void choisirNettoyage() {
        final int[] jours = {-1, 0, 7, 15, 30, 90};
        new android.app.AlertDialog.Builder(this).setTitle("Effacer les SMS envoyés par cette appli")
                .setItems(new String[]{"Tous", "Avant aujourd'hui", "Plus de 7 jours", "Plus de 15 jours", "Plus de 30 jours", "Plus de 3 mois"}, (d, i) -> {
                    java.util.Calendar k = java.util.Calendar.getInstance();
                    k.set(java.util.Calendar.HOUR_OF_DAY, 0); k.set(java.util.Calendar.MINUTE, 0); k.set(java.util.Calendar.SECOND, 0); k.set(java.util.Calendar.MILLISECOND, 0);
                    k.add(java.util.Calendar.DAY_OF_YEAR, -jours[i]);
                    startActivity(new Intent(this, NettoyageActivity.class).putExtra("avant", k.getTimeInMillis()));
                }).setNegativeButton("Annuler", null).show();
    }

    private void rafraichir() {
        boolean sms = checkSelfPermission(android.Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
        PowerManager pm = getSystemService(PowerManager.class);
        boolean veille = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
        btnSms.setVisibility(sms ? View.GONE : View.VISIBLE);
        btnBatterie.setVisibility(veille ? View.GONE : View.VISIBLE);
        android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
        boolean alerte = nm.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
        btnAlerte.setVisibility(alerte ? View.GONE : View.VISIBLE);
        autorisations.setText((sms ? "✓ Envoi de SMS autorisé" : "✗ Envoi de SMS non autorisé") + "\n" + (veille ? "✓ Jamais mise en veille" : "⚠ Peut être mise en veille par Android") + (alerte ? "\n✓ Alerte sonore si une action est requise" : "\n⚠ Alerte sonore ou plein écran non autorisée"));
        StringBuilder b = new StringBuilder();
        if (!Config.pret(this)) b.append("Pas encore connecté au PC.");
        else {
            b.append(Config.actif(this) ? "Envoi automatique : activé" : "Envoi automatique : en pause");
            String c = Config.etat(this, "contact"), e = Config.etat(this, "erreur"), r = Config.etat(this, "resume"), pl = Config.etat(this, "planifie");
            b.append("\nPC : ").append(Config.etat(this, "hote").isEmpty() ? Config.adresses(this).split(",")[0] : Config.etat(this, "hote"));
            if (Config.actif(this)) b.append(Liaison.connecte ? "\n✓ Liaison directe : les SMS partent aussitôt" : "\n⚠ Liaison directe coupée : vérification toutes les 5 minutes");
            b.append("\nDernier contact : ").append(c.isEmpty() ? "—" : c);
            java.util.List<Sim.Carte> sims = Sim.toutes(this), bonnes = Sim.bonnes(this);
            b.append("\nSMS des 30 dernières minutes : ").append(Compteur.total(this)).append(" / ").append(Compteur.LIMITE * Math.max(1, bonnes.size()));
            if (sims.size() > 1) for (Sim.Carte s : sims) {
                boolean ok = false;
                for (Sim.Carte x : bonnes) if (x.id == s.id) ok = true;
                b.append("\n   ").append(s.libelle()).append(" : ").append(Compteur.pris(this, s.id)).append(" / ").append(Compteur.LIMITE).append(ok ? "" : " (n'envoie pas, laissée de côté)");
            }
            if (Alerte.actionRequise()) b.append("\n⚠ Un SMS attend votre confirmation");
            if (!r.isEmpty()) b.append("\n").append(r);
            if (!pl.isEmpty() && Config.actif(this)) b.append("\nProchaine vérification : ").append(new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date(Long.parseLong(pl))));
            if (!e.isEmpty()) b.append("\n⚠ ").append(e);
        }
        etat.setText(b.toString());
        etat.setTextColor(Config.etat(this, "erreur").isEmpty() ? TEXTE : ROUGE);
        journal.setText(Config.journalTexte(this));
        dessinerFile();
        actif.setChecked(Config.actif(this));
        String nv = Maj.nomDisponible(this);
        btnMaj.setVisibility(nv.isEmpty() ? View.GONE : View.VISIBLE);
        btnMaj.setText("Mettre à jour l'appli (version " + nv + ", installée : " + Maj.nomLocal(this) + ")");
    }

    private void verifier(boolean manuel) {
        toast("Vérification…");
        new Thread(() -> {
            String r = Envoi.tourner(getApplicationContext(), manuel);
            ui.post(() -> { toast(r); rafraichir(); });
        }).start();
    }

    private void associer() {
        final String pc = champPc.getText().toString().trim().replace("http://", "").replaceAll("/+$", "");
        final String code = champCode.getText().toString().trim();
        if (pc.isEmpty() || code.length() != 5) { toast("Indiquez l'adresse du PC et le code à 5 chiffres."); return; }
        final String bons = Config.adressesLocales(pc);
        if (bons.isEmpty()) { toast("Cette adresse n'est pas celle d'un PC du cabinet."); return; }
        associerAvec(bons, code);
    }

    /** Association avec le code (saisi ou lu dans le QR code) : essaie chaque adresse du PC jusqu'à ce que l'une réponde. */
    private void associerAvec(String adresses, String code) {
        toast("Connexion au PC…");
        new Thread(() -> {
            String erreur = "PC injoignable";
            for (String a : adresses.split(",")) {
                String hote = a.trim().replace("http://", "").replaceAll("/+$", "");
                if (hote.isEmpty()) continue;
                if (!hote.contains(":")) hote += ":47812";
                try {
                    JSONObject r = Api.postA(hote, "/api/pair", new JSONObject().put("code", code).put("name", "Téléphone du cabinet (SMS) " + Build.MODEL), null);
                    final String h = hote;
                    Config.setAdresses(this, adresses.contains(",") ? h + "," + adresses.replace(h, "").replaceAll(",,+", ",").replaceAll("^,|,$", "") : h);
                    Config.setToken(this, r.getString("token"));
                    Config.setActif(this, true);
                    Config.journal(this, "Associé au PC " + r.optString("pc") + " (" + h + ")");
                    ui.post(() -> { toast("Appli connectée au PC du cabinet."); champPc.setText(Config.adresses(this)); champCode.setText(""); Liaison.demarrer(this); verifier(false); AlarmReceiver.planifier(this, 5000); });
                    return;
                } catch (Api.Refus e) {
                    erreur = e.getMessage(); break; // code refusé (expiré, déjà utilisé) : inutile d'essayer les autres adresses
                } catch (Exception e) {
                    erreur = "PC injoignable (" + hote + ")";
                }
            }
            final String msg = erreur;
            Config.journal(this, "Échec de l'association : " + msg);
            ui.post(() -> { toast("Échec : " + msg); rafraichir(); });
        }).start();
    }

    /** Lecture du QR code affiché par le PC (lecteur des services Google, sans autorisation appareil photo). */
    private void scanner() {
        try {
            GmsBarcodeScannerOptions o = new GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build();
            GmsBarcodeScanner s = GmsBarcodeScanning.getClient(this, o);
            s.startScan()
                .addOnSuccessListener(b -> {
                    String v = b.getRawValue();
                    if (v != null && v.startsWith("lbksms:")) lireLien(new Intent(Intent.ACTION_VIEW, Uri.parse(v)), true);
                    else toast("Ce QR code n'est pas celui de l'appli SMS (Agenda → Rappels sur le PC).");
                })
                .addOnFailureListener(e -> toast("Lecture impossible : " + e.getMessage() + ". Visez le QR code avec l'appareil photo du téléphone."));
        } catch (Throwable t) {
            toast("Lecteur de QR code indisponible : visez le QR code avec l'appareil photo du téléphone.");
        }
    }

    @Override
    public void onRequestPermissionsResult(int rc, String[] p, int[] g) { rafraichir(); }

    /** Paquets de SMS : heure, avancement ; toucher un paquet affiche ses patients. */
    private void dessinerFile() {
        file.removeAllViews();
        JSONArray a;
        try { a = new JSONArray(Config.etat(this, "file").isEmpty() ? "[]" : Config.etat(this, "file")); } catch (Exception e) { a = new JSONArray(); }
        String le = Config.etat(this, "fileLe");
        fileInfo.setText(a.length() == 0 ? "Aucun SMS en attente" + (le.isEmpty() ? "." : " (au " + le + ").") : "Mise à jour : " + le + ". Touchez un paquet pour voir ses patients.");
        for (int i = 0; i < a.length(); i++) {
            JSONObject q = a.optJSONObject(i);
            if (q == null) continue;
            int p = q.optInt("paquet"), total = q.optInt("total"), env = q.optInt("envoyes");
            boolean fini = env >= total, libere = q.optBoolean("libere");
            String titre = (p == 0 ? "Envois demandés" : "Paquet " + p + " · " + q.optString("heure"))
                    + "\n" + env + " / " + total + " envoyé" + (env > 1 ? "s" : "")
                    + " · " + (fini ? "terminé ✓" : libere ? "en cours" : "en attente");
            TextView v = carte(file);
            v.setText(titre);
            v.setTextColor(fini ? GRIS : TEXTE);
            if (!fini && libere) ((GradientDrawable) v.getBackground()).setStroke(dp(2), ACCENT);
            JSONArray pats = q.optJSONArray("patients");
            final String liste = pats == null ? "" : joindre(pats);
            final String t = p == 0 ? "Envois demandés" : "Paquet " + p + " (" + q.optString("heure") + ")";
            v.setOnClickListener(x -> new android.app.AlertDialog.Builder(this).setTitle(t).setMessage(liste.isEmpty() ? "—" : liste).setPositiveButton("Fermer", null).show());
        }
    }
    private static String joindre(JSONArray a) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < a.length(); i++) b.append(a.optString(i)).append('\n');
        return b.toString().trim();
    }

    // ---------- petits outils d'interface ----------
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private LinearLayout.LayoutParams marge() { LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = dp(10); return lp; }
    private TextView texte(String t, int taille, int couleur, boolean gras) {
        TextView v = new TextView(this);
        v.setText(t); v.setTextSize(taille); v.setTextColor(couleur);
        if (gras) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }
    private TextView carte(LinearLayout l) {
        TextView v = texte("", 15, TEXTE, false);
        GradientDrawable g = new GradientDrawable();
        g.setColor(Color.WHITE); g.setCornerRadius(dp(12)); g.setStroke(dp(1), Color.rgb(230, 223, 211));
        v.setBackground(g);
        v.setPadding(dp(14), dp(12), dp(14), dp(12));
        v.setLineSpacing(0, 1.2f);
        l.addView(v, marge());
        return v;
    }
    private Button bouton(String t, boolean principal) {
        Button b = new Button(this);
        b.setText(t); b.setAllCaps(false); b.setTextSize(16);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(12));
        g.setColor(principal ? ACCENT : Color.WHITE);
        g.setStroke(dp(1), principal ? ACCENT : Color.rgb(220, 212, 200));
        b.setBackground(g);
        b.setTextColor(principal ? Color.WHITE : TEXTE);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(12), dp(12), dp(12), dp(12));
        return b;
    }
    private EditText champ(String indice, int type) {
        EditText e = new EditText(this);
        e.setHint(indice); e.setInputType(type); e.setSingleLine(true); e.setTextSize(16);
        GradientDrawable g = new GradientDrawable();
        g.setColor(Color.WHITE); g.setCornerRadius(dp(10)); g.setStroke(dp(1), Color.rgb(220, 212, 200));
        e.setBackground(g);
        e.setPadding(dp(12), dp(10), dp(12), dp(10));
        return e;
    }
    private void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_LONG).show(); }
}
