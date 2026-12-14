---
tags: [geelark, phone_power_watch, stop_at, seen_running, heartbeatPhone]
source: CLAUDE.md
---

# Phone safeguard

**Phone safeguard (watchdog + watchguard)**: `phone_power_watch` holds a lease (`stop_at`) per phone. The edge function stops phones whose lease expired (step 0, runs first) and, every 2 min, lists every owner's running phones and gives any phone without a lease a 10‑min `seen_running` lease (step 0‑bis, logic in `run-scheduled-posts/watchguard.ts`, mirrored in `desktop-app/src/lib/phoneWatch.ts` — keep both copies identical, a test checks it). Tasks keep their lease alive via `heartbeatPhone`; warmup uses long leases. The client runs the same watchguard every 2 min while open and stops overdue phones itself if the server cron is down.

## Liens

- Rubrique : [[GeeLark]]
- Dans : [[Posting execution model]]
- Fichiers : `supabase/functions/run-scheduled-posts/watchguard.ts`, `desktop-app/src/lib/phoneWatch.ts`
