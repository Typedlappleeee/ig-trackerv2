-- ════════════════════════════════════════════════════════════════════════════
--  VA création (06/12/2026) : membres de l'agence qui n'ont accès qu'à la Banque et à Genjutsu.
--  Dans l'app : membre marqué perm_overrides.creator = true (Réglages › Équipe › rôle « VA création »).
--  Ici, la même règle côté base : même en passant par l'API, un VA création ne lit plus
--  - les clés de l'agence (org_config : jeton GeeLark, clé iRemoTech, clé Groq, proxy),
--  - les téléphones, proxies, programmés, tâches, historique, automatisations iRemoTech, liens…
--  et ne peut plus modifier les réglages partagés d'iRemoTech (iremotech_device_meta, lecture gardée :
--  le template des dossiers de la Banque y est rangé).
--  Rien ne change pour les autres membres (la liste des agences « VA création » de l'appelant est vide).
--  À coller dans Supabase → SQL Editor → Run. Ré-exécutable.
-- ════════════════════════════════════════════════════════════════════════════

-- Agences où l'appelant est VA création (texte : sert aussi aux tables rangées par scope_id).
create or replace function public.sf_my_creator_orgs() returns text[]
language sql security definer stable set search_path = public as $$
  select coalesce(array_agg(org_id::text), '{}'::text[])
  from public.organization_members
  where user_id = auth.uid() and role = 'member' and perm_overrides -> 'creator' = 'true'::jsonb
$$;
revoke all on function public.sf_my_creator_orgs() from public, anon;
grant execute on function public.sf_my_creator_orgs() to authenticated;

-- Politiques RESTRICTIVES (elles s'ajoutent aux autres en « ET ») : la ligne d'une agence où l'on est VA création
-- est invisible et non modifiable. `(select …)` = calculé une seule fois par requête.
do $$
declare
  t text; col text;
  blocked text[] := array['org_config', 'meta_connections', 'cloud_proxies', 'proxy_groups', 'phones', 'phone_power_watch',
    'scheduled_posts', 'recurring_tasks', 'post_runs', 'automation_flows', 'iremotech_sequences',
    'irt_server_runs', 'irt_server_logs', 'irt_workers', 'tracked_links', 'link_pages', 'link_groups', 'link_clicks', 'media_insights'];
  rule text := 'not (coalesce(%I::text, '''') = any ((select public.sf_my_creator_orgs())))';
begin
  foreach t in array blocked || array['iremotech_device_meta'] loop
    if to_regclass('public.' || t) is null then raise notice 'table % absente : ignorée', t; continue; end if;
    select c.column_name into col from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = t and c.column_name in ('org_id', 'scope_id')
     order by (c.column_name = 'org_id') desc limit 1;
    if col is null then raise notice 'table % sans org_id ni scope_id : ignorée', t; continue; end if;
    execute format('drop policy if exists %I on public.%I', 'va_creation_block', t);
    execute format('drop policy if exists %I on public.%I', 'va_creation_noins', t);
    execute format('drop policy if exists %I on public.%I', 'va_creation_noupd', t);
    execute format('drop policy if exists %I on public.%I', 'va_creation_nodel', t);
    if t = any (blocked) then
      execute format('create policy %I on public.%I as restrictive for all to authenticated using (' || rule || ') with check (' || rule || ')', 'va_creation_block', t, col, col);
    else
      -- iremotech_device_meta : lecture gardée, écriture fermée
      execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (' || rule || ')', 'va_creation_noins', t, col);
      execute format('create policy %I on public.%I as restrictive for update to authenticated using (' || rule || ') with check (' || rule || ')', 'va_creation_noupd', t, col, col);
      execute format('create policy %I on public.%I as restrictive for delete to authenticated using (' || rule || ')', 'va_creation_nodel', t, col);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Vérification : doit renvoyer {} pour toi (tu n'es VA création nulle part).
select public.sf_my_creator_orgs();
