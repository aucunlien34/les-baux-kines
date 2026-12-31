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
 *  - échec : le SMS repart aussitôt par l'autre SIM s'il y en a une ; sinon le rendez-vous repasse « à envoyer » sur le PC (3 essais au plus).
 * L'accusé de réception du téléphone du patient arrive ensuite dans DeliveryReceiver.
 */
public class SentReceiver extends BroadcastReceiver {
    private static final Set<String> traites = Collections.synchronizedSet(new HashSet<>());

    @Override
    public void onReceive(Context c, Intent i) {
        final String id = i.getStringExtra("id");
        final int part = i.getIntExtra("part", 0), nb = i.getIntExtra("nb", 1);
        // Un essai = une SIM : un même SMS peut échouer plusieurs fois, chaque échec compte
        final String essai = i.getStringExtra("essai"), e0 = essai == null ? id : essai;
        final int sim = i.getIntExtra("sim", Sim.INCONNUE);
        final String fautives = i.getStringExtra("fautives") == null ? "," : i.getStringExtra("fautives");
        if (id == null || traites.contains(e0 + ":ko")) return; // déjà reparti autrement
        int code = getResultCode();
        final JSONObject corps = new JSONObject();
        try {
            if (code == Activity.RESULT_OK) {
                if (part != nb - 1 || !traites.add(e0 + ":ok")) { Alerte.resultat(c, id); return; } // une seule fois, à la dernière partie
                Alerte.resultat(c, id);
                Sim.reussi(c, sim, fautives);
                Envois.de(c).parti(i.getStringExtra("tel"), sim, i.getStringExtra("patient"), essai);
                corps.put("action", "rappelSmsStatut").put("id", id).put("statut", "envoye").put("sim", Sim.place(c, sim)).put("cle", i.getStringExtra("cle") == null ? "" : i.getStringExtra("cle"));
                Config.journal(c, "✓ envoyé : " + i.getStringExtra("patient"));
            } else {
                if (!traites.add(e0 + ":ko")) return;
                if (autreSim(c, i, code, sim, fautives)) return;
                Alerte.resultat(c, id);
                String erreur;
                switch (code) {
                    case SmsManager.RESULT_ERROR_NO_SERVICE: erreur = "pas de réseau"; break;
                    case SmsManager.RESULT_ERROR_RADIO_OFF: erreur = "mode avion"; break;
                    case SmsManager.RESULT_ERROR_NULL_PDU: erreur = "message invalide"; break;
                    case SmsManager.RESULT_ERROR_LIMIT_EXCEEDED: erreur = "trop de SMS d'un coup (limite d'Android)"; break;
                    default: erreur = "échec d'envoi (code " + code + ")";
                }
                if (Sim.toutes(c).size() > 1 && code != SmsManager.RESULT_ERROR_NULL_PDU && code != SmsManager.RESULT_ERROR_LIMIT_EXCEEDED) erreur += ", sur chaque SIM";
                Envoi.oublierParti(c, i.getStringExtra("cle"));
                corps.put("action", "rappelSmsEchec").put("id", id).put("erreur", erreur);
                Config.journal(c, "✗ ÉCHEC " + i.getStringExtra("patient") + " : " + erreur);
            }
        } catch (Exception e) { return; }
        Rapport.envoyer(c, corps, goAsync());
    }

    /** Repart par une autre SIM, sans rien demander. Faux s'il n'y en a pas, ou si le message lui-même est en cause. */
    private static boolean autreSim(Context c, Intent i, int code, int sim, String fautives) {
        String essayees = i.getStringExtra("essayees"), texte = i.getStringExtra("texte");
        if (essayees == null || texte == null || code == SmsManager.RESULT_ERROR_NULL_PDU) return false;
        int autre = Sim.choisir(c, essayees);
        if (autre == Sim.INCONNUE) return false;
        boolean limite = code == SmsManager.RESULT_ERROR_LIMIT_EXCEEDED;
        // Limite d'Android : l'autre SIM seulement si elle a encore de la place
        if (limite && Compteur.pris(c, autre) + i.getIntExtra("nb", 1) > Compteur.LIMITE) return false;
        try {
            Config.journal(c, "↻ " + i.getStringExtra("patient") + " : " + Sim.nom(c, sim) + " n'a pas envoyé (code " + code + "), autre SIM");
            Envoi.partir(c, i.getStringExtra("id"), i.getStringExtra("cle"), i.getStringExtra("patient"), i.getStringExtra("tel"), texte, i.getStringExtra("quand"), autre, essayees, limite ? fautives : fautives + sim + ",");
            return true;
        } catch (Exception e) { return false; }
    }
}
