package fr.lesbauxkines.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.telephony.SmsMessage;

import org.json.JSONObject;

/**
 * Accusé de réception (envoyé par l'opérateur quand le téléphone du patient a reçu le SMS) :
 * « recu » ou « nonrecu », renvoyé au PC, qui ne considère le patient prévenu qu'à « recu ». TP-Status (3GPP TS 23.040, 9.2.3.15) :
 * 0x00 remis ; 0x01-0x1F traité sans preuve de remise ; 0x20-0x3F nouvel essai du réseau, un autre accusé suit ; au-delà : échec.
 * Un accusé illisible ne prouve rien : il est seulement noté dans le journal.
 */
public class DeliveryReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        final String id = i.getStringExtra("id");
        if (id == null) return;
        int statut = -1;
        try {
            byte[] pdu = i.getByteArrayExtra("pdu");
            String format = i.getStringExtra("format");
            if (pdu != null) {
                SmsMessage m = SmsMessage.createFromPdu(pdu, format);
                if (m != null) statut = m.getStatus();
            }
        } catch (Exception ignore) { }
        String etat;
        if (statut == 0) etat = "recu";
        else if (statut < 0x40) {
            Config.journal(c, (statut < 0 ? "? accusé illisible : " : statut < 0x20 ? "? remise pas prouvée (code " + statut + ") : " : "… remise en attente (code " + statut + ") : ") + i.getStringExtra("patient"));
            return;
        }
        else etat = "nonrecu";
        Envois.de(c).remise(i.getStringExtra("essai"), etat.equals("recu"));
        try {
            JSONObject corps = new JSONObject().put("action", "rappelSmsStatut").put("id", id).put("statut", etat).put("sim", i.getIntExtra("place", 0)).put("cle", i.getStringExtra("cle") == null ? "" : i.getStringExtra("cle"));
            if (etat.equals("nonrecu")) corps.put("erreur", "non remis au téléphone du patient (code " + statut + ")");
            Config.journal(c, (etat.equals("recu") ? "✓✓ reçu : " : "✗ NON REÇU : ") + i.getStringExtra("patient"));
            Rapport.envoyer(c, corps, goAsync());
        } catch (Exception ignore) { }
    }
}
