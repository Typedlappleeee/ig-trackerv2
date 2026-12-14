---
tags: [iremotech, sameUsername, kenza_fr1, kenza_fr2, switchAccountByVision, all_find, usernameDistance, lina, lina2, closestUsername, profileHeaderUsername]
source: CLAUDE.md
---

# Comptes frères du même iPhone

**Comptes FRÈRES du même iPhone (signalé par le propriétaire le 07/12/2026 : « ça a fait 2 publications à chaque fois » — fiche d'un compte avec DEUX Reels différents à chaque passage de la série toutes les 3 h, mais UNE seule ligne ✓ par passage)** : `sameUsername` tolérait une distance d'édition ≤ 2 (erreurs d'OCR), donc `kenza.fr1` ≈ `kenza.fr2` ; dans `switchAccountByVision`, la ligne visée était « la PREMIÈRE qui ressemble » (`all.find`) → la ligne du frère, déjà actif (coche bleue) → « ✓ compte actif » sans basculer → le post du frère partait sur ce compte (le frère : ✓ au journal, aucun Reel). Cause déduite du code et de la capture, PAS confirmée par un journal. Désormais `usernameDistance` (pur, tests `irtDetect.test.ts`) : mêmes lettres + chiffres différents (`kenza.fr1` / `kenza.fr2`, `lina` / `lina2`) = Infinity, jamais le même compte ; `closestUsername` choisit la ligne / le nom connu LE PLUS PROCHE (sélection de la ligne dans la feuille des comptes, `profileHeaderUsername`, recalage des noms détectés dans `BlowAutoPilot.tsx`). Un chiffre mal lu (1 ↔ 7) fait désormais échouer la bascule (rien n'est publié) au lieu de risquer le mauvais compte.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Création de comptes]]
- Fichiers : `desktop-app/src/lib/irtDetect.test.ts`, `desktop-app/src/pages/BlowAutoPilot.tsx`
