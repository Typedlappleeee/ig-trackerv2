---
tags: [espaces-interface, useNarrow, narrow, navOpen, go, MOBILE_TABS, MOBILE_LABEL, head, sf-app, 100dvh, 100vh, sf-bottom, RunWidget, sf-modal_-wrap, Modal, sf-sheet, sf-hero, sf-hscroll, sf-m-grid2, sf-m-hide, sf-m-only, mLine, mGroupHead, goto_page_space, audit, tiles_N]
source: CLAUDE.md
---

# Téléphone

**TÉLÉPHONE** (demande du propriétaire, 03/12/2026 : « à mort utilisable sur tel ») — seuil 860 px partout (`useNarrow()` de `lib/ui.tsx`, `narrow` dans `Shell.tsx`, feuille `src/lib/mobile.ts`). `Shell.tsx` : le menu devient un TIROIR par-dessus la page (`navOpen`, voile, fermé à chaque navigation par `go()`), avec la rangée des espaces en haut et langue / Abonnements / Réglages en bas ; en-tête = ☰ + logo de l'espace + titre + recherche + cloche ; barre d'onglets en bas = `MOBILE_TABS` (4 pages par espace, libellés courts `MOBILE_LABEL`) + « Menu ». `src/lib/mobile.ts` (importé par `App.tsx`, posé dans `<head>`) : `.sf-app` (hauteur `100dvh`, jamais `100vh` : la barre d'adresse du téléphone cachait le bas), champs à 16 px (sinon iOS zoome), `--sf-bottom` (hauteur de la barre d'onglets : tout élément `position: fixed` en bas s'en décale — notifications, `RunWidget`, barre de lancement flottante), classes utilitaires `.sf-modal(-wrap)` (fenêtre → feuille du bas, déjà sur `Modal`), `.sf-sheet` (panneau latéral plein écran), `.sf-hero` (bandeau réduit au titre), `.sf-hscroll` (rangée qui défile au doigt), `.sf-m-grid2` (filtres sur 2 colonnes), `.sf-m-hide` / `.sf-m-only`. RÈGLE : un tableau large ne défile pas de côté sur téléphone, il devient une liste de cartes (`IrtCrm.tsx` `mLine` / `mGroupHead` + menu « Trier », `IrtAccounts.tsx` `Row` à deux rendus, `Phones.tsx` colonnes réduites) ; toute nouvelle page se vérifie à 390 px. Outil : `scratchpad/app/shot.cjs` avec `W=390 H=844`, actions `goto=page=…&space=…`, `audit` (liste ce qui dépasse de l'écran), `tiles=N` (N écrans côte à côte).

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Voir aussi : [[Navigation]] · [[Copier le lien d'un compte]] · [[VA création]]
- Fichiers : `desktop-app/src/lib/ui.tsx`, `desktop-app/src/Shell.tsx`, `desktop-app/src/lib/mobile.ts`, `desktop-app/src/App.tsx`, `desktop-app/src/components/IrtCrm.tsx`, `desktop-app/src/components/IrtAccounts.tsx`, `desktop-app/src/pages/Phones.tsx`
