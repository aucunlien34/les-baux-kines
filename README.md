# Les Baux Kinés

Application Windows de création de contrats de remplacement de masseur-kinésithérapeute (remplaçant libéral), d'après le **contrat-type du CNOMK, version du 28/03/2023**.

## Utilisation
- `dist/LesBauxKines-Installation-<version>.exe` (≈ 0,5 Mo) : **installateur et mise à jour**, pour le compte Windows courant, sans droits administrateur.
  - Installe dans `%LOCALAPPDATA%\Programs\Les Baux Kinés`, avec raccourci menu Démarrer (et Bureau en option), et l'inscrit dans « Applications installées ».
  - Mise à jour : il suffit de lancer le nouvel installateur. Il ferme l'application si elle est ouverte, **sauvegarde les données** dans `%APPDATA%\Les Baux Kinés\Sauvegardes` (10 dernières), puis remplace les fichiers de l'application. Si le remplacement échoue, l'ancienne version est remise en place.
  - Désinstallation : depuis Paramètres Windows → Applications. Les PDF ne sont jamais supprimés, et les données sont conservées sauf si on demande leur suppression.
  - Options : `/silent` (installation sans fenêtre) ; `LBK_SETUP_TEST=<dossier>` redirige tout (dossiers, raccourcis, registre `…_TEST`) pour les tests.
- `dist/LesBauxKines-portable-<version>.zip` : version portable (dossier à dézipper, puis lancer `Les Baux Kinés.exe`).
- Prérequis : Microsoft Edge WebView2 (inclus dans Windows 11, installé avec Edge sur Windows 10). S'il manque, l'application propose le lien de téléchargement Microsoft.

Données (annuaire, historique, conditions mémorisées, paramètres) : `%APPDATA%\Les Baux Kinés\les-baux-kines-data.json` (+ `.bak`).
Export et restauration depuis **Paramètres**.

Conditions (rétrocession, délai de versement, rayon, clause pénale, conciliation, lieu, signatures) mémorisées à chaque PDF généré, par binôme titulaire/remplaçant puis par titulaire, et reprises au contrat suivant.

Contrats (depuis 1.8.8) : `<Bureau>\rempla <surnom remplaçant> pour <surnom titulaire> <Mois> <AA> - à signer.pdf` (`fileNameFor` : mois et année du début, prénom si pas de surnom ; avant : `AAAA-MM-JJ - REMPLA <titulaire> par <remplaçant>`). Version signée : même nom suivi de « - signé ».
Depuis 1.7.4, **aucun dossier n'est créé** : contrats générés et contrats signés (importés ou scannés par le téléphone) sont posés sur le Bureau (`S.info.desktop`, `LBK_DESKTOP_DIR` en test). L'utilisateur les range ensuite lui-même. L'Historique les retrouve sur le Bureau et dans le dossier de rangement facultatif (Paramètres, ou fiche du titulaire) : « Retrouvé ? » / « Localiser… ». Un fichier signé choisi qui est déjà sur le Bureau est rattaché sans copie. Le dossier doublon (Paramètres), s'il est défini, reçoit toujours une copie.
Historique : les contrats dont la date de fin est passée sont **archivés automatiquement** dans la section repliable « Contrats archivés ». Ce classement est calculé à l'affichage : les données ne changent pas, et il n'y a donc rien à synchroniser.

