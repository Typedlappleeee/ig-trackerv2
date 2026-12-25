---
tags: [iremotech, statsApi, setStatsApi, sf-irt-stats-api, X-Api-Key, TRENDLYTIC_KEY, api/help, api/reels/_u_limit_12, api/stories/_u, maxDuration, user_not_found, user_private, no_tokens, cta_count, is_cta, buildStat, fromTrendlytic]
source: CLAUDE.md
---

# API des stats au choix - HikerAPI - Trendlytic

**API des stats AU CHOIX : HikerAPI / Trendlytic (demande du propriétaire, 07/12/2026 : « tester cette API sans pour autant tester l'autre, un choix entre 2 API »)** : menu « Stats : HikerAPI / Trendlytic (test) » de Suivi des comptes (`IrtResults.tsx`, vues Comptes et Reels), réglage de CE navigateur (`statsApi` / `setStatsApi`, `sf-irt-stats-api`, `irtStats.ts`) qui ne sert QU'AU bouton « Relire les stats » — lectures automatiques (chargement, 30 min), scan du serveur et repli Supabase restent sur HikerAPI. Avec Trendlytic : seulement les comptes affichés par les filtres (iPhone, marché, recherche), confirmation au-delà de 10 comptes (jetons + durée), jamais de repli sur HikerAPI. Serveur : op `stats` d'`api/iremotech.js` avec `provider: 'trendlytic'` (même garde : clé iRemoTech valide) → `https://data.trendlytic.net` (en-tête `X-Api-Key`, variable Vercel `TRENDLYTIC_KEY` — JAMAIS dans le code ; doc publique `/api/help`) : `/api/reels/{u}?limit=12` + `/api/stories/{u}` en parallèle, 2 comptes par appel (lecture 30 s à 1 min 40 chez eux, 5 à la fois au plus), fonction portée à `maxDuration` 300 ; 404 `user_not_found` → compte introuvable, 403 `user_private` → privé, autre échec → compte laissé de côté (ancienne stat gardée), `no_tokens` → erreur claire. Stories : `cta_count` / `is_cta` = Story avec lien. Calcul des stats COMMUN aux deux API : `api/_igstat.js` (`buildStat`, `fromTrendlytic`, purs + tests `api/igstat.test.js`). Essayé le 07/12/2026 sur un compte public (abonnés 28 s, Reels 52 s, Stories 1 min 41 ; 1 jeton par lecture).

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Lien en bio]] · [[Stats - HikerAPI sans crédit → Trendlytic…]] · [[Compte derrière un Reel]] · [[Stats Instagram]]
- Fichiers : `desktop-app/src/components/IrtResults.tsx`, `desktop-app/src/lib/irtStats.ts`, `desktop-app/api/iremotech.js`, `desktop-app/api/_igstat.js`, `desktop-app/api/igstat.test.js`
