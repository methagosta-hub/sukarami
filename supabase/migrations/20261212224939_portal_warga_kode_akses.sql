-- Stable, high entropy access codes for already-linked resident accounts.
-- The access code is never stored here in clear text; only SHA-256 digests are kept.

create table if not exists private.portal_warga_kode_akses (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  penduduk_id uuid not null unique references public.penduduk(id) on delete cascade,
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_hash text not null unique check (kode_hash ~ '^[0-9a-f]{64}$'),
  generation bigint not null default 1 check (generation > 0),
  diterbitkan_pada timestamptz not null default clock_timestamp(),
  diperbarui_pada timestamptz not null default clock_timestamp()
);

create table if not exists private.portal_warga_login_limit (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default clock_timestamp(),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  blocked_until timestamptz
);

revoke all on private.portal_warga_kode_akses from public, anon, authenticated;
revoke all on private.portal_warga_login_limit from public, anon, authenticated;

create or replace function public.portal_warga_kode_lookup(p_kode_hash text)
returns table(auth_user_id uuid, generation bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.auth_user_id, c.generation
  from private.portal_warga_kode_akses c
  join public.pengaitan_akun_penduduk a
    on a.auth_user_id = c.auth_user_id
   and a.penduduk_id = c.penduduk_id
   and a.desa_id = c.desa_id
   and a.status_verifikasi = 'disetujui'
  join public.penduduk w
    on w.id = c.penduduk_id
   and w.desa_id = c.desa_id
   and w.status_penduduk = 'aktif'
  where p_kode_hash ~ '^[0-9a-f]{64}$'
    and c.kode_hash = p_kode_hash
  limit 1;
$$;

create or replace function public.portal_warga_kode_store(
  p_auth_user_id uuid,
  p_penduduk_id uuid,
  p_desa_id uuid,
  p_kode_hash text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_generation bigint;
begin
  if p_auth_user_id is null or p_penduduk_id is null or p_desa_id is null
     or p_kode_hash is null or p_kode_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Data penerbitan kode akses tidak valid.';
  end if;

  if not exists (
    select 1
    from public.pengaitan_akun_penduduk a
    join public.penduduk w on w.id = a.penduduk_id and w.desa_id = a.desa_id
    where a.auth_user_id = p_auth_user_id
      and a.penduduk_id = p_penduduk_id
      and a.desa_id = p_desa_id
      and a.status_verifikasi = 'disetujui'
      and w.status_penduduk = 'aktif'
  ) or exists (
    select 1 from public.pengguna p where p.auth_user_id = p_auth_user_id
  ) then
    raise exception 'Akun warga aktif yang sesuai tidak ditemukan.';
  end if;

  insert into private.portal_warga_kode_akses as current_code (
    auth_user_id, penduduk_id, desa_id, kode_hash, generation,
    diterbitkan_pada, diperbarui_pada
  ) values (
    p_auth_user_id, p_penduduk_id, p_desa_id, p_kode_hash, 1,
    clock_timestamp(), clock_timestamp()
  )
  on conflict (auth_user_id) do update set
    penduduk_id = excluded.penduduk_id,
    desa_id = excluded.desa_id,
    kode_hash = excluded.kode_hash,
    generation = current_code.generation + 1,
    diterbitkan_pada = clock_timestamp(),
    diperbarui_pada = clock_timestamp()
  returning generation into v_generation;

  return v_generation;
end;
$$;

create or replace function public.portal_warga_kode_revoke(p_auth_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.portal_warga_kode_akses
  where auth_user_id = p_auth_user_id;
$$;

create or replace function public.portal_warga_kode_session_valid(
  p_auth_user_id uuid,
  p_generation bigint,
  p_session_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.portal_warga_kode_akses c
    join public.pengaitan_akun_penduduk a
      on a.auth_user_id = c.auth_user_id
     and a.penduduk_id = c.penduduk_id
     and a.desa_id = c.desa_id
     and a.status_verifikasi = 'disetujui'
    join public.penduduk w
      on w.id = c.penduduk_id
     and w.desa_id = c.desa_id
     and w.status_penduduk = 'aktif'
    where c.auth_user_id = p_auth_user_id
      and c.generation = p_generation
      and exists (
        select 1 from auth.sessions s
        where s.id = p_session_id and s.user_id = p_auth_user_id
      )
  );
$$;

create or replace function public.portal_warga_sessions_revoke(p_auth_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_auth_user_id;
$$;

create or replace function public.portal_warga_login_gate(p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit private.portal_warga_login_limit%rowtype;
begin
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  insert into private.portal_warga_login_limit(key_hash)
  values (p_key_hash)
  on conflict (key_hash) do nothing;

  select * into v_limit
  from private.portal_warga_login_limit
  where key_hash = p_key_hash
  for update;

  if v_limit.blocked_until is not null and v_limit.blocked_until > clock_timestamp() then
    return false;
  end if;

  if v_limit.window_started_at < clock_timestamp() - interval '15 minutes' then
    update private.portal_warga_login_limit
    set window_started_at = clock_timestamp(), failed_attempts = 1, blocked_until = null
    where key_hash = p_key_hash;
    return true;
  end if;

  update private.portal_warga_login_limit
  set failed_attempts = failed_attempts + 1,
      blocked_until = case when failed_attempts + 1 >= 8
        then clock_timestamp() + interval '15 minutes' else blocked_until end
  where key_hash = p_key_hash
  returning * into v_limit;

  return v_limit.failed_attempts < 8;
end;
$$;

create or replace function public.portal_warga_login_succeeded(p_key_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.portal_warga_login_limit
  where key_hash = p_key_hash and p_key_hash ~ '^[0-9a-f]{64}$';
$$;

create or replace function private.portal_warga_remove_revoked_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.portal_warga_kode_akses
    where auth_user_id = old.auth_user_id;
    delete from auth.sessions where user_id = old.auth_user_id;
    return old;
  end if;
  if new.status_verifikasi <> 'disetujui' then
    delete from private.portal_warga_kode_akses
    where auth_user_id = old.auth_user_id;
    delete from auth.sessions where user_id = old.auth_user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_portal_warga_remove_revoked_code on public.pengaitan_akun_penduduk;
create trigger trg_portal_warga_remove_revoked_code
after update of status_verifikasi or delete on public.pengaitan_akun_penduduk
for each row execute function private.portal_warga_remove_revoked_code();

revoke all on function public.portal_warga_kode_lookup(text) from public, anon, authenticated;
revoke all on function public.portal_warga_kode_store(uuid,uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.portal_warga_kode_revoke(uuid) from public, anon, authenticated;
revoke all on function public.portal_warga_kode_session_valid(uuid,bigint,uuid) from public, anon, authenticated;
revoke all on function public.portal_warga_sessions_revoke(uuid) from public, anon, authenticated;
revoke all on function public.portal_warga_login_gate(text) from public, anon, authenticated;
revoke all on function public.portal_warga_login_succeeded(text) from public, anon, authenticated;

grant execute on function public.portal_warga_kode_lookup(text) to service_role;
grant execute on function public.portal_warga_kode_store(uuid,uuid,uuid,text) to service_role;
grant execute on function public.portal_warga_kode_revoke(uuid) to service_role;
grant execute on function public.portal_warga_kode_session_valid(uuid,bigint,uuid) to service_role;
grant execute on function public.portal_warga_sessions_revoke(uuid) to service_role;
grant execute on function public.portal_warga_login_gate(text) to service_role;
grant execute on function public.portal_warga_login_succeeded(text) to service_role;
