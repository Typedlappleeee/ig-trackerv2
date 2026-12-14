---
tags: [scaleflow, espaces-interface]
source: CLAUDE.md
---

# Veille de contenu

**Veille de contenu** (`ViralWatch.tsx`) : en-tête compact, panneau « Gérer la sélection » replié (super-admin), mur « À la une » (n°1 en grand), onglet « Tendances » (`components/ViralTrends.tsx`, calculs purs + tests `src/lib/viralInsights.ts` : créneaux jour × tranche de 3 h à l'heure de Paris, durées, hashtags ; une médiane sur moins de 2 Reels n'est jamais notée, le « meilleur créneau » demande 3 Reels quand il y a assez de cases).

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Fichiers : `desktop-app/src/pages/ViralWatch.tsx`, `desktop-app/src/components/ViralTrends.tsx`, `desktop-app/src/lib/viralInsights.ts`
