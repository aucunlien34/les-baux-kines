package fr.lesbauxkines.sms;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Ambiance, connexion au PC, comptage des contacts, nettoyage, essai de l'alerte. */
public class ReglagesActivity extends Ecran {
    private static final int DOSSIER = 7;
    private EditText champPc, champCode;
    private TextView sauv;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = page("Réglages");

        LinearLayout c = section(l, "Ambiance");
        for (final Ambiance x : AMBIANCES) {
            LinearLayout g = ligne();
            boolean on = x == a;
            g.setPadding(dp(14), dp(12), dp(14), dp(12));
            g.setBackground(touche(forme(on ? a.doux : a.carte, 16, on ? a.accent : a.trait), a.accent));
            for (int k : new int[]{x.accent, x.second, x.fond}) { View v = new View(this); v.setBackground(forme(k, 11, a.trait)); LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(22), dp(22)); lp.rightMargin = dp(5); g.addView(v, lp); }
            TextView n = texte(x.nom, 16, a.texte, on); n.setPadding(dp(8), 0, 0, 0);
            g.addView(n, new LinearLayout.LayoutParams(0, -2, 1));
            if (on) g.addView(texte("✓", 18, a.accent, true));
            g.setOnClickListener(v -> { Config.setEtat(this, "ambiance", x.id); recreate(); });
            c.addView(g, marge(8));
        }

        c = section(l, "Comptage des contacts");
        c.addView(texte("Compte les numéros différents de chaque SIM, toutes applis confondues, à partir des sauvegardes de l'appli gratuite « SMS Backup & Restore ».", 14, a.gris, false));
        sauv = texte("", 15, a.texte, false);
        c.addView(sauv, marge(8));
        Button dos = bouton(Sauvegarde.dossier(this).isEmpty() ? "Choisir le dossier de la sauvegarde" : "Changer de dossier", Sauvegarde.dossier(this).isEmpty());
        dos.setOnClickListener(v -> {
            try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), DOSSIER); }
            catch (Exception e) { toast("Ce téléphone ne permet pas de choisir un dossier."); }
        });
        c.addView(dos, marge());
        Button app = bouton("SMS Backup & Restore", false);
        app.setOnClickListener(v -> {
            Intent i = getPackageManager().getLaunchIntentForPackage(Sauvegarde.APPLI);
            try { startActivity(i != null ? i : new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + Sauvegarde.APPLI))); }
            catch (Exception e) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + Sauvegarde.APPLI))); }
        });
        c.addView(app, marge());
        Button aide = bouton("Comment faire ?", false);
        aide.setOnClickListener(v -> new android.app.AlertDialog.Builder(this).setTitle("Relier la sauvegarde").setMessage(
                "1. Installer « SMS Backup & Restore » (bouton ci-dessus) et accepter ses autorisations.\n\n"
                + "2. Dans cette appli : menu › Paramètres › Emplacement de la sauvegarde. Choisir un dossier du téléphone, par exemple « Documents ». Ne relier aucun service en ligne (Drive, Dropbox…).\n\n"
                + "3. Paramètres › Sauvegardes programmées : messages, tous les jours.\n\n"
                + "4. Lancer une première sauvegarde.\n\n"
                + "5. Revenir ici : « Choisir le dossier de la sauvegarde ».\n\n"
                + "Ces fichiers contiennent le texte des SMS. Rappels SMS n'y lit que le numéro, la date, la SIM et l'état de remise des messages envoyés.").setPositiveButton("Fermer", null).show());
        c.addView(aide, marge());

        c = section(l, "Connexion au PC");
        c.addView(texte("Sur le PC : Agenda → Rappels → « Installer ou connecter l'appli SMS ».", 14, a.gris, false));
        Button scan = bouton("Scanner le QR code du PC", !Config.pret(this));
        scan.setOnClickListener(v -> scanner());
        c.addView(scan, marge());
        champPc = champ("Adresse du PC, ex. 192.168.1.20:47812", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        champPc.setText(Config.adresses(this));
        c.addView(champPc, marge());
        champCode = champ("Code à 5 chiffres", InputType.TYPE_CLASS_NUMBER);
        c.addView(champCode, marge());
        Button assoc = bouton("Associer avec le code", false);
        assoc.setOnClickListener(v -> associer());
        c.addView(assoc, marge());

        c = section(l, "Entretien");
        Button net = bouton("Effacer les SMS envoyés…", false);
        net.setOnClickListener(v -> choisirNettoyage());
        c.addView(net, marge(4));
        Button essai = bouton("Tester l'alerte sonore", false);
        essai.setOnClickListener(v -> Alerte.montrer(this, true));
        c.addView(essai, marge());
        TextView v = texte("Rappels SMS " + Maj.nomLocal(this), 13, a.gris, false);
        v.setGravity(Gravity.CENTER);
        l.addView(v, marge(20));
    }

    @Override protected void onResume() { super.onResume(); etat(); Sauvegarde.verifier(this, true, () -> ui.post(this::etat)); if (Sauvegarde.enCours) etat(); }

    private LinearLayout section(LinearLayout l, String t) { l.addView(titre(t, 20), marge(24)); return carte(l); }

    private void etat() {
        long le = Sauvegarde.couvert(this);
        String e = Sauvegarde.erreur(this), d = le > 0 ? "Sauvegarde du " + new SimpleDateFormat("d MMMM 'à' HH:mm", Locale.FRANCE).format(new Date(le)) : "";
        boolean mal = !e.isEmpty() || Sauvegarde.vieille(this);
        sauv.setText(Sauvegarde.dossier(this).isEmpty() ? "Pas encore reliée : seuls les SMS de cette appli sont comptés." : Sauvegarde.enCours ? "Lecture de la sauvegarde…" : !e.isEmpty() ? "⚠ " + e + (d.isEmpty() ? "" : "\nDernière lue : " + d) : le == 0 ? "Lecture de la sauvegarde…" : Sauvegarde.vieille(this) ? "⚠ " + d + " : aucune depuis. Vérifiez la sauvegarde programmée." : "✓ " + d);
        sauv.setTextColor(mal ? ROUGE : a.texte);
    }

    @Override protected void onActivityResult(int rc, int res, Intent d) {
        if (rc != DOSSIER || res != Activity.RESULT_OK || d == null || d.getData() == null) return;
        try { Sauvegarde.choisir(this, d.getData()); recreate(); } catch (Exception e) { toast("Dossier refusé par Android."); }
    }

    private void associer() {
        final String pc = champPc.getText().toString().trim().replace("http://", "").replaceAll("/+$", ""), code = champCode.getText().toString().trim();
        if (pc.isEmpty() || code.length() != 5) { toast("Indiquez l'adresse du PC et le code à 5 chiffres."); return; }
        final String bons = Config.adressesLocales(pc);
        if (bons.isEmpty()) { toast("Cette adresse n'est pas celle d'un PC du cabinet."); return; }
        Connexion.associer(this, bons, code, this::reliee);
    }
    private void reliee() { champPc.setText(Config.adresses(this)); champCode.setText(""); }

    /** Lecture du QR code affiché par le PC (lecteur des services Google, sans autorisation appareil photo). */
    private void scanner() {
        try {
            GmsBarcodeScannerOptions o = new GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build();
            GmsBarcodeScanner s = GmsBarcodeScanning.getClient(this, o);
            s.startScan()
                .addOnSuccessListener(b -> {
                    String v = b.getRawValue();
                    if (v != null && v.startsWith("lbksms:")) Connexion.lireLien(this, new Intent(Intent.ACTION_VIEW, Uri.parse(v)), true, this::reliee);
                    else toast("Ce QR code n'est pas celui de l'appli SMS (Agenda → Rappels sur le PC).");
                })
                .addOnFailureListener(e -> toast("Lecture impossible : " + e.getMessage() + ". Visez le QR code avec l'appareil photo du téléphone."));
        } catch (Throwable t) {
            toast("Lecteur de QR code indisponible : visez le QR code avec l'appareil photo du téléphone.");
        }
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
}
