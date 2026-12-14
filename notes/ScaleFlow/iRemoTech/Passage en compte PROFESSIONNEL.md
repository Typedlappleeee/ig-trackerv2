---
tags: [scaleflow, iremotech]
source: CLAUDE.md
---

# Passage en compte PROFESSIONNEL

**Passage en compte PROFESSIONNEL (case « 💼 Compte professionnel » du Setup compte, BÊTA — demande du propriétaire, 04/12/2026)** : `switchToProByVision` (`iremotechVision.ts`) passe le compte ouvert en compte professionnel de type Creator ; lecture pure des écrans dans `src/lib/irtPro.ts` (`proStage`, tests `irtPro.test.ts` + iPhone simulé `irtProFlow.test.ts`) : onglet Profil → ☰ (0,917 W ; 0,069 H) → « Settings and activity » (défilement COURT jusqu'à la ligne « Account type and tools ») → « Switch to professional account » → « Continue » des pages d'introduction → catégorie (« Digital creator » d'abord, liste `CATEGORIES`) puis « Done » → « Creator » puis « Next » (`commit` = le tap qui change le compte) → étapes facultatives sautées (« Skip » / « Not now ») → page « Set up your professional account » (✕ à 0,9 W) = preuve. Déjà professionnel (« Professional dashboard » ou « steps complete » sur le profil, « Creator tools and controls » dans les réglages, « Switch to personal account » proposé) → `already`, RIEN n'est touché ; « Switch to personal account » et « Business » ne sont JAMAIS tapés. Écran inconnu → IA avec `PRO_GOAL`, `allowSettings` (la règle « never change settings » devient « change ONLY the one setting the goal names ») et `PRO_FORBID` (options `BrainOpts` de `visionBrain.ts`). ATTENTION : seuls deux écrans ont été relevés en vrai (réglages, page « Set up your professional account ») ; le reste est écrit d'après le parcours connu d'Instagram en anglais et n'a PAS été rejoué sur un vrai iPhone. Enchaînement : après photo + bio, dans `runSetup` (`BlowAutoPilot.tsx`, état `setupPro`) ET `setupPhone` (`irtServerSession.ts`, `opts.setupPro`) — à garder identiques. Marque « passé en pro par ScaleFlow » : ligne sentinelle `__sf_pro__` (`{ compte : heure }`, aucun SQL ; `irtProStore.ts` côté page, `wpro` de `worker.mjs` VERSION 14 côté serveur) ; affichage = `proOf(statut, marque)` (le statut Instagram fait foi sauf si la bascule est plus récente que sa lecture) → `CrmAccount.pro`, lu par `proState` (badge, menu, export, fiche).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[LIEN EN BIO]] · [[« 💼 Passer en pro » EN UN CLIC]] · [[iRemoTech sur SERVEUR]] · [[Statut Instagram des comptes]] · [[Liens CTA AUTOMATIQUES]] · [[iRemoTech — le média choisi dans la galerie est VÉRIFIÉ]]
- Fichiers : `desktop-app/src/lib/iremotechVision.ts`, `desktop-app/src/lib/irtPro.ts`, `desktop-app/src/lib/irtPro.test.ts`, `desktop-app/src/lib/irtProFlow.test.ts`, `desktop-app/src/lib/visionBrain.ts`, `desktop-app/src/pages/BlowAutoPilot.tsx`, `desktop-app/src/lib/irtServerSession.ts`, `desktop-app/src/lib/irtProStore.ts`, `desktop-app/public/irt-worker/worker.mjs`
