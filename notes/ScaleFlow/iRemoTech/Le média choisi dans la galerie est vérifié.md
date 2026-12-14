---
tags: [iremotech, durationInRect, cellIsVideo, brainSeesVideo, postViaReelGallery, postViaPostMode, MEDIA_WAITS, MEDIA_NOT_ARRIVED, storyMediaOk, media, postStoryByVision, runServerPhone, STORY_MEDIA_NOT_ARRIVED]
source: CLAUDE.md
---

# Le média choisi dans la galerie est vérifié

**iRemoTech — le média choisi dans la galerie est VÉRIFIÉ (photo de Story publiée en Reel, signalée par le propriétaire le 03/12/2026)** : iRemoTech accepte un fichier sans dire quand il arrive dans la pellicule ; le posting tapait « le média le plus récent » de la galerie sans regarder ce que c'était → la photo de Story restée en 1re place est partie en Reel, avec la description du Reel. Désormais, dans `iremotechVision.ts` : une VIDÉO porte sa durée (« 0:06 ») en bas de sa vignette, une photo jamais — `durationInRect` (pur) / `cellIsVideo` (lecture de l'écran entier, puis deux lectures resserrées sur le bas de la case ; essayé sur de vraies captures : galeries « Add to story » et « New post », 26 écrans sans galerie, aucune erreur) ; durée non lue (vignette très claire) → second avis de l'IA sans rien taper (`brainSeesVideo`, « pas sûr » = non). Reels (`postViaReelGallery`, `postViaPostMode`, repli caméra REEL) : pas de vidéo sur la case visée → 3 relectures (`MEDIA_WAITS`, ~40 s, galerie rouverte), puis RIEN n'est publié (`MEDIA_NOT_ARRIVED`). Story (`storyMediaOk`, option `media` de `postStoryByVision`, passée par `runServerPhone` et `BlowAutoPilot.tsx`) : la case doit être du TYPE envoyé (photo = aucune durée, vidéo = une durée), sinon `STORY_MEDIA_NOT_ARRIVED`. Tests `irtReelGallery.test.ts` (iPhone simulé). Limite connue : si le média resté en tête est une ANCIENNE vidéo, rien ne la distingue de la nouvelle (les copies spoofées d'une même vidéo se ressemblent trop pour comparer les vignettes). Pas encore rejoué sur un vrai iPhone.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Création de comptes]] · [[Passage en compte professionnel]] · [[Lien en bio]] · [[iRemoTech sur serveur]]
- Fichiers : `desktop-app/src/lib/iremotechVision.ts`, `desktop-app/src/pages/BlowAutoPilot.tsx`, `desktop-app/src/lib/irtReelGallery.test.ts`
