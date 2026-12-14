---
tags: [espaces-interface, vite_preloadError, ErrorBoundary, hasRunningRun, content, key_page]
source: CLAUDE.md
---

# Mise à jour pendant qu'un onglet est ouvert

**Mise à jour pendant qu'un onglet est ouvert** (04/12/2026, 8 mises en ligne dans la journée pendant que l'équipe travaillait) : une page chargée à la demande n'existe plus dans l'ancienne version → `vite:preloadError` (`lib/appVersion.ts`) et `ErrorBoundary` rechargeaient l'onglet UNE fois, tout seuls — y compris en pleine automatisation lancée sur ce PC, arrêtée net. Désormais JAMAIS de rechargement automatique quand `hasRunningRun()` (`lib/runStore.ts`) est vrai ; la page demandée affiche « ScaleFlow a été mis à jour » (bouton « Recharger », prévenu si une automatisation tourne) et `{content}` d'`App.tsx` est dans un `ErrorBoundary` (`key={page}`) : une page qui ne se charge pas ou qui plante ne fait plus tomber le menu ni iRemoTech resté monté. À retenir : éviter d'enchaîner les mises en ligne en journée quand des automatisations tournent sur des PC.

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Fichiers : `desktop-app/src/lib/appVersion.ts`, `desktop-app/src/lib/runStore.ts`, `desktop-app/src/App.tsx`
