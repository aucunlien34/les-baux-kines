package fr.lesbauxkines.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.telephony.SmsMessage;

import org.json.JSONObject;

/**
 * Accusé de réception (envoyé par l'opérateur quand le téléphone du patient a reçu le SMS) :
 * « recu » ou « nonrecu », renvoyé au PC. Statut GSM : 0x00-0x1F reçu, 0x20-0x3F en attente, au-delà échec.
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
        if (statut < 0 || statut < 0x20) etat = "recu";          // pas de détail : l'opérateur a confirmé la remise
        else if (statut < 0x40) return;                           // remise en cours : un autre accusé suivra
        else etat = "nonrecu";
        try {
            JSONObject corps = new JSONObject().put("action", "rappelSmsStatut").put("id", id).put("statut", etat).put("sim", i.getIntExtra("place", 0));
            if (etat.equals("nonrecu")) corps.put("erreur", "non remis au téléphone du patient (code " + statut + ")");
            Config.journal(c, (etat.equals("recu") ? "✓✓ reçu : " : "✗ NON REÇU : ") + i.getStringExtra("patient"));
            Rapport.envoyer(c, corps, goAsync());
        } catch (Exception ignore) { }
    }
}
