---
tags: [geelark, runGuarded, ensurePhoneRunning, resetInstagram, blockDeadlineMs, abortPhone_gid, pollRpaTask, shellExec, cancelPhoneTask, TaskResult_definite, runFlow]
source: CLAUDE.md
---

# Flow-automation guards

**Flow/automation guards** (`flowEngine.ts` `runGuarded`): before every non-pause block the engine checks the phone is on (`ensurePhoneRunning`) and **resets Instagram** (`resetInstagram`: HOME + force-stop) so any block combination starts clean; each block has a deadline (`blockDeadlineMs`), after which `abortPhone(gid)` interrupts the primitive (checked in `pollRpaTask` waits and every `shellExec`) and `cancelPhoneTask` cancels the GeeLark task. Never fall back to another posting method after a timeout/abort (`TaskResult.definite`) — double-post risk. Bulk profile edit (Warmup.tsx) runs through `runFlow` too; ADB edits must **verify on screen** before reporting success.

## Liens

- Rubrique : [[GeeLark]]
- Dans : [[Posting execution model]]
- Fichiers : `desktop-app/src/lib/flowEngine.ts`, `desktop-app/src/pages/Warmup.tsx`
