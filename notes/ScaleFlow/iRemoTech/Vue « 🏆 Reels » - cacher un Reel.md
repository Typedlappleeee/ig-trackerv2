---
tags: [iremotech, isSuperAdmin, license_isSuperAdmin, BlowAutoPilot, canHideReels, IrtResults, onHide, parseHidden, mergeHidden, setHidden, hiddenCodes, sameHidden, sf_hidden_reels, iremotech_device_meta, sf-irt-hidden-reels_espace, sf, harness]
source: CLAUDE.md
---

# Vue « 🏆 Reels » - cacher un Reel

**iRemoTech — vue « 🏆 Reels » : CACHER un Reel (demande du propriétaire, 24/12/2026 : « une option pour supprimer un Reel d'ici pour pas qu'il s'affiche », puis « que les admins ScaleFlow » et « mise à jour cachée »)** : bouton 🙈 sur la miniature de chaque Reel (`IrtReelsBoard.tsx`, `card(r, off)` = une fonction appelée, jamais un composant), donné aux SUPER-ADMINS seulement (`isSuperAdmin` = `license.isSuperAdmin`, passé par `App.tsx` à `BlowAutoPilot` → `canHideReels` d'`IrtResults` → `onHide` ; absent dans l'aperçu « Voir l'appli comme… »). Un Reel caché sort de la vue, des chiffres (Reels publiés, vues, winners) et du rapport par marché pour TOUTE l'équipe (`collectReels(…, skip)`, `marketReport(…, skip)` — les mauvaises nouvelles « aucun Reel publié » / « portée faible » se jugent toujours sur tous les Reels du compte, cachés compris) ; rien n'est supprimé sur Instagram ni dans les stats. Les super-admins ont « 🙈 N caché(s) · Afficher » (liste sous la grille, ↩ pour en remettre un) ; un membre ne voit ni le bouton ni la liste. Règles pures + tests `src/lib/irtHiddenReels.ts` (`parseHidden`, `mergeHidden` = la note la plus récente gagne, gardée 45 jours, 3 000 notes ; `setHidden`, `hiddenCodes`, `sameHidden`), rangement `irtHiddenReelsStore.ts` : ligne sentinelle `__sf_hidden_reels__` de `iremotech_device_meta` (`{ <code du Reel> : { at, on } }`, aucun SQL, cache `sf-irt-hidden-reels:<espace>`, rien n'est écrit si la base n'a pas pu être relue). PAS de note de mise à jour (`changelog.ts`) pour cette fonction, à la demande du propriétaire : ne pas en ajouter. Limites : c'est l'INTERFACE qui réserve le bouton aux super-admins (la ligne partagée reste modifiable par un membre de l'espace, comme les autres lignes `__sf_…`) ; la fiche d'un compte du Suivi, le Bilan du posting et les reposts de winners montrent toujours le Reel. Essayé sur un banc local (dossier `.harness` de l'app, ignoré par git) avec des Reels inventés, bureau et 390 px, admin et membre ; PAS encore vu sur les vraies données.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Stats Instagram]] · [[Performance — règles]] · [[VA création]]
- Fichiers : `desktop-app/src/components/IrtReelsBoard.tsx`, `desktop-app/src/App.tsx`, `desktop-app/src/lib/irtHiddenReels.ts`, `desktop-app/src/lib/irtHiddenReelsStore.ts`, `desktop-app/src/lib/changelog.ts`
