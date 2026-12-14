---
tags: [equipe-roles, canPreview, PREVIEW_ROLES, orgReal, licReal, license, previewOrg, previewLicense, AppInner, sessionStorage, sf-view-as, irtAllowed, sf-creator]
source: CLAUDE.md
---

# « Voir l'appli comme… »

**« Voir l'appli comme… »** (demande du propriétaire, 06/12/2026 : « une vue dans les différents rôles, voir si tout est bon ») : panneau de Réglages › Équipe (owner / admin / super-admin, `canPreview`) → aperçu Admin / Membre / VA création / Lecture seule / Client sans Blowsome (`PREVIEW_ROLES`, `src/lib/rolePreview.ts`, pur + tests). `App.tsx` : `orgReal` / `licReal` = vrais hooks ; `org` / `license` = ceux de l'aperçu (`previewOrg` remplace rôle + réglages du membre de l'agence ouverte, `previewLicense` : jamais super-admin, client sans Blowsome) — tout le reste d'`AppInner` lit l'aperçu. Gardé pour l'onglet (`sessionStorage` `sf-view-as`), bandeau `components/RolePreviewBar.tsx` (changer de rôle / quitter). Interface SEULEMENT : données et droits de la base = ceux du vrai compte. iRemoTech reste monté selon le VRAI compte (`irtAllowed` lit `licReal`) : une automatisation en cours ne s'arrête pas ; le cache `sf-creator:` et la bascule d'espace perso du VA création sont coupés pendant un aperçu.

## Liens

- Rubrique : [[Équipe & rôles]]
- Voir aussi : [[Navigation]]
- Fichiers : `desktop-app/src/lib/rolePreview.ts`, `desktop-app/src/App.tsx`, `desktop-app/src/components/RolePreviewBar.tsx`
