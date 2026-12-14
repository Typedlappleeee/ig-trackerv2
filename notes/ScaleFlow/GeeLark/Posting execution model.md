---
tags: [geelark, task/query]
source: CLAUDE.md
---

# Posting execution model

Direct/immediate posting runs **entirely client‑side** (boot phones → wait → create RPA task per phone → poll `/task/query`). Key pages: `MassPosting.tsx`, `StoryLink.tsx`, `CrossPosting.tsx` (Threads/cross‑platform), `Warmup.tsx`, `TikTokPosting.tsx`.

- **Proxy rotation**: single proxy ⇒ serial by physics; concurrency = number of configured rotation URLs. Rotate the IP *before* booting a phone so it starts on the fresh IP.

## Sous-notes

- [[In‑memory + persisted run state]]
- [[Global -en cours- registry]]
- [[Concurrency (GeeLark)]]
- [[Phone safeguard]]
- [[Flow-automation guards]]
- [[Run history]]

## Liens

- Rubrique : [[GeeLark]]
- Fichiers : `electron-app/src/pages/MassPosting.tsx`, `electron-app/src/pages/StoryLink.tsx`, `electron-app/src/pages/CrossPosting.tsx`, `desktop-app/src/pages/Warmup.tsx`, `electron-app/src/pages/TikTokPosting.tsx`
