-- Monthly, per-classification letter numbering for Desa Sukarami.
-- The sequence row is durable and independent of surat_terbit rows, so deleting
-- an issued-letter/archive row never returns a consumed number to the pool.

alter table public.templat_surat
  add column if not exists kode_klasifikasi text;

update public.templat_surat
set kode_klasifikasi = upper(left(split_part(kode_templat, '-', 1), 12))
where coalesce(nullif(trim(kode_klasifikasi), ''), '') = '';

alter table public.templat_surat
  alter column kode_klasifikasi set not null;

do $block$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.templat_surat'::regclass
      and conname = 'templat_surat_kode_klasifikasi_format_check'
  ) then
    alter table public.templat_surat
      add constraint templat_surat_kode_klasifikasi_format_check
      check (kode_klasifikasi ~ '^[A-Z0-9-]{1,12}$');
  end if;
end;
$block$;

-- The village's short code appears in the official number (BJ).
update public.desa
set kode_desa = 'BJ'
where lower(trim(nama)) = 'desa Sukarami'
  and coalesce(nullif(trim(kode_desa), ''), '') = '';

-- Expand the counter key with the month. Existing counter rows are preserved.
alter table public.nomor_urut_surat
  add column if not exists bulan smallint not null default 1
  check (bulan between 1 and 12);

alter table public.nomor_urut_surat drop constraint if exists nomor_urut_surat_desa_id_kode_klasifikasi_tahun_key;
drop index if exists public.nomor_urut_surat_desa_id_kode_klasifikasi_tahun_key;

create unique index if not exists nomor_urut_surat_desa_kode_tahun_bulan_key
  on public.nomor_urut_surat (desa_id, kode_klasifikasi, tahun, bulan);

