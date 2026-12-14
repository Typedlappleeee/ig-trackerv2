---
tags: [iremotech, openAccountSheet, profileHeaderUsername]
source: CLAUDE.md
---

# Profil d'Instagram, nouvelle mise en page

**Profil d'Instagram, NOUVELLE mise en page (capture du propriétaire, 05/12/2026 : « ça clique en haut alors que le truc est en bas… pour changer le compte »)** : la barre du haut n'a plus que « + », Threads et ☰ ; le nom du compte (avec ⌄, qui ouvre la liste des comptes) est plus bas, à droite de la photo, au-dessus des compteurs. `lowProfileName(words, W, H)` (pur, `iremotechVision.ts`, tests dans `irtIgMissing.test.ts` aux positions de la capture) : nom lu entre 0,11 H et les compteurs, à droite de 0,3 W (jamais la bulle « Start your first note »), sinon position déduite des compteurs ; null quand les compteurs sont hauts (ancienne mise en page). Utilisé par `openAccountSheet` quand le bandeau du haut n'a pas de nom, et par `profileHeaderUsername` (vérification de la bascule). Pas rejoué sur un vrai iPhone.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Création de comptes]] · [[Instagram plus installé sur l'iPhone]]
- Fichiers : `desktop-app/src/lib/iremotechVision.ts`, `desktop-app/src/lib/irtIgMissing.test.ts`
