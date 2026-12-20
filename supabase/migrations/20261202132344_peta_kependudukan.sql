-- Peta Kependudukan Desa Sukarami
-- Migration resmi modul Peta Kependudukan Desa Sukarami.
-- Polygon disimpan sebagai GeoJSON Polygon (JSONB), sehingga tahap awal tidak mewajibkan PostGIS.
-- Koordinat GeoJSON mengikuti urutan [longitude, latitude].

create table if not exists public.bangunan_rumah (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_bangunan text not null,
  alamat text,
  rt text,
  rw text,
  dusun text,
  bentuk_geojson jsonb not null,
  status_verifikasi text not null default 'belum_diverifikasi',
  catatan text,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  diperbarui_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint bangunan_rumah_geojson_polygon_check check (
    jsonb_typeof(bentuk_geojson) = 'object'
    and bentuk_geojson ->> 'type' = 'Polygon'
    and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array'
  ),
  constraint bangunan_rumah_status_check check (
    status_verifikasi in ('belum_diverifikasi', 'terverifikasi', 'perlu_perbaikan')
  ),
  constraint bangunan_rumah_kode_desa_unique unique (desa_id, kode_bangunan)
);

create index if not exists bangunan_rumah_desa_idx
  on public.bangunan_rumah (desa_id);
create index if not exists bangunan_rumah_desa_rt_rw_idx
  on public.bangunan_rumah (desa_id, rt, rw);

create table if not exists public.bangunan_rumah_kartu_keluarga (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  bangunan_id uuid not null references public.bangunan_rumah(id) on delete cascade,
  kartu_keluarga_id uuid not null references public.kartu_keluarga(id) on delete restrict,
  berlaku_mulai date not null default current_date,
  berlaku_sampai date,
  catatan text,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  constraint bangunan_rumah_kk_tanggal_check check (
    berlaku_sampai is null or berlaku_sampai >= berlaku_mulai
  )
);

create unique index if not exists bangunan_rumah_kk_aktif_unique
  on public.bangunan_rumah_kartu_keluarga (bangunan_id, kartu_keluarga_id)
  where berlaku_sampai is null;
create index if not exists bangunan_rumah_kk_desa_idx
  on public.bangunan_rumah_kartu_keluarga (desa_id, bangunan_id);
create index if not exists bangunan_rumah_kk_kartu_idx
  on public.bangunan_rumah_kartu_keluarga (desa_id, kartu_keluarga_id);

alter table public.bangunan_rumah enable row level security;
alter table public.bangunan_rumah_kartu_keluarga enable row level security;

grant select, insert, update, delete on public.bangunan_rumah to authenticated;
grant select, insert, update, delete on public.bangunan_rumah_kartu_keluarga to authenticated;
grant select on public.kartu_keluarga to authenticated;
grant select on public.anggota_keluarga to authenticated;

-- Pembacaan identitas keluarga hanya untuk petugas pelayanan desa yang berwenang.
drop policy if exists kartu_keluarga_select_peta_kependudukan on public.kartu_keluarga;
create policy kartu_keluarga_select_peta_kependudukan
on public.kartu_keluarga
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

drop policy if exists anggota_keluarga_select_peta_kependudukan on public.anggota_keluarga;
create policy anggota_keluarga_select_peta_kependudukan
on public.anggota_keluarga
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

drop policy if exists bangunan_rumah_select_petugas_desa on public.bangunan_rumah;
create policy bangunan_rumah_select_petugas_desa
on public.bangunan_rumah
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

drop policy if exists bangunan_rumah_insert_operator on public.bangunan_rumah;
create policy bangunan_rumah_insert_operator
on public.bangunan_rumah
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

drop policy if exists bangunan_rumah_update_operator on public.bangunan_rumah;
create policy bangunan_rumah_update_operator
on public.bangunan_rumah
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

drop policy if exists bangunan_rumah_delete_operator on public.bangunan_rumah;
create policy bangunan_rumah_delete_operator
on public.bangunan_rumah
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

drop policy if exists bangunan_rumah_kk_select_petugas_desa on public.bangunan_rumah_kartu_keluarga;
create policy bangunan_rumah_kk_select_petugas_desa
on public.bangunan_rumah_kartu_keluarga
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

drop policy if exists bangunan_rumah_kk_insert_operator on public.bangunan_rumah_kartu_keluarga;
create policy bangunan_rumah_kk_insert_operator
on public.bangunan_rumah_kartu_keluarga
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
  and exists (
    select 1
    from public.bangunan_rumah b
    where b.id = bangunan_id and b.desa_id = bangunan_rumah_kartu_keluarga.desa_id
  )
  and exists (
    select 1
    from public.kartu_keluarga kk
    where kk.id = kartu_keluarga_id and kk.desa_id = bangunan_rumah_kartu_keluarga.desa_id
  )
);

drop policy if exists bangunan_rumah_kk_update_operator on public.bangunan_rumah_kartu_keluarga;
create policy bangunan_rumah_kk_update_operator
on public.bangunan_rumah_kartu_keluarga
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
  and exists (
    select 1 from public.bangunan_rumah b
    where b.id = bangunan_id and b.desa_id = bangunan_rumah_kartu_keluarga.desa_id
  )
  and exists (
    select 1 from public.kartu_keluarga kk
    where kk.id = kartu_keluarga_id and kk.desa_id = bangunan_rumah_kartu_keluarga.desa_id
  )
);

drop policy if exists bangunan_rumah_kk_delete_operator on public.bangunan_rumah_kartu_keluarga;
create policy bangunan_rumah_kk_delete_operator
on public.bangunan_rumah_kartu_keluarga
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

[executed on device: JAVAWASTHU (6772da8b-4fbc-49fd-92fe-3d93510ef01f)]