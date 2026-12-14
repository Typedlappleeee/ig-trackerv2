---
tags: [scaleflow, code]
source: CLAUDE.md
---

# Fichiers du code

Chaque fichier cité dans la doc, avec les notes qui en parlent.

## (racine)

- `version.json` — [[Page publique]]

## api

- `api/groq-transcription.js` — [[Sous-titres automatiques]]

## desktop-app

- `desktop-app/_pv.html` — [[Espaces (desktop-app, refonte du 02-12-2026)]]
- `desktop-app/index.html` — [[Page publique]]
- `desktop-app/irt-worker.html` — [[iRemoTech sur SERVEUR]]
- `desktop-app/vercel.json` — [[ScaleFlow Link]]

## desktop-app/api

- `desktop-app/api/_bank.js` — [[ScaleFlow Link]] · [[VA création]]
- `desktop-app/api/_gms.js` — [[LIEN EN BIO]]
- `desktop-app/api/_igstat.js` — [[LIEN EN BIO]] · [[API des stats AU CHOIX - HikerAPI - Trendlytic]]
- `desktop-app/api/_linkdocs.js` — [[ScaleFlow Link]]
- `desktop-app/api/_studio.js` — [[ScaleFlow Link]]
- `desktop-app/api/claude.mjs` — [[Conventions]]
- `desktop-app/api/duoplus.js` — [[DuoPlus (téléphones virtuels, accès Blowsome uniquement)]] · [[VA création]]
- `desktop-app/api/fb.js` — [[Reels Facebook]] · [[VA création]]
- `desktop-app/api/fb.test.js` — [[Reels Facebook]]
- `desktop-app/api/geelark-upload.js` — [[GeeLark API access & the CORS-serverless pattern]] · [[Media upload for RPA]]
- `desktop-app/api/gms.test.js` — [[LIEN EN BIO]]
- `desktop-app/api/ig-share.js` — [[Genjutsu]]
- `desktop-app/api/ig-share.test.js` — [[Genjutsu]]
- `desktop-app/api/igstat.test.js` — [[API des stats AU CHOIX - HikerAPI - Trendlytic]]
- `desktop-app/api/iremotech.js` — [[iRemoTech — création de comptes]] · [[LIEN EN BIO]] · [[Compte derrière un Reel]] · [[iRemoTech — stats Instagram]] · [[API des stats AU CHOIX - HikerAPI - Trendlytic]] · [[Statut Instagram des comptes]]
- `desktop-app/api/link.js` — [[ScaleFlow Link]] · [[VA création]]
- `desktop-app/api/link.test.js` — [[ScaleFlow Link]]
- `desktop-app/api/rotate.js` — [[GeeLark API access & the CORS-serverless pattern]]
- `desktop-app/api/tiktok.js` — [[Genjutsu]]
- `desktop-app/api/tiktok.test.js` — [[Genjutsu]]
- `desktop-app/api/tools.test.js` — [[ScaleFlow Link]]
- `desktop-app/api/v1-tools.js` — [[ScaleFlow Link]] · [[VA création]]
- `desktop-app/api/v1.js` — [[ScaleFlow Link]]

## desktop-app/electron

- `desktop-app/electron/higgsfield.cjs` — [[Higgsfield en local]]
- `desktop-app/electron/preload.cjs` — [[Higgsfield en local]]

## desktop-app/public/irt-worker

- `desktop-app/public/irt-worker/install.ps1` — [[iRemoTech sur SERVEUR]]
- `desktop-app/public/irt-worker/install.sh` — [[iRemoTech sur SERVEUR]]
- `desktop-app/public/irt-worker/worker.mjs` — [[Liens CTA AUTOMATIQUES]] · [[iRemoTech — compte PLUS DÉTECTÉ sur son iPhone depuis 48 h → retiré de…]] · [[Passage en compte PROFESSIONNEL]] · [[LIEN EN BIO]] · [[iRemoTech — page Résultats]] · [[iRemoTech sur SERVEUR]]

## desktop-app/scripts

- `desktop-app/scripts/i18n-extract.cjs` — [[i18n]]
- `desktop-app/scripts/i18n-reviewed.json` — [[iRemoTech sur SERVEUR]] · [[i18n]]

