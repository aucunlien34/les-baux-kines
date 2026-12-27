package fr.lesbauxkines.sms;

import android.app.Activity;
import android.app.role.RoleManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.provider.Telephony;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Un écran, un bouton : confirmer, effacer, rendre sa place à l'application SMS habituelle. */
public class NettoyageActivity extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView titre, texte;
    private Button ok, non;
    private long avant;
    private String id = "";
    private boolean enCours = false;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(MainActivity.FOND);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setPadding(dp(24), dp(24), dp(24), dp(24));
        titre = new TextView(this); titre.setTextSize(24); titre.setTextColor(MainActivity.TEXTE); titre.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        texte = new TextView(this); texte.setTextSize(17); texte.setTextColor(MainActivity.TEXTE); texte.setLineSpacing(0, 1.25f); texte.setPadding(0, dp(14), 0, dp(20));
        ok = bouton(true); non = bouton(false);
        l.addView(titre); l.addView(texte); l.addView(ok, marge()); l.addView(non, marge());
        setContentView(l);
        lire(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (!enCours) lire(i); }

    private void lire(Intent i) {
        avant = i.getLongExtra("avant", 0);
        id = i.getStringExtra("id") == null ? "" : i.getStringExtra("id");
        // Nettoyage interrompu (appli fermée en plein milieu) : rendre la place d'abord
        if (Nettoyage.parDefaut(this)) { enCours = true; rendre(-1); return; }
        if (avant <= 0) { finish(); return; }
        titre.setText("Nettoyer les SMS");
        texte.setText((avant > System.currentTimeMillis() ? "Tous les SMS envoyés par cette appli" : "SMS envoyés par cette appli avant le " + Nettoyage.jour(avant)) + " : effacés définitivement de ce téléphone.\n\nVos autres messages ne sont pas touchés.\n\nAndroid va poser une question : cochez « LBK Rappels SMS », puis « Définir par défaut ». Votre application habituelle est remise juste après.");
        ok.setText("Effacer"); ok.setOnClickListener(v -> demander());
        non.setText("Ne pas effacer"); non.setOnClickListener(v -> { Nettoyage.rapport(this, id, "refus", 0); Nettoyage.oublier(this); finish(); });
    }

    private void demander() {
        enCours = true;
        Config.setEtat(this, "nettAppli", Telephony.Sms.getDefaultSmsPackage(this));
        Nettoyage.composants(this, true);
        ok.setEnabled(false);
        try {
            Intent i = Build.VERSION.SDK_INT >= 29 ? getSystemService(RoleManager.class).createRequestRoleIntent(RoleManager.ROLE_SMS)
                    : new Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT).putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, getPackageName());
            startActivityForResult(i, 1);
        } catch (Exception e) { refuse(); }
    }

    @Override protected void onActivityResult(int rc, int res, Intent d) {
        if (rc == 2) { verifierRendu(0, dernier); return; }
        if (rc != 1) return;
        accord(res == RESULT_OK ? 10 : 0);
    }
    /** Android peut mettre un instant à appliquer l'accord donné. */
    private void accord(int essais) {
        if (!Nettoyage.parDefaut(this)) {
            if (essais > 0) ui.postDelayed(() -> accord(essais - 1), 400); else refuse();
            return;
        }
        titre.setText("Nettoyage…"); texte.setText(""); ok.setVisibility(Button.GONE); non.setVisibility(Button.GONE);
        new Thread(() -> {
            int n;
            try { n = Nettoyage.effacer(this, avant); } catch (Exception e) { n = -2; Config.journal(this, "Nettoyage impossible : " + e.getMessage()); }
            final int k = n;
            ui.post(() -> rendre(k));
        }).start();
    }

    private void refuse() {
        enCours = false;
        Nettoyage.composants(this, false);
        ok.setEnabled(true);
        titre.setText("Rien n'a été effacé");
        texte.setText("Android n'a pas donné l'autorisation.\n\nSi aucune question n'est apparue : informations de l'appli, menu ⋮ en haut à droite, « Autoriser les paramètres restreints », puis réessayez.");
        ok.setText("Réessayer");
        non.setText("Informations de l'appli");
        non.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + getPackageName()))));
    }

    private int dernier = -1;
    /** Sans ses composants SMS, l'appli ne peut plus tenir ce rôle : Android le rend à l'application du téléphone. */
    private void rendre(int n) {
        dernier = n;
        titre.setText("Nettoyage…"); texte.setText("Remise en place de votre application SMS…");
        ok.setVisibility(Button.GONE); non.setVisibility(Button.GONE);
        if (n >= 0) { Config.journal(this, "✓ Nettoyage : " + n + " SMS effacé" + (n > 1 ? "s" : "") + " (avant le " + Nettoyage.jour(avant) + ")"); Nettoyage.rapport(this, id, "fait", n); Nettoyage.oublier(this); }
        else if (n == -2) Nettoyage.rapport(this, id, "echec", 0);
        Nettoyage.composants(this, false);
        verifierRendu(0, n);
    }
    private void verifierRendu(int essai, int n) {
        String avantAppli = Config.etat(this, "nettAppli"), actuelle = Telephony.Sms.getDefaultSmsPackage(this);
        boolean rendu = !Nettoyage.parDefaut(this) && actuelle != null && !actuelle.equals(getPackageName()) && (avantAppli.isEmpty() || actuelle.equals(avantAppli));
        if (!rendu && essai < 12) { ui.postDelayed(() -> verifierRendu(essai + 1, n), 500); return; }
        enCours = false;
        titre.setText(n >= 0 ? n + " SMS effacé" + (n > 1 ? "s" : "") : n == -2 ? "Nettoyage impossible" : "Nettoyage interrompu");
        if (rendu) texte.setText("Votre application SMS habituelle est de nouveau en place.");
        else {
            texte.setText("⚠ Votre application SMS habituelle n'est pas encore remise en place : choisissez-la dans « Application SMS ».");
            non.setVisibility(Button.VISIBLE); non.setText("Choisir l'application SMS");
            non.setOnClickListener(v -> startActivityForResult(new Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS), 2));
        }
        ok.setVisibility(Button.VISIBLE); ok.setEnabled(true); ok.setText("Fermer"); ok.setOnClickListener(v -> finish());
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private LinearLayout.LayoutParams marge() { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(10); return p; }
    private Button bouton(boolean principal) {
        Button b = new Button(this);
        b.setAllCaps(false); b.setTextSize(17);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(12)); g.setColor(principal ? MainActivity.ACCENT : Color.WHITE); g.setStroke(dp(1), principal ? MainActivity.ACCENT : Color.rgb(220, 212, 200));
        b.setBackground(g); b.setTextColor(principal ? Color.WHITE : MainActivity.TEXTE); b.setPadding(dp(12), dp(14), dp(12), dp(14));
        return b;
    }
}
