-- Create a service request and its initial status history atomically.

create or replace function public.buat_permohonan_layanan(
  p_kode_permohonan text,
  p_jenis_layanan_id uuid,
  p_pemohon_penduduk_id uuid,
  p_catatan_pemohon text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_request_id uuid;
  v_code text := nullif(left(trim(coalesce(p_kode_permohonan,'')),80),'');
  v_note text := nullif(left(trim(coalesce(p_catatan_pemohon,'')),1000),'');
  v_event_time timestamptz := clock_timestamp();
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  ) then
    raise exception 'Akun Anda tidak memiliki kewenangan mencatat permohonan layanan.';
  end if;

  if v_code is null or p_jenis_layanan_id is null then
    raise exception 'Kode permohonan dan jenis layanan wajib diisi.';
  end if;

  if not exists (
    select 1 from public.jenis_layanan jl
    where jl.id = p_jenis_layanan_id
      and jl.desa_id = v_desa_id
      and jl.aktif = true
      and jl.kelompok_layanan = 'kependudukan'
  ) then
    raise exception 'Jenis layanan tidak aktif atau bukan bagian dari pelayanan kependudukan desa ini.';
  end if;

  if p_pemohon_penduduk_id is not null and not exists (
    select 1 from public.penduduk resident
    where resident.id = p_pemohon_penduduk_id
      and resident.desa_id = v_desa_id
  ) then
    raise exception 'Data penduduk pemohon tidak ditemukan pada desa ini.';
  end if;

  insert into public.permohonan_layanan (
    desa_id, kode_permohonan, jenis_layanan_id, pemohon_penduduk_id,
    diajukan_oleh, tanggal_pengajuan, status_permohonan, prioritas, catatan_pemohon
  ) values (
    v_desa_id, v_code, p_jenis_layanan_id, p_pemohon_penduduk_id,
    (select auth.uid()), v_event_time, 'diajukan', 'normal', v_note
  ) returning id into v_request_id;

  insert into public.riwayat_status_permohonan (
    desa_id, permohonan_id, status_sebelumnya, status_baru,
    catatan, diubah_oleh, diubah_pada
  ) values (
    v_desa_id, v_request_id, null, 'diajukan',
    'Permohonan dicatat oleh petugas desa.', (select auth.uid()), v_event_time
  );

  return v_request_id;
end;
$function$;

revoke all on function public.buat_permohonan_layanan(text,uuid,uuid,text) from public, anon;
grant execute on function public.buat_permohonan_layanan(text,uuid,uuid,text) to authenticated;
