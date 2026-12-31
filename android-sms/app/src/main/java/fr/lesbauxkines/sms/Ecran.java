package fr.lesbauxkines.sms;

import android.app.Activity;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsetsController;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** Base des écrans : trois ambiances de couleurs au choix, et les mêmes cartes et boutons partout. */
abstract class Ecran extends Activity {
    static final class Ambiance {
        final String id, nom; final int fond, carte, trait, texte, gris, accent, accent2, doux, second, secondDoux;
        Ambiance(String id, String nom, String... c) {
            this.id = id; this.nom = nom;
            int[] v = new int[c.length];
            for (int i = 0; i < c.length; i++) v[i] = Color.parseColor(c[i]);
            fond = v[0]; carte = v[1]; trait = v[2]; texte = v[3]; gris = v[4]; accent = v[5]; accent2 = v[6]; doux = v[7]; second = v[8]; secondDoux = v[9];
        }
    }
    // Mêmes noms et mêmes teintes que sur le PC (renderer/ambiances.css) et l'appli mobile
    static final Ambiance[] AMBIANCES = {
        new Ambiance("provence", "Provence", "#FBF5EC", "#FFFDF9", "#EADCCB", "#33271F", "#74624F", "#B4532F", "#8E3E20", "#F8E4D8", "#66752F", "#EEF0D9"),
        new Ambiance("lagon", "Bleu-vert", "#FAF5EE", "#FFFEFB", "#E8DFD2", "#2F2A26", "#6D6359", "#2C7A78", "#1F5F5D", "#DFEFEC", "#B8673D", "#FBE9D9"),
        new Ambiance("lavande", "Lavande et miel", "#FBF7F4", "#FFFEFE", "#E6DDE6", "#2E2735", "#6C6174", "#6F5A9C", "#55427F", "#ECE6F5", "#9A6A0C", "#FBEFD2"),
    };
    static final int ROUGE = Color.rgb(176, 32, 42);

    static Ambiance ambiance(Context c) { String id = Config.etat(c, "ambiance"); for (Ambiance a : AMBIANCES) if (a.id.equals(id)) return a; return AMBIANCES[0]; }

    protected final Handler ui = new Handler(Looper.getMainLooper());
    protected Ambiance a;

    @Override protected void onCreate(Bundle b) { super.onCreate(b); a = ambiance(this); barres(); }
    @Override protected void onResume() { super.onResume(); if (a != ambiance(this)) recreate(); }

    private void barres() {
        getWindow().setStatusBarColor(a.fond); getWindow().setNavigationBarColor(a.fond);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController w = getWindow().getDecorView().getWindowInsetsController();
            int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (w != null) w.setSystemBarsAppearance(m, m);
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }

    /** Page qui défile. titre non nul : flèche de retour. */
    protected LinearLayout page(String titre) {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(a.fond); sv.setVerticalScrollBarEnabled(false);
        LinearLayout l = colonne();
        final int p = dp(18);
        l.setPadding(p, dp(28), p, dp(48));
        sv.addView(l);
        // Android 15 et plus : l'écran passe sous la barre d'état
        l.setOnApplyWindowInsetsListener((v, in) -> { sv.setPadding(0, in.getSystemWindowInsetTop(), 0, 0); v.setPadding(p, dp(14), p, in.getSystemWindowInsetBottom() + dp(48)); return in; });
        if (titre != null) {
            LinearLayout t = ligne();
            TextView r = texte("‹", 30, a.accent, false);
            r.setGravity(Gravity.CENTER); r.setPadding(0, 0, 0, dp(4));
            r.setBackground(touche(forme(a.doux, 22, 0), a.accent));
            r.setContentDescription("Retour");
            r.setOnClickListener(v -> finish());
            t.addView(r, new LinearLayout.LayoutParams(dp(44), dp(44)));
            TextView x = titre(titre, 24);
            x.setPadding(dp(14), 0, 0, 0);
            t.addView(x);
            l.addView(t);
        }
        setContentView(sv);
        return l;
    }

    protected int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    protected LinearLayout.LayoutParams marge() { return marge(12); }
    protected LinearLayout.LayoutParams marge(int haut) { LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = dp(haut); return lp; }
    protected LinearLayout colonne() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); return l; }
    protected LinearLayout ligne() { LinearLayout l = new LinearLayout(this); l.setGravity(Gravity.CENTER_VERTICAL); return l; }
    protected GradientDrawable forme(int couleur, int rayon, int trait) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(couleur); g.setCornerRadius(dp(rayon));
        if (trait != 0) g.setStroke(dp(1), trait);
        return g;
    }
    protected Drawable touche(Drawable fond, int couleur) { return new RippleDrawable(ColorStateList.valueOf(Color.argb(48, Color.red(couleur), Color.green(couleur), Color.blue(couleur))), fond, null); }

    protected TextView texte(String t, int taille, int couleur, boolean gras) {
        TextView v = new TextView(this);
        v.setText(t); v.setTextSize(taille); v.setTextColor(couleur); v.setLineSpacing(0, 1.15f);
        if (gras) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }
    protected TextView titre(String t, int taille) { TextView v = texte(t, taille, a.texte, false); v.setTypeface(Typeface.create(Typeface.SERIF, Typeface.BOLD)); return v; }

    protected LinearLayout carte(LinearLayout l) {
        LinearLayout c = colonne();
        c.setBackground(forme(a.carte, 20, a.trait));
        c.setElevation(dp(1.5f));
        c.setPadding(dp(18), dp(16), dp(18), dp(16));
        l.addView(c, marge());
        return c;
    }
    protected Button bouton(String t, boolean principal) {
        Button b = new Button(this);
        b.setText(t); b.setAllCaps(false); b.setTextSize(16); b.setStateListAnimator(null);
        b.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        b.setBackground(touche(forme(principal ? a.accent : a.doux, 26, 0), principal ? Color.WHITE : a.accent));
        b.setTextColor(principal ? Color.WHITE : a.accent2);
        b.setGravity(Gravity.CENTER); b.setMinHeight(dp(52));
        b.setPadding(dp(18), dp(12), dp(18), dp(12));
        return b;
    }
    protected TextView puce(String t, int fond, int couleur) {
        TextView v = texte(t, 12, couleur, true);
        v.setBackground(forme(fond, 10, 0)); v.setPadding(dp(8), dp(2), dp(8), dp(3));
        return v;
    }
    protected EditText champ(String indice, int type) {
        EditText e = new EditText(this);
        e.setHint(indice); e.setInputType(type); e.setSingleLine(true); e.setTextSize(16); e.setTextColor(a.texte); e.setHintTextColor(a.gris);
        e.setBackground(forme(a.fond, 14, a.trait));
        e.setPadding(dp(14), dp(12), dp(14), dp(12));
        return e;
    }
    protected void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_LONG).show(); }
}
