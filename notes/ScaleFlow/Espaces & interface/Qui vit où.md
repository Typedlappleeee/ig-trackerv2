---
tags: [espaces-interface, COMMON_PAGES, sfHome, explore, bank, studio, blowTools, blowContent, blowGenjutsu, genjutsu, links, fbReels, ANYWHERE_PAGES, settings, pricing, admin, SERVICE_PAGES, irt, visibleSpaces]
source: CLAUDE.md
---

# Qui vit où

**Qui vit où** : `src/lib/spaces.ts` (pur + tests) — `COMMON_PAGES` (accueil `sfHome`, `explore` = « Tous les outils », `bank`, `studio` / `blowTools`, `blowContent`, `blowGenjutsu`, `genjutsu`, `links`, `fbReels`) vivent dans l'espace ScaleFlow ; `ANYWHERE_PAGES` (`settings`, `pricing`, `admin`) s'ouvrent là où l'on est ; le reste appartient à un ou plusieurs services (`SERVICE_PAGES`, `irt*` = iRemoTech). `spaceFor(page, espace courant, espaces permis)` dit où ouvrir une page ; `visibleSpaces` : un client ne voit que ScaleFlow, Veille et GeeLark, l'accès Blowsome / super-admin ouvre iRemoTech, Blowsome, Cloud.

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Voir aussi : [[VA création]]
- Fichiers : `desktop-app/src/lib/spaces.ts`
