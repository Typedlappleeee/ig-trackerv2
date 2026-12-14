---
tags: [espaces-interface, post_runs, onlyDevicesRuns, useHubData, weekPosts, onlyIrtRuns, details_0_action, irt, posting]
source: CLAUDE.md
---

# Chiffres par service, jamais mélangés

**Chiffres par service, jamais mélangés** : GeeLark et iRemoTech écrivent tous deux dans `post_runs`. `src/lib/runSource.ts` (tests) : `onlyDevicesRuns` (GeeLark / Cloud : graphique « Comptes publiés » `activitySeries.ts`, `useHubData` `weekPosts` + activité récente, page Activité) et `onlyIrtRuns` (carte iRemoTech de l'accueil) — une ligne iRemoTech se reconnaît à `details[0].action` (son type peut être `irt_…` ou, en repli, `posting` / `story`). Toute nouvelle lecture de `post_runs` doit passer par l'un des deux.

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Voir aussi : [[Bilan du posting]]
- Fichiers : `desktop-app/src/lib/runSource.ts`, `desktop-app/src/lib/activitySeries.ts`
