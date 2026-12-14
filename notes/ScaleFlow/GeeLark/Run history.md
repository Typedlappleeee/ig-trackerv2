---
tags: [geelark, post_runs, taskId, onGeelarkTask, task/query, startRunHistory]
source: CLAUDE.md
---

# Run history

**Run history**: `desktop-app/src/lib/runHistory.ts` inserts the `post_runs` row when a run STARTS (accounts `pending`, GeeLark `taskId` captured via `onGeelarkTask`) and updates it as results arrive; Activity resolves leftover `pending` accounts through `/task/query`. Use `startRunHistory` for any new posting flow.

## Liens

- Rubrique : [[GeeLark]]
- Dans : [[Posting execution model]]
- Fichiers : `desktop-app/src/lib/runHistory.ts`
