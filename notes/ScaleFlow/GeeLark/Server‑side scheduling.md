---
tags: [geelark, postInstagramStory]
source: CLAUDE.md
---

# Server‑side scheduling

Scheduled posts and recurring tasks run in the Supabase Edge Function **`supabase/functions/run-scheduled-posts/index.ts`** (Deno, cron‑ticked). It ports the client posting/story automation server‑side (`geelark-story.ts` is a Deno port of `postInstagramStory` using ImageScript, not Canvas). Stories are processed **one phone per invocation** to fit the serverless budget, re‑queued `pending` between phones. See the credit/scheduling rules below.

## Liens

- Rubrique : [[GeeLark]]
- Voir aussi : [[Exécution serveur des Stories]]
- Fichiers : `supabase/functions/run-scheduled-posts/index.ts`, `supabase/functions/run-scheduled-posts/geelark-story.ts`
