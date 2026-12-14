---
tags: [scaleflow, iremotech]
source: CLAUDE.md
---

# Listes gardées pour le propriétaire

**Listes gardées pour le propriétaire** : `notes/` à la racine du dépôt (jamais déployé : Vercel ne publie que `desktop-app/dist`) — `notes/veille-comptes-par-marche.md` = comptes de veille par marché (USA / Allemagne / France) retrouvés le 04/12/2026 à partir de ses liens de Reels ; à ressortir quand il la redemande, et à compléter avec la même méthode s'il envoie de nouveaux liens. COFFRE OBSIDIAN (demande du propriétaire, 14/12/2026 : « installe Obsidian et connecte tout ScaleFlow dessus ») : `notes/` s'ouvre comme coffre Obsidian ; `notes/ScaleFlow/` (accueil `🏠 Accueil`, une note par partie de ce fichier rangée par rubrique, liens « Voir aussi », index « Fichiers du code » et « Demandes du propriétaire ») est FABRIQUÉ à partir de CLAUDE.md par `node notes/build-vault.mjs` (dossier effacé puis refait) — après toute modification de CLAUDE.md, relancer ce script et commiter le résultat avec. `notes/.obsidian/` est ignoré par git SAUF `graph.json` (écrit par le même script, demande du propriétaire du 14/12/2026 : « rends ça plus beau ») : une couleur par rubrique, index « Fichiers du code » / « Demandes du propriétaire » masqués du graphe, étiquettes visibles au zoom. Titres des notes courts (46 caractères), sans majuscules criées (sigles gardés) ni préfixe de rubrique ; un nom de note peut donc changer d'une version à l'autre : pour mettre à jour, remplacer le dossier `notes/ScaleFlow` en entier. Même script (2e demande du 14/12/2026 : « je veux des trucs aussi stylés que ça », captures de graphes sombres très colorés) : une note par fichier de code cité (`ScaleFlow/Code/<dossier>/`) et par demande datée (`ScaleFlow/Demandes/`), satellites du graphe ; thème sombre du coffre (`notes/.obsidian/appearance.json`, versionné) ; page web `notes/Cerveau ScaleFlow.html` (double-clic, internet pour la 1re ouverture : `force-graph@1.49.6` sur jsDelivr) fabriquée depuis le modèle `notes/brain-template.html` (données injectées à la place de `/*DATA*/null`) — points lumineux colorés par rubrique (fichiers de code à la couleur de la rubrique de leurs notes), survol = liens et particules, clic = panneau (texte, notes reliées, « Ouvrir dans Obsidian » par `obsidian://open?vault=notes`), recherche, rubriques à masquer, légende repliée sur téléphone.

## Liens

- Rubrique : [[iRemoTech]]
- Fichiers : `notes/build-vault.mjs`, `notes/.obsidian/graph.json`, `notes/.obsidian/appearance.json`, `ScaleFlow.html`, `notes/brain-template.html`
