---
tags: [architecture, window_electronAPI, window_electronAPI_foo, electron-app/api/_js]
source: CLAUDE.md
---

# Desktop vs Web — the key architectural split

The single most important thing to understand: **the same React code runs in Electron and in a browser.** Native capabilities are accessed through `window.electronAPI`.

- **Desktop**: `window.electronAPI` is the real IPC bridge (`electron/main.ts` handlers).
- **Web**: `src/main.tsx` injects `window.electronAPI = buildWebAPI()` (`src/lib/webAPI.ts`) — a polyfill mirroring each IPC method, and sets `window.__IS_WEB = true`.

So code calls `window.electronAPI.foo(...)` uniformly; the web polyfill reimplements it (often by calling a Vercel serverless function in `electron-app/api/*.js` to bypass browser CORS). When adding a native capability you must implement it in **both** `electron/main.ts` and `webAPI.ts`.

## Liens

- Rubrique : [[Architecture]]
- Voir aussi : [[Media upload for RPA]]
- Fichiers : `electron-app/electron/main.ts`, `desktop-app/src/main.tsx`, `electron-app/src/lib/webAPI.ts`
