-- Remove the temporary authenticated-wide policy that bypassed village and role isolation.
-- Tables without a separately reviewed policy remain closed by RLS until a proper
-- village/role policy is added. No application rows are deleted.

do $block$
declare
  policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and policyname = 'akses_uji_coba_pengguna_login'
  loop
    execute format(
      'drop policy %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
  end loop;
end;
$block$;

-- New login profiles need to resolve this village row during their first-profile
-- bootstrap. Expose only this active village record to signed-in sessions.
drop policy if exists desa_select_authenticated_bootstrap on public.desa;
create policy desa_select_authenticated_bootstrap
on public.desa
for select
to authenticated
using (slug = 'bandar-jaya' and aktif = true);
