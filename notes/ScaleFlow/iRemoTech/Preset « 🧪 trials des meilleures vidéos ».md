---
tags: [iremotech, PresetKind, trial, minViews, perAcct, presetToRoutine, opts_trial, opts_trash, bestTargets, bestCodes, prepareBestTrials, prepareTrialFolder, buildRoutinePlan, def_best, wrigstats, env_stats, sf_igstats, ServerPhone_notes]
source: CLAUDE.md
---

# Preset « 🧪 trials des meilleures vidéos »

**Preset « 🧪 TRIALS DES MEILLEURES VIDÉOS » (demande du propriétaire, 06/12/2026 : « les trials, pas besoin de choisir de fichiers, ça reprend juste les vidéos qui ont le plus marché sur le compte »)** : `PresetKind` `trial` (`irtPresets.ts` : `top` 1 à 3 meilleures vidéos, `minViews` 1 000 par défaut, `perAcct` trials par compte, pas de dossier) → `presetToRoutine` fait une routine `kind: 'reel'` avec `RoutineDef.best = { top, minViews }`, `opts.trial` et `opts.trash` forcés. DEUX temps, parce que le serveur ne sait ni reprendre une vidéo sur Instagram ni la spoofer (session de l'utilisateur) : (1) au clic sur « ▶ Lancer », la PAGE prépare les copies — `bestTargets` (pur, `irtBestTrials.ts`, tests : trials du compte répartis sur ses meilleures vidéos, `bestCodes` d'`irtRoutine.ts` = Reels les plus vus des 12 derniers au-dessus du seuil) puis `prepareBestTrials` (3 vidéos à la fois, `prepareTrialFolder` → « Trials/<code> », avancement affiché sur la carte, la page doit rester ouverte) ; (2) au passage, `buildRoutinePlan` (branche `def.best`, avant le contrôle du dossier) relit les stats partagées par `wrigstats` de `worker.mjs` VERSION 20 (`env.stats`, ligne `__sf_igstats__`) et prend les copies prêtes jamais publiées de « Trials/<code> » ; compte sans Reel au seuil ou sans copie prête = laissé de côté, dit au journal (`ServerPhone.notes`) ; aucune copie prête = passage en erreur avec la marche à suivre. LIMITE : un preset Trials en « tous les jours » n'a des copies que pour ce qui a été préparé au lancement — il faut le relancer (ou une préparation en tâche de fond, pas faite). Pas encore lancé en vrai ; l'option Trial elle-même reste BÊTA sur iPhone.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Story CTA seulement sur les comptes éligibles]] · [[Liens CTA automatiques]] · [[iRemoTech sur serveur]] · [[Série « toutes les X heures, N fois »]]
- Fichiers : `desktop-app/src/lib/irtPresets.ts`, `desktop-app/src/lib/irtBestTrials.ts`, `desktop-app/src/lib/irtRoutine.ts`, `desktop-app/public/irt-worker/worker.mjs`
