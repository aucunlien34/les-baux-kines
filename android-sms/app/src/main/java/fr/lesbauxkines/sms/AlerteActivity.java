package fr.lesbauxkines.sms;

import android.app.Activity;
import android.app.KeyguardManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Fenêtre d'alerte : allume l'écran, même verrouillé, et disparaît dès que le SMS est parti (ou refusé). */
public class AlerteActivity extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean essai;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        essai = !Alerte.actionRequise();
        float d = getResources().getDisplayMetrics().density;
        int p = Math.round(24 * d);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.BOTTOM); // la fenêtre d'Android s'affiche au centre : le texte reste lisible dessous
        l.setPadding(p, p, p, p * 2);
        l.setBackgroundColor(Color.rgb(154, 75, 0));
        TextView t = new TextView(this);
        t.setText(Alerte.TITRE); t.setTextSize(26); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(Color.WHITE);
        l.addView(t);
        TextView x = new TextView(this);
        x.setText(Alerte.texte(getIntent().getBooleanExtra("depasse", true))); x.setTextSize(18); x.setTextColor(Color.WHITE); x.setPadding(0, p / 2, 0, p);
        l.addView(x);
        Button ok = new Button(this);
        ok.setText("OK"); ok.setTextSize(18);
        ok.setOnClickListener(v -> {
            KeyguardManager k = getSystemService(KeyguardManager.class);
            if (k != null && k.isKeyguardLocked()) k.requestDismissKeyguard(this, null); // la confirmation d'Android est derrière l'écran verrouillé
            finish();
        });
        l.addView(ok);
        setContentView(l);
        if (!essai) ui.postDelayed(suivre, 1000);
    }
    private final Runnable suivre = new Runnable() { public void run() { if (!Alerte.actionRequise()) finish(); else ui.postDelayed(this, 1000); } };
    @Override protected void onDestroy() { ui.removeCallbacks(suivre); super.onDestroy(); }
}
