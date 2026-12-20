-- Pengaitan akun warga dengan data induk penduduk.
-- Permintaan hanya dibuat setelah kombinasi NIK+KK cocok, tetapi tidak pernah disetujui otomatis.
-- Persetujuan akhir memerlukan pemeriksaan identitas langsung oleh petugas berwenang.

create or replace function public.portal_ajukan_pengaitan_penduduk(
  p_nik text,
  p_nomor_kk text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_desa_id uuid;
  v_penduduk_id uuid;
  v_existing public.pengaitan_akun_penduduk%rowtype;
  v_other_link_id uuid;
  v_nik text := regexp_replace(coalesce(p_nik, ''), '[^0-9]', '', 'g');
  v_kk text := regexp_replace(coalesce(p_nomor_kk, ''), '[^0-9]', '', 'g');
begin
  if v_user_id is null then
    raise exception 'Silakan masuk sebelum mengajukan pengaitan identitas.';
  end if;

  if length(v_nik) <> 16 or length(v_kk) <> 16 then
    raise exception 'NIK dan nomor Kartu Keluarga harus masing-masing terdiri dari 16 digit.';
  end if;

  select d.id into v_desa_id
  from public.desa d
  where d.slug = 'bandar-jaya'
    and d.aktif = true
  limit 1;

  if v_desa_id is null then
    raise exception 'Data desa belum tersedia.';
  end if;

  select w.id into v_penduduk_id
  from public.penduduk w
  where w.desa_id = v_desa_id
    and w.nik = v_nik
    and w.nomor_kartu_keluarga = v_kk
    and w.status_penduduk = 'aktif'
  limit 1;

  -- Jangan mengungkap apakah NIK/KK tertentu ada atau telah dipakai akun lain.
  if v_penduduk_id is null then
    return jsonb_build_object('status', 'perlu_pemeriksaan_manual');
  end if;

  select * into v_existing
  from public.pengaitan_akun_penduduk a
  where a.auth_user_id = v_user_id
  limit 1
  for update;

  if found then
    if v_existing.penduduk_id <> v_penduduk_id then
      return jsonb_build_object('status', 'perlu_pemeriksaan_manual');
    end if;
    if v_existing.status_verifikasi = 'disetujui' then
      return jsonb_build_object('status', 'disetujui');
    end if;
    if v_existing.status_verifikasi = 'menunggu' then
      return jsonb_build_object('status', 'menunggu');
    end if;

    update public.pengaitan_akun_penduduk
    set status_verifikasi = 'menunggu',
        diverifikasi_oleh = null,
        diverifikasi_pada = null,
        hubungan_pemohon = 'pemilik_akun'
    where id = v_existing.id;

    return jsonb_build_object('status', 'menunggu');
  end if;

  select a.id into v_other_link_id
  from public.pengaitan_akun_penduduk a
  where a.penduduk_id = v_penduduk_id
  limit 1;

  if v_other_link_id is not null then
    return jsonb_build_object('status', 'perlu_pemeriksaan_manual');
  end if;

  insert into public.pengaitan_akun_penduduk (
    desa_id, penduduk_id, auth_user_id, hubungan_pemohon, status_verifikasi
  ) values (
    v_desa_id, v_penduduk_id, v_user_id, 'pemilik_akun', 'menunggu'
  );

  return jsonb_build_object('status', 'menunggu');
exception
  when unique_violation then
    -- Respons sama untuk menjaga agar kepemilikan identitas tidak dapat dipakai sebagai oracle.
    return jsonb_build_object('status', 'perlu_pemeriksaan_manual');
end;
$$;

create or replace function public.portal_daftar_pengaitan_menunggu()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_pengguna_id uuid;
  v_desa_id uuid;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Sesi petugas tidak ditemukan.';
  end if;

  select p.id, p.desa_id into v_pengguna_id, v_desa_id
  from public.pengguna p
  where p.auth_user_id = v_user_id
    and p.status_akun = 'aktif'
  limit 1;

  if v_pengguna_id is null or not private.has_active_village_role(
    v_desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa',
      'petugas_pelayanan'
    ]::text[]
  ) then
    raise exception 'Akun tidak memiliki kewenangan memeriksa pengaitan identitas warga.';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', a.id,
      'nama_lengkap', w.nama_lengkap,
      'nik_akhiran', right(coalesce(w.nik, ''), 4),
      'kk_akhiran', right(coalesce(w.nomor_kartu_keluarga, ''), 4),
      'email', u.email,
      'dibuat_pada', a.dibuat_pada
    )
    order by a.dibuat_pada
  ), '[]'::jsonb)
  into v_result
  from public.pengaitan_akun_penduduk a
  join public.penduduk w on w.id = a.penduduk_id and w.desa_id = a.desa_id
  left join auth.users u on u.id = a.auth_user_id
  where a.desa_id = v_desa_id
    and a.status_verifikasi = 'menunggu';

  return v_result;
end;
$$;

create or replace function public.portal_verifikasi_pengaitan_penduduk(
  p_pengaitan_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_pengguna_id uuid;
  v_desa_id uuid;
  v_request public.pengaitan_akun_penduduk%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sesi petugas tidak ditemukan.';
  end if;

  if p_status is null or p_status not in ('disetujui','ditolak') then
    raise exception 'Tindakan pengaitan hanya boleh disetujui atau ditolak.';
  end if;

  select p.id, p.desa_id into v_pengguna_id, v_desa_id
  from public.pengguna p
  where p.auth_user_id = v_user_id
    and p.status_akun = 'aktif'
  limit 1;

  if v_pengguna_id is null or not private.has_active_village_role(
    v_desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa',
      'petugas_pelayanan'
    ]::text[]
  ) then
    raise exception 'Akun tidak memiliki kewenangan memverifikasi pengaitan identitas.';
  end if;

  select * into v_request
  from public.pengaitan_akun_penduduk a
  where a.id = p_pengaitan_id
    and a.desa_id = v_desa_id
    and a.status_verifikasi = 'menunggu'
  for update;

  if not found then
    raise exception 'Permintaan pengaitan tidak ditemukan atau sudah diproses.';
  end if;

  -- Petugas tidak boleh memverifikasi permintaan pengaitan milik akunnya sendiri.
  if v_request.auth_user_id = v_user_id then
    raise exception 'Petugas tidak dapat memverifikasi pengaitan akun miliknya sendiri.';
  end if;

  if p_status = 'disetujui' and exists (
    select 1
    from public.pengaitan_akun_penduduk a
    where a.penduduk_id = v_request.penduduk_id
      and a.id <> v_request.id
      and a.status_verifikasi = 'disetujui'
  ) then
    raise exception 'Data penduduk sudah tertaut pada akun lain. Periksa riwayat pengaitan sebelum melanjutkan.';
  end if;

  update public.pengaitan_akun_penduduk
  set status_verifikasi = p_status,
      diverifikasi_oleh = v_pengguna_id,
      diverifikasi_pada = clock_timestamp()
  where id = v_request.id;
end;
$$;

revoke all on function public.portal_ajukan_pengaitan_penduduk(text,text) from public;
grant execute on function public.portal_ajukan_pengaitan_penduduk(text,text) to authenticated;

revoke all on function public.portal_daftar_pengaitan_menunggu() from public;
grant execute on function public.portal_daftar_pengaitan_menunggu() to authenticated;

revoke all on function public.portal_verifikasi_pengaitan_penduduk(uuid,text) from public;
grant execute on function public.portal_verifikasi_pengaitan_penduduk(uuid,text) to authenticated;
