---
tags: [scaleflow, espaces-interface]
source: CLAUDE.md
---

# Animation d'entrée

**Animation d'entrée** (`src/components/Intro.tsx`, montée par `App` par-dessus tout, à chaque ouverture) : logo → mot « scaleflow » → iris qui s'ouvre quand la session est lue (`ready`) ; clic = passer, 6 s maximum, fondu simple si l'appareil demande moins d'animations ; état publié sur `<html data-sf-intro>` (l'app arrive en léger zoom).

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Fichiers : `desktop-app/src/components/Intro.tsx`