## Modules
- **Planning des absences** (`renderer/planning.js`) : absences des titulaires (`data.absences`) + contrats ; agenda et liste par mois, PDF (2 mois par page en portrait, ou 1 mois par page en paysage si plus de 4 absences le même jour). Agenda en semaine complète : samedi et dimanche en colonnes étroites (numéro et férié seulement, ni absences ni vacances, pas de clic) ; une semaine réduite au week-end du mois est affichée en hauteur réduite. Au calendrier, titulaires et remplaçants sont désignés par leur `surnom` (facultatif, fiche de la personne), sinon « Prénom N. » (`nomCourt`). La prochaine absence non remplacée est proposée dans le contrat. Une absence peut être marquée « Remplacement pourvu » quand le contrat a été fait hors de l'application (`pourvu`, `remplacantHors` facultatif) : elle compte alors comme entièrement couverte (`couvert: 'total'`) partout.
- **Week-end dans le contrat (1.8.7)** : case `#perWeekend` dans la période du contrat (fin un vendredi → dimanche, et inversement). Réglage `settings.contratWeekend` retenu ; `finContrat()` l’applique aux périodes venant d’une absence (`proposerAbsence`, `go('contrat', { debut, fin })`, puces d’absences). Les absences restent ramenées au vendredi (`finVendredi`).
- **Absences sur le week-end (1.8.9)** : l’éditeur d’absence garde une fin (ou un début) un samedi ou un dimanche ; la correction au démarrage (`absencesAuVendredi`) est supprimée. `finVendredi` ne sert plus qu’à `garderAbsence`. L’agenda n’affiche toujours rien dans les cases du week-end.
- **Remplaçant chez deux titulaires (1.9.0)** : signalé, jamais bloqué (`planning.js` : `engagementsRemplacants` = contrats + absences `pourvu` avec `remplacantHors` ; `cleRemplacant` reconnaît la fiche par id ou par nom/`nomCourt`/surnom ; `conflitsPour`, `conflitsRemplacants`). Bandeau `bandeauConflitsHTML()` sur l’accueil et le planning (cas non passés), alerte dans la période du contrat (`conflitsContrat`), fenêtre `ask` à la génération et à l’enregistrement d’une absence pourvue.
- **Pas de remplacement (1.9.1)** : absence `sansRemplacement: true` → `couvert: 'sans'` dans `periodesAbsence` (ou `'total'` si un contrat la couvre en partie). « À remplacer » = `aRemplacer(p)` (`aucun` ou `partiel`), utilisé par le badge de l’accueil, `absencesAVenir`, la liste et `planningMobile`. Agenda : classe `pl-sans` (téléphone : `pm-sans`). Exclusif avec `pourvu` dans l’éditeur.
- **Soins à domicile** (`renderer/domicile.js`) : demandes (`data.domiciles`), jours lundi → vendredi pris par les titulaires jusqu'à la fréquence ; « Je coche pour » est propre à chaque PC.
- **Agenda (2.0.0)** (`renderer/agenda.js`) : fichier séparé `agenda.json` (`agenda:load/save`, copie quotidienne `Sauvegardes\agenda AAAA-MM-JJ.json`, 60 jours), collections `patients`, `rdv`, `notes`, `messages`, `lus`, `supprimes`. Index en mémoire (`AGX`). Synchro par différences jointe aux échanges LAN (`agendaPaquet` / `agendaRecevoir`, repères dans le `localStorage` `lbk-agenda-marques`). Archivage des éléments de plus de `settings.agenda.archiveMois` (12) mois dans `Archives\agenda-archive-AAAA.json` (`agenda:archiver`). Réglages partagés `settings.agenda` (jours, heures, `horaires` par kiné, `materiels`, `masques`). Grille : `renderGrille` (`--ag-libre` : place laissée à droite des rendez-vous). Fenêtre de rendez-vous `ouvrirRdv` : dates multiples (`sel`), conflits par date (`pbDate`), acceptés au cas par cas (`accepte`). Impression patient `imprimerRdvPatient` (PDF dans « Rendez-vous patients »). Import CSV `renderer/agenda-import.js` (`AG_FORMATS` pour les formats connus).
- **Messagerie (2.0.0)** (`renderer/messagerie.js`) : messages dans `agenda.json` (`conv` = `tous` ou `a~b`), non lus par `lus`. Identité du PC : `settings.messagerieMoi` (propre au PC) ; du téléphone : `localStorage` `lbk-moi`.
- **Rappels (2.0.0)** (`renderer/rappels.js`) : réglages partagés `settings.rappels` (modèles, délai, heures, paquets de SMS), compte SMTP propre au PC `settings.rappelsMail` ; mot de passe chiffré DPAPI par l'hôte (`secret:set`, `secret-smtp.bin`), jamais renvoyé à l'interface ; envoi `mail:send` (`System.Net.Mail`, port 587 STARTTLS). Rendez-vous marqués `rappelMail` / `rappelSms`. SMS : `rpPaquetsSms` (premiers rendez-vous d'abord, paquet n libéré à `smsHeure + (n-1) × smsIntervalle`) ; le téléphone ouvre `sms:` avec le texte (action `rappelsSms` / `rappelSmsFait`). Patient `sansRappel` : jamais rappelé.

## Synchronisation entre PC (`renderer/sync.js`, `host/Reseau.cs`)
Méthode principale : PC associés par code à 5 chiffres (ECDH P-256 + preuve du code, 5 essais), échanges directs TCP 47812 chiffrés AES-256 + HMAC, découverte UDP 47811. Clés dans `%APPDATA%\Les Baux Kinés\reseau.json` (propre à chaque PC). Tests sur un seul PC : `LBK_LAN_TCP`, `LBK_LAN_UDP`, `LBK_LAN_ANNOUNCE=127.0.0.1:port` (en test, écoute limitée à 127.0.0.1).
Autre méthode : Dossier partagé du réseau (Paramètres → Synchronisation), fichier `les-baux-kines-partage.json` (+ `.bak`). Fusion fiche par fiche (champ `maj` posé automatiquement à l'enregistrement, la plus récente l'emporte), suppressions propagées via `supprimes`. Au démarrage, après chaque modification, toutes les 2 min et au retour sur la fenêtre. Les réglages de chaque PC (dossiers, ouverture PDF, mises à jour, « Je coche pour ») ne sont pas partagés ; seules les valeurs par défaut le sont (`SYNC.PARTAGES`). Toute nouvelle liste de données doit être ajoutée à `SYNC.COLL`.

## Passe-plat : fichiers entre PC (`renderer/transfert.js`, `Lan.EnvoyerFlux` / `RecevoirFlux` dans `host/Reseau.cs`)
Envoi de fichiers de toute taille à un PC associé. Ils arrivent sur son Bureau (`DossierReception`, `LBK_DESKTOP_DIR` en test).
- **Protocole** (port TCP 47812) :
  - le PC qui envoie ouvre une connexion. Il envoie une trame `{ t: "flux", id }`, avec l'en-tête scellé (nom, taille, n° de transfert) ;
  - le PC qui reçoit répond par un nonce scellé ;
  - les morceaux de 1 Mio suivent. Chaque trame contient IV (16) + données chiffrées AES-256-CBC + HMAC-SHA256 (32), et le HMAC porte sur nonce + n° du morceau + IV + données. Aucun morceau ne peut donc être rejoué, réordonné ou altéré ;
  - une trame vide marque la fin. La réponse scellée donne le nom final.
- **Mémoire** : rien n'est chargé en mémoire. La réception se fait dans un fichier caché `~lbk-….part`, renommé à la fin sans écraser, puis supprimé en cas d'échec ou d'annulation.
- **Dossiers** (1.8.2) :
  - `fs:lister` dresse la liste des fichiers et des sous-dossiers vides. Sont ignorés : les liens et jonctions, les fichiers cachés-système (desktop.ini, Thumbs.db) et les `~lbk-*.part` ;
  - chaque élément part dans son propre flux, et l'en-tête reçoit `groupe` (identifiant stable de l'envoi), `rel` (« Dossier/sous/fichier »), `repertoire` (sous-dossier vide, aucune donnée), `groupeNb`, `groupeIndex`, `groupeFichiers`, `groupeTotal` et `groupeAvant` ;
  - le PC qui reçoit choisit le dossier racine au premier élément (`RacineGroupe` : « Dossier (2) » si le nom est pris, jamais de fusion). Il le réutilise pour tout le groupe, y compris après « Reprendre ». Chaque segment de `rel` est assaini, et `..` est supprimé ; un contrôle final vérifie que la cible reste sous la racine ;
  - à l'écran, un dossier occupe une seule ligne, avec sa progression globale. Une annulation ou un échec permet de reprendre à l'élément interrompu.
  - Les deux PC doivent être en 1.8.2 ou plus. Une version plus ancienne poserait les fichiers à plat sur le Bureau.
