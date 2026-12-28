package fr.lesbauxkines.sms;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.telephony.SmsManager;

import org.json.JSONObject;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * Résultat de l'envoi d'un SMS, renvoyé au PC :
 *  - « envoye » : le réseau a accepté le SMS ;
 *  - échec : le rendez-vous repasse « à envoyer » sur le PC (3 essais au plus).
 * L'accusé de réception du téléphone du patient arrive ensuite dans DeliveryReceiver.
 */
public class SentReceiver extends BroadcastReceiver {
    private static final Set<String> traites = Collections.synchronizedSet(new HashSet<>());

    @Override
    public void onReceive(Context c, Intent i) {
        final String id = i.getStringExtra("id");
        final int part = i.getIntExtra("part", 0), nb = i.getIntExtra("nb", 1);
        if (id == null) return;
        Alerte.resultat(c, id);
        int code = getResultCode();
        final JSONObject corps = new JSONObject();
        try {
            if (code == Activity.RESULT_OK) {
                if (part != nb - 1 || !traites.add(id + ":ok")) return; // une seule fois, à la dernière partie
                corps.put("action", "rappelSmsStatut").put("id", id).put("statut", "envoye");
                Config.journal(c, "✓ envoyé : " + i.getStringExtra("patient"));
            } else {
                if (!traites.add(id + ":ko")) return;
                String erreur;
                switch (code) {
                    case SmsManager.RESULT_ERROR_NO_SERVICE: erreur = "pas de réseau"; break;
                    case SmsManager.RESULT_ERROR_RADIO_OFF: erreur = "mode avion"; break;
                    case SmsManager.RESULT_ERROR_NULL_PDU: erreur = "message invalide"; break;
                    case SmsManager.RESULT_ERROR_LIMIT_EXCEEDED: erreur = "trop de SMS d'un coup (limite d'Android)"; break;
                    default: erreur = "échec d'envoi (code " + code + ")";
                }
                Envoi.oublierParti(c, i.getStringExtra("cle"));
                corps.put("action", "rappelSmsEchec").put("id", id).put("erreur", erreur);
                Config.journal(c, "✗ ÉCHEC " + i.getStringExtra("patient") + " : " + erreur);
            }
        } catch (Exception e) { return; }
        Rapport.envoyer(c, corps, goAsync());
    }
}
