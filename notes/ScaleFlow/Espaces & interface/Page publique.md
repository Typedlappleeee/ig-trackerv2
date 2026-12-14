---
tags: [espaces-interface, lp-root, html/body/_root, data-par, data-pin, lp-grad]
source: CLAUDE.md
---

# Page publique

**Page publique** (`src/pages/SiteLanding.tsx`, affichée avant connexion, refaite le 02/12/2026 dans l'esprit de gncy.ai) : elle est SON PROPRE conteneur de défilement (`.lp-root`, car `index.html` fige `html/body/#root`) ; chaque élément `data-par` / scène épinglée `data-pin` reçoit sa progression 0 → 1 dans `--p` (un seul écouteur de défilement, aucun re-rendu React) et le CSS anime (aperçu de l'app qui se redresse, « une vidéo, cent comptes »). RÈGLE du propriétaire (02/12/2026, « mets pas les vraies infos ») : tout ce qui est PUBLIC (cette page, les notes de mise à jour publiées dans `version.json`) ne montre JAMAIS une vraie information de l'agence — ni nom de modèle, de compte ou d'iPhone, ni nom de l'agence, ni vrai chiffre ; les maquettes n'affichent que des exemples inventés (identifiants fictifs, « Modèle 1 », chiffres ronds). Seuls les tarifs / coûts sont ceux de l'app. iRemoTech y est marqué « Ouvert sur demande », Cloud « Bêta », Genjutsu « VIP » (services encore réservés à l'accès Blowsome) ; Blowsome (agence du propriétaire) n'y figure pas. Un titre en dégradé (`background-clip: text`) doit avoir une boîte qui couvre ses accents (`.lp-grad` : padding + marge négative), sinon « É » perd son accent.

## Liens

- Rubrique : [[Espaces & interface]]
- Dans : [[Espaces (desktop-app, refonte du 02-12-2026)]]
- Fichiers : `desktop-app/src/pages/SiteLanding.tsx`, `desktop-app/index.html`, `version.json`
