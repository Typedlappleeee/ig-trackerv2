---
tags: [iremotech, igProfileUrl, Sheet]
source: CLAUDE.md
---

# Copier le lien d'un compte

**Copier le lien d'un compte (demande du propriétaire, 08/12/2026 : « un truc direct pour copier le lien du compte quand tu cliques sur un compte dans les stats »)** : `components/CopyIgLink.tsx` (`igProfileUrl` = `https://www.instagram.com/<compte>/`, clic arrêté pour ne pas ouvrir la ligne / la carte) — icône « ⧉ » à côté du nom dans le tableau et les cartes téléphone du Suivi des comptes (`IrtCrm.tsx`), dans la vue « 🏆 Reels » (`IrtReelsBoard.tsx`) et sur la page Comptes Instagram (`IrtAccounts.tsx`), bouton « Copier le lien » sur la fiche du compte (`Sheet`).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Téléphone]]
- Fichiers : `desktop-app/src/components/CopyIgLink.tsx`, `desktop-app/src/components/IrtCrm.tsx`, `desktop-app/src/components/IrtReelsBoard.tsx`, `desktop-app/src/components/IrtAccounts.tsx`
