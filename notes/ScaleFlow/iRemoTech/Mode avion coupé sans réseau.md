---
tags: [iremotech, airplane, open_app, ios_settings, shortcut_undelivered, ensureAirplaneOff, airplaneOffByControlCenter, airplaneOrange, ccButtonSized, findColorBlob, colorBlobIn, settingsAirplane, tapAppIcon, offline, ccWorks]
source: CLAUDE.md
---

# Mode avion coupé sans réseau

**Mode avion coupé SANS RÉSEAU (Story CTA du 08/12/2026 : KENZAFR2 et KENZAFR5 abandonnés « iPhone resté en mode avion, à couper à la main » ; demande du propriétaire : « faut que ça fasse les tels, et que ça enlève le mode avion »)** : l'OFF natif (`airplane`) ET l'ouverture des Réglages (`open_app` `ios_settings`) passent par le raccourci iOS d'iRemoTech — hypothèse (NON confirmée par un journal) : sans réseau il n'arrive plus à l'iPhone (422 `shortcut_undelivered`). `ensureAirplaneOff` fait maintenant, en 2 tours (20 s d'attente entre les deux) : OFF natif → `airplaneOffByControlCenter` (au doigt : balayage bas → haut puis haut droit → bas, bouton avion repéré à sa COULEUR orange `airplaneOrange` + taille `ccButtonSized` via `findColorBlob` / `colorBlobIn` d'`ocr.ts` — jamais de tap sans orange vu, relu après le tap) → Réglages › Airplane Mode, ouverts par le raccourci SINON par leur icône (`settingsAirplane` → `tapAppIcon` « Settings »). Tests `irtAirplane.test.ts` (iPhone simulé `offline` / `ccWorks`). Relevé en vrai le même jour : à 11 h 59 les deux iPhones avaient du réseau (coupé à la main entre-temps, ou barre d'état mal lue pendant la session) ; sur KENZAFR5 l'icône Réglages n'est PAS sur la 1re page d'accueil (dossier « Utilities ») ; un balayage bas → haut envoyé par l'API n'a PAS ouvert le Centre de contrôle (1er essai : rien ; 2e : Bibliothèque d'apps — mais une session ScaleFlow pilotait l'iPhone au même moment). Le chemin Centre de contrôle n'est donc PAS prouvé. LEÇON : avant de toucher un vrai iPhone, vérifier qu'AUCUNE session ScaleFlow (page Serveur, PC des VA) ne le pilote — les jobs iRemoTech vides et deux captures identiques à 1 min d'écart ne suffisent pas (KENZAFR5 était en pleine session le 08/12/2026 à 12 h).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Création de comptes]] · [[Interrupteurs des Réglages iOS - lus par…]]
- Fichiers : `desktop-app/src/lib/ocr.ts`, `desktop-app/src/lib/irtAirplane.test.ts`
