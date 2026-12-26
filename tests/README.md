# Tests

L'application compilée est lancée dans un bac à sable (base fictive, ports à part) et pilotée comme par un utilisateur : vrais clics, vraies saisies, copies d'écran.
Ni les vraies données, ni l'application installée ne sont touchées.

```
powershell -ExecutionPolicy Bypass -File tests/construire.ps1   # compile l'application de test
node tests/lancer.mjs                                           # simplifiée : suites du fichier NOUVEAUTES
node tests/lancer.mjs complete                                  # toutes les suites
node tests/lancer.mjs prise-rdv dispos                          # au choix
```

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
5. Les suites tournent l'une après l'autre, sans recompiler pendant ce temps (ports partagés).
6. La nuit (18 h à 8 h), l'application testée croit qu'il est 10 h 30. `LBK_HEURE=reelle` garde l'heure de l'ordinateur.

Dernière campagne complète : 2.15.0, le 27/12/2026.

Limite connue : la base fictive va du 23/11/2026 au 13/02/2027 et des suites citent ces dates. À décaler avant fin janvier 2027.

Non couvert : envoi réel de SMS et d'e-mails, notification sur un vrai téléphone, installateur.

## Mode d'emploi

À refaire à chaque campagne complète, puis à relire page par page :

```
node docs/notice/captures.mjs   # copies d'écran, base fictive
node docs/notice/notice.mjs     # docs/Mode-d-emploi.pdf
```

Les textes sont dans `docs/notice/notice.mjs`.
