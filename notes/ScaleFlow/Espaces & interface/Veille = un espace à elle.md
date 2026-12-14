---
tags: [espaces-interface, veille, viral, viralReels, viralTrends, viralMine, ViralWatch, onTab, VIRAL_TABS, viralTabOf, view, hashtag, compte, PAGE, AccountsBoard, refineReels, accountBoard, marketCompare, newSince, DURATIONS, sf-viral-seen, region, Drop]
source: CLAUDE.md
---

# Veille = un espace à elle

**Veille = un espace à elle** (`veille`, demande du propriétaire, 02/12/2026), en 4 rubriques (« trop d'onglets ») : `viral` À la une, `viralReels` Explorer, `viralTrends` Tendances, `viralMine` Comptes — toutes rendues par le MÊME `ViralWatch` (props `tab` / `onTab` obligatoires, table `VIRAL_TABS` / `viralTabOf` de `spaces.ts` ; il reste monté d'une rubrique à l'autre, donc ses filtres aussi). La Veille n'est PLUS dans le menu ni sur l'accueil de l'espace ScaleFlow (barre de gauche seulement). Explorer = Reels / Photos / Favoris (`view`) + recherche (mot, `#hashtag` exact, `@compte`), « Niveau » (×normale minimale), « Durée », « Copier les liens », pagination `PAGE` ; Comptes = classement `AccountsBoard` (chiffres sur 7 jours) + demandes de suivi + « Gérer la sélection » (super-admin) ; Tendances = marchés comparés, hashtags et durées cliquables (`explore(view, filtres)` ouvre Explorer filtré). Calculs purs + tests dans `src/lib/viralInsights.ts` (`refineReels`, `accountBoard`, `marketCompare`, `newSince`, `DURATIONS`). Point vert = publié depuis la dernière visite (`sf-viral-seen`, une visite = retour après 30 min). Marchés France / Allemagne / USA (`region` est un texte libre en base, aucun SQL ; le drapeau d'un compte dans « Gérer la sélection » change son marché). Filtres = UNE ligne de menus déroulants (`Drop`), jamais des rangées de pastilles. Miniature expirée → tuile floutée à la photo du compte, « Aperçu indisponible ».

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Fichiers : `desktop-app/src/lib/spaces.ts`, `desktop-app/src/lib/viralInsights.ts`
