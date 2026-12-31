# Nouveautés

## 2.44.0

**Accès hors du cabinet sans Tailscale (option, désactivée)**
- Paramètres › Téléphones › **Sans Tailscale : votre nom de domaine**. Rien à installer ni à activer sur les téléphones ; aucun port à ouvrir sur la box.
- Le cabinet fournit son nom de domaine et un tunnel Cloudflare ; l’application lance le tunnel et vérifie la liaison.
- **Tutoriel** : Paramètres › Aide et tutoriels, chapitre 6 (compte, domaine, tunnel, téléphones).
- Demandes et réponses sont chiffrées entre le téléphone et le PC : le service du tunnel ne peut pas les lire. L’association d’un téléphone reste possible au cabinet seulement.
- Au cabinet, les téléphones Android passent toujours par le Wi-Fi. Tailscale reste utilisable.

## 2.43.0

**Chroniques**
- C’est le **rendez-vous** qui est chronique : case **↻ Chronique** dès le premier onglet du rendez-vous, nouveau ou existant. Il se reporte chaque semaine, même jour et même heure, jusqu’à sa date de fin, ou sans fin si elle est vide.
- Aussi au clic droit sur un rendez-vous : **Rendre chronique…**, sans fin (en un clic) ou jusqu’à une date.
- La case « chronique » de la fiche patient et le bandeau « Patients chroniques sans rendez-vous » sont supprimés.
- Notification après un rendez-vous chronique : elle ne remplit plus tout l’écran (ses boutons passent sous le texte).
- Repère **↻** plus visible sur le planning, devant l’heure, avec la date de fin au survol.

## 2.42.0

**Scans de l’application mobile**
- Rendu « document » : les **ombres** (main, téléphone, pli, éclairage de côté) sont effacées, le papier devient blanc partout. Les vignettes montrent le rendu envoyé.

**Matériel**
- Clic droit sur un rendez-vous › **Matériel…** : cocher ou retirer un matériel sans ouvrir le rendez-vous.
- « Choisir le matériel » : la liste n’est plus coupée par la fenêtre et défile jusqu’au dernier.

**Rendez-vous ouvert** : touche **Suppr** pour le supprimer, après confirmation (sans effet pendant la saisie dans un champ).

## 2.41.0

**Couleurs du planning au nuancier** (sur PC)
- Réglages de l’agenda › **Affichage** : **créneau ouvert**, **créneau fermé** et **rendez-vous sans matériel**, chacun avec son nuancier, « Autre… » et un aperçu. La première pastille remet la couleur de l’ambiance.
- Ces couleurs valent pour tous les PC. Les fonds se choisissent séparément en mode clair et en mode sombre.

## 2.40.0

**Couleurs du planning**
- Nouvelle ambiance **Azur** : rendez-vous sur fond bleu, matériels à leur couleur sur toute la case. Sur PC : **Paramètres › Ce PC** ; sur l’application mobile : **Couleurs**.
- **Couleur normale des rendez-vous** au choix : réglages de l’agenda › **Matériel**. Elle vaut pour tous les PC ; « Couleur de l’ambiance » la remet d’origine.
- Plus de hachures : heures non travaillées, absences et rendez-vous personnels en couleur unie.

**Plusieurs rendez-vous à la fois**
- Sur le planning, tracez un rectangle à la souris depuis un endroit libre (ou **Ctrl** + glisser). **Ctrl** + clic ajoute ou retire un rendez-vous.
- Déplacer tout le groupe en le glissant, ou par la barre du bas : déplacer, durée, annuler (chaque patient prévenu de ses seuls rendez-vous), supprimer.

**Photos des kinés**
- Annuaire › **Modifier** › **Photo** : importer, recentrer, agrandir. Visible sur le planning, l’annuaire, la messagerie et l’application mobile.

## 2.39.0

**Application mobile**
- Fiche du patient : **Modifier la fiche** (téléphones, e-mail, adresse, civilité, nom, prénom, naissance, kiné habituel, rappels).
- Plus de zoom de la page, ni en pinçant ni en touchant deux fois.

**Sur PC**
- Une fiche ouverte pendant qu’un téléphone ou l’autre PC la modifie n’efface plus ses changements à l’enregistrement.

## 2.38.0

**Trois ambiances de couleurs**, au choix : Provence, Bleu-vert, Lavande et miel
- Sur PC : **Paramètres › Ce PC**. Sur l’application mobile : **Couleurs**, sur l’accueil. Sur le Tel SMS : **Réglages**. Le planning garde son fond gris.

**Contacts par SIM, toutes applications confondues** (Tel SMS 1.15)
- Le Tel SMS compte les numéros différents contactés par chaque SIM dans le mois, à partir des sauvegardes de l’appli gratuite « SMS Backup & Restore » : **Réglages › Comptage des contacts**.
- Détail par jour et date du 250e contact, sur le téléphone et sur le PC (clic sur le compteur des rappels). Seuls des totaux sont transmis au PC.

**Tel SMS réorganisé**
- Accueil allégé ; historique à part, jour par jour, avec le nom des patients connus du logiciel.

## 2.37.0

**Notes du patient**, sur PC et sur téléphone
- Fiche du patient › **Notes** : ajouter autant de notes que voulu. Chacune porte la date du jour et le nom de son auteur.
- Une note modifiée indique « modifié le », avec la date du jour.
- L’ancien texte « Note » de la fiche est gardé, en tête de la liste.

## 2.36.1

- **Installation pas à pas** : les vrais QR codes de Tailscale (Android et iPhone) s’affichent dans l’étape. Les dessins ne montrent plus de faux QR code.
- **Paramètres › Aide et tutoriels › Téléchargements** : tous les liens, et un QR code pour ce qui s’installe sur un téléphone.
- **Manuels PDF** : liens cliquables, et une page « Tous les téléchargements » dans le manuel d’installation.

## 2.36.0

**Aide et tutoriels** (Paramètres)
- **Nouveau manuel d’installation** (PDF) : le PC, l’application SMS, Tailscale et les téléphones, étape par étape, avec des images.
- **Installation pas à pas à l’écran** : une étape à la fois, avec une flèche sur l’endroit où cliquer.
- Les deux manuels s’ouvrent depuis le logiciel, même sans Internet.

**Rendez-vous déplacés**
- Le patient (message automatique) et le kiné sont prévenus **une fois que le rendez-vous n’a plus bougé pendant une minute**, en un seul message. Remis à sa place entre-temps : aucun message.
- Message envoyé à la main : toujours tout de suite.

**Envoi des rappels SMS**
- **Heure de départ différente chaque jour** : jusqu’à un quart d’heure avant ou après l’heure réglée.
- **Envoi du soir** : dans la demi-heure qui précède l’heure réglée, jamais après.
- **Un rappel par minute et par SIM, à 10 secondes près.**

## 2.35.0

**Familles : un seul SMS par numéro et par jour**
- Plusieurs rendez-vous le même jour sur le même portable : un seul rappel, avec les prénoms et les heures (« Léa à 14 h, Tom à 14 h 30 »). Pareil pour les e-mails.
- « Envoyé », « reçu » ou « échec » est noté sur chaque rendez-vous.
- **Réglages de l’agenda › Messages aux patients** : nouveau message **« Rappel groupé (famille) »**, avec le mot clé {Rendez-vous}.
- **Carte SIM retenue par numéro** : si elle change, elle change pour toute la famille.

**Envoi des rappels**
- **Un rappel toutes les 30 secondes, une SIM puis l’autre**, au lieu d’un envoi en rafale. Les SMS demandés à la main partent toujours tout de suite.
- **Contacts de chaque SIM comptés par mois**, remis à zéro le 1er. L’alerte à 230 suit ce compte.

## 2.34.0

**Heures de travail et matériel** (clic droit sur le planning)
- **Clic droit en tête de colonne d’un kiné › « Modifier la journée… »** : réduire, agrandir, ajouter ou fermer un créneau, ou fermer la journée.
- **« Modifier les heures de travail… »** : seulement le créneau cliqué, avec « Fermer ce créneau » et le nombre de patients en même temps.
- **« Matériel… »** (ancien « Créneau ») : n’agit plus que sur le matériel, jamais sur les heures.
- **« Ce jour seulement »** par défaut, ou toutes les semaines. **Corrigé** : « Ce jour seulement » changeait les heures de toutes les semaines.
- Rendez-vous hors des nouvelles heures : ils restent, sont signalés, et peuvent être déplacés ou annulés.

**SMS**
- **Corrigé avec deux PC : un SMS reçu pouvait rester « remise en attente »**. L’accusé de réception ne se perd plus. Les deux PC doivent être en 2.34.0.
- **SIM utilisée** : petit numéro encadré à côté de chaque SMS (rappels, archive, appli mobile).
- **Contacts de chaque SIM sur 30 jours**, en haut de la fenêtre Rappels, avec les SMS du jour. Prévenu à 230 contacts, sans rien bloquer.
- **Nouveaux patients : la SIM qui a le moins de contacts.** Les autres gardent la leur.

## 2.33.1

**Trouver un créneau › Avec 2 kinés** (PC et appli mobile)
- Les associations **libres toutes les semaines passent en premier**, même si l’un des deux kinés suffirait seul.
- **« Voir les autres associations »** : plus aucune n’est cachée.

## 2.33.0

**Partage entre les deux PC** (les deux PC doivent être en 2.33.0)
- **Horaires des kinés** : ils pouvaient se perdre quand un autre réglage changeait sur l’autre PC. Chaque réglage est maintenant partagé séparément.
- Deux fiches d’un même kiné réunies : ses horaires et ses créneaux suivent la fiche gardée.

**Agenda**
- **Annuler** et **Rétablir** la dernière action : deux boutons côte à côte, ou Ctrl+Z et Ctrl+Y. Annuler une journée : clic droit en tête de colonne.
- La date ou la semaine est affichée en grand entre les flèches ; un clic ouvre le calendrier.
- Kiné affiché plus visible, à sa couleur.
- Un nom tapé dans la barre de recherche ressort aussi sur le planning. Barre vide pendant 5 secondes : on peut de nouveau taper directement sur le planning.
- Thème clair : fond gris au lieu de marron.

**Trouver un créneau**
- **« Solution idéale »** : un seul kiné pour toutes les séances, toutes les semaines. Affichée en premier (PC et appli mobile).
- Les horaires libres toutes les semaines sont entourés plus nettement.
- Patient, Kinés, Disponibilités, Séances et Matériel : chacun dans son cadre.

**Et aussi**
- **Secrétariat** : nom et téléphone dans l’Annuaire.
- Le téléphone qui envoie les SMS s’appelle **« Tel SMS »** partout.
- Les fenêtres ne sautent plus quand on clique ou qu’on supprime une ligne.

## 2.32.0

**Trouver un créneau › Par kiné** (PC et appli mobile)
- Un kiné, avec **tous ses jours et toutes ses heures disponibles** : seulement ceux qui peuvent prendre toutes les séances de la semaine.
- **« Voir aussi avec 2 kinés »** si besoin ; proposé d’office quand aucun kiné ne suffit seul.
- « Par jour » ne change pas.

**Dates bloquées, déplacées une par une** (PC)
- Les dates bloquées d’une série sont mises en évidence, avec la raison.
- **« Les déplacer une par une »** : le planning s’ouvre sur la semaine de chaque date, cliquez sur un horaire libre, il passe à la suivante. « Passer », « Ne pas prendre cette séance » ou « Arrêter » à tout moment.

## 2.31.0

**Trouver un créneau : « Par kiné » ou « Par jour »** (PC et appli mobile)
- **Par kiné** : des créneaux réguliers chaque semaine, avec le moins de kinés possible. D’abord les solutions **avec un seul kiné**, puis avec 2, puis avec 3.
- **Par jour** : chaque jour, tous les kinés qui ont un créneau libre, comme avant.
- Le choix est gardé d’une fois sur l’autre.

**Planning plus lisible**
- Thème clair : fond teinté, rendez-vous bien détachés.
- Thème sombre : planning éclairci, rendez-vous en clair.
- La **case entière du rendez-vous prend la couleur du matériel**, plus franche dans les deux thèmes.

**Appli mobile : une journée en PDF**
- Agenda › ⋯ › **« Journée en PDF, à partager »** : choisir le jour et le kiné, puis envoyer par WhatsApp, e-mail…
- Horaires, patients, téléphones, matériel et domiciles. Jamais le motif ; les notes seulement si la case est cochée.

**Doublons de patients**
- Listes triées par ordre alphabétique du nom.

**Sécurité**
- **Mises à jour signées** : l’application n’installe que les versions signées par l’éditeur.
- Les envois d’appareils inconnus sont limités en taille et en nombre.
- Appli SMS 1.14 (se met à jour depuis le PC) : elle n’accepte que l’adresse d’un PC du réseau privé, et demande confirmation avant de changer de PC.

## 2.30.0

**Plus de « Venu » à cocher**
- Un patient est considéré comme venu **tant qu’il n’est pas noté absent ou excusé**. Rien à marquer.
- Clic droit et fiche du rendez-vous : seulement **Absent** et **Excusé**. Un second clic retire l’absence.
- Appli mobile : la coche de présence disparaît du planning, et la fiche ne garde que Excusé et Absent.
- Les rendez-vous déjà marqués « Venu » sont repris tout seuls. Le compte des séances et des absences ne change pas.

## 2.29.0

