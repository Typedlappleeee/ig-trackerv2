---
tags: [equipe-roles, profiles_select, profiles, invite, is_org_admin, auth_users, member, perm_overrides_creator, added, exists, no_account]
source: CLAUDE.md
---

# Inviter un membre

**Inviter un membre** (Réglages › Équipe, 07/12/2026 : « elle a créé un compte et ça met quand même "Aucun compte" ») : la politique `profiles_select` ne montre que les comptes qui partagent DÉJÀ une agence → chercher l'email dans `profiles` ne trouvait jamais un nouveau compte. `invite()` appelle la RPC `sf_invite_member(p_org, p_email, p_creator)` (SECURITY DEFINER, owner / admin seulement via `is_org_admin`, email cherché dans `auth.users` en minuscules, ajout `member` + `perm_overrides.creator` pour un VA création, profil créé s'il manque ; renvoie `added` / `exists` / `no_account`), SQL `supabase/migrations/20261207_invite_member.sql` (à coller une fois) ; sans la RPC, ancien chemin + message « colle d'abord le SQL ». Pas d'invitation en attente pour un email sans compte (non demandé).

## Liens

- Rubrique : [[Équipe & rôles]]
- Fichiers : `supabase/migrations/20261207_invite_member.sql`