- **Commandes** : `flux:envoyer` (`groupe` facultatif), `flux:annuler`, `dialog:pickFiles`, `dialog:chooseDir`, `fs:infos`, `fs:lister`.
- **Évènements** : `flux:progres` (envoi) et `flux:recu` (réception).
- **Glisser-déposer** : les fichiers et dossiers glissés n'importe où dans la fenêtre sont transmis à l'hôte par `chrome.webview.postMessageWithAdditionalObjects`. L'hôte lit leurs chemins (`CoreWebView2File.Path`, commande `fs:depot`). Le `drop` est toujours intercepté, sinon la fenêtre ouvrirait le fichier.
- **Limite** : les PC doivent être associés.

## Application mobile (`mobile/`, `host/Mobile.cs`, `renderer/telephone.js`)
Application web pour téléphone (iPhone et Android), **servie par le PC lui-même** sur le même port TCP 47812 que la synchronisation : `Reseau.cs` reconnaît une requête HTTP à ses premiers octets (`GET `, `POST`) et la confie à `MobileServer`. Aucun store, aucune installation de serveur. Sur iPhone, elle s'installe par Safari › Partager › « Sur l'écran d'accueil » (balises `apple-mobile-web-app-*`) ; sur Android, par Chrome › « Ajouter à l'écran d'accueil ». Elle se met à jour avec l'application PC.
- **Nom fixe** : `host/Mdns.cs` répond aux requêtes mDNS/Bonjour pour **`baux-kines.local`** (UDP 5353), avec l'adresse du PC sur le réseau du demandeur. L'icône de l'iPhone pointe vers `http://baux-kines.local:47812/` : elle survit aux changements d'adresse IP. Si plusieurs PC ont l'appli ouverte, chacun répond. En test, `LBK_MDNS_NAME=<nom>` (sinon pas de mDNS en test).
- **Association** : Paramètres › Application mobile › « Associer un téléphone » affiche un **code à 5 chiffres**, comme entre les PC (usage unique, 10 min, 5 essais), à taper dans l'appli du téléphone. Un QR code `…/#pair=<code>` est proposé en option. Le téléphone reçoit un jeton. Ce jeton est gardé dans le `localStorage` **et** dans l'adresse (`?k=`), car sur iPhone l'icône de l'écran d'accueil a un stockage séparé de Safari.
- **Téléphones partagés entre les PC** : la liste `telephones` (`{ id, name, tokenHash (SHA-256), pairedAt }`) fait partie des données synchronisées (`SYNC.COLL`). Elle est transmise au serveur par `mobile:setPhones` : un téléphone associé sur un PC est accepté par l'autre, et un retrait vaut pour tous. `telephones.json` n'est plus qu'un cache local. Les associations faites en 1.7.0 sont reprises au démarrage.
- **Reconnexion et mise à jour** : PC injoignable → nouvel essai automatique toutes les 5 s. Jeton refusé → saisie d'un nouveau code. L'appli du téléphone est servie par le PC (`Cache-Control: no-store`) : elle est donc toujours à la version du PC, et se recharge si elle voit une nouvelle version (`version` dans `/api/etat`).
- **Scan** : le téléphone photographie les pages, les réduit (2000 px au plus) et peut appliquer un rendu « document » (niveaux de gris, papier blanchi). Il envoie les JPEG à `POST /api/scan`. Le PC assemble le PDF (`MobileServer.JpegsEnPdf`, JPEG intégrés tels quels), puis le range comme contrat signé avec `importerSigne(c, src, { silencieux: true })`. **Rien n'est conservé sur le téléphone.**
- **Scan vers le Bureau** (scan libre, sans contrat) : `POST /api/scan` avec `{ bureau: true, pc, nom }`. Le PDF est déposé sur le Bureau, sans jamais écraser un fichier existant (« nom (2).pdf »), par la commande `bureau:deposer` (`deposerSurBureau` dans `telephone.js`). Si `pc` désigne un autre PC associé, le fichier lui est transmis par la synchro (message chiffré de type `fichier`, `Reseau.EnvoyerFichier` puis `RecevoirFichier`, qui émet l'évènement `lan:fichier`). En test, `LBK_DESKTOP_DIR` remplace le Bureau.
- **Soins à domicile** : `GET /api/etat` renvoie les demandes en cours avec le texte WhatsApp (`ficheWhatsApp`). Le lien `whatsapp://send?phone=…&text=…` utilise le portable du titulaire saisi dans sa fiche. Le champ `resume` (`resumeWhatsApp`) regroupe toutes les demandes non pourvues en un seul message (bouton « Résumé des demandes à pourvoir »).
- Photos : un `<input type="file">` neuf est créé à chaque appui (`choisirPhotos`), car sur iPhone (appli de l'écran d'accueil), un champ `capture` réutilisé ne rouvre plus l'appareil photo.
- **Planning (1.8.6)** : lecture seule. `etatMobile()` ajoute `planning` (`planningMobile()` : `periodesAbsence` de -3 à +18 mois, avec `court` = `nomCourt`, couleur, `couvert`, `pourvu`/`hors`, contrats `{debut, fin, court, nom}`, jours ouvrés ; plus `feries`, `vacances` et `aRemplacer`). Le téléphone ne fait que l’affichage (`ecranPlanning` : grille Lun→Dim comme le PC, barres hachurées si non remplacé, détail du jour touché, liste du mois, filtre par titulaire en `localStorage`).
- **Agenda, messagerie et rappels SMS (2.0.0)** : `POST /api/agenda` (`agendaMobile` : `jour`, `patients`, `rdv`, `enregistrer`, `statut`, `note`, `msg*`, `rappel*`). Accès hors du cabinet via Tailscale (`tailscale:etat` affiche l'adresse à utiliser) ; `app:eveil` empêche la veille du PC serveur.
- Les requêtes du téléphone sont traitées par l'interface du PC (évènement `mobile:request`, réponse par `lan:reply`).
- Limite : HTTP en clair sur le réseau local du cabinet, car le chiffrement du navigateur n'est disponible qu'en HTTPS.

## Zone de notification (arrière-plan)
La croix (`SC_CLOSE`, raison `UserClosing`) cache la fenêtre au lieu de fermer l'application. Une icône `NotifyIcon` reste dans la zone de notification, avec un menu « Ouvrir » et « Quitter ». Sont de vraies fermetures : un `WM_CLOSE` envoyé par un autre programme (ancien installateur), l'arrêt de Windows, la mise à jour (`Quitter()`) et `app:quit`. Relancer l'application signale l'instance existante par l'évènement nommé `<verrou>-afficher`, et la fenêtre cachée réapparaît. Le moteur WebView2 est lancé sans ralentissement des pages en arrière-plan (`--disable-background-timer-throttling`…). Le réglage `settings.resterActif` (vrai par défaut, propre à chaque PC) est transmis par `app:setTray`.

Démarrage avec Windows : valeur « Les Baux Kinés » = `"<exe>" --tray` dans `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`, réécrite à chaque lancement selon `settings.demarrageWindows` (vrai par défaut), par la commande `app:autostart`. Avec `--tray`, la fenêtre n'est pas montrée (`SetVisibleCore`), mais WebView2, la synchro et le serveur mobile démarrent. En test (`LBK_DATA_DIR`), la clé utilisée est `HKCU\Software\Les Baux Kines TEST\Run`. Le désinstalleur retire la valeur.

## Mises à jour automatiques
Au démarrage, l'application installée interroge l'API GitHub (`releases/latest` de ce dépôt, rien n'est envoyé). Si une version plus récente existe, elle affiche un bandeau avec les nouveautés. « Mettre à jour » télécharge l'archive portable (`LesBauxKines-portable-<version>.zip`) dans `%LOCALAPPDATA%Les Baux KinesMisesAJour`, vérifie sa taille et son empreinte SHA-256, sauvegarde les données, puis remplace les fichiers en place : chaque fichier occupé est renommé en `.old` (supprimé au démarrage suivant), avec retour en arrière en cas d'erreur. L'application se ferme et relance la nouvelle version. Depuis 1.5.2, pas d'installateur : les antivirus bloquaient son exécution. La version portable ouvre seulement la page de téléchargement.
Désactivable dans Paramètres → Mises à jour.

## Publier une nouvelle version
1. Modifier le numéro dans `host/VERSION` (ex. `1.3.0`). C'est la seule source du numéro de version, partagée par l'application et l'installateur.
2. Ajouter une section `## 1.3.0` dans `CHANGELOG.md`. Ce texte est affiché aux utilisateurs dans « Voir les nouveautés ».
3. Commiter, puis lancer `powershell -ExecutionPolicy Bypass -File host\release.ps1`. Le script construit, crée le tag, pousse et publie la *release* GitHub avec l'installateur et le zip portable.
4. Données : le format du fichier JSON doit rester **compatible avec les versions précédentes**. On ajoute des champs, on ne renomme pas et on ne supprime pas, et les valeurs par défaut se complètent dans `normalize()` (`renderer/app.js`).

Construction seule, sans publier : `powershell -ExecutionPolicy Bypass -File host\build.ps1` (résultat dans `dist/`).
Aucun outil à installer : compilateur C# de Windows (.NET Framework 4.8) + DLL WebView2 fournies dans `host/lib` (paquet NuGet Microsoft.Web.WebView2 1.0.4370.26).

## Structure
- `host/Setup.cs` : installateur / mise à jour / désinstallation (application embarquée en ressource `payload.zip`).
- `host/Program.cs` : hôte Windows (fenêtre WinForms + WebView2) : fichier de données, choix de dossiers, PDF via `Page.printToPDF`, raccourcis.
- `renderer/bridge.js` : pont `window.api` entre l'interface et l'hôte.
- `renderer/contrat-template.js` : **texte du contrat** (à mettre à jour si l'Ordre publie une nouvelle version).
- `renderer/calendar.js` : calendrier de sélection de période (jours fériés, périodes déjà sous contrat).
- `renderer/app.js` : écrans. Les tuiles de l'accueil sont déclarées dans le tableau `MODULES`.
- `build/icon.png` : icône source (`host/icon.ico` est générée par le script de construction).

## Ajouter un module (nouvelle tuile)
1. Dans `MODULES` (`renderer/app.js`), ajouter `{ id, titre, desc, icon, view: 'monModule' }` (ou retirer `soon: true` d'une tuile existante).
2. Dans `VIEWS`, ajouter `monModule: { titre: '…', render: renderMonModule }`.
3. Écrire `function renderMonModule(main) { main.innerHTML = '…'; }` (les données sont dans `S.data`, sauvegarde avec `persist()`).
4. Si le module a besoin de Windows (fichiers, dialogues…) : ajouter une commande dans `HandleCommand` (`host/Program.cs`) et sa fonction dans `renderer/bridge.js`.

Test sans toucher aux vraies données : variable d'environnement `LBK_DATA_DIR` (dossier de données alternatif).
