---
tags: [scaleflow, accueil]
source: CLAUDE.md
---

# 🏠 ScaleFlow

Toute la doc de ScaleFlow, rangée par rubrique. Ouvre la **vue graphique** (Ctrl/Cmd + G) pour voir comment tout est relié.

## Rubriques

- [[Architecture]] — 7 notes · Comment l’app est construite : PC + web, Supabase, Vercel, conventions, traductions, notes de mise à jour.
- [[Espaces & interface]] — 15 notes · Espaces (ScaleFlow, services), navigation, accueil, Veille, téléphone, performance, liens par page.
- [[iRemoTech]] — 36 notes · Automatisation des iPhones : posting, Story CTA, setup, lien en bio, serveur, routines, presets, Suivi des comptes, stats.
- [[Genjutsu]] — 3 notes · Rendus Higgsfield (Genjutsu, WAN, studio libre), modèles, presets de prompt.
- [[Banque]] — 4 notes · Banque de contenus : modèles, dossiers, spoof, Références.
- [[GeeLark]] — 19 notes · Téléphones cloud GeeLark : posting, stories, tâches automatiques, crédits, serveur Supabase.
- [[Équipe & rôles]] — 3 notes · Agence, rôles, VA création, invitations, aperçu « Voir l’appli comme… ».
- [[Autres services]] — 4 notes · DuoPlus, Reels Facebook, API publique ScaleFlow Link, sous-titres.

## Index

- [[Demandes du propriétaire]] — 34 demandes, par date
- [[Fichiers du code]] — 209 fichiers et les notes qui en parlent
- [[veille-comptes-par-marche]] — comptes de veille par marché

## En bref

**ScaleFlow** (dir `electron-app/`) — an Electron + React + Supabase app to mass‑post on Instagram / TikTok / Threads via **GeeLark** cloud phones (RPA automation over ADB). The **same codebase ships two ways**: a desktop Electron app and a web build (Vercel). A legacy Python FastAPI dashboard (`main.py`, `app.py`, `templates/`) is the old "IG Tracker" and is unrelated to ScaleFlow.

---
Généré à partir de `CLAUDE.md` par `node notes/build-vault.mjs` (91 notes). Ce dossier est refait à chaque fois : écris tes notes perso ailleurs dans `notes/`.
