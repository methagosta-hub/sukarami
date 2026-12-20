-- Data spasial khusus workspace Peta Google Sukarami.
-- Sumber geometri wajib berasal dari KML BPN, survei GPS, atau GeoJSON independen.
-- Tabel ini dipisahkan dari bangunan_rumah dan peta_elemen agar peta lama tetap terisolasi.

create table if not exists public.peta_google_geometri (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_objek text not null,
  nama text not null,
  kategori text not null default 'persil'
    check (kategori in ('persil', 'bangunan', 'lainnya')),
  sumber_data text not null
    check (sumber_data in ('bpn_kml', 'survei_gps', 'geojson')),
  file_sumber text,
  atribut_sumber jsonb not null default '{}'::jsonb,
  bentuk_geojson jsonb not null,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  diperbarui_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint peta_google_geometri_kode_unique unique (desa_id, kode_objek),
  constraint peta_google_geometri_geojson_check check (
    jsonb_typeof(bentuk_geojson) = 'object'
    and bentuk_geojson ->> 'type' in ('Polygon', 'MultiPolygon')
    and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array'
  )
);

create index if not exists peta_google_geometri_desa_kategori_idx
  on public.peta_google_geometri (desa_id, kategori);
create index if not exists peta_google_geometri_desa_sumber_idx
  on public.peta_google_geometri (desa_id, sumber_data);
create index if not exists peta_google_geometri_desa_dibuat_idx
  on public.peta_google_geometri (desa_id, dibuat_pada desc);

alter table public.peta_google_geometri enable row level security;
grant select, insert, update, delete on public.peta_google_geometri to authenticated;

drop policy if exists peta_google_geometri_select_petugas on public.peta_google_geometri;
create policy peta_google_geometri_select_petugas
on public.peta_google_geometri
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

drop policy if exists peta_google_geometri_insert_operator on public.peta_google_geometri;
create policy peta_google_geometri_insert_operator
on public.peta_google_geometri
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

drop policy if exists peta_google_geometri_update_operator on public.peta_google_geometri;
create policy peta_google_geometri_update_operator
on public.peta_google_geometri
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

drop policy if exists peta_google_geometri_delete_operator on public.peta_google_geometri;
create policy peta_google_geometri_delete_operator
on public.peta_google_geometri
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
