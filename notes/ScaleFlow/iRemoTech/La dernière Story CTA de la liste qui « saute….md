---
tags: [iremotech, holdForStoryUpload, finishStoryFromEditor, STORY_HOLD_MS, uploadFailedShown, pickVid]
source: CLAUDE.md
---

# La dernière Story CTA de la liste qui « saute…

**iRemoTech — la DERNIÈRE Story CTA de la liste qui « saute » (signalé par le propriétaire le 04/12/2026)** : le bouton Share ne fait que LANCER l'envoi de la Story, qui part ensuite en tâche de fond ; on quittait Instagram ~8 s après. Pour tous les comptes sauf le dernier d'un iPhone, le compte suivant rouvre Instagram (qui reprend un envoi resté en attente) ; pour le DERNIER, plus rien ne rouvrait l'app → envoi pas fini (vidéo, réseau lent après le mode avion) resté en plan, journal « publié ». Désormais `holdForStoryUpload` (fin de `finishStoryFromEditor`, `iremotechVision.ts`) : Instagram gardé ouvert `STORY_HOLD_MS` après le tap sur Share (photo 15 s, vidéo 35 s, type inconnu 22 s), puis tant que le bandeau « Posting… » est lu ; `uploadFailedShown` (pur, testé : « Couldn't upload… » sur UNE ligne du haut de l'écran) → Story comptée NON publiée (« à vérifier », jamais relancée : Share a été touché). Cause déduite du code, PAS observée sur un vrai iPhone ; le libellé d'échec d'Instagram n'a jamais été relevé en vrai. Autre point vu au passage, laissé tel quel : un lancement Story à la main avec MOINS de copies spoofées que de comptes redonne aux derniers comptes une copie déjà distribuée (`pickVid` reremplit la file) — les routines, elles, refusent de partir.

## Liens

- Rubrique : [[iRemoTech]]
- Fichiers : `desktop-app/src/lib/iremotechVision.ts`