**SMS : seul l’accusé de réception compte** (appli SMS 1.13, qui se met à jour depuis le PC)
- Un SMS parti **reste dans « À prévenir » jusqu’à sa remise au patient**, puis va dans l’archive. Aussi sur l’appli mobile.
- Sans accusé après 2 heures : **« remise inconnue »**. Le SMS n’est jamais renvoyé tout seul : le renvoyer, prévenir autrement ou retirer la ligne.
- La ligne part aussi quand le rendez-vous est passé (7 jours pour un message sans rendez-vous) : l’archive indique alors « remise inconnue ».
- La notification de chaque vague compte les SMS **remis**.

**Alerte si les SMS n’arrivent plus**
- 5 SMS de suite sans accusé par la même SIM : bandeau dans « À prévenir » et notification Windows.

**Passe-plat : documents reçus à traiter**
- Les **documents scannés avec un téléphone** apparaissent maintenant dans « Reçus », comme les fichiers des autres PC. La liste est gardée d’une ouverture à l’autre.
- Une **pastille** (barre du haut et accueil) indique le nombre de documents à traiter. La case **« Traité »** la fait baisser, puis disparaître.
- **Notification Windows** à chaque réception : « … vous a envoyé un document », avec le nom du kiné si son téléphone est identifié.
- **Dossier du passe-plat** au choix (Paramètres › Ce PC), à la place du Bureau. Les contrats signés restent sur le Bureau.

**Rappel plus court : 1 SMS au lieu de 2**
- Le texte proposé tient dans un seul SMS, même avec des noms longs ou accentués. Un texte personnalisé n’est pas modifié.

**Appli SMS**
- Un accusé illisible ou sans preuve de remise n’est plus compté comme « reçu ».
- Téléphone du patient éteint puis rallumé : la remise tardive est maintenant enregistrée.

## 2.28.0

**Mises à jour qui se propagent toutes seules** (PC associés, à partir de cette version)
- Dès qu’un PC du cabinet est à jour, **l’autre PC l’apprend et se met à jour seul**, quand personne ne s’en sert depuis 5 minutes et qu’aucune saisie n’est en cours. Un bandeau permet de le faire tout de suite.
- La fenêtre revient comme elle était : cachée si elle était cachée.
- « Ignorer cette version » est respecté.

**Téléphone des SMS** (appli SMS 1.12)
- Il est prévenu aussitôt, interroge **tous les PC** et prend l’appli la plus récente, même si le PC auquel il est relié n’est pas encore à jour.
- Une mise à jour à confirmer est rappelée chaque jour sur le téléphone.

## 2.27.0

**SMS : chaque patient garde sa SIM** (appli SMS 1.11, qui se met à jour depuis le PC)
- Un téléphone à deux SIM n’alterne plus : **un patient reçoit toujours ses SMS du même numéro**. Le PC répartit les patients entre les SIM, sans aucun réglage.
- Il n’en change que si la SIM n’envoie plus (le patient retrouve ensuite la sienne), ou après deux SMS de suite non remis.
- **SMS de test** : un par SIM, pour vérifier les deux.

**SMS demandés à la main : tout de suite, sans question**
- Ils passent devant les rappels automatiques. **5 places par demi-heure** leur sont toujours gardées, sur l’ensemble des deux SIM.
- La fenêtre « Limite de SMS atteinte » disparaît, sur le PC et sur les téléphones. Pour un très gros envoi, les derniers SMS partent d’eux-mêmes dès qu’une place se libère.

**Planning**
- **Matériels plus contrastés** : couleur plus franche, bande à droite du rendez-vous et nom sur fond plein, aussi en mode sombre.

**Cabinet**
- **Nom du secrétariat** au choix (Réglages de l’agenda › Cabinet) : affiché dans la messagerie, les téléphones et l’historique, anciens rendez-vous compris.

**Appli SMS**
- Le **numéro de version** est affiché tout en haut.

## 2.26.0

**Téléphone à deux SIM** (appli SMS 1.10, qui se met à jour depuis le PC)
- **Correction** : les SMS restaient bloqués quand aucune SIM n’était choisie par défaut pour les SMS. L’appli indique maintenant elle-même la SIM à utiliser.
- **Deux fois plus de SMS par demi-heure** : les deux SIM servent à tour de rôle, sans aucun réglage. La limite (Rappels › Envoi) se règle par SIM.
- **Bascule automatique** : si une SIM n’envoie pas, le SMS repart aussitôt par l’autre. Une SIM qui échoue plusieurs fois est laissée de côté une heure.
- Les patients peuvent donc recevoir les messages de l’un ou l’autre numéro.

**SMS demandés sur l’autre PC** (PC associés)
- Le PC transmet tout de suite la demande à celui qui est relié au téléphone, et recommence seul après une coupure.
- **« Tester l’appli »** et **« Nettoyer les SMS du téléphone »** fonctionnent depuis les deux PC.

**Corrections de l’appli SMS**
- Un SMS qui échouait deux fois pouvait être noté envoyé.
- Le compteur de SMS du téléphone restait à zéro.

## 2.25.0

**Clic droit sur un rendez-vous**
- **« Imprimer… »** est maintenant dans le menu principal, et plus dans « Envoyer un message… ».

**Numéro ou e-mail manquant : à saisir au moment d’écrire**
- Les boutons SMS et e-mail restent cliquables. Une fenêtre demande le numéro ou l’e-mail, **« Enregistrer et envoyer »** le note dans la fiche du patient, puis l’envoi s’ouvre normalement.
- Valable partout où l’on écrit à un patient : clic droit, fiche du rendez-vous, fiche du patient, annulations, « À prévenir », chroniques, renouvellement d’ordonnance.
- Un numéro fixe déjà noté est gardé : le portable s’ajoute à côté.

## 2.24.0

**E-mails : un seul ordinateur envoie, l’autre peut reprendre** (PC associés)
- Option **« Envoyer les e-mails depuis cet ordinateur »** (Rappels › Compte e-mail). Cochée sur un PC, elle se décoche sur l’autre, qui lui confie ses e-mails.
- **Ordinateur en panne ou fermé** : « L’ordinateur … ne répond pas. Les e-mails ne seront pas envoyés. Reprendre l’envoi depuis cet ordinateur ? », avec un son. La question est posée à l’heure des rappels et lors d’un envoi manuel. Rien ne part sans réponse.
- **Brevo, Resend et Mailjet** : à choisir comme hébergeur dans le compte e-mail, avec leur clé API.
- **Compte e-mail** : réglé une fois, il est recopié sur les PC associés avec son mot de passe, par leur liaison chiffrée.
- Au retour de l’ordinateur absent, l’envoi reste sur celui qui a repris.

## 2.23.0

**Deux PC : si l’un tombe en panne, l’autre prend le relais** (PC associés dans Paramètres › Synchronisation)
- **Téléphone des SMS** (appli SMS 1.9) : il connaît tous les PC du cabinet et bascule seul, en moins d’une minute même après une coupure de courant.
- **Jamais deux fois le même SMS** : le téléphone retient ce qui est parti, même si le PC est tombé avant de le noter. Un SMS dont la réservation est restée sans réponse n’est plus perdu.
- **Appli mobile Android** : passe seule sur l’autre PC, aussi par Tailscale. iPhone : boutons vers l’autre PC si le premier ne répond plus.
- **PC manquant** : signalé en haut de l’écran (« ne répond pas » ou « fermé », avec l’heure), et par une notification s’il disparaît sans avoir été fermé. Rien ne s’affiche quand tout fonctionne : l’indicateur de synchronisation a disparu.
- Le téléphone des SMS n’est plus dit « non relié » quand il est relié à l’autre PC.

## 2.22.1

- **Réglages › Matériel** : les créneaux de chaque matériel sont repliés, avec leur nombre. Un clic les déplie.
- **Entrée** valide aussi l’annulation d’un rendez-vous. **Échap** (comme un clic à côté) prévient maintenant avant de perdre une saisie dans : créneau, absence, annulations, fiche d’un kiné, fusion, changement groupé et réglages des rappels.

## 2.22.0

**Homonymes du calendrier partagé** (« Alice M. » : Alice Modèle ou Alice Martinet ?)
- Un nom suivi par **plusieurs kinés**, ou avec **deux rendez-vous le même jour**, est signalé : liste des patients, fiche, et Doublons › Homonymes possibles. Rien n’est séparé tout seul.
- **Répartir…** : tous les rendez-vous de ce nom, à affecter un par un, par kiné ou d’un coup, entre autant de patients que nécessaire. Fiches à créer, à compléter ou existantes. « Annuler » remet tout.
- **Même patient** : ne le signale plus, sauf nouveau kiné.
- Ensuite, un nouveau rendez-vous va au patient déjà suivi par ce kiné ; dans le doute, il est mis à part et signalé.
- **Fusion** : les rendez-vous des deux fiches sont visibles. Plusieurs fiches possibles : aucune n’est choisie d’avance.

## 2.21.3

- **Créneaux** : jusqu’à 10 patients en même temps (6 auparavant), avec ou sans matériel.

## 2.21.2

- **Places par créneau** : clic droit › Ajouter ou Modifier le créneau, avec un matériel en groupe (piscine…) : le nombre de places se choisit pour ce créneau, chaque semaine ou ce jour seulement (les autres semaines ne changent pas). Aussi dans les réglages, par séance.
- **Matériel « en groupe »** : 5 places par défaut.

## 2.21.1

- **Planning au clavier** : ↑ montre le début de la journée, ↓ la fin (planning Chroniques compris). Espace revient à aujourd’hui.

## 2.21.0

**Patients**
- La liste montre le **téléphone** et l’**e-mail** (plus la date de naissance). Aucun moyen de contact : ligne en rouge pâle.
- **Doublons** : recherche automatique, puis fusion de deux fiches. Tout suit (rendez-vous, messages, chroniques, soins à domicile). Le numéro et l’e-mail gardés sont les derniers utilisés avec succès, au choix ; ce qui est écarté est écrit dans la note de la fiche. « Annuler » remet les deux fiches.
- **Import** : un patient ou un rendez-vous déjà connu n’est plus créé en double ; ses informations différentes sont ajoutées à sa fiche.

**Mon Rendez-vous Kiné : calendrier partagé (iCal)**
- Réglages de l’agenda › Calendriers partagés : un lien par kiné, ou pour tout le cabinet. Lu toutes les 15 minutes, jamais modifié.
- Les patients y sont « Prénom N. » ; **Rapprocher les patients** propose, à la demande, la fiche correspondante.
- Les rappels de ces rendez-vous restent envoyés par Mon Rendez-vous Kiné (réglable).

**Rendez-vous**
- Après la prise de rendez-vous, la confirmation reste 15 secondes et propose d’**envoyer les rendez-vous à venir** par SMS ou e-mail. Rien ne part tout seul.
- Annulé par le patient : **prévenir le kiné** (message et notification sur son téléphone), déjà coché pour aujourd’hui et demain.
- Annulation : « Masquer le rdv » est en bas à gauche.

**Affichage**
- Agenda, Patients, Chroniques : au même endroit dans les trois écrans, à droite.
- Zone de notification de Windows : plus d’icônes en trop laissées par un arrêt forcé.

## 2.20.0

**Rappels**
- **Au survol** : la date, l’icône SMS et l’icône téléphone donnent le numéro du patient, l’icône e-mail son adresse, son nom les deux.
- Un clic sur la date **ouvre le rendez-vous** ; le fermer ramène aux rappels.

**Rendez-vous annulé puis rétabli**
- Patient **pas averti** de l’annulation : il n’est plus « à prévenir », et le message en attente est retiré.
- Patient **averti** : il entre dans « À prévenir », groupe « Rendez-vous maintenus », jusqu’à ce que ce soit réglé.

**Annulation**
- La liste des annulations récentes, en haut de la fenêtre, est retirée : elles sont dans « Rappels ».

**Fenêtres**
- Les grandes fenêtres prennent la **hauteur de leur contenu** : le bouton de validation est juste sous la saisie. D’un onglet à l’autre, le haut de la fenêtre ne redescend pas.
- Les notifications ne recouvrent plus les boutons d’une fenêtre : elles s’affichent en bas au centre, et le clic passe au travers.

## 2.19.0

**Rappels › À prévenir**
- Une seule liste, rangée par **groupes à déplier** : « Absence Jules le 12/07/27 », « Annulations », « Rappels du lundi 13/07/27 »… Filtres SMS, E-mails et Secrétariat en haut.
- La case d’un groupe coche tous ses patients. Le compteur indique combien il en reste : « 2 sur 5 à prévenir ».
- Un patient qui attend un SMS et un e-mail pour le même rendez-vous n’a plus qu’une ligne.

**Archive rappels**
- Remplace « Annulations » et « Historique ». Chaque rappel traité y passe, sous le même groupe.
- Filtres : SMS, e-mail, téléphone, en personne, non envoyés, échecs, non prévenus.
- « Ouvrir » sur une absence : tous ses patients, et rétablir les rendez-vous.

