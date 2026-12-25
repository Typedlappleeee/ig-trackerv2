---
tags: [iremotech, launchMode, every, everyOn, everyTime, everyHours, everyCount, sf-irt-every, RoutineDef_every, times, days, nextParisClock, nextRun, seriesTimes, describeSeries, describeRhythm, perAcct, seriesEnded, showEnded]
source: CLAUDE.md
---

# Série « toutes les X heures, N fois »

**SÉRIE « toutes les X heures, N fois » (demande du propriétaire, 04/12/2026 : « à partir de 14 h ça poste 1 Reel toutes les 3 h fixe, et mettre le nombre de fois que ça se répète »)** : 5e choix de « Quand et où ? » (`launchMode` `every`, états `everyOn` / `everyTime` / `everyHours` / `everyCount`, gardés `sf-irt-every-*`) sur les écrans Posting Reels, Story CTA et warm-up. C'est une ROUTINE du serveur avec `RoutineDef.every` = `{ start (ms), hours (0,5 à 24), count (1 à SERIES_MAX = 48) }` (`times` / `days` vides) : `makeSeries(heure, intervalle, fois, maintenant)` — 1er passage = prochain « HH:MM » de PARIS (`nextParisClock` : aujourd'hui s'il est à venir, sinon demain) —, `nextRun` renvoie le plus petit passage après l'instant donné puis `null` après le dernier (la série s'arrête toute seule ; un intervalle qui ne tombe pas juste sur 24 h reste exact), `seriesTimes`, `describeSeries` (« 04/12 14:00 · 17:00 · 20:00 · 23:00 », affiché AVANT de créer), `describeRhythm` (« Toutes les 3 h, 4 fois, à partir du … »). Purs + tests dans `irtRoutine.ts`. Chaque passage fabrique son plan comme une routine (vidéos jamais publiées du dossier, `perAcct` posts par compte) ; un passage en retard de plus de 3 h est sauté (serveur éteint), sans décaler les suivants. Serveur › Routines : une série terminée (`seriesEnded` d'`IrtServerRuns.tsx`) est MASQUÉE de la liste (demande du propriétaire, 05/12/2026 : « quand c'est fini ça doit disparaître ») — ligne « ✓ N série(s) terminée(s) · Afficher » (`showEnded`) pour la revoir, rien n'est supprimé ; `worker.mjs` VERSION 15 ne fait plus rien pour une série finie (avant : une écriture toutes les 20 s) — un programme plus ancien fait tourner la série quand même (le calcul est dans la page moteur).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Preset « 🧪 trials des meilleures vidéos »]] · [[Liens CTA automatiques]] · [[Heures programmées = heure de Paris]] · [[Stats - HikerAPI sans crédit → Trendlytic…]]
- Fichiers : `desktop-app/src/lib/irtRoutine.ts`, `desktop-app/src/components/IrtServerRuns.tsx`, `desktop-app/public/irt-worker/worker.mjs`
