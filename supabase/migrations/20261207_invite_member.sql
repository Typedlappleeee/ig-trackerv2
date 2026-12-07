-- ════════════════════════════════════════════════════════════════════════════
--  Inviter un membre par l'email de son compte (07/12/2026).
--  Avant : l'app cherchait le compte dans `profiles`, mais la sécurité de cette table ne montre que les comptes
--  qui partagent DÉJÀ une agence avec toi → une personne qui vient de créer son compte restait introuvable
--  (« Aucun compte ScaleFlow avec cet email »).
--  Ici : la recherche + l'ajout se font côté base, réservés au propriétaire / aux admins de l'agence.
--  Renvoie 'added' (ajouté), 'exists' (déjà membre) ou 'no_account' (aucun compte avec cet email).
--  À coller dans Supabase → SQL Editor → Run. Ré-exécutable.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.sf_invite_member(p_org uuid, p_email text, p_creator boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid;
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_org_admin(p_org) then raise exception 'not_admin'; end if;
  if v_email = '' then return 'no_account'; end if;

  select u.id into v_uid from auth.users u where lower(u.email) = v_email order by u.created_at limit 1;
  if v_uid is null then return 'no_account'; end if;

  if exists (select 1 from public.organization_members m where m.org_id = p_org and m.user_id = v_uid) then
    return 'exists';
  end if;

  insert into public.organization_members (org_id, user_id, role, perm_overrides, invited_by)
  values (p_org, v_uid, 'member',
          case when p_creator then '{"creator": true}'::jsonb else '{}'::jsonb end,
          auth.uid())
  on conflict (org_id, user_id) do nothing;

  -- Profil manquant (compte créé avant le déclencheur) : créé pour que l'équipe affiche son email.
  insert into public.profiles (id, email) values (v_uid, v_email) on conflict (id) do nothing;

  return 'added';
end $$;

revoke all on function public.sf_invite_member(uuid, text, boolean) from public, anon;
grant execute on function public.sf_invite_member(uuid, text, boolean) to authenticated;

notify pgrst, 'reload schema';
