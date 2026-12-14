---
tags: [geelark, recurring_tasks_steps, mode, random, auto_remove_videos, StepEditor, task_type, videos, caption, CreateTaskModal]
source: CLAUDE.md
---

# Tâches automatiques — sous-tâches - séquences

- Colonne `recurring_tasks.steps` (jsonb, défaut `[]`) ajoutée par **`supabase/migrations/20260619b_task_steps.sql`**.
- Chaque step : `{ id, type: 'publication'|'story'|'warmup', videos?/images?, caption?, story_texts?, phone_links?, mode?, delay_minutes?, delay_after_minutes?, reels_trial?, auto_remove_videos?, warmup_minutes? }`.
- **Mode de distribution** (`mode`: `seq`|`random`) et **usage unique** (`auto_remove_videos`) sont configurables **par step** dans le `StepEditor`. L'usage unique retire les médias utilisés de la pool du step et met la tâche en pause si une pool est vidée.
- Quand `steps = []`, la tâche utilise les colonnes plates legacy (`task_type`, `videos`, `caption`…) — rétrocompatible.
- Le modal `CreateTaskModal` place **Nom** + **Téléphones** en haut, puis le toggle « Mode séquence ».

## Liens

- Rubrique : [[GeeLark]]
- Voir aussi : [[Tâches automatiques — type Publication vs…]]
- Fichiers : `supabase/migrations/20260619b_task_steps.sql`
