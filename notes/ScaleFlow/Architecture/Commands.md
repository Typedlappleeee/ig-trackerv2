---
tags: [architecture, electron-app, build_web, node_modules, ffmpeg-static]
source: CLAUDE.md
---

# Commands

All from `electron-app/`:

```bash
npm run dev          # Electron + Vite dev (desktop)
npm run dev:web      # web dev server (vite.config.web.ts)
npm run build:web    # web production build → dist/ (deployed to Vercel)
npm run build:win    # desktop installer (tsc --noEmit + vite build + electron-builder)
npm test             # vitest run
npx vitest run src/lib/schedulerService.test.ts   # a single test file
```

- **`build:web` is the fast check** for most changes (typechecks via Vite/esbuild). Run it before committing.
- If `node_modules` is missing (container reset) and `npm install` fails with a **403 on `ffmpeg-static`** (it downloads a binary from GitHub releases, blocked by egress policy), install with `npm install --ignore-scripts` — the web build doesn't need the ffmpeg binary.
- No lint script; TypeScript strictness is the gate.

## Liens

- Rubrique : [[Architecture]]
- Fichiers : `electron-app/vite.config.web.ts`, `electron-app/src/lib/schedulerService.test.ts`
