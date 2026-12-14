---
tags: [architecture, supabase/migrations, electron-app/schema_sql, phones, content_bank, caption_bank, scheduled_posts, recurring_tasks, post_runs, org_id, user_id, CREDIT_COSTS, startCreditRun, settle, tintin_aunea_gmail_com]
source: CLAUDE.md
---

# Data & auth

- **Supabase** (`src/lib/supabase.ts`) is the DB/auth/storage backend. Migrations in `supabase/migrations/`; the various `electron-app/schema*.sql` are snapshots. Key tables: `phones`, `content_bank`, `caption_bank`, `scheduled_posts`, `recurring_tasks`, `post_runs`, org/license tables.
- **Orgs & permissions**: `src/lib/orgContext.tsx` + `permissions.ts`. Queries are org‑scoped (`org_id`) or personal (`user_id` + `org_id is null`). Roles: owner/admin/member/viewer (e.g. Subtitles is owner/admin‑only).
- **Credits**: `src/lib/credits.ts` (`CREDIT_COSTS`), `withCredits.ts` — debit‑upfront lifecycle (`startCreditRun` → `settle` refunds failed phones). Superadmin is `tintin.aunea@gmail.com`.
- **Release notes** (`desktop-app/src/lib/changelog.ts`): every user-visible update gets a new entry at the top (FR + EN). The latest one shows once as a "ScaleFlow updated" bar; the "MAJ / Updated" pill lists the last 3.

## Sous-notes

- [[i18n]]

## Liens

- Rubrique : [[Architecture]]
- Voir aussi : [[Crédits — implémentation]]
- Fichiers : `desktop-app/src/lib/supabase.ts`, `electron-app/src/lib/orgContext.tsx`, `electron-app/src/lib/permissions.ts`, `desktop-app/src/lib/credits.ts`, `electron-app/src/lib/withCredits.ts`, `desktop-app/src/lib/changelog.ts`
