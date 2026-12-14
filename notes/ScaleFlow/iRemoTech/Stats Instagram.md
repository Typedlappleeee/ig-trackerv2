---
tags: [scaleflow, iremotech]
source: CLAUDE.md
---

# Stats Instagram

**iRemoTech — stats Instagram (HikerAPI)** : op `stats` de `api/iremotech.js` (clé `HIKERAPI_KEY` Vercel ; profil + `/v1/user/clips/chunk` + `/v1/user/stories`, 8 comptes / appel) → `src/lib/irtStats.ts` (`compactStat`, `staleAccounts`, `fetchIgStats`) ; stockées À PART dans la ligne sentinelle `__sf_igstats__` de `iremotech_device_meta` (`pullIgStats` / `saveIgStats`, fusion `mergeStats` — l'ancien emplacement `irtTeam.igstats` était effacé par les clients restés sur une ancienne version), relues au plus 1 fois / 24 h par compte (chargement, après chaque détection `onScanned`, toutes les 3 h si besoin) ; affichées dans Résultats (`IgStatsTable`, Reels ≥ 5 000 vues en 48 h en haut) et badge « 🚀 Nk » dans les sélections. Vue **« 🏆 Reels »** de Résultats (`components/IrtReelsBoard.tsx`, logique pure + tests `src/lib/irtReels.ts`) : Reels publiés ces 24 / 48 / 72 h / 7 j avec miniature, classés par vues, paliers winner `TIERS` 10k (bleu) / 50k (rose) / 100k (or), rapport par marché `marketReport` / `reportText` (winners, bonnes nouvelles = Reel ≥ 10 000 vues, mauvaises nouvelles = introuvable / privé / aucun Reel / portée faible < 300 vues sur ≥ 2 Reels ; jamais un compte de moins de 3 jours) à copier pour les VA. Données = `IgStat.recent` (12 derniers Reels : `code`, vues, likes, commentaires ; `thumb` = lien `cdninstagram` gardé pour TOUS les Reels de moins de 72 h et les winners de la semaine (≥ 10 000 vues), raccourci de `efg` / `ig_cache_key`, jamais mis dans le cache du navigateur (`withoutThumbs` — seule la ligne partagée les garde), affichable tel quel — CORP `cross-origin` vérifié le 30/11/2026 —, valable quelques jours) : aucune requête de plus. Période « 30 jours » (02/12/2026) : `recent` ne garde que les 12 derniers Reels d'un compte → historique des winners `src/lib/irtWinners.ts` (pur + tests : `harvestWinners` recopie les Reels ≥ 10 000 vues des stats, `mergeWinners` = vues les plus hautes + miniature la plus récente, gardés 30 jours), ligne sentinelle `__sf_winners__` de `iremotech_device_meta` (aucun SQL), complété par le PC à chaque chargement de Suivi des comptes (`IrtResults`, écrit seulement s'il y a un nouveau winner ou +5 % de vues) ; `collectReels` / `marketReport` prennent l'historique (`wins`) pour les comptes affichés.

## Liens

- Rubrique : [[iRemoTech]]
- Voir aussi : [[Lien en bio]] · [[iRemoTech sur serveur]] · [[Statut Instagram des comptes]] · [[Création de comptes]]
- Fichiers : `desktop-app/api/iremotech.js`, `desktop-app/src/lib/irtStats.ts`, `desktop-app/src/components/IrtReelsBoard.tsx`, `desktop-app/src/lib/irtReels.ts`, `desktop-app/src/lib/irtWinners.ts`
