---
tags: [iremotech, IrtReelsBoard, onTrial, IrtResults, trialReel, TRIALS_PER_ACCOUNT_MAX, sf-irt-trial-n, prepareTrialFolder, trialPlan, downloadIgPost, api/v1/tools/spoof, TRIAL_MAX, trialReady, enableTrialByVision]
source: CLAUDE.md
---

# « 🧪 Reposter en Trial »

**« 🧪 Reposter en Trial » (vue Reels du Suivi des comptes — demandes du propriétaire du 04/12/2026 : « quand t'as des Reels comme ça, il faut le spam en trials », puis « un bouton "reposter ce reels en trials", ça reposte sur le compte en trials, et pouvoir choisir le nombre de trials »)** : bouton sous CHAQUE Reel de la vue « 🏆 Reels » (`IrtReelsBoard` `onTrial`, doré sur un Reel à palier, passé par `IrtResults`) → fenêtre `components/IrtTrialRelaunch.tsx` (état `trialReel` de `BlowAutoPilot.tsx`, portail) : « Nombre de trials » (1 à `TRIALS_PER_ACCOUNT_MAX` = 10, dernier choix gardé `sf-irt-trial-n`, 3 par défaut), « Sur quel compte ? » au MENU (le compte du Reel PAR DÉFAUT ; sinon tous les comptes du même marché / tous les comptes), « Où lancer ? » (ce PC ou le serveur, maintenant). Le bouton prépare les copies puis LANCE : `prepareTrialFolder` (`src/lib/irtTrialPrep.ts`, plan pur `trialPlan` + tests) — vidéo reprise d'Instagram par `downloadIgPost` (une seule fois ; un « Insta <code> » déjà dans la Banque est réutilisé) rangée dans « Trials/Originaux », copies spoofées « Insta <code> · copie N » créées par `/api/v1/tools/spoof` dans « Trials/<code> » (une par publication, `TRIAL_MAX` = 40, numéros jamais repris, copies déjà prêtes comptées) : l'original n'est JAMAIS dans le dossier publié — puis `trialReady` → `run('reel', only, over)` : `over` = `{ folder, trial: true, perAcct, where }` impose dossier, option Trial, posts par compte et lieu d'exécution POUR CE LANCEMENT SEULEMENT (les réglages du Posting — description, pause entre deux posts, options — servent tels quels et ne sont pas modifiés ; jamais une routine ; `sendToServer(…, now)` ignore « Plus tard »). L'écran Posting s'ouvre pour montrer le journal. AUCUN contrôle « compte professionnel » dans la fenêtre (demande du propriétaire, 04/12/2026 : « juste si y a pas les trials ça annule le posting ») : les cibles du menu sont le compte du Reel, tous les comptes du même marché ou tous les comptes ; si l'option Trial n'est pas sur le compte, `enableTrialByVision` ne publie rien. Limites : l'option Trial du Posting reste BÊTA (jamais rejouée sur un vrai iPhone) ; l'enchaînement préparation + lancement n'a pas été rejoué sur le vrai service.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[« 💼 Passer en pro » en un clic]] · [[Winner reposté chaque jour, en premier, tant…]]
- Fichiers : `desktop-app/src/components/IrtTrialRelaunch.tsx`, `desktop-app/src/pages/BlowAutoPilot.tsx`, `desktop-app/src/lib/irtTrialPrep.ts`
