package fr.lesbauxkines.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Après un redémarrage du téléphone ou une mise à jour de l'appli : relance les réveils. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Liaison.demarrer(c.getApplicationContext());
        AlarmReceiver.planifier(c.getApplicationContext(), 30 * 1000L);
    }
}
