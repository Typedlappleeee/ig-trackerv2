---
tags: [geelark, localStorage, sf-mass-run, taskId]
source: CLAUDE.md
---

# In‑memory + persisted run state

**In‑memory + persisted run state**: `src/lib/massPostingStore.ts` (singleton, survives React unmounts) persists the run to `localStorage` (`sf-mass-run`) so a **refresh resumes it**. Resume re‑polls in‑flight tasks (read‑only, never re‑posts a phone that already has a `taskId`) **and** re‑launches phones that never started (reusing the persisted GeeLark token — no re‑upload, no re‑debit). Resume window is 24h.

## Liens

- Rubrique : [[GeeLark]]
- Dans : [[Posting execution model]]
- Fichiers : `electron-app/src/lib/massPostingStore.ts`
