---
tags: [geelark, 0-daily, 1bis, credits_charged_date, recurring_tasks, task_daily, task_per_run, CREDIT_COSTS]
source: CLAUDE.md
---

# Crédits — implémentation

- **`supabase/functions/run-scheduled-posts/index.ts`**
  - Étape `0-daily` : à minuit UTC (heure=0), débite 50 crédits pour chaque tâche active non encore débitée aujourd'hui.
  - Étape `1bis` : au moment de lancer un post depuis une tâche, débite les crédits par téléphone × 2. Si premier jour (credits_charged_date = null), ajoute aussi les 50 crédits journaliers.
- **`supabase/migrations/20260618b_task_credits.sql`** : ajoute la colonne `credits_charged_date` à `recurring_tasks`.
- **`electron-app/src/lib/credits.ts`** : constantes `task_daily` (50) et `task_per_run` (2) dans `CREDIT_COSTS`.

## Liens

- Rubrique : [[GeeLark]]
- Voir aussi : [[Data & auth]]
- Fichiers : `supabase/functions/run-scheduled-posts/index.ts`, `supabase/migrations/20260618b_task_credits.sql`, `electron-app/src/lib/credits.ts`