## desktop-app/src

- `desktop-app/src/App.tsx` — [[Navigation]] · [[TÉLÉPHONE]] · [[Mise à jour pendant qu'un onglet est ouvert]] · [[PERFORMANCE — règles]] · [[VA création]] · [[« Voir l'appli comme… »]]
- `desktop-app/src/Shell.tsx` — [[Navigation]] · [[Menu (Shell)]] · [[TÉLÉPHONE]] · [[Un lien par page]] · [[VA création]]
- `desktop-app/src/irtWorker.ts` — [[iRemoTech — compte PLUS DÉTECTÉ sur son iPhone depuis 48 h → retiré de…]] · [[iRemoTech sur SERVEUR]]
- `desktop-app/src/main.tsx` — [[Desktop vs Web — the key architectural split]]

## desktop-app/src/components

- `desktop-app/src/components/BankFolderOptions.tsx` — [[Banque par modèle]]
- `desktop-app/src/components/BankSpoof.tsx` — [[ScaleFlow Link]] · [[Genjutsu]]
- `desktop-app/src/components/BioLinkBadge.tsx` — [[LIEN EN BIO]]
- `desktop-app/src/components/CopyIgLink.tsx` — [[Copier le lien d'un compte]]
- `desktop-app/src/components/DuoAccounts.tsx` — [[DuoPlus (téléphones virtuels, accès Blowsome uniquement)]]
- `desktop-app/src/components/DuoPosting.tsx` — [[DuoPlus (téléphones virtuels, accès Blowsome uniquement)]]
- `desktop-app/src/components/HfStudio.tsx` — [[Genjutsu — « 🛡 STUDIO LIBRE »]]
- `desktop-app/src/components/Intro.tsx` — [[Animation d'entrée]]
- `desktop-app/src/components/IrtAccounts.tsx` — [[TÉLÉPHONE]] · [[PERFORMANCE — règles]] · [[Copier le lien d'un compte]]
- `desktop-app/src/components/IrtCrm.tsx` — [[TÉLÉPHONE]] · [[iRemoTech — Suivi des comptes]] · [[Copier le lien d'un compte]] · [[LIEN EN BIO]] · [[« 💼 Passer en pro » EN UN CLIC]] · [[Statut Instagram des comptes]]
- `desktop-app/src/components/IrtCtaDomains.tsx` — [[Liens CTA AUTOMATIQUES]]
- `desktop-app/src/components/IrtPresets.tsx` — [[PRESETS de lancement]]
- `desktop-app/src/components/IrtReelsBoard.tsx` — [[Copier le lien d'un compte]] · [[iRemoTech — stats Instagram]]
- `desktop-app/src/components/IrtResults.tsx` — [[iRemoTech — page Résultats]] · [[API des stats AU CHOIX - HikerAPI - Trendlytic]]
- `desktop-app/src/components/IrtRoutineInfo.tsx` — [[FICHE d'une routine]]
- `desktop-app/src/components/IrtServerDay.tsx` — [[iRemoTech — Suivi des comptes]]
- `desktop-app/src/components/IrtServerPlan.tsx` — [[iRemoTech sur SERVEUR]]
- `desktop-app/src/components/IrtServerRuns.tsx` — [[iRemoTech sur SERVEUR]] · [[SÉRIE « toutes les X heures, N fois »]] · [[FICHE d'une routine]]
- `desktop-app/src/components/IrtTrialRelaunch.tsx` — [[« 🧪 Reposter en Trial »]]
- `desktop-app/src/components/RolePreviewBar.tsx` — [[« Voir l'appli comme… »]]
- `desktop-app/src/components/SpaceMark.tsx` — [[Marques]]
- `desktop-app/src/components/ViralTrends.tsx` — [[Veille de contenu]]

## desktop-app/src/lib

- `desktop-app/src/lib/activitySeries.ts` — [[Chiffres par service, jamais mélangés]]
- `desktop-app/src/lib/appVersion.ts` — [[Mise à jour pendant qu'un onglet est ouvert]]
- `desktop-app/src/lib/bankFolders.ts` — [[Genjutsu]] · [[Banque — sous-dossiers]]
- `desktop-app/src/lib/bankIntegrity.ts` — [[Banque — médias fantômes]]
- `desktop-app/src/lib/bankSpaces.test.ts` — [[Banque par modèle]] · [[Page « RÉFÉRENCES » des modèles]]
- `desktop-app/src/lib/bankSpaces.ts` — [[Banque par modèle]]
- `desktop-app/src/lib/captionMarkets.ts` — [[iRemoTech — création de comptes]]
- `desktop-app/src/lib/changelog.ts` — [[Data & auth]]
- `desktop-app/src/lib/claude.ts` — [[Conventions]]
- `desktop-app/src/lib/credits.ts` — [[Data & auth]]
- `desktop-app/src/lib/duoplus.ts` — [[DuoPlus (téléphones virtuels, accès Blowsome uniquement)]]
- `desktop-app/src/lib/duoplusAuto.ts` — [[DuoPlus (téléphones virtuels, accès Blowsome uniquement)]]
- `desktop-app/src/lib/fbPages.ts` — [[Reels Facebook]]
- `desktop-app/src/lib/flowEngine.ts` — [[Flow-automation guards]]
- `desktop-app/src/lib/geelark.ts` — [[GeeLark API access & the CORS-serverless pattern]] · [[Conventions]]
- `desktop-app/src/lib/genjutsuHF.ts` — [[Genjutsu]] · [[Genjutsu — « 🛡 STUDIO LIBRE »]]
- `desktop-app/src/lib/gjLayout.ts` — [[Genjutsu]]
- `desktop-app/src/lib/gjPresets.ts` — [[Genjutsu]]
- `desktop-app/src/lib/gjSave.test.ts` — [[Genjutsu]]
- `desktop-app/src/lib/gmsLinks.ts` — [[LIEN EN BIO]]
- `desktop-app/src/lib/gps.ts` — [[ScaleFlow Link]]
- `desktop-app/src/lib/hfLocal.ts` — [[Higgsfield en local]]
- `desktop-app/src/lib/hfStudio.test.ts` — [[Genjutsu — « 🛡 STUDIO LIBRE »]]
- `desktop-app/src/lib/hfStudio.ts` — [[Genjutsu — « 🛡 STUDIO LIBRE »]]
- `desktop-app/src/lib/i18n.en.ts` — [[i18n]]
- `desktop-app/src/lib/i18n.ts` — [[PERFORMANCE — règles]] · [[i18n]]
- `desktop-app/src/lib/igLink.ts` — [[Page « RÉFÉRENCES » des modèles]]
- `desktop-app/src/lib/intlCache.ts` — [[PERFORMANCE — règles]]
- `desktop-app/src/lib/iremotech.ts` — [[Statut Instagram des comptes]]
- `desktop-app/src/lib/iremotechVision.ts` — [[iRemoTech — création de comptes]] · [[iRemoTech — le média choisi dans la galerie est VÉRIFIÉ]] · [[iRemoTech — la DERNIÈRE Story CTA de la liste qui « saute »]] · [[Passage en compte PROFESSIONNEL]] · [[LIEN EN BIO]] · [[Profil d'Instagram, NOUVELLE mise en page]]
- `desktop-app/src/lib/irtAccounts.ts` — [[iRemoTech — liste des comptes PARTAGÉE de chaque iPhone]] · [[Routines - TOUJOURS les comptes réels des iPhones]]
- `desktop-app/src/lib/irtAirplane.test.ts` — [[iRemoTech — création de comptes]] · [[Mode avion coupé SANS RÉSEAU]] · [[Interrupteurs des Réglages iOS - lus par BALAYAGE]]
- `desktop-app/src/lib/irtBestTrials.ts` — [[Preset « 🧪 TRIALS DES MEILLEURES VIDÉOS »]]
- `desktop-app/src/lib/irtBioLink.fixture.json` — [[LIEN EN BIO]]
- `desktop-app/src/lib/irtBioLink.test.ts` — [[LIEN EN BIO]]
- `desktop-app/src/lib/irtBioLink.ts` — [[LIEN EN BIO]]
- `desktop-app/src/lib/irtBioStore.ts` — [[LIEN EN BIO]]
- `desktop-app/src/lib/irtContState.ts` — [[iRemoTech — création de comptes]]
- `desktop-app/src/lib/irtContainers.ts` — [[iRemoTech — liste des comptes PARTAGÉE de chaque iPhone]] · [[Routines - TOUJOURS les comptes réels des iPhones]]
- `desktop-app/src/lib/irtCrm.ts` — [[iRemoTech — Suivi des comptes]]
- `desktop-app/src/lib/irtCrmNotes.ts` — [[iRemoTech — Suivi des comptes]]
- `desktop-app/src/lib/irtDetect.test.ts` — [[Comptes FRÈRES du même iPhone]]
- `desktop-app/src/lib/irtFileNames.ts` — [[iRemoTech sur SERVEUR]]
- `desktop-app/src/lib/irtIgMissing.test.ts` — [[iRemoTech — Instagram PLUS INSTALLÉ sur l'iPhone]] · [[Profil d'Instagram, NOUVELLE mise en page]]
- `desktop-app/src/lib/irtIgStatus.ts` — [[Statut Instagram des comptes]]
- `desktop-app/src/lib/irtIgStatusStore.ts` — [[Statut Instagram des comptes]]
- `desktop-app/src/lib/irtKeyboard.test.ts` — [[iRemoTech — création de comptes]]
- `desktop-app/src/lib/irtLinks.ts` — [[Liens CTA AUTOMATIQUES]]
- `desktop-app/src/lib/irtLinksStore.ts` — [[Liens CTA AUTOMATIQUES]]
- `desktop-app/src/lib/irtListSync.test.ts` — [[iRemoTech — liste des comptes PARTAGÉE de chaque iPhone]]
- `desktop-app/src/lib/irtPhotoAccess.test.ts` — [[iRemoTech — iPhone NEUF, accès aux photos]]
- `desktop-app/src/lib/irtPresetStore.ts` — [[PRESETS de lancement]]
- `desktop-app/src/lib/irtPresets.ts` — [[PRESETS de lancement]] · [[Preset « 🧪 TRIALS DES MEILLEURES VIDÉOS »]]
- `desktop-app/src/lib/irtPro.test.ts` — [[Passage en compte PROFESSIONNEL]]
- `desktop-app/src/lib/irtPro.ts` — [[Passage en compte PROFESSIONNEL]]
- `desktop-app/src/lib/irtProFlow.test.ts` — [[Passage en compte PROFESSIONNEL]]
- `desktop-app/src/lib/irtProStore.ts` — [[Passage en compte PROFESSIONNEL]]
- `desktop-app/src/lib/irtReelGallery.test.ts` — [[iRemoTech — le média choisi dans la galerie est VÉRIFIÉ]]
- `desktop-app/src/lib/irtReels.ts` — [[iRemoTech — stats Instagram]]
- `desktop-app/src/lib/irtRepostStore.ts` — [[WINNER reposté chaque jour, en premier, tant qu'il marche]]
- `desktop-app/src/lib/irtResults.ts` — [[iRemoTech — page Résultats]]
- `desktop-app/src/lib/irtRoutine.ts` — [[Liens CTA AUTOMATIQUES]] · [[Heures programmées = heure de PARIS]] · [[iRemoTech sur SERVEUR]] · [[SÉRIE « toutes les X heures, N fois »]] · [[FICHE d'une routine]] · [[Preset « 🧪 TRIALS DES MEILLEURES VIDÉOS »]]
- `desktop-app/src/lib/irtSeen.ts` — [[iRemoTech — compte PLUS DÉTECTÉ sur son iPhone depuis 48 h → retiré de…]]
- `desktop-app/src/lib/irtSeenStore.ts` — [[iRemoTech — compte PLUS DÉTECTÉ sur son iPhone depuis 48 h → retiré de…]]
- `desktop-app/src/lib/irtServer.test.ts` — [[iRemoTech sur SERVEUR]]
- `desktop-app/src/lib/irtServer.ts` — [[iRemoTech — Suivi des comptes]] · [[iRemoTech sur SERVEUR]] · [[FICHE d'une routine]]
- `desktop-app/src/lib/irtServerFlows.test.ts` — [[iRemoTech sur SERVEUR]]
- `desktop-app/src/lib/irtServerSession.ts` — [[Passage en compte PROFESSIONNEL]] · [[iRemoTech sur SERVEUR]] · [[Statut Instagram des comptes]]
- `desktop-app/src/lib/irtStats.ts` — [[iRemoTech — stats Instagram]] · [[API des stats AU CHOIX - HikerAPI - Trendlytic]]
- `desktop-app/src/lib/irtStatusGate.ts` — [[Statut Instagram des comptes]]
- `desktop-app/src/lib/irtTeam.ts` — [[iRemoTech — création de comptes]] · [[PRESETS de lancement]]
- `desktop-app/src/lib/irtTrialPrep.ts` — [[« 🧪 Reposter en Trial »]]
- `desktop-app/src/lib/irtVisible.ts` — [[iRemoTech reste MONTÉ]]
- `desktop-app/src/lib/irtWinnerRepost.ts` — [[WINNER reposté chaque jour, en premier, tant qu'il marche]]
- `desktop-app/src/lib/irtWinners.ts` — [[iRemoTech — stats Instagram]]
- `desktop-app/src/lib/mobile.ts` — [[TÉLÉPHONE]]
- `desktop-app/src/lib/modelRefs.ts` — [[Page « RÉFÉRENCES » des modèles]]
- `desktop-app/src/lib/ocr.ts` — [[PERFORMANCE — règles]] · [[Mode avion coupé SANS RÉSEAU]]
- `desktop-app/src/lib/pageLink.ts` — [[Un lien par page]]
- `desktop-app/src/lib/phoneWatch.ts` — [[Phone safeguard]]
- `desktop-app/src/lib/rolePreview.ts` — [[« Voir l'appli comme… »]]
- `desktop-app/src/lib/runHistory.ts` — [[Run history]]
- `desktop-app/src/lib/runSource.ts` — [[Chiffres par service, jamais mélangés]]
- `desktop-app/src/lib/runStore.ts` — [[Mise à jour pendant qu'un onglet est ouvert]]
- `desktop-app/src/lib/scaleflowLink.ts` — [[ScaleFlow Link]]
- `desktop-app/src/lib/spaces.ts` — [[Qui vit où]] · [[Navigation]] · [[Veille = un espace à elle]]
- `desktop-app/src/lib/studioFilters.ts` — [[ScaleFlow Link]]
- `desktop-app/src/lib/studioTools.ts` — [[ScaleFlow Link]]
- `desktop-app/src/lib/supabase.ts` — [[Data & auth]]
- `desktop-app/src/lib/teamRoles.ts` — [[VA création]]
- `desktop-app/src/lib/theme.ts` — [[Espaces (desktop-app, refonte du 02-12-2026)]]
- `desktop-app/src/lib/ui.tsx` — [[TÉLÉPHONE]]
- `desktop-app/src/lib/viralInsights.ts` — [[Veille de contenu]] · [[Veille = un espace à elle]]
- `desktop-app/src/lib/visionBrain.ts` — [[Passage en compte PROFESSIONNEL]] · [[Conventions]]

## desktop-app/src/pages

- `desktop-app/src/pages/BlowAutoPilot.tsx` — [[PERFORMANCE — règles]] · [[iRemoTech — création de comptes]] · [[iRemoTech — Suivi des comptes]] · [[iRemoTech — liste des comptes PARTAGÉE de chaque iPhone]] · [[Liens CTA AUTOMATIQUES]] · [[iRemoTech — le média choisi dans la galerie est VÉRIFIÉ]]
- `desktop-app/src/pages/DuoPlus.tsx` — [[DuoPlus (téléphones virtuels, accès Blowsome uniquement)]]
- `desktop-app/src/pages/Explore.tsx` — [[Accueil ScaleFlow]]
- `desktop-app/src/pages/FbComposer.tsx` — [[Reels Facebook]]
- `desktop-app/src/pages/GenjutsuVip.tsx` — [[Genjutsu]] · [[Genjutsu — « 🛡 STUDIO LIBRE »]]
- `desktop-app/src/pages/ModelRefs.tsx` — [[Page « RÉFÉRENCES » des modèles]]
- `desktop-app/src/pages/Phones.tsx` — [[TÉLÉPHONE]]
- `desktop-app/src/pages/Scheduled.tsx` — [[iRemoTech sur SERVEUR]]
- `desktop-app/src/pages/SfHome.tsx` — [[Accueil ScaleFlow]]
- `desktop-app/src/pages/SiteLanding.tsx` — [[Page publique]]
- `desktop-app/src/pages/ViralWatch.tsx` — [[Veille de contenu]]
- `desktop-app/src/pages/Warmup.tsx` — [[Posting execution model]] · [[Flow-automation guards]]

## electron-app

- `electron-app/vite.config.web.ts` — [[Commands]]

## electron-app/api

- `electron-app/api/geelark.js` — [[GeeLark API access & the CORS-serverless pattern]]
- `electron-app/api/ig.js` — [[GeeLark API access & the CORS-serverless pattern]]
- `electron-app/api/notify.js` — [[GeeLark API access & the CORS-serverless pattern]]
- `electron-app/api/screenshot.js` — [[GeeLark API access & the CORS-serverless pattern]]

## electron-app/electron

- `electron-app/electron/main.ts` — [[Desktop vs Web — the key architectural split]] · [[Media upload for RPA]]

## electron-app/src/lib

- `electron-app/src/lib/activeRuns.ts` — [[Global -en cours- registry]]
- `electron-app/src/lib/credits.ts` — [[Crédits — implémentation]]
- `electron-app/src/lib/i18n.tsx` — [[i18n]]
- `electron-app/src/lib/massPostingStore.ts` — [[In‑memory + persisted run state]]
- `electron-app/src/lib/orgContext.tsx` — [[Data & auth]]
- `electron-app/src/lib/permissions.ts` — [[Data & auth]]
- `electron-app/src/lib/schedulerService.test.ts` — [[Commands]]
- `electron-app/src/lib/webAPI.ts` — [[Desktop vs Web — the key architectural split]] · [[Media upload for RPA]]
- `electron-app/src/lib/withCredits.ts` — [[Data & auth]]

## electron-app/src/pages

- `electron-app/src/pages/CrossPosting.tsx` — [[Posting execution model]]
- `electron-app/src/pages/MassPosting.tsx` — [[Posting execution model]]
- `electron-app/src/pages/StoryLink.tsx` — [[Posting execution model]]
- `electron-app/src/pages/Tasks.tsx` — [[Tâches automatiques — type Publication vs Story]]
- `electron-app/src/pages/TikTokPosting.tsx` — [[Posting execution model]]

## notes

- `notes/build-vault.mjs` — [[Listes gardées pour le propriétaire]]

## supabase/functions/run-scheduled-posts

- `supabase/functions/run-scheduled-posts/geelark-story.ts` — [[Server‑side scheduling]] · [[Exécution serveur des Stories]]
- `supabase/functions/run-scheduled-posts/ig-provider.ts` — [[Conventions]]
- `supabase/functions/run-scheduled-posts/index.ts` — [[Server‑side scheduling]] · [[Crédits — implémentation]] · [[Exécution serveur des Stories]]
- `supabase/functions/run-scheduled-posts/watchguard.ts` — [[Phone safeguard]]

## supabase/migrations

- `supabase/migrations/20260618b_task_credits.sql` — [[Crédits — implémentation]]
- `supabase/migrations/20260619_task_story.sql` — [[Tâches automatiques — type Publication vs Story]]
- `supabase/migrations/20260619b_task_steps.sql` — [[Tâches automatiques — sous-tâches - séquences]]
- `supabase/migrations/20261029_scaleflow_link.sql` — [[ScaleFlow Link]]
- `supabase/migrations/20261206_va_creation.sql` — [[VA création]]
- `supabase/migrations/20261207_invite_member.sql` — [[Inviter un membre]]

← [[🏠 Accueil]]
