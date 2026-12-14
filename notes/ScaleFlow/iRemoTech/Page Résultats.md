---
tags: [iremotech, resultats, irtResultats, post_runs, irt__action, startIrtLog, aggregateResults]
source: CLAUDE.md
---

# Page Résultats

**iRemoTech — page Résultats** (`components/IrtResults.tsx`, onglet `resultats` / page `irtResultats`) : chaque compte traité par Posting / Story CTA / carrousel / setup / warm-up est enregistré dans `post_runs` (`type` = `irt_<action>`, une ligne par lancement, `details` = `{ name, ok, error, device, phone, at, action }`) par `startIrtLog` (`src/lib/irtResults.ts`) ; agrégation pure `aggregateResults` (testée). Les sessions serveur l'alimentent aussi (écrites par `worker.mjs`).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Suivi des comptes]] · [[Bilan du posting]] · [[iRemoTech sur serveur]]
- Fichiers : `desktop-app/src/components/IrtResults.tsx`, `desktop-app/src/lib/irtResults.ts`, `desktop-app/public/irt-worker/worker.mjs`
