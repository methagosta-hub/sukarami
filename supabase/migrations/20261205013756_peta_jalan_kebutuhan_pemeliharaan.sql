-- Segmen kebutuhan pemeliharaan dan pembangunan jalan.
-- Geometri segmen disimpan terpisah dari ruas utama; panjang dihitung dari garis GeoJSON.
create table if not exists public.peta_jalan_kebutuhan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  ruas_id uuid not null references public.peta_elemen(id) on delete cascade,
  jenis_kebutuhan text not null,
  status text not null default 'direncanakan',
  prioritas text not null default 'sedang',
  garis_geojson jsonb not null,
  panjang_meter numeric(12,2) not null default 0,
  keterangan text,
  dibuat_oleh uuid,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint peta_jalan_kebutuhan_jenis_check
    check (jenis_kebutuhan in ('pemeliharaan','pembangunan')),
  constraint peta_jalan_kebutuhan_status_check
    check (status in ('direncanakan','dalam_pengerjaan','selesai')),
  constraint peta_jalan_kebutuhan_prioritas_check
    check (prioritas in ('rendah','sedang','tinggi')),
  constraint peta_jalan_kebutuhan_geometry_check
    check (
      jsonb_typeof(garis_geojson) = 'object'
      and garis_geojson ->> 'type' = 'LineString'
      and jsonb_typeof(garis_geojson -> 'coordinates') = 'array'
      and jsonb_array_length(garis_geojson -> 'coordinates') >= 2
    ),
  constraint peta_jalan_kebutuhan_length_check check (panjang_meter >= 0)
);

create index if not exists peta_jalan_kebutuhan_desa_idx
  on public.peta_jalan_kebutuhan (desa_id, status);
create index if not exists peta_jalan_kebutuhan_ruas_idx
  on public.peta_jalan_kebutuhan (ruas_id);

create or replace function public.hitung_panjang_peta_jalan_kebutuhan()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, extensions
as $$
declare
  v_ruas public.peta_elemen%rowtype;
  v_line extensions.geometry;
begin
  select * into v_ruas
  from public.peta_elemen
  where id = new.ruas_id
    and desa_id = new.desa_id
    and jenis_fitur = 'jalan'
    and centerline_geojson is not null;

  if not found then
    raise exception 'Ruas jalan tidak ditemukan atau belum memiliki centerline.';
  end if;

  v_line := extensions.ST_SetSRID(
    extensions.ST_GeomFromGeoJSON(new.garis_geojson::text),
    4326
  );
  if extensions.GeometryType(v_line) <> 'LINESTRING'
    or extensions.ST_NPoints(v_line) < 2
    or extensions.ST_IsEmpty(v_line) then
    raise exception 'Geometri kebutuhan jalan harus berupa LineString minimal dua vertex.';
  end if;

  new.panjang_meter := round(extensions.ST_Length(v_line::extensions.geography)::numeric, 2);
  new.diperbarui_pada := now();
  return new;
end;
$$;

drop trigger if exists peta_jalan_kebutuhan_hitung_panjang
  on public.peta_jalan_kebutuhan;
create trigger peta_jalan_kebutuhan_hitung_panjang
before insert or update of ruas_id, desa_id, garis_geojson
on public.peta_jalan_kebutuhan
for each row execute function public.hitung_panjang_peta_jalan_kebutuhan();

alter table public.peta_jalan_kebutuhan enable row level security;
revoke all on public.peta_jalan_kebutuhan from anon;
grant select, insert, update, delete on public.peta_jalan_kebutuhan to authenticated;

drop policy if exists peta_jalan_kebutuhan_select_petugas on public.peta_jalan_kebutuhan;
create policy peta_jalan_kebutuhan_select_petugas on public.peta_jalan_kebutuhan
for select to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));

drop policy if exists peta_jalan_kebutuhan_insert_operator on public.peta_jalan_kebutuhan;
create policy peta_jalan_kebutuhan_insert_operator on public.peta_jalan_kebutuhan
for insert to authenticated
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_jalan_kebutuhan_update_operator on public.peta_jalan_kebutuhan;
create policy peta_jalan_kebutuhan_update_operator on public.peta_jalan_kebutuhan
for update to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]))
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_jalan_kebutuhan_delete_operator on public.peta_jalan_kebutuhan;
create policy peta_jalan_kebutuhan_delete_operator on public.peta_jalan_kebutuhan
for delete to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

comment on table public.peta_jalan_kebutuhan is
  'Segmen jalan yang membutuhkan pemeliharaan atau pembangunan, dipetakan sebagai bagian centerline ruas.';