**Messages**
- **{Mots clés}** : proposés pendant la saisie dès « { ». « {c » propose {Cabinet} et {Civilité}, « {ci » seulement {Civilité}. Majuscules et accents sont libres.
- Leurs valeurs et formats passent de « Envoi » à « Messages », derrière le bouton {Mots clés}.

**Planning, clic droit sur l’en-tête d’une colonne**
- **Afficher les annulés** : les rendez-vous masqués réapparaissent, barrés.
- « Bloquer une période » devient **Rdv personnel**.

## 2.18.0

**Annuler un rendez-vous**
- **Masquer le rdv** : nouveau bouton au-dessus d’« Annuler le rendez-vous ». Le rendez-vous est annulé et n’apparaît plus sur le planning ; il reste dans la fiche du patient. Remplace aussi « Effacer de l’agenda » au clic droit.

**Planning**
- **Recherche en tapant** : « DUP » met en évidence DUPOND, DUPUIS, LADUPERT, FREDUPE. Après une pause, la frappe suivante repart de zéro. **Échap** efface la mise en évidence.

**Dates et heures**
- Tous les rendez-vous peuvent être retirés, jusqu’au dernier.
- Corrigé : « Pointer sur le planning » puis « Voir les rdv pris » affichait un rendez-vous alors que rien n’avait été pointé.

**Rappels**
- Icônes alignées. L’avion en papier est remplacé par deux icônes, **SMS** et **e-mail**.
- Choix de la **raison** en haut de la colonne (rappel, annulation par le kiné…). Retour à « Tous » à la fermeture.

**Patients**
- Un clic sur le nom d’un patient ouvre sa fiche ; la fermer ramène là où on était. Sur le planning, le clic ouvre toujours le rendez-vous.

## 2.17.0

**Annuler un rendez-vous**
- Choix de l’étendue : ce rendez-vous seulement, **tous les rendez-vous de ce créneau**, ou **certains rendez-vous** (pendant X semaines, ou jusqu’à une date).
- Patient chronique : annuler tout le créneau arrête aussi le report automatique.
- Annulation par le cabinet : icônes **SMS**, **e-mail**, **en personne** et **par téléphone**, plusieurs à la fois. Rien de coché : le patient reste à prévenir. « Modifications du rdv » garde la trace de chaque moyen.

**Planning au clavier**
- **← →** : jour ou semaine d’avant, d’après. **↓** ou **Espace** : retour à aujourd’hui. Aussi pendant « Pointer sur le planning ».

**Fenêtres**
- Un clic en dehors **ferme** la fenêtre, avec une alerte si une saisie serait perdue. Seul le bouton « Masquer » la garde de côté.
- Fenêtre masquée pendant une prise de rendez-vous : ses rendez-vous apparaissent **en attente** sur le planning. Un clic dessus la rouvre.
- Un nouveau rendez-vous ouvre toujours une fenêtre neuve ; celle qui est masquée attend.

**Patients**
- **« + »** à côté des recherches de patient : nouvelle fiche, avec le nom déjà tapé.

## 2.16.0

**Clic droit sur un rendez-vous**
- Numéros de téléphone en grand, tout en haut. « Appeler » et « Copier le numéro » retirés.
- **Envoyer un message…** (remplace « Rappel ») regroupe aussi « SMS à compléter » et « Envoyer ses prochains rendez-vous ».
- **Déplacer…** : choisir sur le planning, ou trouver un créneau.
- « Fiche du patient » s’ouvre sur les coordonnées ; **Liste des rdv** ajoutée.

**Déplacer un rendez-vous répété**
- Si le patient a d’autres rendez-vous le même jour à la même heure, une liste à cocher propose de les déplacer aussi. Un clic en dehors ne déplace que celui choisi.
- Patient chronique : le report automatique suit le nouvel horaire.
- Le patient est ensuite prévenu par un seul message pour tous les rendez-vous déplacés.

**Patients prévenus**
- Sur le rendez-vous : icônes **SMS**, **e-mail** ou **secrétariat** (en personne, par téléphone). Pastille orange : en attente ; jaune : envoyé ; vert : reçu. Un e-mail s’arrête à « envoyé ».
- Rappels de la veille : coin **rouge** seulement si le patient n’a pas été prévenu.
- Rendez-vous annulé, patient pas prévenu : SMS, e-mail et secrétariat directement dans le bandeau orange.
- **Modifications du rdv** (remplace « Historique ») : prévenir du dernier changement, avec le texte adapté.
- **Annulations** : une seule fenêtre pour annuler et prévenir, boutons alignés pour chaque patient et pour les patients cochés.

**Planning**
- La date n’est affichée qu’une fois. Cabinet / Jour / Semaine et Agenda / Patients / Chroniques ont échangé leur place.
- Pointage : rendez-vous numérotés dans l’ordre des dates, et **« Voir les rdv pris »** pour passer d’un écran à l’autre sans rien perdre.
- Fiche patient : **« Nouveau rdv »** en premier, ouvert sur « Trouver un créneau ».
- Icône de note à la place du « + », numéros agrandis dans la fiche et au survol, « Envoi des rappels » ouvert directement.

**Téléphone du cabinet**
- Agenda › Réglages › Messages aux patients : **Nettoyer les SMS du téléphone** (plus de 7, 15 ou 30 jours, 3 mois, avant une date, tous). Seuls les SMS envoyés par l’appli sont effacés. À confirmer sur le téléphone. Demande l’appli SMS 1.8.

**Application mobile**
- Agenda à l’échelle : deux rendez-vous de même durée ont la même hauteur, et les quarts d’heure ne sont plus affichés.

## 2.15.0

**Fiche d’un rendez-vous**
- **Historique** (remplace « Rappel SMS ») : prise, déplacements, rappels, messages et annulations avec leur cause, avec la date, la personne et l’outil (PC ou téléphone). Les déplacements antérieurs à cette version n’y figurent pas.
- **Liste des rdv et Rappels** : le rappel du rendez-vous et la liste au même endroit.
- **Actions rapides** regroupées par ligne, avec **« Envoyer un SMS »** et **« Envoyer un e-mail »**.

**Messages aux patients**
- Agenda › Réglages › **Messages aux patients** : tous les textes réglables, dans deux catégories, SMS et E-mail, avec un exemple. Le même écran est dans Rappels › Messages.
- Choix du message à l’envoi : libre, rappel, prochains rendez-vous, ordonnance à renouveler.
- **Rendez-vous déplacé** : l’application propose de prévenir le patient. Réglable : proposer, automatique ou ne rien proposer. Aussi depuis le téléphone.
- Clic droit › **Rappel** : imprimer, SMS, e-mail, SMS et e-mail.
- Annulation par le cabinet : cause facultative, gardée dans l’historique, jamais dans le message.

**Corrigé**
- Planning : la bulle d’un patient restait parfois affichée après un changement d’écran.
- Application mobile : « Modifier / déplacer » ne répondait pas quand le rendez-vous était ouvert depuis une fiche patient, sans être passé par l’agenda.

**Mode d’emploi** illustré : `docs/Mode-d-emploi.pdf`.

## 2.14.2

- **Heure du rendez-vous : boutons − et +**, par 15 minutes, au-delà des horaires prévus (7 h 30 ou 21 h, par exemple). Sur le PC (rendez-vous, chronique, créneau ajouté, changement d’heure groupé) et dans l’application mobile. « Hors horaires du kiné » reste signalé, sans bloquer.
- Un rendez-vous pris hors des horaires **élargit la grille du planning**, uniquement pour la journée ou la semaine concernée.

## 2.14.1

- Application mobile : la tuile « Agenda » affiche le nombre de rendez-vous **du kiné actif**, et non de tout le cabinet. Ce nombre et les messages non lus se mettent à jour tant que l’accueil reste ouvert.
- Changements du jour même : le kiné est prévenu jusqu’à **30 minutes après l’heure du rendez-vous** ; au-delà, ni message ni notification.

## 2.14.0

**Planning**
- Au survol, un **cadre de 30 minutes** suit la souris et indique l’heure ; les rendez-vous déjà pris passent en surbrillance.
- Choisir un patient dans « Nouveau rendez-vous » ne dessine plus de rendez-vous en arrière-plan. L’avertissement « déjà pris à … » reste.
- Liste et recherche des patients par **ordre alphabétique**.

**Annulations**
- Par le cabinet : choix **« Ne pas prévenir »**.
- Par le patient : **motif facultatif**.
- Cocher « Prévenu » fait baisser aussitôt le nombre de patients à prévenir. « Tout sélectionner » dans « Soins annulés ».

**Changements du jour même**
- Annulation, déplacement ou nouveau rendez-vous du jour : le kiné concerné reçoit **un message dans sa messagerie**, sauf s’il a fait lui-même le changement.
- **Notification sur son téléphone**, même application fermée. À activer une fois sur chaque téléphone : application mobile › Notifications. Il faut l’application Android installée depuis GitHub ; pas disponible sur iPhone. Le texte est chiffré entre le PC et le téléphone.

**Rappels : « À prévenir »** (remplace « À envoyer »)
- Trois catégories, **SMS, E-mails et Téléphone**, avec le nombre en attente.
- Pour chaque patient : envoyer maintenant, ne pas envoyer, ou traité. La ligne passe ensuite dans l’historique. « Annuler » revient en arrière.
- Après un envoi, l’autre moyen (SMS ou e-mail) est proposé si le patient en dispose.
- **Historique** : cases à cocher et bouton « Purger » ; sans ligne cochée, tout l’historique est proposé. Les rendez-vous ne sont pas touchés. L’heure des messages est corrigée.

**Application mobile**
- S’ouvre sur le **menu principal**.
- Patients à la même heure : **sur la même ligne**, comme sur le PC. « + d’infos » affiche les noms ; touchez un nom pour ouvrir le rendez-vous.
- Temps libre : **une ligne par demi-heure**.
- L’agenda affiché se met à jour **en direct** quand le planning change.
- Annuler sans prévenir le patient, ou avec un motif. Patients par ordre alphabétique.

## 2.13.2

**Trouver un créneau**
- **Plusieurs jours par disponibilité** : cochez les jours concernés. « Lundi, mardi et vendredi après 17 h » ne demande plus qu’une seule ligne.
- **« + Ajouter une indisponibilité »** (en rouge) : un jour ou un horaire où le patient ne peut jamais, par exemple le mercredi. Il n’est plus proposé, même parmi les « Autres possibilités ».
- Chaque ligne porte une barre de couleur : **Disponible** en vert, **Indisponible** en rouge.
- **« Valider »** en bout de ligne résume la ligne (« Lundi, mardi, vendredi après 17 h ») ; le bouton devient alors **« Modifier »**. Ajouter une autre ligne valide celle en cours. La croix rouge supprime la ligne.
- **Ordre des kinés proposés** : début des soins le plus proche, puis le plus de semaines libres, puis **les kinés du patient** (ceux de ses rendez-vous à venir, puis ceux déjà vus, le plus récent d’abord) et enfin **le planning le plus disponible** sur les 2 semaines à venir. Option « Proposer de remplir les plannings les plus disponibles en premier » : Réglages de l’agenda › Affichage.
- Les jours sans aucune condition sont signalés : ils ne sont proposés que s’il manque des jours libres.

**Application mobile**
- **« Trouver un créneau »** : le PC cherche, le téléphone affiche une version simplifiée (kiné, jours, horaire, séances par semaine, nombre de semaines, date de départ), depuis l’accueil, le menu de l’agenda, la fiche du patient ou un nouveau rendez-vous. Elle porte sur le **kiné actif** ; choisissez un autre kiné ou « Tous les kinés » au besoin. Touchez un horaire par jour voulu, puis « Prendre ».
- **« Modifier / déplacer »** : la recherche propose aussi un nouveau créneau pour le rendez-vous à déplacer.
- Modifier depuis le téléphone un rendez-vous à domicile ne lui retire plus la mention « domicile ».

**Planning des patients chroniques**
- **Taux de remplissage** : rendez-vous chroniques sur places totales de la semaine, pour le kiné affiché et pour chaque jour. Les créneaux à plusieurs patients et les séances en groupe comptent toutes leurs places.

**Noms des kinés**
- Le **surnom** (à défaut, prénom et initiale du nom) est utilisé partout : agenda, menus, messages d’avertissement, planning des absences, soins à domicile, messagerie, historique des contrats, listes imprimées du cabinet et application mobile.
- Les listes de kinés sont **triées par ordre alphabétique du nom affiché**.
- Le nom complet reste dans l’annuaire, les contrats, les fiches envoyées, et tout ce qui est remis aux patients (SMS, e-mails, rendez-vous imprimés).

## 2.13.1

**Nouveau rendez-vous**
- **« + Ajouter un jour »** : pour avoir plusieurs séances par semaine. Le planning du kiné s’ouvre ; changez de semaine ou de kiné si besoin, cliquez sur un horaire libre, et vous revenez à la saisie avec le nouveau jour.
- **Durée des soins** (en semaines) et **fin des soins** : une seule fois, au-dessus des jours, pour tous les jours à la fois. L’heure, la durée de séance, le kiné et le matériel restent propres à chaque jour.
- Les **jours de la semaine** ne se cochent plus : ils rappellent les jours choisis.
- **Trouver un créneau, jour par jour** : les horaires libres du lundi, ceux du jeudi… sont proposés séparément, par kiné. Choisissez une heure pour chaque jour voulu, puis « Ajouter ».
- **Pointer sur le planning** : troisième option, à côté de « Dates et heures » et « Trouver un créneau ». Le planning s’ouvre en vue Semaine et vous cliquez les rendez-vous un par un, avec un ou plusieurs kinés.
- **Deux rendez-vous le même jour** : l’application prévient (« Déjà un rendez-vous ce jour-là »), et **« Mettre quand même »** permet de continuer. Même chose pour une date passée.
- Bouton **« Choisir le matériel »** : la liste s’ouvre au clic, la fenêtre reste lisible même avec beaucoup de matériel. Les matériels cochés **« favori »** (Réglages de l’agenda › Matériel) restent affichés directement.
- **Bouton imprimante** à côté d’« Enregistrer » : il enregistre les rendez-vous, puis demande lesquels imprimer : **nouveaux**, **à venir** (par défaut), **passés** ou **sur une période**.

## 2.13.0

**Calendrier des dates**
- Tous les champs de date ont un **nouveau calendrier** : les mois se suivent, chacun avec son nom, et défilent **à la molette**. Le mois et l’année se choisissent aussi en haut ; les jours fériés sont en rouge.

**Nouveau rendez-vous**
- **Chercher un créneau tient compte des jours déjà choisis** : avec un lundi pendant 4 semaines et « 2 séances par semaine », il ne reste qu’une séance par semaine à trouver, un autre jour. Les semaines incomplètes sont complétées.
- **Matériel et durée sur la ligne de chaque jour** : piscine le lundi, pressothérapie le jeudi. Cocher un matériel règle la durée de ce jour.
- « Dates et heures » et « Chercher un créneau » sont en haut, à côté de « Rendez-vous / Personnel ».

**Menus des kinés**
- Le **surnom** remplace le nom complet (sans surnom : prénom et initiale). Les messages aux patients gardent le vrai nom.

## 2.12.0

**Nouveau rendez-vous › Dates et heures**
- **Jours dans l’ordre** : un jour coché se place tout de suite à sa position dans la semaine (lundi, mercredi, vendredi), quel que soit l’ordre des clics.
- **Bouton « Agenda » sur chaque ligne** : la journée du kiné s’ouvre à la première date de la ligne, horaires libres en vert. Cliquez sur un horaire : vous revenez à la saisie, la ligne est remplie.
- **Changer de kiné sans quitter l’agenda** : le menu des kinés indique le **nombre de créneaux libres** de chacun ce jour-là. Chaque ligne garde son propre kiné.
- Avec plusieurs kinés, la liste des dates indique lequel pour chaque rendez-vous.

## 2.11.2

**Fiabilité**
- **Agenda très chargé** : plusieurs enregistrements demandés presque en même temps (téléphones, autre PC) sont regroupés. Auparavant, une longue rafale pouvait saturer la mémoire et bloquer la fenêtre.
- Si l’affichage s’arrête malgré tout, il **se recharge tout seul** à partir des données enregistrées.
- **Recherche d’un patient** : la liste de noms pouvait rester vide juste après un enregistrement. Corrigé.

## 2.11.1

**Prise de rendez-vous**
- **Chercher un créneau** : chaque créneau choisi **s’ajoute** aux dates déjà posées, rappelées en haut de la recherche avec une croix pour les retirer. Si un jour est déjà pris dans la saisie, l’application demande quel horaire garder.
- La durée et le matériel choisis dans « Dates et heures » sont repris dans la recherche.
- **Déplacer** est proposé sur toutes les dates de la liste, en conflit ou non.
- Les séances déplacées sont **conservées** quand vous changez le nombre de semaines.

## 2.11.0

**Prise de rendez-vous : une seule fenêtre, deux options**
- **Dates et heures** réunit « Rendez-vous » et « Série de séances ». Le créneau cliqué est repris (jour, heure, kiné) : choisissez pendant combien de semaines le reporter.
- **Un autre jour coché** ajoute une ligne avec sa propre heure, son kiné et son nombre de semaines. Le calendrier et la liste des dates suivent, avec les conflits.
- **Chercher un créneau** : la recherche s’ouvre dans la même fenêtre. Le créneau ou la série choisie remplit les dates, à ajuster avant d’enregistrer. Le bouton « + Rendez-vous » s’ouvre sur cette option.
- **Sur le planning** : pour cocher les créneaux directement sur la grille.
- **Chronique / report auto** : un report par jour coché, chacun à son heure.

**Nouveau patient**
- Sa fiche complète s’ouvre depuis les deux options. Une fois enregistrée, vous **revenez à la prise de rendez-vous** avec le patient, les dates et les heures déjà saisies.
- Si le patient existe déjà, l’application vous propose sa fiche.

## 2.10.0

**Listes de rendez-vous**
- **Icônes SMS et e-mail** à côté de l’imprimante : elles envoient les rendez-vous cochés. Aussi dans Rappels › À envoyer et dans les annulations.
- « Tout cocher » laisse de côté les rendez-vous annulés. Vous pouvez les cocher un par un : ils sont notés « ANNULÉ » dans le message.

**Fiche patient dans un rendez-vous**
- Chaque champ est **enregistré dès que vous le quittez**. Un numéro ajouté permet d’envoyer un SMS tout de suite.

**Rappels**
- **À envoyer** : une croix par ligne, et un bouton **« Purger la liste »**. Les rappels retirés ne partent pas, les rendez-vous restent. « Annuler » les remet.
- **Limite de SMS glissante**, réglable dans Envoi (25 par défaut). Elle remplace les paquets : un SMS part dès qu’une place se libère. L’heure de départ prévue est affichée.
- **Compte e-mail** : réglage simplifié pour Gmail, et mention « merci de ne pas répondre » avec le téléphone du cabinet.

## 2.9.0

**Rendez-vous**
- **Alerte rouge** : le patient a déjà un rendez-vous le même jour à la même heure. Une confirmation est demandée à l’enregistrement. Même jour à une autre heure : l’alerte reste orange.
- **Liste des rdv** remplace « À venir », dans la fiche du patient et du rendez-vous : cochez **À venir**, **Passés** ou les deux. Les rendez-vous annulés y figurent avec la date, l’heure et qui a annulé, patient ou cabinet.
- **Icône imprimante** sur les listes de rendez-vous. Cochez des lignes pour n’imprimer que celles-là.

**Planning**
- Cliquer-glisser sur un rendez-vous ne sélectionne plus le texte.
- **Couleurs de matériel plus pastel**, et bord plus épais autour des rendez-vous mis en évidence.

**Navigation**
- **Flèches « précédent » et « suivant »** dans les fenêtres et en haut de l’écran (aussi Alt + ← et Alt + →).
- **Fenêtre masquée** : si vous en ouvrez une autre, elle disparaît. Si une saisie serait perdue, elle revient et demande « Fermer quand même ? ».

**Patients**
- La liste se réduit à chaque lettre tapée, et se trie par ordre alphabétique des noms.
- Dans toutes les recherches, les patients qui ont un rendez-vous à venir passent en premier. Les autres portent la mention « inactif ».

**Rappels**
- **Envoi** : une partie SMS et une partie e-mail.
- **« Tester l’appli »** est proposé avant l’installation.
- **Mots des messages** modifiables dans le tableau : choix du format pour les dates, les heures et les noms, zone à remplir pour le cabinet, avec un exemple à côté.
- **« Toc toc »** : le PC frappe, le téléphone répond (application SMS 1.7, à mettre à jour sur le téléphone).

## 2.8.0

**Prise de rendez-vous**
- **Horaire fixe malgré des conflits** : la recherche de créneaux propose le même jour et la même heure chaque semaine. Dans la fiche du rendez-vous, les séances en conflit ressortent, avec un bouton **« Déplacer »** qui ouvre le planning de la semaine concernée.
- À l’enregistrement, les conflits restants sont listés : « Prendre quand même » ou « Ne pas les prendre ».
- **Horaires libres en vert** sur le planning, quand vous choisissez un créneau ou déplacez un rendez-vous.
- **Durée d’un matériel** (30 minutes par défaut), réglable dans Paramètres › Matériel. Cocher le matériel met le rendez-vous à cette durée.

**Fin de traitement**
- Dans la fiche du patient ou du rendez-vous : **nombre de séances ou date de fin**.
- Les **3 dernières séances** portent une note sur le planning et dans la fiche. La **cloche** propose un SMS de renouvellement d’ordonnance.
- Une séance manquée, ou annulée par le patient le jour même, est comptée. Une séance annulée par le cabinet, ou dont le patient a prévenu avant, ne l’est pas.

**Fenêtres**
- **Une seule fenêtre masquée** à la fois. Le bouton « Afficher : … » est en haut à droite.

**Rappels**
- **Numéro de téléphone** affiché pour les patients à prévenir d’une annulation, et dans « À envoyer » quand ce n’est pas un portable.
- **Annulations** : couleur et surnom du kiné.
- **Mots des messages** : chaque mot entre accolades est affiché à côté de son réglage (section Envoi), et s’insère d’un clic dans un message.
- **« Tester l’appli »** : le téléphone joue un son, le PC confirme par une coche et un son (application SMS 1.6, à mettre à jour sur le téléphone).

**Application mobile**
- PC injoignable : bouton **« Ouvrir Tailscale »**.

## 2.7.0

**Fenêtres**
- **Masquer** : la fenêtre se range en bas de l’écran, avec ce que vous avez saisi. « Afficher MARTIN Pierre » la remet. Trois fenêtres masquées au maximum.
- **Clic à côté** d’un rendez-vous ou d’une fiche patient : la fenêtre se masque au lieu de se fermer.
- **Flèche Retour** en haut à gauche pour revenir à la fenêtre précédente.
- **Entrée** valide, **Échap** ferme la fenêtre du dessus. Une confirmation est demandée si une saisie serait perdue.

**Rendez-vous**
- **Fiche patient** dans la colonne de gauche : coordonnées, note et rendez-vous passés, modifiables sur place.
- **Actions rapides** : déplacer (chercher un créneau, ou choisir sur le planning), autre rendez-vous, annuler, supprimer.
- **À venir** : clic droit sur un rendez-vous pour le déplacer ou l’annuler, aussi dans la fiche patient.

**Planning**
- **Heures d’ouverture bien visibles** : clair quand le kiné reçoit, foncé et hachuré sinon, en mode clair comme en mode sombre.
- **Patient survolé** (planning ou recherche) : ses rendez-vous ressortent. Ils restent en évidence quand sa fiche est masquée.
- **En rouge** : deux rendez-vous du même patient au même moment.

**Chroniques**
- Réglages complets dans la fiche du rendez-vous, avec dates **« Du … au … »**. La fin est facultative et peut s’appliquer à toutes les chroniques du patient.
- Les conflits s’affichent dès que la case est cochée, ou « Pas de conflit ». Le nombre de rendez-vous retirés est annoncé avant d’enregistrer.
- Changement d’horaire d’un rendez-vous chronique : **« Seulement ce rendez-vous »** ou **« Ce rendez-vous et les suivants »**.

**Horaires des kinés**
- Trois plages par jour : matin, début et fin d’après-midi, réglables au quart d’heure avec − et +. Les horaires déjà saisis sont conservés.

**SMS**
- **Compteur** : 30 SMS par 30 minutes. Au-delà, choisissez « Attendre » jusqu’à l’heure indiquée, ou « Envoyer maintenant ».
- **Le téléphone sonne et affiche une alerte** quand Android attend une confirmation pour envoyer (application SMS 1.5, à mettre à jour sur le téléphone).
- Rappel par défaut raccourci, pour tenir dans moins de SMS. Un message que vous avez modifié n’est pas touché.

## 2.6.5

**Rappels : patients à appeler**
- La liste est présentée en tableau : rendez-vous, patient, téléphone, raison.
- **Croix en bout de ligne** : retire le patient de la liste. **« Purger »**, en haut à droite, vide toute la liste. « Annuler » les remet.
- Un patient retiré n’est plus signalé « non averti » sur le planning. Il reste visible dans **Historique › Tout**, et revient dans la liste si son rendez-vous est déplacé.

## 2.6.4

**Application mobile verrouillée**
- **Code à 4 chiffres** à chaque ouverture et après 5 minutes d’absence. Chaque téléphone choisit le sien à la première ouverture.
- **Empreinte ou visage** en plus du code, avec l’application Android installée depuis GitHub.
- **5 codes faux, ou code oublié** : le PC retire le téléphone. Il faut l’associer à nouveau.
- Tuile **« Verrouillage »** à l’accueil : verrouiller tout de suite, changer le code, activer ou désactiver l’empreinte.

## 2.6.3

**Application mobile Android**
- **Installation depuis GitHub**, par le QR code « Android » de **Paramètres › Téléphones › Associer un téléphone**. L’application se met à jour toute seule, sans attendre celle du PC.
- **Connexion directe au PC par le Wi-Fi du cabinet, sans Tailscale.** Si le PC ne répond pas en direct, l’application passe par Tailscale. L’accueil indique la connexion utilisée.
- Aucune donnée ne passe par GitHub : le téléphone parle directement au PC.
- Un téléphone déjà associé passe à la nouvelle application depuis son accueil, sans nouveau code.
- Chrome demande une fois l’accès au réseau local : touchez « Autoriser ».

**iPhone** : l’application reste fournie par le PC, avec l’adresse du cabinet ou celle de Tailscale, au choix.

**Correction**
- Entre minuit et 1 h (2 h en été), un rappel envoyé à la main pouvait être envoyé une seconde fois.

## 2.6.2

**Application mobile**
- **Soins à domicile** : la liste n’affiche plus que les domiciles à pourvoir, comme le nombre indiqué à l’accueil.
- **Rappels SMS** en deux onglets : « En attente » (SMS à envoyer et paquets à venir) et « Historique » (7 derniers jours, par jour d’envoi, avec l’état de chaque SMS). L’accueil indique le nombre de SMS en attente.
- **Absences** : l’accueil compte seulement celles du titulaire à qui est le téléphone. À l’ouverture, ses absences viennent en premier, puis celles des autres titulaires. Le secrétariat voit tout le cabinet.

**Corrections**
- Un rappel déjà envoyé à la main n’est plus proposé une seconde fois au téléphone du cabinet.
- L’historique des rappels du PC affiche l’heure d’envoi à l’heure locale.

## 2.6.1

**Application mobile : nouvel affichage**
- **Contraste renforcé** sur tous les écrans : textes foncés, bordures nettes, couleurs plus soutenues.
- **Agenda sur une ligne par rendez-vous** : heure, nom, matériel et présence. Le motif de consultation n’est plus affiché ; il reste modifiable dans « Modifier / déplacer ».
- **Semaine en haut de l’écran** : toucher un jour pour l’ouvrir, les flèches changent de semaine. Le calendrier va directement à une date.
- **Présence en un geste** : toucher le rond à droite du nom marque le patient « Venu ».
- **Heure actuelle** signalée par un trait rouge. Les créneaux libres déjà passés ne s’affichent plus.
- **« + »** : nouveau rendez-vous. **« ⋮ »** : notes et absence imprévue.
- **Fiche rendez-vous** : appel, présence, déplacement et annulation sur un seul écran.
- **Accueil** en tuiles sur deux colonnes.
- Correction : un retour rapide pouvait laisser la fiche affichée à la place de l’agenda.

## 2.6.0

**Annuler des rendez-vous**
- **Clic droit sur le nom ou la date › « Annuler… »** : à partir de maintenant (journée en cours), la journée, jusqu’à une heure (13 h par défaut), à partir d’une heure (13 h par défaut), ou une période avec dates et heures. Tout reste modifiable avant de valider.
- **Annulé par le patient ou par le cabinet** : par le patient, aucun message. Par le cabinet, le patient est prévenu par SMS ou e-mail, ou noté à appeler. Les annulations de masse viennent toujours du cabinet.
- **Rendez-vous annulés** : ils restent dans l’agenda, barrés, jusqu’à ce qu’on les efface. Un logo SMS avec une coche indique que le patient a reçu le message.
- **Patients non prévenus** : relance par SMS ou e-mail depuis Rappels › Annulations.

**Rappels**
- **Envoi immédiat** : le PC garde une liaison avec l’appli SMS et l’envoi forcé part aussitôt. Demande l’appli SMS 1.4.
- **Notification Windows à chaque vague** : « Envoi SMS : 12/12 ✓ » et le nombre de SMS restant à envoyer. En cas d’échec, l’erreur est indiquée.
- **Heure d’envoi** affichée dans « À envoyer ».
- Le bouton « Rappels » brille tant que des patients ne sont pas prévenus.
- Menu à gauche, comme dans les Paramètres.
- **Installation de l’appli SMS** : le QR code ouvre une page qui passe par Chrome, car certains navigateurs bloquent le téléchargement.

**Fiches**
- **Fiche rendez-vous et fiche patient** avec un menu à gauche, ouvertes sur les rendez-vous à venir, avec le nom et le prénom du patient.
- **Absences** excusées et non excusées, avec leur part sur le total des rendez-vous.
- Les soins à domicile ne figurent plus dans la fiche rendez-vous.

**Agenda**
- **Chronique / report auto** (ex-« patient chronique ») : liste imprimable, numérotée, avec jours, horaires et nombre de séances par semaine.
- **Notes** lisibles au survol de la souris.
- Plus d’alerte « À vérifier » quand plusieurs créneaux sont ouverts en même temps.
- « Sa semaine » et « Sa journée » retirés du clic droit.
- Les PDF de rendez-vous ne sont plus enregistrés sur le disque.

## 2.5.0

**Planning**
- **Clic sur le nom d’un kiné** : son agenda. Clic sur un jour de la semaine : cette journée.
- **Nombre de rendez-vous** à côté de la date et de chaque nom ; total de la semaine en haut à gauche.
- **Clic droit sur la date ou le nom** : annuler la journée, le matin, l’après-midi ou une partie, nouveau rendez-vous, bloquer une période, note, imprimer la journée.
- **Notes** : le « + » est à côté du nom. Au-delà de deux notes, « autres notes » ouvre la liste.
- **Créneaux de matériel** : fond de la couleur du matériel. Un créneau à 5 places montre 5 emplacements, qui se remplissent au fur et à mesure.
- **Matériel coché automatiquement** d’après le créneau, aussi quand un rendez-vous est déplacé.

**Rendez-vous**
- « Séances par semaine » reste affiché une fois le créneau choisi, avec « Jusqu’au » et une date.
- Le motif est facultatif. Il peut être retiré partout : Réglages de l’agenda › Affichage.
- Une seule croix pour fermer, et des icônes à la place des textes de boutons.

**Tout le logiciel**
- **Mode sombre** sur tous les écrans : Paramètres › Ce PC.
- **Textes d’explication masqués**. Pour les revoir : Paramètres › Ce PC › « Afficher les textes d’aide ».
- **Réglages de l’agenda** avec un menu à gauche, comme les Paramètres.

**Téléphones**
- **Choix du kiné sur le téléphone** : l’application mobile s’ouvre sur son agenda du jour. Le PC indique à qui est chaque téléphone (Paramètres › Téléphones, modifiable) et qui a pris ou modifié un rendez-vous.
- **Appli SMS** : installation par QR code, sans passer par le PC. Le PC signale une version trop ancienne.
- **Rattrapage du soir** : à 20 h 30, les SMS du lendemain qui ne sont pas partis sont envoyés, même après des échecs. Heure réglable dans Rappels › Réglages.
- **SMS de test** dans Rappels, avec suivi de l’envoi.
- **Tailscale** : QR codes de l’App Store et de Google Play. L’application mobile propose l’adresse valable hors du cabinet.
- L’application mobile restée ouverte se recharge quand le PC est mis à jour.
- Correction : les heures d’envoi et de prise de rendez-vous s’affichaient avec une ou deux heures de décalage.

## 2.4.1

- **Absence imprévue, téléphone du cabinet indisponible** : sur l’application mobile, l’écran « Patients prévenus » propose « SMS depuis ce téléphone ». Chaque appui ouvre vos SMS avec le message prêt, patient par patient. Le téléphone du cabinet ne renvoie pas ces messages ; « Pas envoyé » remet un SMS à envoyer.

## 2.4.0

- **Absence imprévue (maladie…)** : bouton « Absence » de l’agenda, ou clic droit sur le planning. Choisissez le kiné et la période (jours entiers ou à partir d’une heure) : tous les rendez-vous concernés s’affichent, à décocher si besoin, et sont annulés en une fois.
  - **Patients prévenus** : un seul message par patient, avec tous ses rendez-vous annulés et le prochain maintenu. Par SMS (téléphone du cabinet), sinon par e-mail, sinon « à appeler ». Le message se modifie avant l’envoi ; le motif n’est jamais indiqué.
  - **Suivi** : qui a été prévenu, quel envoi a échoué, qui reste à appeler (numéro cliquable, case « Prévenu »). Le nombre de patients à appeler reste affiché sur le bouton « Absence ».
  - **Absence notée** au planning : la période n’est plus proposée pour de nouveaux rendez-vous. Les patients chroniques reprennent normalement ensuite.
  - **Rétablir** : si le kiné est finalement là, les rendez-vous reprennent leur place, les messages pas encore partis sont retirés, et les patients déjà prévenus peuvent recevoir « finalement maintenu ».
  - **Aussi sur l’application mobile** : Agenda › « Absence imprévue : annuler les soins ».
- **Nouveau rendez-vous** : « Choisir moi-même sur le planning » devient un bouton « Série de rdv ».

## 2.3.0

- **Patients chroniques** (nouvel onglet « Chroniques » de l’agenda) : pour chaque kiné, une semaine type qui ne contient que ses patients chroniques. Tout rendez-vous ajouté ou déplacé sur ce planning se reporte chaque semaine dans l’agenda, à partir de la date choisie, jusqu’à ce que vous l’arrêtiez.
  - **Arrêter le report** : cliquez sur un rendez-vous de l’agenda, puis « Arrêter après ce rendez-vous » (par exemple un déménagement). Pour ce créneau seulement, ou pour tous ceux du patient. Annulable.
  - **Autres accès** : case « Reporter chaque semaine, sans fin » dans la fiche rendez-vous, clic droit sur un rendez-vous, case « Patient chronique » dans la fiche patient.
  - Kiné, durée, matériel, motif et domicile se règlent comme pour un autre rendez-vous. Dans l’agenda, ces rendez-vous portent le signe ↻ ; en déplacer ou supprimer un seul ne change pas les autres semaines.
  - Rien n’est reporté les jours fériés. Si le kiné est absent ou le créneau déjà pris, la semaine est signalée « à placer à la main ».
- **Piscine** : les séances d’une heure déjà enregistrées passent à 30 minutes, une seule fois, au premier démarrage.

## 2.2.0

- **Plusieurs patients en même temps** : clic droit sur le planning › Créneau, même là où un créneau existe déjà, puis 1 à 6 patients à la fois, ce jour seulement ou chaque semaine. Le créneau est marqué « ×3 » et l’application prévient quand il est plein.
- **Clic droit sur un créneau : « Modifier »** (heures, matériel, nombre de patients, répétition) ou « Retirer ». Les heures de travail se modifient de la même façon.
- **Patient déjà pris le même jour** : bandeau orange et petit son lors de la prise de rendez-vous, sans fenêtre supplémentaire.
- **Rendez-vous du patient mis en avant dans le planning** pendant la prise de rendez-vous : les siens ressortent en orange, les autres s’estompent, et ses jours déjà pris sont signalés, même s’il voit un autre kiné.
- **SMS de rappel en bas de la fiche rendez-vous** : « Ce rendez-vous » ou « Plusieurs rendez-vous », à cocher par kiné, par matériel ou un par un.
- **Créneaux étiquetés avec un matériel** (piscine, onde de choc…) : les rendez-vous pris dedans sont affectés à ce matériel, sauf si vous le décochez.
- **Matériels en couleur** dans la prise de rendez-vous, avec les couleurs de l’agenda.
- **Piscine par demi-heure**, comme les autres rendez-vous : les places libres sont comptées pour chaque demi-heure.
- **Mode sombre** dans l’agenda (bouton lune, à côté du plein écran), propre à chaque PC.
- Fiche rendez-vous : onglets simplifiés, « Rendez-vous » et « Personnel ».

## 2.1.0

- **Recherche de créneaux plus efficace** : un jour où le patient a déjà un rendez-vous n’écarte plus ce jour de toutes les autres semaines. Si l’horaire habituel est pris une semaine, l’application propose un autre horaire le même jour, ou un autre kiné parmi ceux choisis (« sauf le 12/02 à 10 h 15 »).
- **Clic droit sur un rendez-vous** : venu / absent / excusé en un clic, fiche du patient, rappel de ce rendez-vous ou liste des prochains (SMS ou e-mail), appeler, SMS à compléter, copier le numéro, **déplacer ailleurs** (cherche un créneau libre), annuler, supprimer.
- **Clic gauche sur un emplacement libre** : rendez-vous patient directement. Le menu Patient / Perso / Créneau passe au clic droit.
- **Un seul bouton « + Rendez-vous »** : il ouvre la recherche de créneaux, avec un lien « Choisir moi-même sur le planning ». Le bouton « Trouver un créneau » disparaît.
- **Plein écran** (en haut à droite de l’agenda) : toute la journée de tout le cabinet, sans défilement. Échap pour quitter.
- **Rappels › Historique** : patients non prévenus (avec la raison), échecs, messages envoyés ; par période et par nom. Visible même si les rappels automatiques ne sont pas activés.
- **Couleur par matériel** (réglages de l’agenda) : le rendez-vous prend la couleur du matériel, fond neutre sans matériel. La couleur du kiné reste en bande sur le côté.
- **Icônes sur les boutons** (croix rouge pour fermer, disquette pour enregistrer, SMS, domicile…) : plus rien ne dépasse de la fiche patient. « Reprendre ce patient » devient « Autre rendez-vous ».
- Planning : quarts d’heure et trois quarts d’heure en pointillés plus nets.

## 2.0.9

- **Clic sur le planning** : un menu propose **Patient** (rendez-vous patient), **Perso** (réunion, pause…) ou **Créneau** (ajouter à un kiné un créneau de travail ou une séance en groupe, ce jour seulement ou chaque semaine). Un créneau ajouté pour un seul jour se retire par le même menu.
- **Trouver un créneau** (agenda) : la recherche est entièrement refaite.
  - **Un ou plusieurs kinés** au choix.
  - **Plusieurs disponibilités par patient** : tous les jours ou un jour précis, avant, après ou entre deux heures (par exemple « lundi après 17 h » ou « mardi avant 10 h »).
  - **Nombre de séances par semaine**, répétées sur plusieurs semaines : l’application propose des semaines types, avec le même kiné et des séances espacées de préférence.
  - **Solutions approchantes** quand rien ou presque ne correspond : horaire voisin, autre jour, autre kiné, début plus tard, quelques semaines manquantes ou une séance en moins. Ce qui diffère de la demande est indiqué.
  - « Choisir » prépare tous les rendez-vous ; le résumé permet d’en retirer avant de confirmer.
- Les créneaux réservés aux séances en groupe (piscine…) ne sont plus proposés pour un rendez-vous individuel.

## 2.0.8

- **Paramètres réorganisés par catégories** : un menu à gauche (Agenda et rappels, Contrats, Téléphones, Synchronisation, Ce PC, Sauvegardes, Mises à jour) et une seule catégorie affichée à la fois.
- Les réglages de l’agenda, des rappels SMS / e-mail et la reprise de l’ancien logiciel s’ouvrent aussi depuis les Paramètres.
- Des étiquettes indiquent si un réglage vaut pour **tout le cabinet** ou seulement pour **ce PC**. Textes raccourcis, détails à déplier.
- « Empêcher la mise en veille » est rangé avec « Démarrer avec Windows », dans « Ce PC ». La barre « Enregistrer » n’apparaît que s’il y a une modification à enregistrer.

## 2.0.7

- **L’appli SMS se met à jour depuis le PC** (appli SMS 1.3) : à chaque vérification, elle compare sa version à celle que fournit le PC. Quand le PC en a une plus récente (elle arrive avec chaque mise à jour de Les Baux Kinés), l’appli la télécharge et l’installe. La première fois, Android peut demander d’autoriser « LBK Rappels SMS » à installer des applis puis de confirmer « Mettre à jour » (notification ou bouton dans l’appli) ; ensuite, sur Android 12 et plus récent, les mises à jour s’installent seules, entre deux envois. Connexion au PC et autorisation d’envoyer des SMS conservées.
- La fenêtre Rappels du PC indique la version de l’appli SMS du cabinet.
- L’appli web du téléphone se met déjà à jour toute seule avec le PC (rien à faire).
- **À faire une seule fois** : installer l’appli SMS 1.3 à la main (téléphone → Les Baux Kinés → Rappels SMS → Télécharger). Les versions suivantes passent par le PC.

## 2.0.6

- **Clic sur le numéro d’un patient** (liste des patients, fiche, fenêtre de rendez-vous, patients non avertis) : menu **Appeler**, **SMS : rappel des prochains rendez-vous**, **SMS à compléter** (« Bonjour Mme NOM, » + signature du cabinet, il reste à écrire le message), **Copier le numéro**. Les SMS partent par le téléphone du cabinet. Numéro fixe : appel seulement. Même menu sur l’appli du téléphone (où l’on peut aussi envoyer le SMS depuis son propre téléphone).
- **Jamais de surnom dans ce qui part chez le patient** : la liste des rendez-vous envoyée par SMS donne maintenant le nom complet du kiné (les surnoms restent pour l’affichage au cabinet).
- **Soins à domicile reliés aux patients** : chaque demande est rattachée à une fiche patient (fiche existante du même nom, sinon créée avec le téléphone et l’adresse). La fiche patient montre ses soins à domicile (bouton « Soins à domicile… » pour en ajouter) ; la liste des patients les marque « 🏠 domicile ».
- **Rappels : file d’attente des SMS par paquets** (heure, avancement, survol d’un paquet = ses patients), dans la fenêtre Rappels du PC et dans l’appli SMS (toucher un paquet pour voir ses patients).
- **Accueil réorganisé** : Patients et rendez-vous (Agenda, Patients, Rappels, Soins à domicile, Messagerie), Remplacements (Planning, Nouveau contrat, Historique), Cabinet (Annuaire des kinés, Passe-plat, Paramètres). Nouvelles tuiles **Patients** et **Rappels** ; bouton Patients dans le menu du haut, rangé dans le même ordre. Une disposition personnalisée des tuiles repart de cette nouvelle organisation.
- **Menus déroulants** à la place des boutons ou des cases rondes : kiné de l’agenda et filtre du planning sur le téléphone, destinataire WhatsApp, moyen d’envoi de la liste des rendez-vous, titulaire à qui envoyer une fiche de soins à domicile, rangement des copies de contrats.
- **Téléphone** : nouvel écran **Patients** (recherche, fiche avec numéros, adresse, rendez-vous à venir, soins à domicile) ; accueil rangé par thème comme sur le PC.
- **Appli SMS 1.2** : icône distincte (« BK » + bulle « SMS », bleu pétrole) et file d’attente des paquets. À réinstaller depuis l’écran « Rappels SMS » du téléphone.

## 2.0.5

- **Alerte quand les téléphones ne peuvent pas joindre le PC** : si le port réseau de l’application est encore occupé (souvent par un reste de l’ancienne version après une mise à jour), un avertissement s’affiche sur l’accueil, dans la fenêtre du QR code de l’appli SMS et dans « Associer un téléphone ». Il indique quoi faire : fermer complètement l’application puis la rouvrir, ou redémarrer le PC. L’avertissement disparaît de lui-même dès que le port est libéré.
- Synchronisation entre PC : le message ne parle plus à tort du pare-feu quand le port est simplement occupé.

## 2.0.4

- **Connexion de l’appli SMS par QR code** : sur le PC, Agenda → Rappels → « Connecter l’appli SMS (QR code) ». Sur le téléphone du cabinet, l’appli **LBK Rappels SMS** (version 1.1) → « Scanner le QR code du PC » : elle est connectée et envoie les rappels toute seule. Le code est valable 10 minutes, utilisable une seule fois ; l’appli essaie chaque adresse du PC.
- Appli SMS : message plus clair quand le PC ne répond pas (adresses essayées et vérifications à faire).
- L’appli SMS à télécharger depuis l’écran « Rappels SMS » du téléphone passe en version 1.1 (pour une appli déjà installée : la télécharger à nouveau et l’installer par-dessus).

## 2.0.3

- **Accueil : tuiles regroupées par thème** (Rendez-vous, Remplacements, Cabinet). **Clic maintenu** sur une tuile pour la déplacer, dans son thème ou vers un autre. La disposition est gardée sur ce PC (« Rétablir la disposition d’origine » pour revenir en arrière).
- **Agenda : rendez-vous déplacés par glisser-déposer**, vers une autre heure ou un autre kiné (et un autre jour en vue semaine). Si le créneau pose problème, une confirmation est demandée. Le message affiché propose « Annuler ».
- **Plusieurs notes par journée**, pour chaque kiné et pour tout le cabinet (« + autre note »), sur le PC comme sur le téléphone. Un clic sur une note la modifie ou l’efface.
- Un rendez-vous déplacé (autre jour ou autre heure) reçoit un **nouveau rappel** pour son nouvel horaire.
## 2.0.2

- **Sauvegarde automatique journalière** : chaque jour, à la première ouverture ou au premier enregistrement, copie complète des données (annuaire, contrats, paramètres, agenda, archives) dans `Sauvegardes\Journalières\AAAA-MM-JJ`. Les **5 derniers jours** sont gardés. Paramètres → « Sauvegarde automatique journalière » : liste, « Sauvegarder maintenant », « Ouvrir le dossier » et **Restaurer** (l’état actuel est d’abord mis de côté).
- **Série de rendez-vous cochés sur le planning** : « + Rendez-vous » passe en mode sélection. On clique les créneaux voulus (y compris d’autres jours ou semaines), puis **Valider** affiche le résumé : patient (ou nouveau patient), motif, matériel, « Répéter chaque semaine », et chaque créneau avec ses conflits.
- **Conflits pris par défaut** : un rendez-vous en conflit est gardé, sauf si on décoche « Prendre quand même ».
- **Activités en groupe** (piscine, gym, balnéo… : case « en groupe » sur un matériel) : plusieurs patients à la même heure avec le même kiné, sans conflit, tant qu’il reste des places. On peut définir des **séances répétées chaque semaine** (kiné, jours, horaires). Elles apparaissent dans l’agenda avec les places prises (« Piscine · 3/5 ») ; un clic ajoute un patient.
- **Deux périodes dans la journée** pour les horaires du cabinet (ex. « 8h-13h 16h30-20h »).
- **Fiche patient : actions sur plusieurs rendez-vous cochés** (ou « tout cocher ») : changer de kiné, changer l’heure, changer la durée, annuler, supprimer.
- **Agenda à la taille de la fenêtre** : la grille occupe toute la hauteur disponible et suit le redimensionnement.
- Le champ « Libellé » n’apparaît plus pour un rendez-vous patient.
- **Rappels SMS automatiques : appli Android pour le téléphone du cabinet** (« LBK SMS »). Elle envoie seule les SMS de rappel, sans appui, et indique au PC pour chacun : envoyé, reçu (accusé de réception) ou échec (3 essais). Installation depuis l’appli mobile : écran « Rappels SMS » → Télécharger, puis « Connecter ».
- **Patients non avertis signalés sur le PC** : ⚠ dans l’agenda, au survol et dans la fenêtre Rappels (SMS non reçu, SMS en échec sans e-mail…).
- **Envoyer la liste des rendez-vous à venir au patient**, par SMS ou par e-mail, depuis la fiche patient sur le PC ou depuis les téléphones (par le téléphone lui-même ou par le cabinet).
## 2.0.1

- **Mini-calendrier des rendez-vous** : un clic sur la lettre d’un jour (L, M, M, J, V, S, D) coche tous ces jours du mois (par exemple tous les jeudis de janvier), à la même heure. Un second clic les décoche. Les jours déjà passés sont ignorés.

## 2.0.0

- **Nouveau module Agenda : prise de rendez-vous au téléphone** pour la secrétaire, sans site web. Les données restent sur les PC du cabinet.
  - **Affichage** : vue cabinet (un agenda par kiné, côte à côte, sur une journée), vue jour ou vue semaine pour un kiné. Grille au quart d’heure : trait épais pour l’heure, trait fin à la demie, pointillés aux quarts. Les heures hors horaires du kiné sont grisées.
  - **Place libre à droite de chaque rendez-vous** pour en ajouter un deuxième au même horaire ou décalé d’un quart d’heure. Les rendez-vous qui se chevauchent sont affichés côte à côte.
  - **Survol d’un rendez-vous** : fiche du patient (nom, prénom, téléphone, prochains rendez-vous).
  - **Réglages** : jours d’ouverture (du lundi au dimanche), heures d’ouverture, horaires de chaque kiné (« 8h-12h 14h-19h30 »), durée habituelle, pas de prise de rendez-vous.
  - **Matériel** (onde de choc, pressothérapie, balnéo…) réservé avec le rendez-vous. Un appareil déjà pris sur le créneau est signalé.
  - **Base patients** : recherche par nom, prénom, téléphone ou date de naissance, fiche avec les rendez-vous à venir, passés et annulés, et les absences non excusées.
  - **Rendez-vous personnels** (réunion, pause, formation…) et **notes en en-tête de journée**, pour chaque kiné ou pour tout le cabinet.
  - **Créneau libre…** : trouve les prochains créneaux libres d’un kiné (durée, moment de la journée, jours, matériel).
  - Alertes : créneau déjà pris, kiné absent (avec son remplaçant éventuel), jour férié, hors horaires.
- **Report d’un rendez-vous sur plusieurs dates ou semaines**, avec un petit calendrier comme pour les contrats :
  - on clique sur les jours voulus, ou on remplit une série (nombre de séances, jours de la semaine) ; l’heure et la durée sont gardées pour chaque jour ;
  - chaque date en conflit est signalée (créneau pris, matériel, absence, férié, hors horaires) ; on choisit au cas par cas : « Prendre quand même » pour l’une, pas pour l’autre ;
  - fonctionne aussi sur un rendez-vous existant (« Reporter sur d’autres dates »).
- **Impression des rendez-vous pour le patient** (fiche patient → « Imprimer les rendez-vous… ») : PDF avec, au choix, le praticien, le matériel et le motif de chaque rendez-vous.
- **Rappels de rendez-vous** (agenda → « Rappels ») :
  - **par e-mail, envoyés par le PC** chaque jour à l’heure choisie, via la messagerie du cabinet (SMTP). Le mot de passe est chiffré par Windows ;
  - **par SMS, depuis le téléphone du cabinet** : écran « Rappels SMS » de l’appli mobile. Les SMS sont découpés en paquets, les premiers rendez-vous partent d’abord, et chaque paquet est libéré à une heure définie. Un appui par SMS ouvre l’appli de messages avec le texte prêt ;
  - les messages sont modifiables. Un patient peut refuser les rappels, et un rappel n’est jamais envoyé deux fois.
- **Messagerie interne** entre la secrétaire et les kinés : conversation « Tout le cabinet » et conversations privées, pastille de messages non lus, sur le PC comme sur le téléphone.
- **Applis mobiles** : les kinés consultent et modifient l’agenda sur leur téléphone (rendez-vous, créneaux libres, notes, rendez-vous personnels), et utilisent la messagerie. Accès depuis l’extérieur du cabinet via **Tailscale** (Paramètres → Application mobile). Une option empêche la mise en veille du PC serveur.
- **Données** : fichier `agenda.json` séparé, synchronisé entre les PC par différences. Une copie de sécurité est faite chaque jour (60 jours gardés). Les rendez-vous et messages de plus d’un an sont **archivés automatiquement** par année (`Archives`) et restent consultables depuis la fiche du patient. L’agenda reste rapide avec 60 000 rendez-vous.
- **Import des données de l’ancien logiciel** (CSV : patients et rendez-vous), avec choix des colonnes et des kinés. Le format exact de Mon Rendez-vous Kiné sera ajouté dès réception d’un fichier de sauvegarde.

## 1.9.1

- **Planning : option « Pas de remplacement »** dans la fiche d’une absence, pour une période qui ne sera pas remplacée.
  - L’absence reste au planning, mais en contour plein (sans remplaçant ni « non remplacé »). Elle a sa ligne dans la légende, et la liste indique « Pas de remplacement ».
  - Elle ne compte plus dans les absences « à remplacer » (accueil, téléphone) et n’est plus proposée au moment de faire un contrat (pas de bouton « Faire le contrat »).
  - Cocher « Pas de remplacement » décoche « Remplacement pourvu », et inversement. Décocher l’option la remet « à remplacer ».
  - Même affichage sur le planning du téléphone.

## 1.9.0

- **Signalement d’un remplaçant chez deux titulaires en même temps.** Ce n’est pas interdit (par exemple un mi-temps chez chacun), mais c’est désormais toujours signalé :
  - **Accueil et planning** : bandeau rouge « Remplaçant chez deux titulaires en même temps (à vérifier) », qui liste chaque cas à venir avec les deux titulaires et les jours communs.
  - **Contrat** : alerte dans la période dès que le remplaçant et les dates sont choisis, puis une fenêtre à la génération du PDF (« Générer le contrat » ou « Revoir les dates »).
  - **Absence « Remplacement pourvu »** (contrat hors application) : même fenêtre à l’enregistrement si le remplaçant nommé est déjà pris ailleurs.
  - Le remplaçant est reconnu par sa fiche, ou par son nom écrit à la main : nom complet, « Prénom N. » ou surnom.

## 1.8.9

- **Planning : une absence peut maintenant finir (ou commencer) un samedi ou un dimanche.** Le dernier jour coché est gardé tel quel, il n’est plus ramené au vendredi, et l’application ne corrige plus ces absences au démarrage.
  - Sur l’agenda, les cases du samedi et du dimanche restent sans barre, comme avant : seuls les jours ouvrés comptent pour le remplacement.
  - « Faire le contrat » sur une absence qui finit le dimanche propose directement un contrat jusqu’au dimanche.
  - À mettre à jour sur tous les PC du cabinet : une version plus ancienne ramènerait ces absences au vendredi.

## 1.8.8

- **Nouveau nom des contrats** : « rempla [surnom du remplaçant] pour [surnom du titulaire] [Mois] [AA] », par exemple « rempla Nanou pour Mimi Mai 27 - à signer.pdf ». Le mois et l’année sont ceux du début du remplacement ; sans surnom, c’est le prénom qui est utilisé.
  - La version signée garde le même nom suivi de « - signé ».
  - Les contrats déjà créés gardent leur ancien nom.

## 1.8.7

- **Contrat de remplacement : samedi et dimanche compris.** Quand la période du contrat finit un vendredi, une case « Inclure le samedi et le dimanche » prolonge le contrat jusqu’au dimanche (et la décocher le ramène au vendredi).
  - Le choix est retenu : les contrats suivants faits depuis le planning des absences (bouton « Faire le contrat » ou période proposée) vont directement jusqu’au dimanche.
  - Les absences du planning s’arrêtent toujours au vendredi ; une absence du lundi au vendredi couverte par un contrat du lundi au dimanche est bien comptée comme remplacée.
- Paramètres › Application mobile : la description mentionne le planning des absences.

## 1.8.6

- **Application mobile : planning des absences**, consultable sur le téléphone (lecture seule). Nouvelle tuile « Planning des absences » sur l’accueil, avec le nombre d’absences à venir encore à remplacer.
  - Un mois par écran, du lundi au dimanche : une barre de couleur par titulaire absent (surnom ou « Prénom N. »), hachurée les jours non remplacés. Fériés et vacances scolaires sont signalés.
  - Toucher un jour affiche qui est absent et qui le remplace ce jour-là.
  - Sous le calendrier, la liste des absences du mois : période, jours ouvrés, motif, remplaçant (ou « Non remplacé », « En partie »).
  - Flèches ou balayage pour changer de mois (de 3 mois en arrière à 18 mois en avant), filtre par titulaire gardé d’une fois sur l’autre.

## 1.8.5

- **Surnom des remplaçants** : le champ « Surnom » existe maintenant aussi dans la fiche des remplaçants. Sur le calendrier du planning, il remplace le nom du remplaçant (par exemple « Paul M. › Nanou »).
- **Agenda : le prénom avant le nom.** Sans surnom, les personnes s’affichent sous la forme « Paul M. », et non plus « MARTIN P. ».

## 1.8.4

- **Planning des absences : samedi et dimanche affichés** en colonnes étroites grisées, à l’écran comme dans le PDF. Un mois qui commence ou finit un week-end n’a plus l’air « coupé » (par exemple mai 2027, qui commence un samedi), et les fériés du week-end apparaissent (1er mai, 8 mai…).
  - Les week-ends restent vides : ni absences, ni remplacements, ni vacances scolaires, et un clic dessus ne fait rien.
  - Une semaine dont seul le week-end appartient au mois est affichée en hauteur réduite.
- **Surnom des titulaires** : nouveau champ facultatif dans la fiche du titulaire. S’il est rempli, il remplace « NOM P. » sur le calendrier du planning (à l’écran et dans le PDF). La légende rappelle qui il désigne : « Marie DUPONT (Mimi) ».

## 1.8.3

- **Planning des absences : « Remplacement pourvu »** pour une absence dont le contrat a été fait en dehors de l’application. Il suffit de cliquer sur la période dans le planning, de cocher la case et d’indiquer le nom du remplaçant (facultatif). Ce nom peut être pris dans l’annuaire ou tapé librement.
  - La période n’apparaît plus comme « non remplacée ». L’agenda affiche le nom du remplaçant (ou ✓), et la liste indique « (contrat hors application) ».
  - Elle ne compte plus dans les « absences à remplacer » de l’accueil, et elle n’est plus proposée au moment de faire un contrat.
  - Décocher la case la remet « à remplacer ».

## 1.8.2

- **Passe-plat : envoi de dossiers entiers.** Glissez un dossier dans la fenêtre, ou utilisez le bouton « Choisir un dossier… ». Il arrive sur le Bureau de l’autre PC avec tous ses sous-dossiers, y compris les sous-dossiers vides.
  - Si un dossier du même nom existe déjà sur ce Bureau, le nouveau devient « Dossier (2) » : rien n’est mélangé ni écrasé.
  - Une seule ligne par dossier, avec le nombre de fichiers et une barre de progression globale. Sur l’autre PC, un message « Dossier reçu » propose « Ouvrir » et « Dossier ».
  - Si l’envoi est interrompu (annulation, PC éteint), le bouton **« Reprendre »** repart du fichier interrompu, dans le même dossier d’arrivée.
  - **Les deux PC doivent être à jour** (1.8.2 ou plus).

## 1.8.1

- **Ménage automatique** : un envoi Passe-plat ou un scan interrompu (PC éteint ou application fermée en plein transfert) pouvait laisser un fichier provisoire caché sur le Bureau (« ~lbk-….part ») ou dans le dossier temporaire de Windows. Ces fichiers sont désormais effacés tout seuls au bout de 24 heures. Les transferts en cours et vos documents ne sont jamais touchés.

## 1.8.0

- **Nouveau : Passe-plat**, pour envoyer des fichiers à un autre PC du cabinet. Ils arrivent **sur son Bureau**.
  - **Glissez des fichiers n’importe où dans la fenêtre** (ou bouton « Choisir des fichiers… ») et choisissez le PC qui les reçoit.
  - Quelle que soit la taille, même plusieurs gigaoctets. Une barre de progression s’affiche, et on peut annuler un envoi ou le réessayer.
  - L’échange se fait directement sur le réseau du cabinet et il est **chiffré**, avec l’association déjà faite entre les PC (rien ne passe par Internet).
  - Sur le PC qui reçoit, un message « Fichier reçu » propose « Ouvrir » et « Dossier ». Un fichier existant n’est jamais écrasé : le nouveau devient « nom (2) ».
  - Accessible par la tuile « Passe-plat » de l’accueil et par l’icône ⇄ en haut.

## 1.7.9

- **Démarrage avec Windows** : l’application se lance toute seule à l’ouverture de la session, directement dans la **zone de notification** (sans ouvrir la fenêtre). La synchronisation et l’application mobile sont donc disponibles dès que le PC est allumé. Pour ouvrir la fenêtre : cliquer sur l’icône, ou lancer l’application comme d’habitude.
- Activé par défaut ; désactivable dans Paramètres › « Arrière-plan » (réglage propre à chaque PC). La désinstallation retire ce démarrage automatique.

## 1.7.8

- **Scan depuis le téléphone** : l’écran reste allumé pendant le scan et l’envoi au PC (plus de mise en veille entre deux pages).

## 1.7.7

- **Rognage des pages scannées** : bouton ✂ (ou toucher la vignette) pour placer les 4 coins du document ; la page est redressée (perspective corrigée). Une loupe, affichée dans le coin opposé pour ne pas être cachée par le doigt, permet de viser précisément.

## 1.7.6

- **Scan de plusieurs pages depuis le téléphone** : les pages déjà photographiées ne sont plus perdues quand Android ferme le navigateur pendant la prise de vue ; l’application les retrouve au retour et on peut enchaîner la page suivante.

## 1.7.5

- **L’application reste active en arrière-plan** : la croix ne ferme plus l’application, elle la range dans la **zone de notification**, près de l’horloge. La synchronisation entre les PC et l’application mobile continuent de fonctionner.
  - Pour la rouvrir : cliquer sur son icône, ou la relancer normalement (raccourci, menu Démarrer).
  - Pour la fermer vraiment : clic droit sur l’icône › **Quitter**.
  - Réglage dans Paramètres › « Fermeture de la fenêtre », propre à chaque PC.

## 1.7.4

- **Contrats posés directement sur le Bureau** : plus aucun dossier n’est créé, ni à la génération du contrat, ni à l’import du contrat signé (depuis le PC ou le téléphone). Vous les rangez ensuite où vous voulez. L’Historique les retrouve (« Retrouvé ? » / « Localiser… »). Si le fichier signé choisi est déjà sur le Bureau, il est rattaché au contrat sans être copié.
- **Historique : archivage automatique**. Les contrats dont la date est passée vont dans « Contrats archivés », en bas de la page (repliable). La liste principale ne montre plus que les contrats en cours et à venir.
- **Planning des absences** : le titulaire se choisit dans un **menu déroulant**, avec la couleur de chaque kiné, à la place de la rangée de boutons.

## 1.7.3

- Application mobile, **scan** : le bouton « Photographier » rouvre bien l’appareil photo pour chaque page, sur iPhone. Avant, il ne marchait qu’une fois et il fallait passer par « Photos ». Après la première page, il devient « Page suivante ».
- Application mobile, **soins à domicile** : nouveau bouton **« Résumé des demandes à pourvoir »**. Il prépare un seul message WhatsApp avec toutes les demandes non pourvues, de la plus ancienne à la plus récente. Pour chaque patient : post-op, motif, jours à pourvoir et jours déjà pris, date de début, date d’appel et adresse.

## 1.7.2

- Application mobile, **nouvelle tuile « Scanner vers le Bureau »** : le téléphone sert de scanner pour n’importe quel document.
  - Photographier les pages (rendu « document », rotation, ordre), donner un nom si on veut, puis envoyer.
  - Le PDF est déposé **directement sur le Bureau** du PC, en dehors de tout dossier. Sans nom, il s’appelle « Scan AAAA-MM-JJ HHhMM ».
  - S’il y a plusieurs PC au cabinet, on choisit **sur le Bureau de quel PC** déposer le PDF. Le téléphone retient le dernier PC choisi.
  - Un fichier existant n’est jamais écrasé : le nouveau devient « nom (2).pdf ». Un message s’affiche sur le PC qui reçoit le PDF.
  - « Scanner un autre document » permet d’enchaîner les scans.

## 1.7.1

- Application mobile, **association plus simple et plus solide** :
  - le PC a désormais une **adresse fixe sur le Wi-Fi : baux-kines.local:47812**. L’application installée sur l’iPhone retrouve le PC toute seule, même si la box change l’adresse du PC ;
  - association avec un **code à 5 chiffres** tapé dans l’application du téléphone, comme entre les PC (le QR code reste possible) ;
  - un téléphone associé sur un PC est **reconnu par tous les PC du cabinet** (synchronisé) : il marche avec le PC allumé, quel qu’il soit. « Retirer » le retire partout ;
  - si le PC ne répond pas, le téléphone **réessaie tout seul** toutes les 5 secondes ;
  - l’application du téléphone **se met à jour toute seule** en même temps que celle du PC.
- « Réparer le pare-feu… » autorise aussi l’adresse baux-kines.local.

## 1.7.0

- **Nouvelle application mobile** (iPhone et Android), fournie par ce PC sur le Wi-Fi du cabinet. Elle s’installe sur l’écran d’accueil du téléphone, sans passer par l’App Store.
  - **Scanner un contrat signé** : choisir le contrat, photographier les pages (rendu « document » noir et blanc, rotation, ordre des pages), puis envoyer. Le PC assemble un seul PDF et le range dans « Contrats › année › Signés » du titulaire. Aucun PDF ni aucune photo ne reste sur le téléphone.
  - **Soins à domicile par WhatsApp** : liste des demandes en cours. La fiche du patient est mise en forme et s’envoie par WhatsApp, directement au titulaire choisi s’il a un portable dans l’annuaire.
- Paramètres › Application mobile : « Associer un téléphone » (QR code à viser avec l’appareil photo), liste des téléphones associés, bouton « Retirer ».
- Fiche titulaire : nouveau champ « Portable » (WhatsApp).

## 1.6.23

- Historique : les contrats déplacés à la main (du Bureau vers le dossier de rangement du titulaire), même renommés, sont recherchés automatiquement sur le Bureau et dans le dossier de rangement (sous-dossiers compris). Un bouton « Retrouvé ? » propose de pointer dessus (fichier signé ou à signer), sans déplacer ni renommer le fichier. Si rien n’est trouvé, « Localiser… » permet de choisir le fichier.

## 1.6.22

- Ordre alphabétique cohérent avec l’affichage : les listes qui montrent « Prénom NOM » (soins à domicile « Je coche pour », légende, envoi par e-mail, filtres et légende du planning) sont triées par prénom ; celles qui montrent « NOM Prénom » (contrat, absences, historique, annuaire) restent triées par nom. Les couleurs des kinés ne changent pas.

## 1.6.21

- Menus déroulants de titulaires (contrat, soins à domicile « Je coche pour », planning, historique…) : la couleur de chaque kiné apparaît en barre sur le côté de son nom dans la liste, et sur le côté du menu une fois le titulaire choisi.

## 1.6.20

- Soins à domicile : la date d’appel est désormais toujours colorée, même s’il n’y a qu’une demande ou si toutes ont été appelées le même jour. Vert pour une demande récente, puis jaune, orange et rouge à mesure qu’elle vieillit (rouge = la plus ancienne, ou 14 jours et plus).

## 1.6.19

- Soins à domicile : la date d’appel des demandes en cours est colorée selon leur ancienneté, comparées entre elles (la plus récente en vert, la plus ancienne en rouge) ; l’infobulle indique depuis combien de jours le patient a appelé.

## 1.6.18

- Anniversaires : la fenêtre signale aussi l’anniversaire d’un remplaçant lorsqu’il est au cabinet ce jour-là (contrat de remplacement en cours), avec le nom du titulaire remplacé.

## 1.6.17

- Anniversaires : la fenêtre s’affiche désormais à chaque ouverture de l’application le jour de l’anniversaire (et plus une seule fois par jour).

## 1.6.16

- Anniversaires : à l’ouverture de l’application, une fenêtre signale l’anniversaire d’un titulaire (date de naissance de sa fiche), avec son âge. Affichée une fois par jour sur chaque PC. Né un 29 février : fêté le 28 les années non bissextiles.

## 1.6.15

- Doublons fusionnés automatiquement (au démarrage et à chaque synchronisation) :
  - fiches de l’annuaire en double (même rôle, même nom et prénom, saisies sur deux PC avant l’association) : une seule fiche est gardée, complétée avec les informations des autres ; contrats, absences, soins à domicile et conditions mémorisées y sont rattachés ;
  - contrats en double (même titulaire, même remplaçant, mêmes dates) : un seul est gardé (le signé en priorité).
- Les doublons retirés disparaissent aussi sur les autres PC et ne reviennent pas.

## 1.6.14

- Synchronisation : correction de l’alerte « Écoute impossible sur le port 47812 » après une mise à jour automatique. L’ancienne version libère désormais ses ports avant de relancer la nouvelle, et si le port est encore occupé au démarrage, l’appli réessaie toute seule toutes les 5 secondes.

## 1.6.13

- « Refaire » un contrat reprend tout le contrat à l’identique : dates de début et de fin, date limite de versement, « fait le / à », rétrocession, rayon, pénalité… Il suffit de modifier le ou les éléments voulus. Si la fin change, la date de versement suit avec le même écart.

## 1.6.12

- Retirer un contrat de l’historique (erreur, coquille) ne fait plus disparaître l’absence du planning : la période reste comme absence du titulaire.
- Les contrats retirés sont conservés dans une archive, en bas de l’historique (« Contrats retirés de l’historique »), d’où ils peuvent être ouverts ou restaurés. L’archive est synchronisée entre les PC.

## 1.6.11

- Synchronisation : un PC associé est affiché « en ligne » dès qu’un échange direct réussit (avant, il restait « hors ligne » si les annonces réseau étaient filtrées).
- Les annonces sont aussi envoyées directement à la dernière adresse connue de chaque PC associé.
- Nouveau bouton « Réparer le pare-feu… » (Paramètres › Synchronisation) : supprime les blocages et autorise l’appli et les ports 47811/47812 sur tous les réseaux (accord administrateur demandé).
- Heure à laquelle un PC hors ligne a été vu pour la dernière fois.

## 1.6.10
- Barre du haut : une seule icône « Annuaire » pour les titulaires et les remplaçants (elle rouvre le dernier onglet utilisé).
- Soins à domicile : l’adresse du patient a une case « Ville » à part. Vide, elle vaut « 34560 Poussan » (écrit en grisé dans la case). Les adresses déjà saisies sont découpées automatiquement en rue + ville.

## 1.6.9
- Barre du haut : les menus sont remplacés par les icônes des tuiles de l’accueil (nom en info-bulle). Titulaires et remplaçants partagent l’icône de l’annuaire, avec une pastille « T » ou « R ».

## 1.6.8
- Planning (écran et PDF de l’agenda) : seuls les jours du lundi au vendredi sont affichés, les samedis et dimanches n’apparaissent plus.

## 1.6.7
- Remplaçants : plus de signature ni de paraphe enregistrés, ils signent et paraphent eux-mêmes chaque contrat. Les signatures déjà enregistrées pour des remplaçants sont supprimées.
- Fiche remplaçant : nouveau champ « Téléphone » (mis en forme automatiquement), affiché dans l’annuaire et au moment du contrat.

## 1.6.6
- Vacances scolaires de la zone C (Hérault, académie de Montpellier) : liseré bleu et nom des vacances dans le planning (écran et PDF) et dans les calendriers de saisie, avec la légende. Dates officielles intégrées jusqu’à l’été 2028, puis actualisées automatiquement (au plus une fois par semaine) depuis le calendrier scolaire de l’Éducation nationale.

## 1.6.5
- Planning : une absence qui se termine un samedi ou un dimanche s’arrête désormais au vendredi (le week-end n’est pas compté). La fiche de l’absence l’indique. Les absences déjà saisies sont corrigées au démarrage. Une absence qui ne couvre qu’un week-end n’est pas modifiée.

## 1.6.4
- Correction : l’application ne s’ouvrait plus (« Impossible de supprimer le fichier à remplacer ») quand un autre programme (antivirus, indexation, OneDrive…) gardait ouvert un de ses fichiers. L’enregistrement réessaie puis écrit directement par-dessus le fichier ; un échec d’écriture de la configuration réseau n’empêche plus le démarrage.

## 1.6.3
- Couleur du titulaire visible : pastille dans l’en-tête de sa fiche (elle suit la couleur choisie) et devant son nom dans l’annuaire.
- Le nom du contrat généré se termine par « - à signer » (le contrat signé importé garde le même nom, terminé par « - signé »).
- Planning : 12 mois affichés par défaut.
- Planning PDF (agenda ou liste) : une fenêtre demande la période (mois de début et de fin), proposée d’après l’affichage ; la mise en page de l’agenda s’y choisit aussi.

## 1.6.2
- Nouvelle organisation du dossier de chaque titulaire : Contrats › 2026 › À signer et Contrats › 2026 › Signés. L’année est celle du début du remplacement.

## 1.6.1
- Rangement par année : dans le dossier du titulaire, « Contrats à signer » et « Contrats signés » sont placés dans un dossier à l’année du début du remplacement (par exemple « MARTIN Paul\2026\Contrats à signer »).

## 1.6.0
- Paraphes : la fiche du titulaire a un champ « Paraphe » (ses initiales, bouton « Mes initiales »). À la génération, « Parapher chaque page » (coché par défaut, choix mémorisé par titulaire) ajoute en bas de chaque page du contrat ses initiales manuscrites, avec une case vide pour le paraphe du remplaçant.

## 1.5.9
- Dossier de chaque titulaire : deux sous-dossiers, « Contrats à signer » (les contrats générés y sont désormais rangés) et « Contrats signés ».
- Historique : « Importer un contrat signé… » (PDF ou photo). Le contrat correspondant est proposé d’après le nom du fichier ; le fichier est copié dans « Contrats signés » sous le nom du contrat suivi de « - signé ». Chaque ligne a aussi son bouton « Importer signé », puis l’étiquette « Signé » et « Ouvrir le signé ».
- Archivage : la confirmation est obligatoire, « Annuler » est sélectionné par défaut (la touche Entrée n’archive plus par mégarde).
- Annuaire : le bouton « Dossier » du titulaire devient une icône de dossier.

## 1.5.8
- Annuaire : les titulaires et les remplaçants peuvent être archivés (bouton « Archiver » dans la liste ou dans la fiche). Une fiche archivée n’apparaît plus dans les listes de choix (nouveau contrat, planning, soins à domicile) ; ses contrats restent dans l’historique. Le bouton « Archivés » de l’annuaire les affiche, avec « Restaurer » pour les remettre.

## 1.5.7
- Correction : dans la fiche, une signature ne déborde plus de son cadre, quelle que soit la forme de l’image.
- Signature importée : les marges blanches ou transparentes autour du trait sont retirées automatiquement, pour une signature bien visible à l’écran et sur le contrat.

## 1.5.6
- Fiche titulaire : choix de la couleur du titulaire (planning des absences, soins à domicile), dans la palette ou « Autre… ». Les couleurs déjà prises portent les initiales de leur titulaire. Si la couleur choisie est celle d’un autre titulaire, l’application propose de lui donner la couleur actuelle en échange.

## 1.5.5
- Envoi de la fiche par e-mail : si aucune messagerie (Outlook…) n’est installée, ou si elle ne s’ouvre pas, l’application propose « Copier le message » (destinataire, objet et texte), à coller dans Gmail, Outlook.com, etc. Le bouton indique la messagerie utilisée (« Ouvrir dans Outlook »).

## 1.5.4
- Soins à domicile : bouton « ✉ Envoyer » (dans la liste et dans la fiche du patient). On choisit le titulaire et la messagerie (Outlook) s’ouvre avec son adresse et un message déjà rédigé : patient, post-op, motif, début des soins, fréquence, jours déjà pris, téléphone, adresse et lien d’itinéraire Google Maps.

## 1.5.3
- Soins à domicile : cliquez sur l’adresse du patient pour l’ouvrir dans Google Maps (aussi depuis sa fiche, « Voir sur Google Maps »).
- Le numéro de téléphone du patient est affiché dans la liste, écrit par paires (06 12 34 56 78) ; un clic le copie.

## 1.5.2
- Mise à jour sans installateur : l’application télécharge la nouvelle version (archive vérifiée), remplace elle-même ses fichiers et redémarre en quelques secondes. Les antivirus (Bitdefender…) ne bloquent plus la mise à jour. Vos données sont sauvegardées juste avant, comme d’habitude.

## 1.5.1
- Les mises à jour sont téléchargées dans un dossier fixe (`AppData\Local\Les Baux Kines\MisesAJour`) au lieu du dossier temporaire de Windows. Un antivirus (Bitdefender…) peut ainsi être réglé avec deux exceptions de dossier : `AppData\Local\Programs\Les Baux Kinés` et `AppData\Local\Les Baux Kines`.

## 1.5.0
- Synchronisation directe entre les PC du cabinet, sans dossier partagé ni identifiants Windows : dans Paramètres → Synchronisation, cliquez sur « Associer un PC » sur les deux PC, puis choisissez l'autre PC et tapez son code à 5 chiffres. Les données sont échangées directement sur le réseau local, chiffrées, au démarrage puis après chaque modification.
- À la première ouverture, Windows demande d'autoriser Les Baux Kinés sur le réseau privé : cliquez sur « Autoriser ».
- Le dossier partagé reste possible (NAS…), dans « Autre méthode ».

## 1.4.1
- Correction de la mise à jour : elle ne s'arrête plus sur « le fichier est utilisé par un autre processus ». L'installateur attend la fermeture complète de l'application et, si un fichier reste occupé (antivirus…), remplace les fichiers un par un.
- Rappel des nouveautés de la 1.4 : planning des absences (agenda et liste PDF), soins à domicile, synchronisation entre les PC du cabinet, départements écrits correctement, majuscules automatiques, navigation rapide, dossier doublon.

## 1.4.0
- Planning des absences : saisie des absences des titulaires (congés, formation…), agenda à l'écran et liste chronologique par mois. Export PDF de l'agenda (2 mois par page, ou 1 mois par page en paysage si trop chargé) et de la liste, pour un ou plusieurs titulaires.
- Contrat : quand on choisit le titulaire, la prochaine absence prévue au planning est proposée comme période de remplacement.
- Nouveau module « Soins à domicile » : date d'appel, début des soins, motif, étiquette rouge « Post-op », fréquence par semaine. Chaque titulaire coche les jours qu'il prend (lundi → vendredi) jusqu'à la fréquence prévue.
- Synchronisation entre les PC du cabinet par un dossier partagé du réseau local : au démarrage, puis après chaque modification (Paramètres → Synchronisation).
- Retrait des tuiles « Relevé de rétrocession » et « Attestation de remplacement ».

## 1.3.0
- Département : tapez le numéro (34) ou le nom, même sans accent (herault, lozere). L'application l'écrit correctement : « de l’Hérault », « de la Lozère », « du Gard », « des Landes ». L'Hérault est proposé par défaut (modifiable dans Paramètres).
- Majuscules automatiques : prénom (jean-pierre → Jean-Pierre), nom (en majuscules), ville de naissance, ville de l'adresse et lieu de signature.
- Navigation rapide en haut à droite : Titulaires, Remplaçants, Contrats, Paramètres.
- Paramètres → Dossier doublon : une copie de chaque contrat est enregistrée dans un second dossier (par exemple un dossier commun aux remplaçants), avec ou sans sous-dossier par remplaçant ou par titulaire.
- Paramètres : bouton « Enregistrer », avec un avertissement si on quitte l'écran sans enregistrer.
- La vérification des mises à jour au démarrage réessaie automatiquement si Internet n'est pas encore disponible.

## 1.2.1
- Mise à jour : seule l'application installée est fermée pendant l'installation. Une copie portable ouverte en même temps n'est plus fermée.

## 1.2.0
- Mise à jour automatique : au démarrage, l'application vérifie s'il existe une nouvelle version et propose de l'installer en un clic. Vos données sont sauvegardées avant chaque mise à jour.
- Paramètres → Mises à jour : rechercher une mise à jour à la demande, ou désactiver la vérification automatique.
- Correction : sur un petit écran, la fenêtre de création d'un titulaire ou d'un remplaçant dépassait de l'écran. Les fenêtres ont maintenant un ascenseur.
- Toute l'application s'adapte aux petites fenêtres : colonnes empilées, tableaux défilants, taille minimale qui ne dépasse jamais l'écran.

## 1.1.0
- Application beaucoup plus légère (1 Mo au lieu de 358 Mo) et démarrage en une seconde.
- Installateur avec mise à jour sans perte de données.
- Les conditions du remplacement (rétrocession, délai de versement, rayon, clause pénale, conciliation, lieu, signatures) sont mémorisées et reprises au remplacement suivant.

## 1.0.0
- Première version : contrat-type de remplacement de l'Ordre (version du 28/03/2023), annuaire des titulaires et remplaçants, calendrier, signatures, PDF.
