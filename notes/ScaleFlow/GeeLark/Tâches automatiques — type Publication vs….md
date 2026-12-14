---
tags: [geelark, recurring_tasks, publication, instagramPubReels, task/query, task_type, story_texts, runTaskNow, CreateTaskModal]
source: CLAUDE.md
---

# Tâches automatiques — type Publication vs…

- À la création d'une tâche (`recurring_tasks`), choix du **type** : `publication` (Reels, défaut) ou `story`.
- **Publication** : flow identique à Mass Posting (upload vidéos → start téléphones → boot 30s → RPA `instagramPubReels` → poll `/task/query`).
- Colonnes ajoutées par **`supabase/migrations/20260619_task_story.sql`** : `task_type` (text, défaut `publication`) et `story_texts` (jsonb, pool de textes).
- Implémentation : `electron-app/src/pages/Tasks.tsx` — `runTaskNow` branche sur le flow Story si `task_type === 'story'` ; le formulaire `CreateTaskModal` adapte ses champs (images, liens par compte, pool de textes).

## Sous-notes

- [[Tâche automatique de type Story]]

## Liens

- Rubrique : [[GeeLark]]
- Voir aussi : [[Tâches automatiques — sous-tâches - séquences]]
- Fichiers : `supabase/migrations/20260619_task_story.sql`, `electron-app/src/pages/Tasks.tsx`
