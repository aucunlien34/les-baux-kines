package fr.lesbauxkines.sms;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import org.json.JSONObject;

/** Relier l'appli au PC du cabinet : lien ou QR code (lbksms://config…), ou adresse et code à 5 chiffres. */
final class Connexion {
    private Connexion() {}

    /**
     * lbksms://config?pc=hote1:port,hote2:port&k=jeton : connexion en un appui depuis l'appli web du PC.
     * N'importe quelle page web peut ouvrir ce lien : adresses du cabinet seulement, et une appli déjà reliée demande avant de changer de PC.
     * scanne : QR code lu dans l'appli, geste volontaire.
     */
    static void lireLien(Ecran e, Intent i, boolean scanne, Runnable apres) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"lbksms".equals(u.getScheme())) return;
        i.setData(null); // écran recréé (rotation…) : le lien ne sert qu'une fois
        final String recu = u.getQueryParameter("pc"), pc = Config.adressesLocales(recu), k = u.getQueryParameter("k"), code = u.getQueryParameter("code");
        boolean parCode = code != null && code.matches("\\d{5}");
        if (recu == null || recu.isEmpty() || !parCode && (k == null || k.isEmpty())) { e.toast("Lien de connexion incomplet."); return; }
        if (pc.isEmpty()) { Config.journal(e, "Lien refusé : adresse extérieure au cabinet (" + (recu.length() > 80 ? recu.substring(0, 80) : recu) + ")"); e.toast("Lien refusé : ce n'est pas un PC du cabinet."); return; }
        final Runnable relier = () -> { if (parCode) associer(e, pc, code, apres); else connecter(e, pc, k, apres); };
        if (scanne || !Config.pret(e)) { relier.run(); return; }
        new android.app.AlertDialog.Builder(e).setTitle("Changer de PC ?")
                .setMessage("Un lien demande de relier cette appli à :\n" + pc.replace(",", "\n") + "\n\nCe PC décidera des SMS envoyés par ce téléphone. Acceptez seulement si vous venez de le demander.")
                .setPositiveButton("Relier", (d, w) -> relier.run())
                .setNegativeButton("Refuser", (d, w) -> Config.journal(e, "Lien refusé (" + pc + ")"))
                .setCancelable(false).show();
    }

    private static void connecter(Ecran e, String pc, String k, Runnable apres) {
        Config.setAdresses(e, pc);
        Config.setToken(e, k);
        Config.setActif(e, true);
        Config.journal(e, "Connecté au PC (" + pc + ")");
        reliee(e, apres);
    }

    private static void reliee(Ecran e, Runnable apres) {
        e.toast("Appli connectée au PC du cabinet.");
        Liaison.demarrer(e);
        AlarmReceiver.planifier(e, 5000);
        apres.run();
        verifier(e, false, apres);
    }

    static void verifier(Ecran e, boolean manuel, Runnable apres) {
        new Thread(() -> {
            String r = Envoi.tourner(e.getApplicationContext(), manuel);
            e.ui.post(() -> { e.toast(r); apres.run(); });
        }).start();
    }

    /** Association avec le code (saisi ou lu dans le QR code) : essaie chaque adresse du PC jusqu'à ce que l'une réponde. */
    static void associer(Ecran e, String adresses, String code, Runnable apres) {
        e.toast("Connexion au PC…");
        new Thread(() -> {
            String erreur = "PC injoignable";
            for (String a : adresses.split(",")) {
                String hote = a.trim().replace("http://", "").replaceAll("/+$", "");
                if (hote.isEmpty()) continue;
                if (!hote.contains(":")) hote += ":47812";
                try {
                    JSONObject r = Api.postA(hote, "/api/pair", new JSONObject().put("code", code).put("name", "Téléphone du cabinet (SMS) " + Build.MODEL), null);
                    final String h = hote;
                    Config.setAdresses(e, adresses.contains(",") ? h + "," + adresses.replace(h, "").replaceAll(",,+", ",").replaceAll("^,|,$", "") : h);
                    Config.setToken(e, r.getString("token"));
                    Config.setActif(e, true);
                    Config.journal(e, "Associé au PC " + r.optString("pc") + " (" + h + ")");
                    e.ui.post(() -> reliee(e, apres));
                    return;
                } catch (Api.Refus x) {
                    erreur = x.getMessage(); break; // code refusé (expiré, déjà utilisé) : inutile d'essayer les autres adresses
                } catch (Exception x) {
                    erreur = "PC injoignable (" + hote + ")";
                }
            }
            final String msg = erreur;
            Config.journal(e, "Échec de l'association : " + msg);
            e.ui.post(() -> { e.toast("Échec : " + msg); apres.run(); });
        }).start();
    }
}
