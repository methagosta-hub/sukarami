-- Peta tematik dan geometri multi-bagian untuk Peta Kependudukan.
-- Migration diterapkan ke proyek Supabase Sukarami pada 2026-12-02.

-- Satu objek bangunan boleh mempunyai beberapa bidang polygon terpisah
-- (GeoJSON MultiPolygon) tetapi tetap menggunakan satu ID bangunan.
alter table public.bangunan_rumah
  drop constraint if exists bangunan_rumah_geojson_polygon_check;

alter table public.bangunan_rumah
  add constraint bangunan_rumah_geojson_polygon_check check (
    jsonb_typeof(bentuk_geojson) = 'object'
    and (
      (
        bentuk_geojson ->> 'type' = 'Polygon'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array'
      )
      or
      (
        bentuk_geojson ->> 'type' = 'MultiPolygon'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array'
      )
    )
  );

-- Elemen tematik lain: garis jalan/sungai, bidang kebun/batas tanah,
-- dan titik lokasi yang dapat dimasukkan menggunakan koordinat.
create table if not exists public.peta_elemen (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_elemen text not null,
  jenis_fitur text not null,
  nama text not null,
  keterangan text,
  bentuk_geojson jsonb not null,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  diperbarui_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint peta_elemen_jenis_check check (
    jenis_fitur in (
      'jalan',
      'sungai',
      'perkebunan',
      'batas_tanah',
      'titik_lokasi',
      'lainnya'
    )
  ),
  constraint peta_elemen_geojson_check check (
    jsonb_typeof(bentuk_geojson) = 'object'
    and (
      (bentuk_geojson ->> 'type' = 'Point'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'LineString'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'Polygon'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'MultiLineString'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'MultiPolygon'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
    )
  ),
  constraint peta_elemen_kode_desa_unique unique (desa_id, kode_elemen)
);

create index if not exists peta_elemen_desa_jenis_idx
  on public.peta_elemen (desa_id, jenis_fitur);
create index if not exists peta_elemen_desa_dibuat_idx
  on public.peta_elemen (desa_id, dibuat_pada desc);

alter table public.peta_elemen enable row level security;
grant select, insert, update, delete on public.peta_elemen to authenticated;

drop policy if exists peta_elemen_select_petugas_desa on public.peta_elemen;
create policy peta_elemen_select_petugas_desa
on public.peta_elemen
for select
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa',
      'petugas_pelayanan'
    ]::text[]
  )
);

drop policy if exists peta_elemen_insert_operator on public.peta_elemen;
create policy peta_elemen_insert_operator
on public.peta_elemen
for insert
to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  )
);

drop policy if exists peta_elemen_update_operator on public.peta_elemen;
create policy peta_elemen_update_operator
on public.peta_elemen
for update
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  )
)
with check (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  )
);

drop policy if exists peta_elemen_delete_operator on public.peta_elemen;
create policy peta_elemen_delete_operator
on public.peta_elemen
for delete
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  )
);

-- Menggabungkan beberapa record bangunan menjadi satu record MultiPolygon.
-- Semua riwayat relasi KK dipindahkan ke ID utama; untuk KK yang sama dan
-- memiliki lebih dari satu relasi aktif, baris selain yang dipertahankan
-- ditutup terlebih dahulu agar unique index relasi aktif tetap berlaku.
create or replace function public.gabungkan_polygon_bangunan(
  p_desa_id uuid,
  p_id_utama uuid,
  p_ids uuid[],
  p_pengguna_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_expected integer;
  v_found integer;
  v_geometry jsonb;
  v_parts integer;
  v_links integer;
begin
  if not private.has_active_village_role(
    p_desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  ) then
    raise exception 'Anda tidak memiliki hak untuk menggabungkan polygon bangunan.';
  end if;

  select count(distinct selected_id)
    into v_expected
  from unnest(coalesce(p_ids, array[]::uuid[])) as selected(selected_id);

  if v_expected < 2 or not (p_id_utama = any(p_ids)) then
    raise exception 'Pilih minimal dua polygon dan tentukan salah satunya sebagai polygon utama.';
  end if;

  select count(*)
    into v_found
  from public.bangunan_rumah b
  where b.desa_id = p_desa_id
    and b.id = any(p_ids);

  if v_found <> v_expected then
    raise exception 'Sebagian polygon tidak ditemukan atau bukan milik desa ini. Muat ulang peta.';
  end if;

  select jsonb_build_object(
    'type', 'MultiPolygon',
    'coordinates', coalesce(jsonb_agg(parts.polygon_coordinates), '[]'::jsonb)
  )
  into v_geometry
  from public.bangunan_rumah b
  cross join lateral jsonb_array_elements(
    case
      when b.bentuk_geojson ->> 'type' = 'Polygon'
        then jsonb_build_array(b.bentuk_geojson -> 'coordinates')
      when b.bentuk_geojson ->> 'type' = 'MultiPolygon'
        then b.bentuk_geojson -> 'coordinates'
      else '[]'::jsonb
    end
  ) as parts(polygon_coordinates)
  where b.desa_id = p_desa_id
    and b.id = any(p_ids);

  v_parts := jsonb_array_length(v_geometry -> 'coordinates');

  if v_parts < 2 then
    raise exception 'Tidak ditemukan dua bidang polygon yang dapat digabung.';
  end if;

  -- Akhiri duplikasi relasi aktif untuk KK yang sama sebelum memindahkan
  -- seluruh riwayat ke satu record bangunan utama.
  with ranked_active_links as (
    select
      rel.id,
      row_number() over (
        partition by rel.kartu_keluarga_id
        order by
          (rel.bangunan_id = p_id_utama) desc,
          rel.dibuat_pada asc,
          rel.id asc
      ) as row_number
    from public.bangunan_rumah_kartu_keluarga rel
    where rel.desa_id = p_desa_id
      and rel.bangunan_id = any(p_ids)
      and rel.berlaku_sampai is null
  )
  update public.bangunan_rumah_kartu_keluarga rel
  set berlaku_sampai = greatest(current_date, rel.berlaku_mulai)
  from ranked_active_links ranked
  where rel.id = ranked.id
    and ranked.row_number > 1;

  update public.bangunan_rumah
  set
    bentuk_geojson = v_geometry,
    status_verifikasi = 'belum_diverifikasi',
    diperbarui_oleh = p_pengguna_id,
    diperbarui_pada = now()
  where desa_id = p_desa_id
    and id = p_id_utama;

  update public.bangunan_rumah_kartu_keluarga
  set bangunan_id = p_id_utama
  where desa_id = p_desa_id
    and bangunan_id = any(p_ids)
    and bangunan_id <> p_id_utama;

  delete from public.bangunan_rumah
  where desa_id = p_desa_id
    and id = any(p_ids)
    and id <> p_id_utama;

  select count(*)
    into v_links
  from public.bangunan_rumah_kartu_keluarga
  where desa_id = p_desa_id
    and bangunan_id = p_id_utama;

  return jsonb_build_object(
    'id', p_id_utama,
    'jumlah_polygon', v_parts,
    'jumlah_riwayat_relasi_kk', v_links
  );
end;
$$;

revoke all on function public.gabungkan_polygon_bangunan(uuid, uuid, uuid[], uuid) from public;
grant execute on function public.gabungkan_polygon_bangunan(uuid, uuid, uuid[], uuid) to authenticated;
