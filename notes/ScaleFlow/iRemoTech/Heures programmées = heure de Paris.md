---
tags: [iremotech, PARIS, parisInputToUtc, fmtZoned, sameClockAsParis, browserTz, clock, describeRhythm]
source: CLAUDE.md
---

# Heures programmées = heure de Paris

**Heures programmées = heure de PARIS** (session « Plus tard, sur le serveur », routines, scan quotidien ; demande du propriétaire, 30/11/2026) : `PARIS`, `parisInputToUtc` (champ date-heure lu à l'heure de Paris), `fmtZoned`, `sameClockAsParis`, `browserTz` dans `irtRoutine.ts` ; routines créées avec `tz: PARIS` ; « heure de Paris » écrit à côté des champs, heure locale montrée en plus si l'ordinateur est sur un autre fuseau ; heures de la page Serveur affichées à l'heure de Paris (`clock`) ; `describeRhythm` précise le fuseau d'une ancienne routine créée ailleurs.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Série « toutes les X heures, N fois »]]
- Fichiers : `desktop-app/src/lib/irtRoutine.ts`
