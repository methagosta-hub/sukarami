-- Allow village platform administrators to activate pending village user profiles.
-- Privileged operation stays in the private schema; the public RPC wrapper is invoker-only.

create or replace function private.aktifkan_pengguna_desa_internal(
  p_pengguna_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_target_id uuid;
begin
  select u.id,u.desa_id into v_actor_id,v_desa_id
  from public.pengguna u
  where u.auth_user_id=(select auth.uid())
    and u.status_akun='aktif'
    and private.has_active_village_role(
      u.desa_id,
      array['administrator_platform']::text[]
    )
  limit 1;

  if v_actor_id is null then
    raise exception 'Hanya Administrator Platform aktif yang dapat mengaktifkan akun perangkat desa.';
  end if;

  update public.pengguna target
  set status_akun='aktif',
      diperbarui_pada=statement_timestamp()
  where target.id=p_pengguna_id
    and target.desa_id=v_desa_id
    and target.status_akun='menunggu_verifikasi'
  returning target.id into v_target_id;

  if v_target_id is null then
    raise exception 'Pengguna tidak ditemukan pada desa ini, atau status akun bukan menunggu verifikasi.';
  end if;

  return v_target_id;
end;
$function$;

revoke all on function private.aktifkan_pengguna_desa_internal(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.aktifkan_pengguna_desa_internal(uuid) to authenticated;

create or replace function public.aktifkan_pengguna_desa(p_pengguna_id uuid)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.aktifkan_pengguna_desa_internal(p_pengguna_id);
$function$;

revoke all on function public.aktifkan_pengguna_desa(uuid) from public,anon;
grant execute on function public.aktifkan_pengguna_desa(uuid) to authenticated;
