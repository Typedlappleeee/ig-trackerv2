---
tags: [scaleflow, iremotech]
source: CLAUDE.md
---

# iRemoTech — page Résultats

**iRemoTech — page Résultats** (`components/IrtResults.tsx`, onglet `resultats` / page `irtResultats`) : chaque compte traité par Posting / Story CTA / carrousel / setup / warm-up est enregistré dans `post_runs` (`type` = `irt_<action>`, une ligne par lancement, `details` = `{ name, ok, error, device, phone, at, action }`) par `startIrtLog` (`src/lib/irtResults.ts`) ; agrégation pure `aggregateResults` (testée). Les sessions serveur l'alimentent aussi (écrites par `worker.mjs`).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[iRemoTech — Suivi des comptes]] · [[iRemoTech sur SERVEUR]]
- Fichiers : `desktop-app/src/components/IrtResults.tsx`, `desktop-app/src/lib/irtResults.ts`, `desktop-app/public/irt-worker/worker.mjs`
