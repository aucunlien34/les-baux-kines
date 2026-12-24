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

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Écran unique : état, connexion au PC, autorisations, envoi manuel, journal. */
public class MainActivity extends Activity {
    static final int ACCENT = Color.rgb(47, 111, 115), FOND = Color.rgb(246, 243, 238), TEXTE = Color.rgb(42, 40, 37), GRIS = Color.rgb(107, 101, 92), ROUGE = Color.rgb(166, 61, 50);
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView etat, journal, autorisations;
    private EditText champPc, champCode;
    private CheckBox actif;
    private Button btnSms, btnBatterie;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        construire();
        lireLien(getIntent());
        if (Config.pret(this)) AlarmReceiver.planifier(this, 5000);
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); lireLien(i); }

    @Override
    protected void onResume() { super.onResume(); rafraichir(); }

    /** lbksms://config?pc=hote1:port,hote2:port&k=jeton : connexion en un appui depuis l'appli web du PC. */
    private void lireLien(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"lbksms".equals(u.getScheme())) return;
        String pc = u.getQueryParameter("pc"), k = u.getQueryParameter("k");
        if (pc == null || pc.isEmpty() || k == null || k.isEmpty()) { toast("Lien de connexion incomplet."); return; }
        Config.setAdresses(this, pc);
        Config.setToken(this, k);
        Config.setActif(this, true);
        Config.journal(this, "Connecté au PC (" + pc + ")");
        champPc.setText(pc);
        toast("Appli connectée au PC du cabinet.");
        verifier(false);
        AlarmReceiver.planifier(this, 5000);
    }

    private void construire() {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(FOND);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        int p = dp(18);
        l.setPadding(p, dp(28), p, p);
        sv.addView(l);

        TextView titre = texte("Rappels SMS", 24, TEXTE, true);
        l.addView(titre);
        l.addView(texte("Les Baux Kinés — envoi automatique des rappels de rendez-vous depuis ce téléphone.", 14, GRIS, false));

        etat = carte(l);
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

        actif = new CheckBox(this);
        actif.setText("Envoi automatique activé");
        actif.setTextSize(16);
        actif.setTextColor(TEXTE);
        actif.setChecked(Config.actif(this));
        actif.setOnCheckedChangeListener((v, on) -> { Config.setActif(this, on); AlarmReceiver.planifier(this, 5000); rafraichir(); });
        l.addView(actif, marge());

        Button maint = bouton("Vérifier et envoyer maintenant", true);
        maint.setOnClickListener(v -> verifier(true));
        l.addView(maint, marge());

        l.addView(texte("Connexion au PC", 18, TEXTE, true), marge());
        l.addView(texte("Le plus simple : dans l'appli « Les Baux Kinés » de ce téléphone (navigateur), écran Rappels SMS → « Connecter l'appli SMS ». Sinon : sur le PC, Paramètres → Application mobile → Associer un téléphone, puis saisissez ici l'adresse et le code.", 13, GRIS, false));
        champPc = champ("Adresse du PC, ex. 192.168.1.20:47812", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        champPc.setText(Config.adresses(this));
        l.addView(champPc, marge());
        champCode = champ("Code à 5 chiffres", InputType.TYPE_CLASS_NUMBER);
        l.addView(champCode, marge());
        Button assoc = bouton("Associer avec le code", false);
        assoc.setOnClickListener(v -> associer());
        l.addView(assoc, marge());

        l.addView(texte("Journal", 18, TEXTE, true), marge());
        journal = texte("", 12, GRIS, false);
        journal.setTypeface(Typeface.MONOSPACE);
        l.addView(journal, marge());
        l.addView(texte("Android demande une confirmation si plus de 30 SMS partent en 30 minutes : cochez « Toujours autoriser ». Les paquets réglés sur le PC (20 SMS toutes les 30 min par défaut) évitent cette limite.", 12, GRIS, false), marge());
        setContentView(sv);
    }

    private void rafraichir() {
        boolean sms = checkSelfPermission(android.Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
        PowerManager pm = getSystemService(PowerManager.class);
        boolean veille = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
        btnSms.setVisibility(sms ? View.GONE : View.VISIBLE);
        btnBatterie.setVisibility(veille ? View.GONE : View.VISIBLE);
        autorisations.setText((sms ? "✓ Envoi de SMS autorisé" : "✗ Envoi de SMS non autorisé") + "\n" + (veille ? "✓ Jamais mise en veille" : "⚠ Peut être mise en veille par Android"));
        StringBuilder b = new StringBuilder();
        if (!Config.pret(this)) b.append("Pas encore connecté au PC.");
        else {
            b.append(Config.actif(this) ? "Envoi automatique : activé" : "Envoi automatique : en pause");
            String c = Config.etat(this, "contact"), e = Config.etat(this, "erreur"), r = Config.etat(this, "resume"), pl = Config.etat(this, "planifie");
            b.append("\nPC : ").append(Config.etat(this, "hote").isEmpty() ? Config.adresses(this).split(",")[0] : Config.etat(this, "hote"));
            b.append("\nDernier contact : ").append(c.isEmpty() ? "—" : c);
            if (!r.isEmpty()) b.append("\n").append(r);
            if (!pl.isEmpty() && Config.actif(this)) b.append("\nProchaine vérification : ").append(new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date(Long.parseLong(pl))));
            if (!e.isEmpty()) b.append("\n⚠ ").append(e);
        }
        etat.setText(b.toString());
        etat.setTextColor(Config.etat(this, "erreur").isEmpty() ? TEXTE : ROUGE);
        journal.setText(Config.journalTexte(this));
        actif.setChecked(Config.actif(this));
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
        final String hote = pc.contains(":") ? pc : pc + ":47812";
        new Thread(() -> {
            try {
                JSONObject r = Api.postA(hote, "/api/pair", new JSONObject().put("code", code).put("name", "Téléphone du cabinet (SMS) " + Build.MODEL), null);
                Config.setAdresses(this, hote);
                Config.setToken(this, r.getString("token"));
                Config.setActif(this, true);
                Config.journal(this, "Associé au PC " + r.optString("pc") + " (" + hote + ")");
                ui.post(() -> { toast("Associé au PC."); champCode.setText(""); verifier(false); AlarmReceiver.planifier(this, 5000); });
            } catch (Exception e) {
                ui.post(() -> toast("Échec : " + e.getMessage()));
            }
        }).start();
    }

    @Override
    public void onRequestPermissionsResult(int rc, String[] p, int[] g) { rafraichir(); }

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
