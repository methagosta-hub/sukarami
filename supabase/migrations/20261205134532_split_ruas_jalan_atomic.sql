-- Split one continuous road corridor into two persistent road features.
-- The client computes the two centerline/corridor geometries; this function
-- commits both records and the network topology as one transaction.
create or replace function public.potong_ruas_jalan(
  p_desa_id uuid,
  p_ruas_id uuid,
  p_centerline_bagian_1 jsonb,
  p_centerline_bagian_2 jsonb,
  p_polygon_bagian_1 jsonb,
  p_polygon_bagian_2 jsonb,
  p_pengguna_id uuid,
  p_toleransi_m numeric default 1.5
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_ruas public.peta_elemen%rowtype;
  v_id_bagian_2 uuid := gen_random_uuid();
  v_kode_bagian_2 text;
  v_nama_bagian_2 text;
  v_topologi_1 jsonb;
  v_topologi_2 jsonb;
begin
  if not private.has_active_village_role(
    p_desa_id,
    array[
      'administrator_platform','kepala_desa','sekretaris_desa',
      'kasi_pemerintahan','operator_desa'
    ]::text[]
  ) then
    raise exception 'Anda tidak memiliki hak untuk memotong ruas jalan.';
  end if;

  if p_pengguna_id is null or not exists (
    select 1
    from public.pengguna p
    where p.id = p_pengguna_id
      and p.desa_id = p_desa_id
      and p.auth_user_id = auth.uid()
  ) then
    raise exception 'Identitas petugas tidak cocok dengan sesi login aktif.';
  end if;

  if p_toleransi_m is null or p_toleransi_m < 0.1 or p_toleransi_m > 10 then
    raise exception 'Toleransi snapping jaringan jalan harus antara 0,1 sampai 10 meter.';
  end if;

  if p_centerline_bagian_1 is null
    or jsonb_typeof(p_centerline_bagian_1) is distinct from 'object'
    or (p_centerline_bagian_1 ->> 'type') is distinct from 'LineString'
    or jsonb_typeof(p_centerline_bagian_1 -> 'coordinates') is distinct from 'array'
    or p_centerline_bagian_2 is null
    or jsonb_typeof(p_centerline_bagian_2) is distinct from 'object'
    or (p_centerline_bagian_2 ->> 'type') is distinct from 'LineString'
    or jsonb_typeof(p_centerline_bagian_2 -> 'coordinates') is distinct from 'array' then
    raise exception 'Kedua centerline hasil potongan harus berupa LineString yang valid.';
  end if;

  if jsonb_array_length(p_centerline_bagian_1 -> 'coordinates') < 2
    or jsonb_array_length(p_centerline_bagian_2 -> 'coordinates') < 2 then
    raise exception 'Setiap centerline hasil potongan harus memiliki minimal dua titik.';
  end if;

  if p_polygon_bagian_1 is null
    or jsonb_typeof(p_polygon_bagian_1) is distinct from 'object'
    or (p_polygon_bagian_1 ->> 'type') not in ('Polygon','MultiPolygon')
    or jsonb_typeof(p_polygon_bagian_1 -> 'coordinates') is distinct from 'array'
    or p_polygon_bagian_2 is null
    or jsonb_typeof(p_polygon_bagian_2) is distinct from 'object'
    or (p_polygon_bagian_2 ->> 'type') not in ('Polygon','MultiPolygon')
    or jsonb_typeof(p_polygon_bagian_2 -> 'coordinates') is distinct from 'array' then
    raise exception 'Kedua badan jalan hasil potongan harus berupa Polygon atau MultiPolygon.';
  end if;

  select *
    into v_ruas
  from public.peta_elemen
  where id = p_ruas_id
    and desa_id = p_desa_id
    and jenis_fitur = 'jalan'
  for update;

  if not found then
    raise exception 'Ruas jalan tidak ditemukan.';
  end if;

  if v_ruas.centerline_geojson is null
    or v_ruas.centerline_geojson ->> 'type' <> 'LineString' then
    raise exception 'Hanya ruas dengan centerline LineString tunggal yang dapat dipotong.';
  end if;

  v_kode_bagian_2 := 'MAP-' || upper(substr(replace(v_id_bagian_2::text, '-', ''), 1, 8));
  v_nama_bagian_2 := coalesce(nullif(btrim(v_ruas.nama), ''), 'Ruas jalan') || ' - Bagian 2';

  update public.peta_elemen
  set bentuk_geojson = p_polygon_bagian_1,
      centerline_geojson = p_centerline_bagian_1,
      diperbarui_oleh = p_pengguna_id,
      diperbarui_pada = now()
  where id = p_ruas_id
    and desa_id = p_desa_id;

  insert into public.peta_elemen (
    id,
    desa_id,
    kode_elemen,
    jenis_fitur,
    nama,
    keterangan,
    bentuk_geojson,
    dibuat_oleh,
    diperbarui_oleh,
    layer_id,
    warna_garis,
    warna_area,
    ketebalan_garis,
    opasitas_area,
    centerline_geojson,
    lebar_jalan_m,
    warna_garis_tengah,
    ketebalan_garis_tengah,
    jenis_garis_tengah,
    kapasitas_smp_jam,
    jenis_garis,
    ujung_garis,
    kategori_bidang,
    nomor_bidang,
    pemilik_nama,
    riwayat_kepemilikan,
    atribut_bidang,
    kapasitas_nilai,
    kapasitas_satuan
  )
  values (
    v_id_bagian_2,
    p_desa_id,
    v_kode_bagian_2,
    'jalan',
    v_nama_bagian_2,
    v_ruas.keterangan,
    p_polygon_bagian_2,
    p_pengguna_id,
    p_pengguna_id,
    v_ruas.layer_id,
    v_ruas.warna_garis,
    v_ruas.warna_area,
    v_ruas.ketebalan_garis,
    v_ruas.opasitas_area,
    p_centerline_bagian_2,
    v_ruas.lebar_jalan_m,
    v_ruas.warna_garis_tengah,
    v_ruas.ketebalan_garis_tengah,
    v_ruas.jenis_garis_tengah,
    v_ruas.kapasitas_smp_jam,
    v_ruas.jenis_garis,
    v_ruas.ujung_garis,
    v_ruas.kategori_bidang,
    v_ruas.nomor_bidang,
    v_ruas.pemilik_nama,
    v_ruas.riwayat_kepemilikan,
    v_ruas.atribut_bidang,
    v_ruas.kapasitas_nilai,
    v_ruas.kapasitas_satuan
  );

  v_topologi_1 := public.sinkronkan_jaringan_jalan(
    p_desa_id, p_ruas_id, p_toleransi_m
  );
  v_topologi_2 := public.sinkronkan_jaringan_jalan(
    p_desa_id, v_id_bagian_2, p_toleransi_m
  );

  return jsonb_build_object(
    'id_bagian_1', p_ruas_id,
    'id_bagian_2', v_id_bagian_2,
    'nama_bagian_2', v_nama_bagian_2,
    'kode_bagian_2', v_kode_bagian_2,
    'topologi_bagian_1', v_topologi_1,
    'topologi_bagian_2', v_topologi_2
  );
end;
$$;

revoke all on function public.potong_ruas_jalan(
  uuid, uuid, jsonb, jsonb, jsonb, jsonb, uuid, numeric
) from public;

grant execute on function public.potong_ruas_jalan(
  uuid, uuid, jsonb, jsonb, jsonb, jsonb, uuid, numeric
) to authenticated;

comment on function public.potong_ruas_jalan(
  uuid, uuid, jsonb, jsonb, jsonb, jsonb, uuid, numeric
) is
  'Memotong centerline jalan kontinu menjadi dua ruas, membentuk dua record badan jalan dengan atribut turunan, dan menyinkronkan kedua jaringan secara atomik.';
