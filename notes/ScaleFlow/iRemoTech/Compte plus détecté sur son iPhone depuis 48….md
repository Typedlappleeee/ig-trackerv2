---
tags: [iremotech, onAccountsSeen, list_accounts, sf_seen, iremotech_device_meta, noteRead, NOT_IN_LIST, goneAccounts, applyRead, worthSaving, devEntries, withDevEntries, noteSeenRead, noteSeen, seen, wseenGet, wseenPut, waccounts, reconcileWithIrt]
source: CLAUDE.md
---

# Compte plus détecté sur son iPhone depuis 48…

**iRemoTech — compte PLUS DÉTECTÉ sur son iPhone depuis 48 h → retiré de la liste (demande du propriétaire, 04/12/2026)** : les sessions SERVEUR lisaient la liste des comptes à l'écran (« introuvable sur cet iPhone → ignoré ») sans jamais la reporter (seule la page écoutait `onAccountsSeen`) : un compte remplacé restait dans ScaleFlow tant qu'un `list_accounts` ne passait pas. Règles pures + tests `src/lib/irtSeen.ts` : ligne sentinelle `__sf_seen__` de `iremotech_device_meta` (`{ seen, miss, read }`, clés « <id iPhone>::<compte> », aucun SQL) ; chaque lecture FIABLE note les comptes vus et ceux qui manquent (`noteRead` ; fiable = `list_accounts` réussi, ou liste ouverte pour une bascule avec ≥ 2 identifiants lus — même seuil que `NOT_IN_LIST`) ; un compte est retiré quand une lecture ne le trouve toujours pas 48 h après la 1re où il manquait, sans avoir été revu entre-temps (`goneAccounts`, `applyRead`) — il faut donc DEUX lectures sans lui : un iPhone hors ligne ne perd aucun compte ; jamais un jailbreak (« Default », containers sans « @ »), jamais une liste vidée. Écriture seulement si quelque chose change pour l'iPhone ou après 1 h (`worthSaving`), et seules les entrées de CET iPhone sont remplacées (`devEntries` / `withDevEntries`). Page : `irtSeenStore.ts` `noteSeenRead`, appelée par l'écouteur `onAccountsSeen` de `BlowAutoPilot.tsx` (en plus du retrait après 2 lectures identiques, inchangé). Serveur : `irtWorker.ts` `noteSeen` (écouteur `onAccountsSeen` + crochet `seen` du scan quotidien : un `list_accounts` réussi remet les comptes « vus »), fonctions `wseenGet` / `wseenPut` de `worker.mjs` VERSION 13 (sans elles : rien n'est noté), retrait par `waccounts`, ligne « 🧹 … plus détecté … depuis 48 h » au journal. Un `list_accounts` réussi retire toujours un compte déconnecté tout de suite (`reconcileWithIrt`, inchangé).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Routines - toujours les comptes réels des…]] · [[iRemoTech sur serveur]] · [[Liste des comptes partagée de chaque iPhone]] · [[Statut Instagram des comptes]]
- Fichiers : `desktop-app/src/lib/irtSeen.ts`, `desktop-app/src/lib/irtSeenStore.ts`, `desktop-app/src/pages/BlowAutoPilot.tsx`, `desktop-app/src/irtWorker.ts`, `desktop-app/public/irt-worker/worker.mjs`
