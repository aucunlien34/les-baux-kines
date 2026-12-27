package fr.lesbauxkines.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Exigé d'une application SMS par défaut ; n'existe que pendant un nettoyage (une à deux secondes).
 * Sans l'autorisation de recevoir des SMS, Android ne l'appelle pas : un MMS arrivé à cet instant précis n'est pas remis.
 */
public class MmsRecu extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { }
}
