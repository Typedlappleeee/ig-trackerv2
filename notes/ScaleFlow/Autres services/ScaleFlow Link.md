---
tags: [autres-services, api/v1/me_folders_files_uploads_docs, sf_api_tokens, sf_link_partners, api/v1/docs, ffmpeg-static, includeFiles, FFMPEG_PATH, freshAccessToken, session_expired]
source: CLAUDE.md
---

# ScaleFlow Link

**ScaleFlow Link (API publique)**: `desktop-app/api/v1.js` (routes `/api/v1/me|folders|files|uploads|docs`, clé `Authorization: Bearer sf_…` créée dans Réglages › Intégrations, stockée hachée dans `sf_api_tokens`) et `api/link.js` (l'app parle au site partenaire avec sa clé, stockée dans `sf_link_partners`, jamais renvoyée au navigateur). Logique banque + anti-SSRF partagée dans `api/_bank.js` ; doc servie par `/api/v1/docs` (`api/_linkdocs.js`, générée depuis un modèle Python — garder backticks/`${` échappés) ; tests `api/link.test.js`. Outils serveur `/api/v1/tools/spoof|remix` (`api/v1-tools.js`, ffmpeg natif via `ffmpeg-static` en devDependency + `includeFiles` dans vercel.json) : les réglages sont une COPIE JS de `studioFilters.ts`/`gps.ts`/`studioTools.ts` dans `api/_studio.js`, la parité est testée dans `api/tools.test.js` (traitement réel si `FFMPEG_PATH` est défini) — toute modif des réglages Studio doit être reportée dans `_studio.js`. Depuis l'app, ces outils sont appelés avec le jeton de SESSION Supabase (pas une clé `sf_`) : toujours le prendre par `freshAccessToken()` (`scaleflowLink.ts`, renouvelé avant expiration et après un 401 `session_expired`) — un jeton gardé depuis le début d'une longue série expirait (~1 h) et les dernières copies tombaient en « clé API refusée : format de clé invalide » (01/12/2026, 19 copies sur 144) ; « Refaire les N copie(s) ratée(s) » dans `BankSpoof.tsx`. SQL : `supabase/migrations/20261029_scaleflow_link.sql`.

## Liens

- Rubrique : [[Autres services]]
- Voir aussi : [[Spoof — jamais deux copies pareilles]]
- Fichiers : `desktop-app/api/v1.js`, `desktop-app/api/link.js`, `desktop-app/api/_bank.js`, `desktop-app/api/_linkdocs.js`, `desktop-app/api/link.test.js`, `desktop-app/api/v1-tools.js`, `desktop-app/vercel.json`, `desktop-app/src/lib/studioFilters.ts`, `desktop-app/src/lib/gps.ts`, `desktop-app/src/lib/studioTools.ts`, `desktop-app/api/_studio.js`, `desktop-app/api/tools.test.js`
