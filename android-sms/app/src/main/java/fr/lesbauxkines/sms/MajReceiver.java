package fr.lesbauxkines.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

/** Résultat de l'installation d'une mise à jour (PackageInstaller). */
public class MajReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        boolean ecran = i.getBooleanExtra("ecran", false);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // Android demande « Mettre à jour » : affiché tout de suite si l'utilisateur vient de toucher le bouton,
            // sinon par une notification (aucun écran ne s'ouvre tout seul en arrière-plan)
            Intent confirmer = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ecran && confirmer != null) {
                confirmer.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { c.startActivity(confirmer); return; } catch (Exception ignore) { }
            }
            Maj.notifier(c, Maj.nomDisponible(c));
        } else if (st == PackageInstaller.STATUS_SUCCESS) {
            Config.journal(c, "Mise à jour installée.");
        } else {
            String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            Config.journal(c, "Mise à jour non installée : " + (m == null ? "annulée" : m));
            if (ecran) toast(c, "Mise à jour non installée" + (m == null ? "." : " : " + m));
        }
    }

    static void toast(Context c, String m) {
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c.getApplicationContext(), m, Toast.LENGTH_LONG).show());
    }
}
