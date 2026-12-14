---
tags: [geelark, postInstagramStory, encodeJPEG, scheduled_posts_result_story_progress_done, task_type_story, steps]
source: CLAUDE.md
---

# Exécution serveur des Stories

- **`supabase/functions/run-scheduled-posts/geelark-story.ts`** : port Deno de `postInstagramStory` (automation ADB + sticker lien). Téléchargement image direct (pas de CORS), compression via **ImageScript** (`encodeJPEG`, pas de Canvas).
- L'edge function `index.ts` (étape 8) traite les stories **par téléphone, un seul par invocation** (boot ~30-60s + automation ~2 min tiennent dans le budget serverless). La progression est dans `scheduled_posts.result.story_progress.done` ; le post repasse en `pending` entre chaque téléphone pour reprendre au tick suivant du cron.
- Auto-heal : une story `running` bloquée > 15 min est **remise en `pending`** (reprise), pas marquée échouée (sauf > 6 h).
- **Limite** : seules les stories « plates » (`task_type='story'`, pas de `steps`) tournent côté serveur. Les séquences multi-étapes incluant story/warmup restent côté client.

## Liens

- Rubrique : [[GeeLark]]
- Voir aussi : [[Server‑side scheduling]]
- Fichiers : `supabase/functions/run-scheduled-posts/geelark-story.ts`, `supabase/functions/run-scheduled-posts/index.ts`
