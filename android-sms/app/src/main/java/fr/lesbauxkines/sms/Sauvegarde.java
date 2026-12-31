package fr.lesbauxkines.sms;

import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.provider.DocumentsContract;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Sauvegardes de « SMS Backup & Restore » dans un dossier du téléphone, choisi une fois : c'est ainsi que sont comptés les SMS des autres
 * applis. Lire directement les SMS demanderait une autorisation qui fait bloquer l'installation par Play Protect.
 */
final class Sauvegarde {
    private Sauvegarde() {}
    static final String APPLI = "com.riteshsahu.SMSBackupRestore";
    private static final long PAUSE = 10 * 60000L;
    private static volatile long vu = 0;
    static volatile boolean enCours = false;

    static String dossier(Context c) { return Config.etat(c, "sauvDossier"); }
    /** Date de la dernière sauvegarde lue (0 : aucune). */
    static long couvert(Context c) { try { return Long.parseLong(Config.etat(c, "sauvLe")); } catch (Exception e) { return 0; } }
    static String erreur(Context c) { return Config.etat(c, "sauvErreur"); }
    /** Plus de trois jours sans nouvelle sauvegarde : le compte des autres applis n'est plus à jour. */
    static boolean vieille(Context c) { long l = couvert(c); return l > 0 && System.currentTimeMillis() - l > 3 * 86400000L; }

    static void choisir(Context c, Uri u) {
        c.getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Config.setEtat(c, "sauvDossier", u.toString());
        Config.setEtat(c, "sauvVus", "");
        Config.setEtat(c, "sauvErreur", "");
    }

    /** En arrière-plan, toutes les 10 minutes au plus ; « fin » est appelé une fois la lecture terminée. */
    private static final List<Runnable> ATTENTE = new ArrayList<>();
    static void verifier(Context c0, boolean toutDeSuite, Runnable fin) {
        final Context c = c0.getApplicationContext();
        long t = System.currentTimeMillis();
        boolean lancer = false;
        synchronized (ATTENTE) {
            if (enCours) { if (fin != null) ATTENTE.add(fin); return; } // lecture déjà lancée : prévenu à la fin de celle-ci
            if (!dossier(c).isEmpty() && (toutDeSuite || t - vu >= PAUSE)) { vu = t; enCours = lancer = true; if (fin != null) ATTENTE.add(fin); }
        }
        if (!lancer) { if (fin != null) fin.run(); return; }
        Thread th = new Thread(() -> {
            try { lire(c); } catch (Throwable e) { Config.setEtat(c, "sauvErreur", "Dossier de la sauvegarde illisible : choisissez-le à nouveau."); }
            finally {
                List<Runnable> l;
                synchronized (ATTENTE) { enCours = false; l = new ArrayList<>(ATTENTE); ATTENTE.clear(); }
                for (Runnable r : l) try { r.run(); } catch (RuntimeException ignore) { }
            }
        }, "sauvegarde");
        th.setPriority(Thread.MIN_PRIORITY);
        th.start();
    }

    private static final class Fichier { String id, cle; long le; }
    private static void lire(Context c) throws Exception {
        Uri arbre = Uri.parse(dossier(c)), enfants = DocumentsContract.buildChildDocumentsUriUsingTree(arbre, DocumentsContract.getTreeDocumentId(arbre));
        JSONObject vus; try { vus = new JSONObject(Config.etat(c, "sauvVus")); } catch (Exception e) { vus = new JSONObject(); }
        JSONObject restent = new JSONObject();
        List<Fichier> l = new ArrayList<>();
        long t = System.currentTimeMillis();
        boolean trouve = false;
        try (Cursor k = c.getContentResolver().query(enfants, new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_LAST_MODIFIED, DocumentsContract.Document.COLUMN_SIZE}, null, null, null)) {
            while (k != null && k.moveToNext()) {
                String nom = k.getString(1);
                if (nom == null || !nom.toLowerCase(java.util.Locale.ROOT).matches("sms.*\\.xml")) continue;
                trouve = true;
                Fichier f = new Fichier();
                f.id = k.getString(0); f.le = k.getLong(2); f.cle = nom + "|" + f.le + "|" + k.getLong(3);
                if (t - f.le > Envois.GARDE) continue;
                if (vus.has(f.cle)) { restent.put(f.cle, 1); continue; }
                l.add(f);
            }
        }
        l.sort((a, b) -> Long.compare(a.le, b.le));
        boolean coupe = false;
        for (Fichier f : l) {
            long le = importer(c, DocumentsContract.buildDocumentUriUsingTree(arbre, f.id));
            if (le < 0) { coupe = true; continue; } // en cours d'écriture : relu la prochaine fois
            if (le == 0) le = f.le;
            restent.put(f.cle, 1);
            if (le > couvert(c)) Config.setEtat(c, "sauvLe", String.valueOf(le));
        }
        Config.setEtat(c, "sauvVus", restent.toString());
        Config.setEtat(c, "sauvErreur", !trouve ? "Aucune sauvegarde de SMS dans ce dossier." : coupe && couvert(c) == 0 ? "Sauvegarde incomplète ou illisible." : "");
        if (couvert(c) > 0) { SQLiteDatabase d = Envois.de(c).getWritableDatabase(); d.beginTransaction(); try { Envois.de(c).rapprocher(d, couvert(c)); d.setTransactionSuccessful(); } finally { d.endTransaction(); } }
        if (!l.isEmpty() && !coupe) Config.journal(c, "Sauvegarde des SMS lue (" + l.size() + " fichier" + (l.size() > 1 ? "s" : "") + ")");
    }

    private static long importer(Context c, Uri u) throws Exception {
        final Envois e = Envois.de(c);
        final SQLiteDatabase d = e.getWritableDatabase();
        final long limite = System.currentTimeMillis() - Envois.GARDE;
        // Par lots, chacun écrit d'un coup : un SMS qui part pendant une longue lecture n'attend pas
        final List<Object[]> lot = new ArrayList<>();
        final Runnable ecrire = () -> {
            d.beginTransaction();
            try { for (Object[] x : lot) e.ajouter(d, (String) x[0], (Long) x[1], (Integer) x[2], (Integer) x[3], (Boolean) x[4]); d.setTransactionSuccessful(); }
            finally { d.endTransaction(); lot.clear(); }
        };
        try (InputStream in = c.getContentResolver().openInputStream(u); BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8), 1 << 16)) {
            long le = LecteurSms.lire(r, (tel, date, sim, statut, rcs) -> {
                if (date < limite) return;
                lot.add(new Object[]{tel, date, sim, statut, rcs});
                if (lot.size() >= 300) ecrire.run();
            });
            ecrire.run();
            return le;
        }
    }
}
