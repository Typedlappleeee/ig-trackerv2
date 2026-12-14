---
tags: [iremotech, irtSeen, useIrtVisible]
source: CLAUDE.md
---

# iRemoTech reste monté

**iRemoTech reste MONTÉ** une fois ouvert (`irtSeen`, conteneur `display: none` hors de son espace) : une automatisation lancée sur ce PC continue quand on va dans la Banque, la sélection et le journal sont gardés. Ses éléments posés par-dessus la page (barre de lancement flottante, fiche compte en portail) lisent `useIrtVisible()` (`src/lib/irtVisible.ts`) pour ne pas s'afficher en arrière-plan — tout nouveau portail d'iRemoTech doit faire pareil.

## Liens

- Rubrique : [[iRemoTech]]
- Fichiers : `desktop-app/src/lib/irtVisible.ts`
