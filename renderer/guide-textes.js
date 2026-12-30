// Les Baux Kinés — installation pas à pas : une seule source pour le tutoriel de l'application (guide.js)
// et pour le manuel d'installation (docs/notice/installation.mjs → docs/Manuel-d-installation.pdf).
// • ou : 'pc' ou 'tel', l'appareil sur lequel agir. • dessin : écran de Windows ou du téléphone, avec la flèche sur l'endroit à toucher.
// • ecran : écran réel de l'application (aller : voir GD_ALLER dans guide.js ; cible : élément montré par la flèche).
// • qr : liens de GUIDE_LIENS à viser avec le téléphone, à la place d'un dessin. • papier : précision pour le manuel PDF seulement.
// • garde : élément à laisser visible (QR code) pendant une étape faite sur le téléphone.
'use strict';

// Espaces insécables : jamais de guillemet ou de « : » seul en début de ligne
const gdPropre = (x) => (typeof x === 'string' ? x.replace(/« /g, '«\u00a0').replace(/ ([»:;?!])/g, '\u00a0$1') : Array.isArray(x) ? x.map(gdPropre) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'ecran' || k === 'garde' ? v : gdPropre(v)])) : x);
// Tous les téléchargements : adresses qui mènent toujours à la dernière version (application et manuels PDF)
const GUIDE_LIENS = {
  logiciel: { ou: 'pc', t: 'Les Baux Kinés', d: 'Le logiciel, pour Windows', url: 'https://github.com/aucunlien34/les-baux-kines/releases/latest' },
  tsPc: { ou: 'pc', t: 'Tailscale pour Windows', d: 'Accès à distance, sur le PC', url: 'https://tailscale.com/download/windows' },
  sms: { ou: 'tel', t: 'Application SMS', d: 'Tel SMS (Android), avec Chrome', url: 'https://github.com/aucunlien34/les-baux-kines/releases/latest/download/LBK-Rappels-SMS.apk' },
  tsAndroid: { ou: 'tel', t: 'Tailscale pour Android', d: 'Google Play', nom: 'Android', url: 'https://play.google.com/store/apps/details?id=com.tailscale.ipn' },
  tsIphone: { ou: 'tel', t: 'Tailscale pour iPhone', d: 'App Store', nom: 'iPhone', url: 'https://apps.apple.com/fr/app/tailscale/id1470499037' },
};
const GUIDE = gdPropre((() => {
  const c = (on) => (on ? ' gd-cible' : '');
  // Éléments des dessins. Dernier paramètre « 1 » : c'est ici qu'il faut appuyer.
  const H = (t) => `<b class="gd-h">${t}</b>`, T = (t) => `<p>${t}</p>`, N = (t) => `<div class="gd-note">${t}</div>`;
  const B = (t, on) => `<span class="gd-b plein${c(on)}">${t}</span>`, G = (t, on) => `<span class="gd-b${c(on)}">${t}</span>`, L = (t, on) => `<span class="gd-lien${c(on)}">${t}</span>`;
  const LIG = (t, on) => `<div class="gd-lig${c(on)}"><span>${t}</span></div>`, SW = (t, on, act = true) => `<div class="gd-lig${c(on)}"><span>${t}</span><i class="gd-sw${act ? ' on' : ''}"></i></div>`;
  const CH = (t, on) => `<div class="gd-ch${c(on)}"><i>✓</i>${t}</div>`, CHAMP = (t, on) => `<div class="gd-champ${c(on)}">${t}</div>`, D = (...l) => `<div class="gd-droite">${l.join('')}</div>`;
  const VISEUR = '<div class="gd-viseur"><i></i><i></i><i></i><i></i><span>Le carré<br>de l’écran du PC</span></div>'; // jamais de faux QR code : on pourrait le viser
  const A = (url, t) => `<a class="gd-adr" href="${url}">${t}</a>`;
  const EXEMPLE = 'Ici, l’image est un exemple : viser le carré affiché sur l’écran du PC.';
  const pc = (titre, ...l) => `<div class="gd-pc"><div class="gd-pc-t">${titre}<span>—&nbsp;&nbsp;□&nbsp;&nbsp;✕</span></div><div class="gd-pc-c">${l.join('')}</div></div>`;
  const tel = (titre, ...l) => `<div class="gd-tel"><div class="gd-tel-h"><span>10:30</span><span>▮▮▯</span></div>${titre ? `<div class="gd-tel-t">${titre}</div>` : ''}<div class="gd-tel-c">${l.join('')}</div></div>`;
  const VISER = (lien) => tel('Appareil photo', VISEUR, B(lien, 1));

  const SITE = 'github.com/aucunlien34/les-baux-kines/releases/latest';
  return [
    { id: 'logiciel', titre: 'Installer le logiciel sur le PC', duree: '10 minutes',
      intro: 'Sur l’ordinateur du cabinet, sous Windows 10 ou 11, relié à Internet.',
      etapes: [
        { ou: 'pc', t: 'Ouvrir la page de téléchargement', d: `Cliquer sur ce lien :<br><b>${A(GUIDE_LIENS.logiciel.url, SITE)}</b><br>Ou ouvrir Internet (Edge ou Chrome), taper cette adresse dans la barre tout en haut, puis appuyer sur la touche <b>Entrée</b>.`, dessin: pc('Edge', CHAMP(SITE, 1), T('Les Baux Kinés')) },
        { ou: 'pc', t: 'Télécharger le programme', d: 'Descendre jusqu’à « Assets ». Cliquer sur le fichier dont le nom commence par <b>LesBauxKines-Installation</b>.', dessin: pc('Edge', H('Assets'), L('LesBauxKines-Installation.exe', 1), L('LesBauxKines-portable.zip'), L('LBK-Rappels-SMS.apk')) },
        { ou: 'pc', t: 'Garder le fichier, si le navigateur hésite', d: 'Le navigateur peut signaler un fichier peu connu. Passer la souris sur le fichier, cliquer sur <b>« … »</b>, puis sur <b>« Conserver »</b>. S’il insiste : « Afficher plus », puis « Conserver quand même ».', note: 'À accepter seulement pour ce fichier, téléchargé à l’adresse de l’étape 1.', dessin: pc('Téléchargements', T('LesBauxKines-Installation.exe'), LIG('Supprimer'), LIG('Conserver', 1)) },
        { ou: 'pc', t: 'Ouvrir le fichier', d: 'Cliquer sur <b>« Ouvrir un fichier »</b>, sous le nom du fichier. La liste a disparu ? Il est aussi dans le dossier <b>Téléchargements</b> : double-cliquer dessus.', dessin: pc('Téléchargements', T('LesBauxKines-Installation.exe'), L('Ouvrir un fichier', 1)) },
        { ou: 'pc', t: 'Passer l’écran bleu de Windows', d: 'Si « Windows a protégé votre ordinateur » apparaît, cliquer sur <b>« Informations complémentaires »</b>.', dessin: pc('Windows', H('Windows a protégé votre ordinateur'), T('Une application non reconnue n’a pas pu démarrer.'), L('Informations complémentaires', 1), D(G('Ne pas exécuter'))) },
        { ou: 'pc', t: 'Autoriser le programme', d: 'Un nouveau bouton apparaît en bas : cliquer sur <b>« Exécuter quand même »</b>.', note: 'Un antivirus bloque le fichier ? Ne pas le désactiver : demander à la personne qui s’occupe du logiciel.', dessin: pc('Windows', H('Windows a protégé votre ordinateur'), T('Application : LesBauxKines-Installation'), D(B('Exécuter quand même', 1), G('Ne pas exécuter'))) },
        { ou: 'pc', t: 'Installer', d: 'Laisser cochée la case <b>« Créer un raccourci sur le Bureau »</b>, puis cliquer sur <b>« Installer »</b>.', dessin: pc('Installation — Les Baux Kinés', T('Les Baux Kinés va être installé pour votre compte Windows.'), CH('Créer un raccourci sur le Bureau'), CH('Lancer Les Baux Kinés à la fin'), D(G('Annuler'), B('Installer', 1))) },
        { ou: 'pc', t: 'Terminer', d: 'Attendre « est installé », puis cliquer sur <b>« Terminer »</b>. Le logiciel s’ouvre. Les fois suivantes : double-clic sur l’icône <b>Les Baux Kinés</b> du Bureau.', dessin: pc('Installation — Les Baux Kinés', T('Les Baux Kinés est installé.'), CH('Lancer Les Baux Kinés à la fin'), D(B('Terminer', 1))) },
        { ou: 'pc', t: 'Autoriser le réseau, si Windows le demande', d: 'Une fenêtre du pare-feu peut s’ouvrir. Cliquer sur <b>« Autoriser »</b> : sans cela, les téléphones ne trouveront pas le PC.', dessin: pc('Sécurité Windows', H('Autoriser Les Baux Kinés sur les réseaux ?'), CH('Réseaux privés'), D(B('Autoriser', 1), G('Annuler'))) },
        { ou: 'pc', t: 'Garder le PC disponible', d: 'Dans le logiciel : <b>Paramètres</b>, puis <b>« Ce PC »</b>. Cocher <b>« Empêcher la mise en veille »</b>. L’écran pourra s’éteindre, mais le PC répondra toujours aux téléphones.', ecran: { aller: 'pc', cible: '#telEveil' } },
        { ou: 'pc', t: 'Vérifier le démarrage automatique', d: 'Au même endroit, <b>« Démarrer avec Windows »</b> doit être coché. Le logiciel se lancera seul à chaque allumage du PC.', ecran: { aller: 'pc', cible: '#demarrageWindows' } },
      ] },
    { id: 'deuxieme', titre: 'Ajouter un deuxième PC (facultatif)', duree: '5 minutes',
      intro: 'Les deux PC partagent ensuite les patients et l’agenda. Ils doivent être sur le même réseau. Installer d’abord le logiciel sur le deuxième PC : chapitre 1.',
      etapes: [
        { ou: 'pc', t: 'Ouvrir l’association', d: 'Sur <b>les deux PC</b> : <b>Paramètres</b>, <b>« Synchronisation »</b>, puis <b>« Associer un PC… »</b>.', ecran: { aller: 'synchro', cible: '[data-pair]' } },
        { ou: 'pc', t: 'Relier les deux PC', d: 'Chaque PC affiche un code. Sur <b>un seul</b> des deux, choisir l’autre PC dans la liste, puis taper le code affiché <b>sur l’autre</b>.', note: 'L’autre PC n’apparaît pas : Paramètres › Synchronisation › « Réparer le pare-feu… », sur les deux PC.', ecran: { aller: 'pair', cible: '#pairList' } },
      ] },
    { id: 'tailscale', titre: 'Installer Tailscale, pour l’accès à distance', duree: '20 minutes',
      intro: 'Tailscale relie les téléphones au PC du cabinet quand on n’est pas sur son Wi-Fi. Inutile si les téléphones ne servent qu’au cabinet. Il faut <b>un seul compte pour tout le cabinet</b> : choisir une adresse Google, Microsoft ou Apple, et garder son mot de passe à portée de main. La formule gratuite de Tailscale est réservée à un usage non commercial : pour un cabinet, voir ' + A('https://tailscale.com/pricing', 'les formules et leurs prix') + '.',
      etapes: [
        { ou: 'pc', t: 'Ouvrir la page de Tailscale', d: 'Dans le logiciel : <b>Paramètres</b>, <b>« Téléphones »</b>, puis cliquer sur <b>tailscale.com/download</b>. Ou cliquer directement ici : <b>' + A(GUIDE_LIENS.tsPc.url, 'tailscale.com/download') + '</b>.', ecran: { aller: 'tailscale', cible: '[data-ts-dl], #tsBox .ok-notice, [data-ts-re]' } },
        { ou: 'pc', t: 'Télécharger Tailscale', d: 'Cliquer sur <b>« Download Tailscale for Windows »</b>, puis ouvrir le fichier téléchargé.', dessin: pc('Edge', CHAMP('tailscale.com/download'), H('Download Tailscale'), B('Download Tailscale for Windows', 1)) },
        { ou: 'pc', t: 'Installer Tailscale', d: 'Accepter les conditions, cliquer sur <b>« Install »</b>. Si Windows demande l’autorisation d’apporter des modifications, répondre <b>« Oui »</b>.', dessin: pc('Tailscale Setup', CH('I agree to the license terms'), D(B('Install', 1), G('Close'))) },
        { ou: 'pc', t: 'Se connecter', d: 'Une page Internet s’ouvre. Sinon : en bas à droite de l’écran, près de l’heure, cliquer sur la petite flèche <b>^</b>, faire un <b>clic droit</b> sur l’icône de Tailscale (des points), puis <b>« Log in »</b>.', dessin: pc('Près de l’heure', LIG('Log in…', 1), LIG('Preferences'), LIG('Exit')) },
        { ou: 'pc', t: 'Choisir le compte du cabinet', d: 'Cliquer sur la marque du compte choisi (Google, Microsoft ou Apple), puis taper son adresse et son mot de passe. <b>Noter ce compte</b> : le même servira sur tous les téléphones.', dessin: pc('Tailscale', H('Log in'), G('Sign in with Google', 1), G('Sign in with Microsoft'), G('Sign in with Apple')) },
        { ou: 'pc', t: 'Accepter ce PC', d: 'Cliquer sur <b>« Connect »</b>. Le PC est relié.', dessin: pc('Tailscale', H('Connect device'), T('Ce PC va rejoindre votre réseau.'), D(B('Connect', 1))) },
        { ou: 'pc', t: 'Laisser Tailscale toujours actif', d: 'Clic droit sur l’icône de Tailscale, près de l’heure. <b>« Preferences »</b>, puis <b>« Run unattended »</b>. Répondre <b>« Yes »</b>. Tailscale restera actif même si personne n’a ouvert de session sur le PC.', dessin: pc('Près de l’heure', LIG('Preferences ›'), LIG('✓ Run unattended', 1)) },
        { ou: 'pc', t: 'Empêcher la déconnexion au bout de 6 mois', d: 'Tailscale déconnecte chaque appareil après 180 jours. Pour l’éviter : ouvrir <b>' + A('https://console.tailscale.com/admin/machines', 'console.tailscale.com/<wbr>admin/machines') + '</b>, cliquer sur <b>« ⋯ »</b> au bout de la ligne du PC, puis sur <b>« Disable key expiry »</b>.', note: 'À refaire pour chaque téléphone, une fois qu’il est ajouté.', dessin: pc('Edge', CHAMP('console.tailscale.com/admin/machines'), T('<b>PC du cabinet</b> · Connected · ⋯'), LIG('Edit machine name…'), LIG('Disable key expiry', 1)) },
        { ou: 'pc', t: 'Vérifier', d: 'De retour dans le logiciel, <b>Paramètres › Téléphones</b> doit afficher <b>« ✓ Tailscale est actif sur ce PC »</b>. Sinon, cliquer sur « Vérifier à nouveau ».', ecran: { aller: 'tailscale', cible: '#tsBox', fait: true } },
        { ou: 'tel', t: 'Viser le QR code de Tailscale', d: 'Ouvrir l’<b>appareil photo</b> du téléphone et viser le carré qui convient, <b>Android</b> ou <b>iPhone</b>, sans prendre de photo. Un lien apparaît : le toucher.', qr: ['tsAndroid', 'tsIphone'] },
        { ou: 'tel', t: 'Installer Tailscale sur le téléphone', d: 'La page de Tailscale s’ouvre dans le <b>Play Store</b> (Android) ou l’<b>App Store</b> (iPhone). Toucher <b>« Installer »</b> ou « Obtenir ».', dessin: tel('Play Store', H('Tailscale'), T('Tailscale Inc.'), B('Installer', 1)) },
        { ou: 'tel', t: 'Ouvrir Tailscale', d: 'Ouvrir l’application, puis toucher <b>« Get Started »</b>.', dessin: tel('Tailscale', H('Tailscale'), T('Bienvenue'), B('Get Started', 1)) },
        { ou: 'tel', t: 'Accepter la connexion VPN', d: 'Le téléphone demande d’ajouter une connexion <b>VPN</b> : toucher <b>« OK »</b> (Android) ou <b>« Autoriser »</b> (iPhone, avec le code du téléphone). C’est ce qui relie le téléphone au cabinet. Accepter aussi les notifications.', dessin: tel('', H('Demande de connexion'), T('Tailscale souhaite configurer une connexion VPN.'), D(G('Annuler'), B('OK', 1))) },
        { ou: 'tel', t: 'Se connecter avec le même compte', d: 'Toucher <b>« Sign in with Google »</b>, ou <b>« Sign in with other »</b> pour un compte Microsoft ou Apple (« Log in » sur iPhone). Choisir <b>le même compte que sur le PC</b>.', dessin: tel('Tailscale', B('Sign in with Google', 1), G('Sign in with other')) },
        { ou: 'tel', t: 'Vérifier que Tailscale est activé', d: 'L’interrupteur du haut doit être activé et le PC du cabinet visible dans la liste. Laisser Tailscale activé. Répéter les étapes 10 à 15 sur chaque téléphone.', dessin: tel('Tailscale', SW('Connected', 1), LIG('PC du cabinet'), LIG('Ce téléphone')) },
      ] },
    { id: 'sms', titre: 'Installer l’application SMS', duree: '20 minutes',
      intro: 'Un téléphone <b>Android</b> (pas un iPhone) envoie les SMS du cabinet : on l’appelle le <b>Tel SMS</b>. Il lui faut une carte SIM avec des SMS, le <b>Wi-Fi du cabinet</b>, et un chargeur : il reste allumé et branché au cabinet. Faire ce chapitre devant le PC, le téléphone en main.',
      etapes: [
        { ou: 'pc', t: 'Afficher les QR codes', d: 'Dans le logiciel : <b>Paramètres</b>, <b>« Téléphones »</b>, puis <b>« Installer ou connecter l’appli SMS… »</b>.', ecran: { aller: 'telephones', cible: '[data-tel-qrsms]' } },
        { ou: 'pc', t: 'Repérer le QR code 1', d: 'Deux carrés s’affichent : <b>« 1. Installer »</b> et <b>« 2. Connecter »</b>. Laisser cette fenêtre ouverte. Le code est valable 10 minutes : ensuite, fermer la fenêtre et la rouvrir.', ecran: { aller: 'sms', cible: '.sms-qr figure:first-child .tel-qr' }, papier: EXEMPLE },
        { ou: 'tel', t: 'Viser le QR code 1', d: 'Ouvrir l’<b>appareil photo</b> du téléphone et viser le carré <b>1</b>, sans prendre de photo. Un lien apparaît : le toucher.', papier: 'Le PC n’est pas à côté ? Le QR code « Application SMS » de la page « Tous les téléchargements » donne le même fichier : passer ensuite à l’étape 5.', garde: '.sms-qr figure:first-child .tel-qr', dessin: VISER('Ouvrir le lien') },
        { ou: 'tel', t: 'Toucher « Installer »', d: 'La page « Appli SMS du cabinet » s’ouvre. Toucher <b>« Installer »</b>. Si le téléphone propose plusieurs navigateurs, choisir <b>Chrome</b>.', dessin: tel('Chrome', H('Appli SMS du cabinet'), B('Installer', 1)) },
        { ou: 'tel', t: 'Accepter le téléchargement', d: 'Chrome prévient que le fichier peut être dangereux, comme pour toute application hors du Play Store. Toucher <b>« Télécharger quand même »</b>.', dessin: tel('Chrome', H('Ce fichier peut être dangereux'), T('LBK-Rappels-SMS.apk'), D(G('Annuler'), B('Télécharger quand même', 1))) },
        { ou: 'tel', t: 'Ouvrir le fichier', d: 'Le téléchargement fini, toucher <b>« Ouvrir »</b>. Le message a disparu ? Faire glisser le haut de l’écran vers le bas et toucher le fichier téléchargé.', dessin: tel('Chrome', N('Fichier téléchargé'), T('LBK-Rappels-SMS.apk'), L('Ouvrir', 1)) },
        { ou: 'tel', t: 'Autoriser Chrome à installer', d: 'La première fois, le téléphone refuse. Toucher <b>« Paramètres »</b>, activer <b>« Autoriser cette source »</b>, puis revenir en arrière.', dessin: tel('Installer des applis inconnues', T('<b>Chrome</b>'), SW('Autoriser cette source', 1)) },
        { ou: 'tel', t: 'Installer', d: 'Toucher <b>« Installer »</b>. Si Play Protect prévient qu’il ne connaît pas l’application, toucher <b>« Plus de détails »</b>, puis <b>« Installer quand même »</b>. Les mots changent un peu selon les téléphones.', note: 'Aucun bouton pour continuer ? Ne pas désactiver Play Protect : demander à la personne qui s’occupe du logiciel.', dessin: tel('', H('LBK Rappels SMS'), T('Voulez-vous installer cette application ?'), D(G('Annuler'), B('Installer', 1))) },
        { ou: 'tel', t: 'Ouvrir l’application', d: 'Toucher <b>« Ouvrir »</b>. À la question sur les notifications, toucher <b>« Autoriser »</b>.', dessin: tel('', H('LBK Rappels SMS'), T('Application installée.'), D(G('OK'), B('Ouvrir', 1))) },
        { ou: 'tel', t: 'Autoriser l’envoi de SMS', d: 'Toucher <b>« Autoriser l’envoi de SMS »</b>, puis <b>« Autoriser »</b>.', note: 'Le téléphone répond « Paramètre restreint » ? Voir le chapitre « En cas de souci ».', dessin: tel('LBK Rappels SMS', T('✗ Envoi de SMS non autorisé'), G('Autoriser l’envoi de SMS', 1), G('Ne jamais mettre cette appli en veille')) },
        { ou: 'tel', t: 'Empêcher la mise en veille', d: 'Toucher <b>« Ne jamais mettre cette appli en veille »</b>, puis <b>« Autoriser »</b>. Sans cela, le téléphone arrêterait l’application au bout d’un moment.', dessin: tel('LBK Rappels SMS', T('✓ Envoi de SMS autorisé'), G('Ne jamais mettre cette appli en veille', 1)) },
        { ou: 'tel', t: 'Autoriser l’alerte sonore', d: 'Si le bouton est présent, toucher <b>« Autoriser l’alerte sonore et plein écran »</b>, activer l’interrupteur, puis revenir en arrière. Le téléphone sonnera s’il attend une réponse.', dessin: tel('LBK Rappels SMS', T('✓ Envoi de SMS autorisé<br>✓ Jamais mise en veille'), G('Autoriser l’alerte sonore et plein écran', 1)) },
        { ou: 'pc', t: 'Repérer le QR code 2', d: 'Sur le PC, la fenêtre est toujours ouverte. Le carré de droite, <b>« 2. Connecter »</b>, relie le téléphone au logiciel.', ecran: { aller: 'sms', cible: '.sms-qr figure:last-child .tel-qr' }, papier: EXEMPLE },
        { ou: 'tel', t: 'Relier le téléphone au PC', d: 'Dans l’application, descendre un peu et toucher <b>« Scanner le QR code du PC »</b>. Viser le carré <b>2</b>. Le PC affiche « Appli SMS connectée ».', garde: '.sms-qr figure:last-child .tel-qr', dessin: tel('LBK Rappels SMS', H('Connexion au PC'), B('Scanner le QR code du PC', 1)) },
        { ou: 'tel', t: 'Vérifier la liaison', d: 'En haut de l’application, on doit lire <b>« ✓ Liaison directe : les SMS partent aussitôt »</b>. La case « Envoi automatique activé » doit être cochée.', dessin: tel('LBK Rappels SMS', `<div class="gd-note gd-cible">Envoi automatique : activé<br>✓ Liaison directe</div>`, CH('Envoi automatique activé')) },
        { ou: 'tel', t: 'Xiaomi, Redmi ou Poco : un réglage de plus', d: 'Ouvrir les <b>Paramètres du téléphone</b>, <b>« Applis »</b>, puis LBK Rappels SMS. Activer <b>« Démarrage automatique »</b>, et choisir <b>« Aucune restriction »</b> dans la partie batterie. Sur Samsung : Paramètres, Batterie, « Applis jamais en veille ».', dessin: tel('Infos sur l’appli', T('<b>LBK Rappels SMS</b>'), SW('Démarrage automatique', 1), LIG('Batterie : aucune restriction')) },
        { ou: 'pc', t: 'Activer les rappels', d: 'Dans le logiciel : <b>Agenda</b>, <b>Rappels</b>, <b>« Envoi »</b>. Cocher <b>SMS</b>, choisir l’heure, puis <b>« Enregistrer »</b>.', ecran: { aller: 'rappels', cible: '#rpSms' } },
        { ou: 'pc', t: 'Envoyer un SMS de test', d: 'Au même endroit, cliquer sur <b>« Envoyer un SMS de test… »</b> et taper son propre numéro. Le SMS doit arriver en moins d’une minute.', ecran: { aller: 'rappels', cible: '[data-testsms]' } },
      ] },
    { id: 'telephones', titre: 'Connecter le téléphone d’un kiné', duree: '5 minutes par téléphone',
      intro: 'Pour voir l’agenda, les patients et la messagerie sur son téléphone, Android ou iPhone. Le téléphone doit être au <b>Wi-Fi du cabinet</b>. Pour s’en servir aussi à l’extérieur, installer d’abord Tailscale : chapitre 3.',
      etapes: [
        { ou: 'pc', t: 'Ouvrir l’association', d: 'Dans le logiciel : <b>Paramètres</b>, <b>« Téléphones »</b>, puis <b>« Associer un téléphone… »</b>.', ecran: { aller: 'telephones', cible: '[data-tel-pair]' } },
        { ou: 'pc', t: 'Choisir le bon QR code', d: 'À gauche, le carré <b>Android</b>. À droite, celui de l’<b>iPhone</b> : dans la liste dessous, choisir <b>« Partout, avec Tailscale »</b> si Tailscale est installé. Laisser cette fenêtre ouverte : le code est valable 10 minutes.', ecran: { aller: 'assoc', cible: '.tel-deux .tel-qr' }, papier: EXEMPLE },
        { ou: 'tel', t: 'Viser le QR code', d: 'Ouvrir l’<b>appareil photo</b>, viser le carré de son téléphone, puis toucher le lien qui apparaît. Il doit s’ouvrir dans <b>Chrome</b> sur Android, dans <b>Safari</b> sur iPhone.', garde: '.tel-deux .tel-qr', dessin: VISER('Ouvrir le lien') },
        { ou: 'tel', t: 'Associer', d: 'Le code est déjà rempli. Toucher <b>« Associer »</b>.', dessin: tel('Associer ce téléphone', CHAMP('1 2 3 4 5'), B('Associer', 1)) },
        { ou: 'tel', t: 'Android : autoriser le réseau local', d: 'Chrome demande l’accès aux appareils du réseau local : toucher <b>« Autoriser »</b>. Cette question n’apparaît pas sur iPhone.', dessin: tel('Chrome', H('Accéder aux appareils de votre réseau local ?'), D(G('Bloquer'), B('Autoriser', 1))) },
        { ou: 'tel', t: 'Android : installer l’application', d: 'Toucher <b>« Installer l’application »</b>, puis <b>« Installer »</b>. L’icône apparaît avec les autres applications. L’étape suivante ne concerne que l’iPhone.', dessin: tel('Téléphone associé', T('✅ Ce téléphone est associé.'), B('Installer l’application', 1), G('Continuer')) },
        { ou: 'tel', t: 'iPhone : ajouter l’icône', d: 'Dans Safari, toucher <b>Partager</b> (le carré avec une flèche vers le haut), puis <b>« Sur l’écran d’accueil »</b> et <b>« Ajouter »</b>. Ouvrir ensuite l’application par son icône.', dessin: tel('Safari', LIG('Copier'), LIG('Ajouter aux favoris'), LIG('Sur l’écran d’accueil', 1)) },
        { ou: 'tel', t: 'Choisir un code', d: 'À la première ouverture, choisir un code à 4 chiffres et le taper deux fois. Il protège les données des patients si le téléphone est perdu : éviter 1234 ou une année de naissance.', dessin: tel('Les Baux Kinés', H('Choisissez un code à 4 chiffres'), CHAMP('• • • •', 1), T('1 2 3 · 4 5 6 · 7 8 9 · 0')) },
        { ou: 'tel', t: 'Dire à qui est le téléphone', d: 'Ouvrir l’application et toucher <b>« Qui utilise ce téléphone ? »</b>, puis choisir son nom. L’agenda affiché sera le sien.', dessin: tel('Les Baux Kinés', LIG('Qui utilise ce téléphone ? <b>Choisir</b>', 1), T('Agenda · Patients · Messagerie')) },
        { ou: 'tel', t: 'Activer les notifications', d: 'En bas de l’accueil, toucher <b>« Notifications »</b> et accepter : le téléphone prévient des changements du jour. À côté, <b>« Verrouillage »</b> permet de changer le code, ou d’utiliser son empreinte.', dessin: tel('Les Baux Kinés', LIG('Scanner vers le PC'), LIG('Notifications : à activer', 1), LIG('Verrouillage')) },
        { ou: 'tel', t: 'Essayer hors du cabinet', d: 'Si Tailscale est installé : couper le Wi-Fi du téléphone, vérifier que Tailscale est activé, puis ouvrir l’application. L’agenda doit s’afficher. Remettre ensuite le Wi-Fi.', dessin: tel('Réglages', SW('Wi-Fi', 1, false), SW('Tailscale (VPN)', 0)) },
      ] },
  ];
})());
// Le bon réflexe quand quelque chose bloque
const GUIDE_SOUCIS = gdPropre([
  ['Le QR code ne marche plus', 'Il est valable 10 minutes et une seule fois. Fermer la fenêtre du PC et la rouvrir : un nouveau code s’affiche.'],
  ['L’appareil photo ne lit pas le QR code', 'Nettoyer l’objectif, reculer un peu. Sur certains téléphones, il faut l’application « Scanner » ou Google Lens.'],
  ['Le téléphone ne trouve pas le PC', 'Vérifier que le téléphone est au Wi-Fi du cabinet (pas en 4G/5G, ni sur un Wi-Fi « invité »), que le PC est allumé et que le logiciel est ouvert. Ensuite : Paramètres › Synchronisation › « Réparer le pare-feu… », et répondre « Oui » à Windows.'],
  ['« Paramètre restreint » sur le Tel SMS', 'Paramètres du téléphone › Applis › LBK Rappels SMS. Toucher ⋮ en haut à droite, puis « Autoriser les paramètres restreints ». Revenir dans l’application et recommencer.'],
  ['L’application SMS téléchargée reste bloquée', 'Le lien s’est ouvert dans un autre navigateur. Installer Chrome, puis viser à nouveau le QR code 1.'],
  ['Les SMS ne partent pas', 'Le Tel SMS doit être allumé, branché et au Wi-Fi. Ouvrir LBK Rappels SMS et lire les lignes du haut : toute ligne avec ⚠ ou ✗ est à régler avec le bouton juste dessous.'],
  ['« PC injoignable » hors du cabinet', 'Ouvrir Tailscale sur le téléphone et l’activer. S’il demande de se reconnecter, utiliser le compte du cabinet. Vérifier aussi que le PC du cabinet est allumé.'],
  ['Changer de téléphone', 'Sur le PC : Paramètres › Téléphones, « Retirer » l’ancien, puis associer le nouveau. Un téléphone perdu doit être retiré tout de suite.'],
  ['Une nouvelle version est proposée', 'Cliquer sur le bouton de mise à jour : rien à réinstaller, les données sont gardées. L’application SMS et l’application mobile suivent.'],
]);
// Mots à connaître (manuel seulement)
const GUIDE_MOTS = gdPropre([
  ['Cliquer', 'Appuyer une fois sur le bouton gauche de la souris. « Clic droit » : le bouton droit. « Double-clic » : deux fois, vite, à gauche.'],
  ['Toucher', 'Appuyer brièvement du doigt sur l’écran du téléphone.'],
  ['QR code', 'Un carré rempli de petits points. L’appareil photo du téléphone le lit et ouvre la bonne page.'],
  ['Navigateur', 'Le programme pour aller sur Internet : Edge ou Chrome sur le PC, Chrome ou Safari sur le téléphone.'],
  ['Wi-Fi du cabinet', 'Le réseau sans fil de la box du cabinet. Son nom et son mot de passe sont souvent écrits sur la box.'],
  ['Tel SMS', 'Le téléphone Android qui envoie les SMS du cabinet.'],
  ['Tailscale', 'Une application qui relie, de façon protégée, les téléphones au PC du cabinet depuis l’extérieur.'],
]);
