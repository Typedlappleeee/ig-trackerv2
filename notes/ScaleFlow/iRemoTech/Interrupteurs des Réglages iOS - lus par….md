---
tags: [iremotech, rowToggleOn, airplaneOffBySettings, airplaneToggleRead, ensureAirplaneOff, settingsAirplane, open_app, outsideInstagram]
source: CLAUDE.md
---

# Interrupteurs des Réglages iOS - lus par…

**Interrupteurs des Réglages iOS : lus par BALAYAGE (`rowToggleOn`, audit du 05/12/2026)** : sur les iPhones de l'agence l'interrupteur est LARGE (capture du 01/12/2026 : piste 0,754–0,921 W, vert à gauche quand il est allumé, rond blanc à 0,82–0,92 W) — lu en un point fixe à 0,86 W, un interrupteur ALLUMÉ paraissait toujours éteint : le mode avion par les Réglages échouait (« Réglages sans résultat », 8 fois sur 8 dans le journal KENZAFR) et `airplaneOffBySettings` prenait un mode avion allumé pour « déjà coupé ». `rowToggleOn(shot, W, y)` cherche du vert de 0,745 à 0,96 W (ancien interrupteur étroit compris) ; utilisé pour « Airplane Mode » et pour Caméra / Micro d'Instagram (le clavier lit à 0,783 W, inchangé). `airplaneToggleRead` renvoie `null` quand la ligne n'est pas relue : jamais un 2e tap à l'aveugle (il rallumerait), la barre d'état puis `ensureAirplaneOff` tranchent. `settingsAirplane` ne tape RIEN si les Réglages ne sont pas à l'écran (accueil d'iOS, widgets, Instagram : `open_app` sans effet). Sélecteur Crane (jailbreak) : « Default » / « Container » lus après le tap sur l'icône = jamais « Instagram ne s'ouvre pas ». `outsideInstagram` : faux dès que « reels / followers / following / suggested » est lu. Test `irtAirplane.test.ts` : le faux iPhone ne rend du vert qu'à 0,754–0,815 W. Toujours PAS rejoué sur un vrai iPhone.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Création de comptes]] · [[Mode avion coupé sans réseau]] · [[Instagram plus installé sur l'iPhone]]
- Fichiers : `desktop-app/src/lib/irtAirplane.test.ts`
