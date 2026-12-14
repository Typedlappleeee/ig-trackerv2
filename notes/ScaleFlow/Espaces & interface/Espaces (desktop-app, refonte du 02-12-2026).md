---
tags: [espaces-interface, InfraKey, scaleflow, geelark, iremotech, blowsome, cloud, AppInner, page_PageKey_space_InfraKey, start]
source: CLAUDE.md
---

# Espaces (desktop-app, refonte du 02-12-2026)

Demande du propriétaire : « séparer GeeLark de la Banque, la Banque sert pour tout » + un accueil qui mène aux services. `InfraKey` (`src/lib/theme.ts`) a une clé de plus, `scaleflow` = l'espace COMMUN ; les autres clés sont les SERVICES (`geelark`, `iremotech`, `blowsome`, `cloud`).

- Aperçu local de toute l'app (non versionné) : `_pv.html?app=1` monte `AppInner` (exporté pour ça) avec un faux utilisateur ; `&page=<PageKey>&space=<InfraKey>` ouvre directement une page (prop `start` d'`AppInner`).

## Sous-notes

- [[Qui vit où]]
- [[Navigation]]
- [[Menu (Shell)]]
- [[Accueil ScaleFlow]]
- [[Veille de contenu]]
- [[Veille = un espace à elle]]
- [[Chiffres par service, jamais mélangés]]
- [[Marques]]
- [[Page publique]]
- [[Animation d'entrée]]
- [[Téléphone]]
- [[Mise à jour pendant qu'un onglet est ouvert]]
- [[Performance — règles]]
- [[Un lien par page]]

## Liens

- Rubrique : [[Espaces & interface]]
- Fichiers : `desktop-app/src/lib/theme.ts`, `desktop-app/_pv.html`
