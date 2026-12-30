# Tests

L'application compilée est lancée dans un bac à sable (base fictive, ports à part) et pilotée comme par un utilisateur : vrais clics, vraies saisies, copies d'écran.
Ni les vraies données, ni l'application installée ne sont touchées.

```
powershell -ExecutionPolicy Bypass -File tests/construire.ps1   # compile l'application de test
node tests/lancer.mjs                                           # simplifiée : suites du fichier NOUVEAUTES
node tests/lancer.mjs complete                                  # toutes les suites
node tests/lancer.mjs prise-rdv dispos                          # au choix
```

`node tests/stress.mjs [pannes] [sms]` : deux PC, pannes nettes à répétition pendant l'envoi de SMS (environ 8 minutes, à lancer seul).

Dossier de travail : `LBK_TESTS` (par défaut `%TEMP%\lbk-tests`). Résultats dans `resultats\`, copies d'écran dans un dossier par suite.

## Protocole

| | Simplifiée | Complète |
|---|---|---|
| Quand | version courante | version majeure, mise en service, sur demande |
| Suites | celles de `NOUVEAUTES` | toutes |
| Copies d'écran | celles des nouveautés, regardées une à une | celles des nouveautés et des écrans modifiés |
| Mode d'emploi | inchangé | refait (ci-dessous) |

1. Chaque nouveauté a sa suite, ou des contrôles ajoutés à la suite de l'écran concerné. `NOUVEAUTES` liste celles de la version en cours.
2. Un comportement changé volontairement : la suite est corrigée dans le même commit. Un contrôle périmé est retiré, jamais ignoré.
3. Un échec est rejoué une fois. S'il ne se reproduit pas, il est marqué `INSTABLE` et sa cause est cherchée.
4. Une suite passe par le chemin le moins favorable : appli mobile sans planning ouvert, patient sans portable, réglage vide.
5. Deux suites tournent en même temps (`LBK_VOIES` pour changer ce nombre), chacune avec ses données et ses ports. Ne pas recompiler pendant ce temps. Un échec est rejoué seul, à la fin.
   Avancement et temps restant estimés, affichés toutes les 2 minutes.
   Dans une suite : `PORT` (appli) et `PORT_TEL` (téléphone simulé) de `harnais.mjs`, jamais de numéro en dur.
6. La nuit (18 h à 8 h), l'application testée croit qu'il est 10 h 30. `LBK_HEURE=reelle` garde l'heure de l'ordinateur.

Dernière campagne complète : 2.23.0, le 28/12/2026 (avec stress test et mode d’emploi refait).

Limite connue : la base fictive va du 23/11/2026 au 13/02/2027 et des suites citent ces dates. À décaler avant fin janvier 2027.

Non couvert : envoi réel de SMS et d'e-mails, notification sur un vrai téléphone, installateur.

## Mode d'emploi

À refaire à chaque campagne complète, puis à relire page par page :

```
node docs/notice/captures.mjs   # copies d'écran, base fictive
node docs/notice/notice.mjs     # docs/Mode-d-emploi.pdf
node docs/notice/installation.mjs # docs/Manuel-d-installation.pdf (textes : renderer/guide-textes.js)
```

Les textes sont dans `docs/notice/notice.mjs`.
