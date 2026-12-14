---
tags: [scaleflow, iremotech]
source: CLAUDE.md
---

# iRemoTech — iPhone NEUF, accès aux photos

**iRemoTech — iPhone NEUF, accès aux photos (journal du 30/11/2026 : 11 iPhones KENZAFR, 126 posts)** : `grantPhotoAccessIfAsked` traite d'abord les ALERTES iOS (modales), reconnues à leurs BOUTONS et jamais à leur titre — `photoAlertTarget` (ligne « Allow Full Access » / « Allow Access to All Photos » juste au-dessus de « Don't Allow » ; la page Photos des Réglages n'est pas une alerte) et `iosAlertStep` (photos → accès complet ; caméra / micro / « paste » → bouton de droite ; le reste → « Don't Allow » ; sans bouton « Don't Allow » lu, RIEN n'est tapé : une légende « I would like… » n'est pas une alerte) — puis les écrans d'Instagram (`photoDeniedLink` → Réglages iOS, `cameraSheet`, `photoExplainer` → Continue). Avant, la feuille « Continue » était testée en premier : avec l'alerte par-dessus, « Continue » était tapé en boucle. Chaque tap est vérifié à la relecture et la façon de taper change (tap simple, double tap, puis action native `double_tap`) ; `photoJustGranted` → l'appelant rouvre la galerie. L'IA ne répond JAMAIS à ces demandes : `brainNavigate` appelle les règles avant elle (`photoPromptShown`) et `parseBrain` refuse « Don't / Limit / Select / None » sur une alerte photos / caméra (elle tapait « Don't Allow » → galerie vide, tous les posts suivants ratés) ; avec `allowPhotos` seulement, elle peut suivre « Enable library access » (`brainGrantPhotos`). Galerie « New reel » VIDE = `reelGalleryEmpty` (cases noires + aucune durée lue) → réparation tentée, sinon `photoBlocked` après 2 fois de suite : la session (PC et serveur) arrête l'iPhone avec `PHOTO_BLOCKED_MSG` (alerte rouge, `phoneAlerts`). `finishPostFromGallery` : plus de « Next » à l'aveugle dans la galerie (2 re-taps de la vidéo puis arrêt), arrêt si l'écran ne change plus (`screenKey` / `sameScreen`, 3 fois), sur l'écran d'accueil ou dans une autre app (`otherAppOpened` ; un tap à position fixe ouvrait Apple Music dans le Dock). Captures refusées par iRemoTech : raison gardée (`lastSnapError`, `snapErrorLabel`) et écrite au journal ; `openInstagramApp` attend 20 s puis s'arrête sans rien taper (plus de « iPhone jailbreaké ? » à tort). Liste des comptes : après 3 taps sur le nom, appui long sur l'onglet Profil (`long_press`) puis l'IA ; le haut de l'écran lu est écrit au journal. Tests : `irtPhotoAccess.test.ts` (règles + iPhone simulé). Rien de tout ça n'a encore été rejoué sur un vrai iPhone neuf.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[iRemoTech — création de comptes]] · [[iRemoTech — Instagram PLUS INSTALLÉ sur l'iPhone]]
- Fichiers : `desktop-app/src/lib/irtPhotoAccess.test.ts`