create or replace function private.nomor_surat_terakhir_legacy(
  p_desa_id uuid,
  p_kode_klasifikasi text,
  p_tanggal date
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(max(((regexp_match(s.nomor_surat, '^\\s*([0-9]+)'))[1])::bigint), 0)
  from public.surat_terbit s
  join public.templat_surat t
    on t.id = s.templat_surat_id
   and t.desa_id = s.desa_id
  where s.desa_id = p_desa_id
    and t.kode_klasifikasi = p_kode_klasifikasi
    and s.tanggal_surat >= date_trunc('month', p_tanggal)::date
    and s.tanggal_surat < (date_trunc('month', p_tanggal) + interval '1 month')::date
    and s.nomor_surat ~ '^\\s*[0-9]+';
$function$;

revoke all on function private.nomor_surat_terakhir_legacy(uuid, text, date) from public, anon, authenticated;

create or replace function public.pratinjau_nomor_surat(
  p_templat_id uuid,
  p_tanggal_surat date
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_kode text;
  v_kode_desa text;
  v_nomor_terakhir bigint;
  v_bulan integer;
  v_tahun smallint;
  v_angka text;
  v_bulan_romawi text;
begin
  select u.id, u.desa_id
    into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
     or not private.has_active_village_role(
       v_desa_id,
       array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
     ) then
    raise exception 'Akun tidak memiliki kewenangan melihat nomor surat.';
  end if;

  if p_tanggal_surat is null then
    raise exception 'Tanggal surat wajib dipilih.';
  end if;

  select t.kode_klasifikasi, coalesce(nullif(upper(trim(d.kode_desa)), ''), 'BJ')
    into v_kode, v_kode_desa
  from public.templat_surat t
  join public.desa d on d.id = t.desa_id
  where t.id = p_templat_id
    and t.desa_id = v_desa_id
    and t.aktif = true
    and t.diarsipkan_pada is null;

  if not found then
    raise exception 'Template tidak aktif, sudah diarsipkan, atau bukan milik desa Anda.';
  end if;

  v_bulan := extract(month from p_tanggal_surat)::integer;
  v_tahun := extract(year from p_tanggal_surat)::smallint;

  select n.nomor_terakhir
    into v_nomor_terakhir
  from public.nomor_urut_surat n
  where n.desa_id = v_desa_id
    and n.kode_klasifikasi = v_kode
    and n.tahun = v_tahun
    and n.bulan = v_bulan;

  v_nomor_terakhir := greatest(
    coalesce(v_nomor_terakhir, 0),
    private.nomor_surat_terakhir_legacy(v_desa_id, v_kode, p_tanggal_surat)
  );

  v_angka := case
    when length((v_nomor_terakhir + 1)::text) < 3
      then lpad((v_nomor_terakhir + 1)::text, 3, '0')
    else (v_nomor_terakhir + 1)::text
  end;
  v_bulan_romawi := (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'])[v_bulan];

  return v_angka || '/' || v_kode || '/' || v_kode_desa || '/' || v_bulan_romawi || '/' || v_tahun::text;
end;
$function$;

create or replace function public.alokasikan_nomor_surat(
  p_templat_id uuid,
  p_tanggal_surat date
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_jenis_layanan_id uuid;
  v_kode text;
  v_kode_desa text;
  v_nomor_terakhir bigint;
  v_bulan integer;
  v_tahun smallint;
  v_angka text;
  v_bulan_romawi text;
begin
  select u.id, u.desa_id
    into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
     or not private.has_active_village_role(
       v_desa_id,
       array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
     ) then
    raise exception 'Akun tidak memiliki kewenangan mengalokasikan nomor surat.';
  end if;

  if p_tanggal_surat is null then
    raise exception 'Tanggal surat wajib dipilih.';
  end if;

  select t.jenis_layanan_id, t.kode_klasifikasi,
         coalesce(nullif(upper(trim(d.kode_desa)), ''), 'BJ')
    into v_jenis_layanan_id, v_kode, v_kode_desa
  from public.templat_surat t
  join public.desa d on d.id = t.desa_id
  where t.id = p_templat_id
    and t.desa_id = v_desa_id
    and t.aktif = true
    and t.diarsipkan_pada is null
  for update of t;

  if not found then
    raise exception 'Template tidak aktif, sudah diarsipkan, atau bukan milik desa Anda.';
  end if;

  v_bulan := extract(month from p_tanggal_surat)::integer;
  v_tahun := extract(year from p_tanggal_surat)::smallint;
  v_nomor_terakhir := private.nomor_surat_terakhir_legacy(v_desa_id, v_kode, p_tanggal_surat);

  insert into public.nomor_urut_surat (
    desa_id, jenis_layanan_id, kode_klasifikasi, tahun, bulan,
    awalan_nomor, akhiran_nomor, nomor_terakhir, pola_nomor, diperbarui_pada
  ) values (
    v_desa_id, v_jenis_layanan_id, v_kode, v_tahun, v_bulan,
    null, null, v_nomor_terakhir + 1,
    '{nomor}/{kode_klasifikasi}/{kode_desa}/{bulan_romawi}/{tahun}',
    statement_timestamp()
  )
  on conflict (desa_id, kode_klasifikasi, tahun, bulan)
  do update set
    nomor_terakhir = public.nomor_urut_surat.nomor_terakhir + 1,
    jenis_layanan_id = excluded.jenis_layanan_id,
    diperbarui_pada = statement_timestamp()
  returning nomor_terakhir into v_nomor_terakhir;

  v_angka := case
    when length(v_nomor_terakhir::text) < 3
      then lpad(v_nomor_terakhir::text, 3, '0')
    else v_nomor_terakhir::text
  end;
  v_bulan_romawi := (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'])[v_bulan];

  return v_angka || '/' || v_kode || '/' || v_kode_desa || '/' || v_bulan_romawi || '/' || v_tahun::text;
end;
$function$;

revoke all on function public.pratinjau_nomor_surat(uuid, date) from public, anon;
revoke all on function public.alokasikan_nomor_surat(uuid, date) from public, anon;
grant execute on function public.pratinjau_nomor_surat(uuid, date) to authenticated;
grant execute on function public.alokasikan_nomor_surat(uuid, date) to authenticated;