---
tags: [autres-services, META_APP_SECRET, start_pages_remove_publish_status_comment, pages_manage_engagement, sf_fb_pages, video_reels, rupload, file_url, META_APP_ID, META_FB_REDIRECT_URI]
source: CLAUDE.md
---

# Reels Facebook

**Reels Facebook (API officielle Meta, Pages uniquement)** : `desktop-app/api/fb.js` — GET = retour OAuth (state signé HMAC avec `META_APP_SECRET`, 15 min ; HTML toujours échappé), POST authentifié par la session Supabase (`start|pages|remove|publish|status|comment` ; pas de légende, un commentaire automatique sous le Reel une fois en ligne, droit `pages_manage_engagement`). Jetons de Page dans `sf_fb_pages` (RLS sans policy + REVOKE, service-role seulement ; SQL `20261110_fb_pages.sql`), jamais renvoyés au navigateur. Publication = `video_reels` start → `rupload` avec `file_url` (lien signé de la Banque, Meta télécharge lui-même) → finish ; une Page par appel, 4 en parallèle côté client (`src/pages/FbComposer.tsx`, `src/lib/fbPages.ts`), 2 crédits / Reel remboursés si échec. Variables Vercel : `META_APP_ID`, `META_APP_SECRET`, `META_FB_REDIRECT_URI` (défaut `https://scaleflow.company/api/fb`). Tests `api/fb.test.js`.

## Liens

- Rubrique : [[Autres services]]
- Fichiers : `desktop-app/api/fb.js`, `desktop-app/src/pages/FbComposer.tsx`, `desktop-app/src/lib/fbPages.ts`, `desktop-app/api/fb.test.js`
