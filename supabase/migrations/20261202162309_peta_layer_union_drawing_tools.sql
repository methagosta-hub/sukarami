-- Layer tematik dinamis, operasi Union, dan kontrol tampilan CAD untuk Peta Kependudukan.
create extension if not exists postgis with schema extensions;
grant usage on schema extensions to authenticated;

create table if not exists public.peta_layer (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_layer text not null,
  nama text not null,
  jenis_fitur text not null default 'lainnya',
  tipe_geometri text not null default 'Polygon',
  warna_garis text not null default '#1f2937',
  warna_area text not null default '#60a5fa',
  ketebalan_garis numeric(4,2) not null default 3,
  opasitas_area numeric(3,2) not null default 0.24,
  urutan integer not null default 0,
  terlihat boolean not null default true,
  bawaan boolean not null default false,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  diperbarui_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint peta_layer_kode_unique unique (desa_id, kode_layer),
  constraint peta_layer_jenis_check check (jenis_fitur in (
    'jalan','sungai','perkebunan','batas_tanah','titik_lokasi','lainnya'
  )),
  constraint peta_layer_geometri_check check (tipe_geometri in ('LineString','Polygon','Point')),
  constraint peta_layer_warna_garis_check check (warna_garis ~ '^#[0-9A-Fa-f]{6}$'),
  constraint peta_layer_warna_area_check check (warna_area ~ '^#[0-9A-Fa-f]{6}$'),
  constraint peta_layer_ketebalan_check check (ketebalan_garis between 1 and 10),
  constraint peta_layer_opasitas_check check (opasitas_area between 0 and 1)
);

create index if not exists peta_layer_desa_urutan_idx
  on public.peta_layer (desa_id, urutan desc);

alter table public.peta_layer enable row level security;
grant select, insert, update, delete on public.peta_layer to authenticated;

drop policy if exists peta_layer_select_petugas_desa on public.peta_layer;
create policy peta_layer_select_petugas_desa
on public.peta_layer for select to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));

drop policy if exists peta_layer_insert_operator on public.peta_layer;
create policy peta_layer_insert_operator
on public.peta_layer for insert to authenticated
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_layer_update_operator on public.peta_layer;
create policy peta_layer_update_operator
on public.peta_layer for update to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]))
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_layer_delete_operator on public.peta_layer;
create policy peta_layer_delete_operator
on public.peta_layer for delete to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

-- Layer awal dibuat satu kali per desa agar data lama langsung mendapat style.
insert into public.peta_layer (
  desa_id, kode_layer, nama, jenis_fitur, tipe_geometri,
  warna_garis, warna_area, ketebalan_garis, opasitas_area, urutan, terlihat, bawaan
)
select d.id, defaults.kode, defaults.nama, defaults.jenis, defaults.geometri,
       defaults.garis, defaults.area, defaults.tebal, defaults.opasitas,
       defaults.urutan, true, true
from public.desa d
cross join (values
  ('default-jalan','Jalan','jalan','LineString','#263238','#607d8b',4::numeric,0.24::numeric,60),
  ('default-sungai','Sungai','sungai','Polygon','#006da8','#28a9e0',3::numeric,0.48::numeric,50),
  ('default-perkebunan','Perkebunan','perkebunan','Polygon','#276749','#58a66b',3::numeric,0.28::numeric,40),
  ('default-batas-tanah','Batas tanah','batas_tanah','Polygon','#a44a28','#e7a06c',3::numeric,0.12::numeric,30),
  ('default-titik-lokasi','Titik lokasi','titik_lokasi','Point','#6b3fa0','#a78bca',3::numeric,0.70::numeric,20),
  ('default-lainnya','Lainnya','lainnya','Polygon','#374151','#9ca3af',3::numeric,0.22::numeric,10)
) as defaults(kode,nama,jenis,geometri,garis,area,tebal,opasitas,urutan)
on conflict (desa_id, kode_layer) do nothing;

alter table public.peta_elemen
  add column if not exists layer_id uuid references public.peta_layer(id) on delete set null,
  add column if not exists warna_garis text,
  add column if not exists warna_area text,
  add column if not exists ketebalan_garis numeric(4,2),
  add column if not exists opasitas_area numeric(3,2);

update public.peta_elemen e
set layer_id = l.id
from public.peta_layer l
where e.layer_id is null
  and l.desa_id = e.desa_id
  and l.kode_layer = 'default-' || replace(e.jenis_fitur, '_', '-');

alter table public.peta_elemen
  add constraint peta_elemen_style_check check (
    (warna_garis is null or warna_garis ~ '^#[0-9A-Fa-f]{6}$')
    and (warna_area is null or warna_area ~ '^#[0-9A-Fa-f]{6}$')
    and (ketebalan_garis is null or ketebalan_garis between 1 and 10)
    and (opasitas_area is null or opasitas_area between 0 and 1)
  );

-- Ganti MultiPolygon gabungan sederhana dengan topological union.
-- Polygon yang overlap atau berbatasan akan dilebur; garis batas di dalam
-- area yang menyatu tidak lagi muncul pada hasil akhir.
create or replace function public.gabungkan_polygon_bangunan(
  p_desa_id uuid,
  p_id_utama uuid,
  p_ids uuid[],
  p_pengguna_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private, extensions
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

  select extensions.ST_AsGeoJSON(
    extensions.ST_Multi(
      extensions.ST_CollectionExtract(
        extensions.ST_UnaryUnion(
          extensions.ST_Collect(
            extensions.ST_MakeValid(
              extensions.ST_SetSRID(
                extensions.ST_GeomFromGeoJSON(b.bentuk_geojson::text), 4326
              )
            )
          )
        ), 3
      )
    )
  )::jsonb
  into v_geometry
  from public.bangunan_rumah b
  where b.desa_id = p_desa_id
    and b.id = any(p_ids);

  if v_geometry is null or v_geometry ->> 'type' <> 'MultiPolygon' then
    raise exception 'Hasil penggabungan tidak membentuk geometri polygon yang valid.';
  end if;

  v_parts := jsonb_array_length(v_geometry -> 'coordinates');
  if v_parts < 1 then
    raise exception 'Hasil penggabungan polygon kosong.';
  end if;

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
    'jumlah_polygon_hasil', v_parts,
    'jumlah_polygon_dipilih', v_expected,
    'jumlah_riwayat_relasi_kk', v_links
  );
end;
$$;

revoke all on function public.gabungkan_polygon_bangunan(uuid, uuid, uuid[], uuid) from public;
grant execute on function public.gabungkan_polygon_bangunan(uuid, uuid, uuid[], uuid) to authenticated;
