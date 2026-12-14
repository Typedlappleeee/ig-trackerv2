---
tags: [espaces-interface, AppInner, goSpace, last, setPage, onNavigate, setInfra, PageKey, TITLES, navFor]
source: CLAUDE.md
---

# Navigation

**Navigation** (`App.tsx` `AppInner`) : `setPage(p, space?)` bascule tout seul dans l'espace de la page (« Banque » depuis GeeLark ou iRemoTech → espace ScaleFlow ; « Publication » depuis l'accueil → GeeLark) ; `goSpace` rouvre la DERNIÈRE page de l'espace (`last`). Toute page reçoit ce `setPage` comme `onNavigate` : ne jamais appeler `setInfra` à la main. Une nouvelle page = l'ajouter à `PageKey` (`Shell.tsx`), à `TITLES`, au menu de son espace (`navFor`) et à `spaces.ts`.

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Voir aussi : [[Un lien par page]] · [[Téléphone]] · [[VA création]] · [[« Voir l'appli comme… »]]
- Fichiers : `desktop-app/src/App.tsx`, `desktop-app/src/Shell.tsx`, `desktop-app/src/lib/spaces.ts`
