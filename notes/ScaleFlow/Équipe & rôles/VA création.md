---
tags: [equipe-roles, organization_members, om_update, isCreator, teamRoleOf, roleUpdate, creatorPage, creatorMode, creator, sf-creator_user, scaleflow, CREATOR_PAGES, bank, refs, blowGenjutsu, settings, creatorNav, limited, my_license, roleIn, sf_my_creator_orgs, va_creation, org_config, iremotech_device_meta]
source: CLAUDE.md
---

# VA création

**VA création** (demande du propriétaire, 06/12/2026 : « des VA création, qui ont accès seulement à la Banque et à Genjutsu ») : PAS de nouveau rôle en base — un MEMBRE marqué `perm_overrides.creator = true` sur `organization_members` (seuls owner / admin modifient la ligne, policy `om_update`). Règles pures + tests `src/lib/teamRoles.ts` (`isCreator`, `teamRoleOf`, `roleUpdate` garde les autres réglages du membre, `creatorPage`, `creatorMode` : dans une agence selon sa ligne, dans l'espace perso seulement s'il est VA création PARTOUT — sinon l'espace perso ouvrirait l'appli entière ; il est alors basculé sur sa 1re agence et « Espace perso » disparaît du menu). Réglages › Équipe : rôle « VA création » dans le menu des membres et à l'invitation. `App.tsx` : `creator` (gardé `sf-creator:<user>` pour ouvrir la Banque le temps de lire l'équipe), espaces = `['scaleflow']`, toute page hors `CREATOR_PAGES` (`bank`, `refs`, `blowGenjutsu`, `settings`) → Banque, pas de watchguard ; `Shell.tsx` `creator` : menu `creatorNav` (Banque, Références, Genjutsu), ni barre des espaces, ni crédits, ni Abonnements, ni Activité / cloche, palette réduite ; Réglages = Profil seulement ; Banque : pas de « Template des dossiers » ; Genjutsu `limited` : ni ajout / reconnexion / retrait de compte Higgsfield, ni suppression de modèle (création de modèle permise). Genjutsu marche par l'héritage Blowsome de `my_license()` (membre d'une agence dont l'owner a l'accès). Serveur : `roleIn` (`api/_bank.js`) renvoie `'creator'`, refusé par `duoplus.js`, `fb.js`, `link.js` (les outils spoof de `v1-tools.js` restent permis). SQL `supabase/migrations/20261206_va_creation.sql` (à coller une fois) : `sf_my_creator_orgs()` + politiques RESTRICTIVES `va_creation_*` (clés `org_config`, téléphones, proxies, programmés, tâches, historique, sessions serveur, liens… invisibles et non modifiables ; `iremotech_device_meta` en lecture seule, le template de la Banque y est) — sans ce SQL, seule l'interface est fermée.

## Liens

- Rubrique : [[Équipe & rôles]]
- Voir aussi : [[Qui vit où]] · [[Navigation]] · [[Téléphone]] · [[Vue « 🏆 Reels » - cacher un Reel]]
- Fichiers : `desktop-app/src/lib/teamRoles.ts`, `desktop-app/src/App.tsx`, `desktop-app/src/Shell.tsx`, `desktop-app/api/_bank.js`, `desktop-app/api/duoplus.js`, `desktop-app/api/fb.js`, `desktop-app/api/link.js`, `desktop-app/api/v1-tools.js`, `supabase/migrations/20261206_va_creation.sql`
