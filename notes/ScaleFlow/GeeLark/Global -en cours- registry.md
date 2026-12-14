---
tags: [geelark, localStorage, sf-active-runs, phones, setRunPhase, ActivePostingsWidget, ActiveRunsSection, reconcileOrphans, proxyConflicts, endRun]
source: CLAUDE.md
---

# Global -en cours- registry

**Global "en cours" registry**: `src/lib/activeRuns.ts` — a `localStorage`-persisted store (`sf-active-runs`) of all running posts across pages, with per‑phone detail (`phones[]`, `setRunPhase`). Rendered by the floating `ActivePostingsWidget` and History's `ActiveRunsSection`. Runs relaunched after a refresh are **orphaned** and either adopted by a resume flow or auto‑closed after a 30s grace period (`reconcileOrphans`). Also powers the same‑proxy conflict alert (`proxyConflicts`). **When cancelling a run, call `endRun` immediately** or the entry lingers "running" and triggers a false same‑proxy alert on the next launch.

## Liens

- Rubrique : [[GeeLark]]
- Dans : [[Posting execution model]]
- Fichiers : `electron-app/src/lib/activeRuns.ts`
