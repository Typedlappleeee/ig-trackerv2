---
tags: [geelark, geelarkFetch, window_electronAPI_geelarkRequest, net_fetch, electron-app/api/_js, groq_js, AUDIT-COMPLET-JUILLET2026_md]
source: CLAUDE.md
---

# GeeLark API access & the CORS-serverless…

GeeLark OpenAPI base: `https://openapi.geelark.com/open/v1`, auth `Authorization: Bearer <token>`. All GeeLark logic lives in **`src/lib/geelark.ts`** (large; the RPA/story/warmup/upload primitives). Calls route through `geelarkFetch`:

- Desktop → `window.electronAPI.geelarkRequest` (Electron `net.fetch`, no CORS).
- Web → `POST /api/geelark` (serverless relay in `electron-app/api/geelark.js`).

The `electron-app/api/*.js` files are **Vercel serverless proxies** (plain JS — the project's Vercel TS compile was flaky). They exist to do server‑side what the browser can't: e.g. `geelark-upload.js` downloads a media URL and PUTs it to GeeLark's presigned OSS (browser is CORS‑blocked on that PUT). Other proxies: `rotate.js` (proxy IP rotation), `groq*.js`, `ig.js`, `notify.js`, `screenshot.js`. None verify JWT — treat as an SSRF/abuse surface (see `AUDIT-COMPLET-JUILLET2026.md`).

## Sous-notes

- [[GetMySocial — pages des comptes us refaites à…]]
- [[Spoof — jamais deux copies pareilles]]
- [[Media upload for RPA]]

## Liens

- Rubrique : [[GeeLark]]
- Fichiers : `desktop-app/src/lib/geelark.ts`, `electron-app/api/geelark.js`, `desktop-app/api/geelark-upload.js`, `desktop-app/api/rotate.js`, `electron-app/api/ig.js`, `electron-app/api/notify.js`, `electron-app/api/screenshot.js`
