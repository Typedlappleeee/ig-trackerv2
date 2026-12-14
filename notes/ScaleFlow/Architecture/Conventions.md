---
tags: [architecture, api, ANTHROPIC_API_KEY, CLAUDE_MODEL, claude-haiku-5-5, CLAUDE_EFFORT, generateMarketCaptions, generateBios, setVisionBrainClaude, CLAUDE_BRAIN_MODEL, claude-sonnet-5-5, parseBrain, claudeCleanup, PUBLISH_TAPPED, resetPublishFlag, publishTapped, VITE_DEFAULT_GROQ_KEY, HIKERAPI_KEY, RAPIDAPI_KEY]
source: CLAUDE.md
---

# Conventions

- Serverless proxies under `api/` are intentionally **plain JS**, return `{ ok, ... }` and generally HTTP 200 even on logical failure (error in the body).
- 16+ digit GeeLark IDs are wrapped as strings in proxy JSON to avoid float precision loss.
- Textes générés (descriptions, bios, CTA) : **Claude** via le relais `desktop-app/api/claude.mjs` (session Supabase obligatoire, clé `ANTHROPIC_API_KEY` + `CLAUDE_MODEL` défaut `claude-haiku-5-5` + `CLAUDE_EFFORT` défaut `low` en variables Vercel, jamais dans le navigateur) — `src/lib/claude.ts` ; Groq reste le repli (`generateMarketCaptions`, `generateBios`). Cerveau des automatisations iRemoTech (`src/lib/visionBrain.ts`, écran inconnu / erreur) : Claude en vision d'abord (`setVisionBrainClaude`, capture envoyée en `image` au relais, modèle `CLAUDE_BRAIN_MODEL` défaut `claude-sonnet-5-5`), Groq en secours, mêmes garde-fous `parseBrain`. Après CHAQUE échec d'une automatisation iRemoTech (posting / Story / carrousel / setup / warm-up / compte non atteint) : `claudeCleanup` (IA remet l'écran au propre sans publier + Instagram fermé) puis UN 2e essai — jamais pour un post dont le bouton de publication a été touché (`PUBLISH_TAPPED`, `resetPublishFlag` / `publishTapped`).
- Secrets: Groq key only via `VITE_DEFAULT_GROQ_KEY`; Instagram data keys (`HIKERAPI_KEY` primary, `RAPIDAPI_KEY` fallback — see `ig-provider.ts`) only as Supabase secrets — never hardcode.
- Story flow is fragile on Android 13+/16 (MediaStore indexing, locale changes restart Instagram). Avoid `cmd locale set-app-locales` on the posting path (documented in `geelark.ts`).

---

## Liens

- Rubrique : [[Architecture]]
- Fichiers : `desktop-app/api/claude.mjs`, `desktop-app/src/lib/claude.ts`, `desktop-app/src/lib/visionBrain.ts`, `supabase/functions/run-scheduled-posts/ig-provider.ts`, `desktop-app/src/lib/geelark.ts`
