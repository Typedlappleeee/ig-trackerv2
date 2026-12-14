---
tags: [iremotech, owners, v1/media/by/code, v1/media/by/url, reel/_code_/embed/captioned, username, contextJSON]
source: CLAUDE.md
---

# Compte derrière un Reel

**Compte derrière un Reel** (04/12/2026, liste de liens de veille du propriétaire) : op `owners` de `api/iremotech.js` (`{ codes }`, 10 par appel, même garde que `stats` : clé iRemoTech valide) → HikerAPI `/v1/media/by/code`, repli `/v1/media/by/url` → `{ owners: { code: compte | null } }` (absent = fournisseur sans réponse fiable). L'embed PUBLIC d'Instagram (`/reel/<code>/embed/captioned/`, `"username"` dans `contextJSON`) ne donne l'auteur que pour ~la moitié des Reels (rien pour les comptes restreints) ; ne pas maquiller un robot d'indexation pour forcer Instagram.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Lien en bio]] · [[Stats Instagram]] · [[API des stats au choix - HikerAPI - Trendlytic]] · [[Statut Instagram des comptes]]
- Fichiers : `desktop-app/api/iremotech.js`
