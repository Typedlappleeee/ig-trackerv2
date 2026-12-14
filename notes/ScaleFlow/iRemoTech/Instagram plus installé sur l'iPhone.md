---
tags: [iremotech, open_app, openInstagramApp, igDownloadPrompt, outsideInstagram, isTodayView, IG_MISSING_LOG, openAccountSheet, readyOrDown, phoneState, igupdate, PHONE_DOWN_igupdate, phoneAlerts]
source: CLAUDE.md
---

# Instagram plus installé sur l'iPhone

**iRemoTech — Instagram PLUS INSTALLÉ sur l'iPhone (05/12/2026, session Reels KENZAFR : 30 posts sur 30 ratés, « Liste des comptes introuvable »)** : iOS « décharge » l'app Instagram quand la mémoire est presque pleine (icône grisée avec un nuage ; au tap : alerte « Download "Instagram" Using Cellular Data? » 357 Mo / « Later on Wi-Fi », ou « Waiting… » sous l'icône — vu le matin sur KENZAFR11). Cause probable, NON vérifiée (iRemoTech ne donne pas la mémoire libre) : ScaleFlow envoie chaque vidéo / photo dans la pellicule et ne la supprime jamais (l'API iRemoTech n'a pas de suppression de média). Effet observé : `open_app` sans effet → le contrôle « 10 s sans autre app » d'`openInstagramApp` acceptait l'ACCUEIL d'iOS comme Instagram → taps de la barre d'onglets sur le Dock (Apple Music, « What's New »), retours de l'IA = glissement vers l'écran des widgets (widget Temps d'écran → Réglages › Screen Time, widget Plans → alerte « Turn On Location Services »). Désormais : `igDownloadPrompt` (pur) et `outsideInstagram` (pur : accueil, widgets `isTodayView`, Bibliothèque d'apps, autre app, alerte de retéléchargement ; jamais sur le fil ni le profil), tests `irtIgMissing.test.ts` ; `openInstagramApp` n'accepte plus un écran `outsideInstagram`, s'arrête sur l'alerte (`IG_MISSING_LOG`, RIEN n'est tapé : ni « Download » — données mobiles —, ni « Later on Wi-Fi » — pas de Wi-Fi) ; `openAccountSheet` rouvre Instagram au lieu de taper quand il n'est pas à l'écran ; `readyOrDown` (`phoneState`) → `igupdate` sur l'alerte → iPhone arrêté avec `PHONE_DOWN.igupdate` (« Instagram pas installé… », alerte rouge `phoneAlerts`). Retélécharger garde normalement les comptes connectés (iOS garde les données d'une app déchargée) ; supprimer l'icône (« Delete App ») les effacerait.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Création de comptes]] · [[iPhone neuf, accès aux photos]] · [[Interrupteurs des Réglages iOS - lus par…]] · [[Profil d'Instagram, nouvelle mise en page]]
- Fichiers : `desktop-app/src/lib/irtIgMissing.test.ts`
