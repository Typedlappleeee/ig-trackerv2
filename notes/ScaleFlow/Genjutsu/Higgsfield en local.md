---
tags: [genjutsu, hf_login_status_fetch_logout, window_sfDesktop_hf, persist_hf-_id, hf_fetch, higgsfield_ai, T_l_chargements/higgsfield-calibrage-_json, fnf-api-gw_higgsfield_ai, sf-hf-local]
source: CLAUDE.md
---

# Higgsfield en local

**Higgsfield en local (appli PC)** : `electron/higgsfield.cjs` (IPC `hf:login|status|fetch|logout`, exposé par `electron/preload.cjs` en `window.sfDesktop.hf`) — une session Chromium par compte (`persist:hf-<id>`), connexion + 2FA dans la vraie page Higgsfield, état lu via Clerk dans une fenêtre cachée, `hf:fetch` limité à `*.higgsfield.ai`. « Calibrer » enregistre (CDP) les appels XHR du site sans en-têtes ni jetons dans `Téléchargements/higgsfield-calibrage-*.json` — la génération locale (API web `fnf-api-gw.higgsfield.ai`) se branche à partir de ce fichier. Liste des comptes locaux : `src/lib/hfLocal.ts` (`sf-hf-local`).

## Liens

- Rubrique : [[Genjutsu]]
- Fichiers : `desktop-app/electron/higgsfield.cjs`, `desktop-app/electron/preload.cjs`, `desktop-app/src/lib/hfLocal.ts`
