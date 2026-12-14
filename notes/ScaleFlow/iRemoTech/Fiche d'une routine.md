---
tags: [iremotech, openRoutine, folderLeft, wrbank, iremotech_device_meta, routineFacts_def, listRoutineRuns, progress_routine, failureCauses, fetchAllServerLogs, runDiagnostic]
source: CLAUDE.md
---

# Fiche d'une routine

**FICHE d'une routine (demande du propriétaire, 04/12/2026 : « pouvoir voir les infos des routines, le marché lancé, le dossier de posting, les comptes »)** : dans Serveur › Routines, une routine se déplie (clic sur son titre ou « ▾ Détails », état `openRoutine` d'`IrtServerRuns.tsx`, une à la fois) → `components/IrtRoutineInfo.tsx` : marché des textes + d'où ils viennent, lien CTA (Story), dossier de la Banque avec ce qu'il y RESTE à publier (`folderLeft` : médias du dossier jamais publiés, copies spoofées seulement pour une Story — même règle que `wrbank` : médias rangés directement dans le dossier) et pour combien de passages ça suffit (comptes × posts par compte), rythme ou passages d'une série, comptes iPhone par iPhone (`containers: null` = « tous ses comptes au moment du passage » → liste ACTUELLE lue dans `iremotech_device_meta`), réglages, date de création. Lecture pure de la recette dans `irtRoutine.ts` : `routineFacts(def)` et `routineAccounts(def, listes actuelles)` (tests). Rien n'est modifié depuis la fiche. PASSAGES de la routine (05/12/2026, « ajoute les logs aux routines ») : `listRoutineRuns` (`irtServer.ts`, sessions dont `progress.routine` = id de la routine, 8 dernières) → ligne « Passages » de la fiche (heure, état, ✓ / ✗ / prévus, 2 premières raisons via `failureCauses`) ; bouton « Journal » = `fetchAllServerLogs` (journal entier par pages de 500) → `runDiagnostic`, affiché et copiable.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Suivi des comptes]] · [[iRemoTech sur serveur]] · [[Liens CTA automatiques]] · [[Série « toutes les X heures, N fois »]]
- Fichiers : `desktop-app/src/components/IrtServerRuns.tsx`, `desktop-app/src/components/IrtRoutineInfo.tsx`, `desktop-app/src/lib/irtRoutine.ts`, `desktop-app/src/lib/irtServer.ts`
