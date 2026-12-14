---
tags: [geelark, upload/getUrl, resourceUrl, mov, webm, threadsImage, uploadVideoGeelark]
source: CLAUDE.md
---

# Media upload for RPA

**Media upload for RPA**: GeeLark RPA templates require a GeeLark‑hosted URL, not an external one. Flow: `/upload/getUrl` → PUT bytes → use returned `resourceUrl`. **Videos must be uploaded as `fileType: 'mp4'`** regardless of source extension (the Insta/TikTok/Threads RPA templates reject `.mov`/`.webm`); **images keep their real extension** (Threads `threadsImage` encodes it in the resourceUrl). GeeLark hosted media expires after **~30 days**. `uploadVideoGeelark` in `webAPI.ts` and `electron/main.ts` implement this; `api/geelark-upload.js` is the web server‑side path.

## Liens

- Rubrique : [[GeeLark]]
- Dans : [[GeeLark API access & the CORS-serverless…]]
- Voir aussi : [[Desktop vs Web — the key architectural split]]
- Fichiers : `electron-app/src/lib/webAPI.ts`, `electron-app/electron/main.ts`, `desktop-app/api/geelark-upload.js`
