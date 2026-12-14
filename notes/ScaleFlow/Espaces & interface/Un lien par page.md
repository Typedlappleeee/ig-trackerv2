---
tags: [espaces-interface, espace_/_page, isPageKey, TITLES, AppInner, pushState, replaceState, popstate, setPage, skipWrite, access_token]
source: CLAUDE.md
---

# Un lien par page

**Un lien par page** (demande du propriétaire, 07/12/2026 : « chaque onglet a un lien ») : adresse `#/<espace>/<page>` (`src/lib/pageLink.ts`, pur + tests ; `isPageKey` de `Shell.tsx` = clés de `TITLES`). `AppInner` écrit l'adresse à chaque changement de page (`pushState`, `replaceState` la 1re fois), suit Précédent / Suivant (`popstate`) ; le lien d'arrivée n'est appliqué qu'une fois licence + équipe lues, PAR `setPage` (espaces permis et VA création respectés ; `skipWrite` évite une entrée d'historique en trop). Le # marche sans réglage serveur (Vercel et appli PC en file://) et ne se confond pas avec `#access_token` de Supabase. Les sous-onglets internes d'une page (ex. vues du Suivi) n'ont pas encore leur lien.

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Voir aussi : [[Navigation]]
- Fichiers : `desktop-app/src/lib/pageLink.ts`, `desktop-app/src/Shell.tsx`
