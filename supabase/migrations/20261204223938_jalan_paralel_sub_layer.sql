-- Jalan Paralel: hierarchical road sublayers, road styling and saved centerlines.
-- The road builder stores the generated corridor as a normal peta_elemen polygon,
-- so it remains compatible with the existing Leaflet-Geoman editing workflow.

alter table public.peta_layer
  add column if not exists parent_layer_id uuid references public.peta_layer(id) on delete set null,
  add column if not exists lebar_jalan_m numeric(7,2) not null default 4,
  add column if not exists warna_garis_tengah text not null default '#ffffff',
  add column if not exists ketebalan_garis_tengah numeric(4,2) not null default 1.5,
  add column if not exists jenis_garis_tengah text not null default 'putus_putus',
  add column if not exists kapasitas_smp_jam numeric(10,2);

create index if not exists peta_layer_parent_idx
  on public.peta_layer (desa_id, parent_layer_id, urutan desc);

alter table public.peta_layer
  add constraint peta_layer_road_width_check
    check (lebar_jalan_m > 0 and lebar_jalan_m <= 100),
  add constraint peta_layer_centerline_color_check
    check (warna_garis_tengah ~ '^#[0-9A-Fa-f]{6}$'),
  add constraint peta_layer_centerline_weight_check
    check (ketebalan_garis_tengah > 0 and ketebalan_garis_tengah <= 10),
  add constraint peta_layer_centerline_pattern_check
    check (jenis_garis_tengah in ('menerus','putus_putus','titik_titik','campuran','ganda','tanpa')),
  add constraint peta_layer_capacity_check
    check (kapasitas_smp_jam is null or kapasitas_smp_jam >= 0);

-- Existing default "Jalan" becomes the parent group.
-- Child road categories are polygons because Jalan Paralel stores a corridor polygon.
update public.peta_layer parent
set tipe_geometri = 'LineString'
where parent.kode_layer = 'default-jalan'
  and parent.jenis_fitur = 'jalan';

insert into public.peta_layer (
  desa_id, kode_layer, nama, jenis_fitur, tipe_geometri,
  parent_layer_id, warna_garis, warna_area, ketebalan_garis, opasitas_area,
  lebar_jalan_m, warna_garis_tengah, ketebalan_garis_tengah,
  jenis_garis_tengah, kapasitas_smp_jam,
  urutan, terlihat, bawaan
)
select
  d.id,
  preset.kode,
  preset.nama,
  'jalan',
  'Polygon',
  parent.id,
  preset.warna_pinggir,
  preset.warna_area,
  preset.tebal_pinggir,
  0.78,
  preset.lebar_m,
  preset.warna_tengah,
  preset.tebal_tengah,
  preset.jenis_tengah,
  null,
  preset.urutan,
  true,
  true
from public.desa d
join public.peta_layer parent
  on parent.desa_id = d.id
 and parent.kode_layer = 'default-jalan'
cross join (values
  ('default-jalan-desa','Jalan Desa',4::numeric,'#384b3d','#657d69','#ffffff',2.4::numeric,1.4::numeric,'putus_putus',65),
  ('default-jalan-kabupaten','Jalan Kabupaten',6::numeric,'#263b57','#728aa8','#f8f4df',2.8::numeric,1.6::numeric,'putus_putus',64),
  ('default-jalan-provinsi','Jalan Provinsi',8::numeric,'#5e3d35','#ad7d68','#ffffff',3.2::numeric,1.8::numeric,'menerus',63)
) as preset(kode,nama,lebar_m,warna_pinggir,warna_area,warna_tengah,tebal_pinggir,tebal_tengah,jenis_tengah,urutan)
on conflict (desa_id, kode_layer) do nothing;

alter table public.peta_elemen
  add column if not exists centerline_geojson jsonb,
  add column if not exists lebar_jalan_m numeric(7,2),
  add column if not exists warna_garis_tengah text,
  add column if not exists ketebalan_garis_tengah numeric(4,2),
  add column if not exists jenis_garis_tengah text,
  add column if not exists kapasitas_smp_jam numeric(10,2);

alter table public.peta_elemen
  add constraint peta_elemen_centerline_geojson_check
    check (
      centerline_geojson is null
      or (
        jsonb_typeof(centerline_geojson) = 'object'
        and centerline_geojson ->> 'type' in ('LineString','MultiLineString')
        and jsonb_typeof(centerline_geojson -> 'coordinates') = 'array'
      )
    ),
  add constraint peta_elemen_road_width_check
    check (lebar_jalan_m is null or (lebar_jalan_m > 0 and lebar_jalan_m <= 100)),
  add constraint peta_elemen_centerline_color_check
    check (warna_garis_tengah is null or warna_garis_tengah ~ '^#[0-9A-Fa-f]{6}$'),
  add constraint peta_elemen_centerline_weight_check
    check (ketebalan_garis_tengah is null or (ketebalan_garis_tengah > 0 and ketebalan_garis_tengah <= 10)),
  add constraint peta_elemen_centerline_pattern_check
    check (jenis_garis_tengah is null or jenis_garis_tengah in ('menerus','putus_putus','titik_titik','campuran','ganda','tanpa')),
  add constraint peta_elemen_capacity_check
    check (kapasitas_smp_jam is null or kapasitas_smp_jam >= 0);

comment on column public.peta_layer.parent_layer_id is
  'Layer induk untuk struktur layer bertingkat, misalnya Jalan > Jalan Desa.';
comment on column public.peta_layer.lebar_jalan_m is
  'Lebar default koridor jalan dalam meter untuk tool Jalan Paralel.';
comment on column public.peta_layer.kapasitas_smp_jam is
  'Kapasitas jalan dalam satuan mobil penumpang per jam (SMP/jam), bila diketahui.';
comment on column public.peta_elemen.centerline_geojson is
  'Garis tengah asli yang dipakai untuk membentuk polygon koridor jalan.';
comment on column public.peta_elemen.kapasitas_smp_jam is
  'Kapasitas jalan dalam satuan mobil penumpang per jam (SMP/jam), bila diketahui.';
