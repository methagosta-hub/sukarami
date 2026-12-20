-- Tambahkan bangunan rumah sebagai layer digitasi kelas satu.
-- Gaya layer berlaku untuk semua rumah; kolom gaya nullable menjadi override per objek.

alter table public.peta_layer
  drop constraint if exists peta_layer_jenis_check;

alter table public.peta_layer
  add constraint peta_layer_jenis_check
  check (jenis_fitur in (
    'rumah',
    'jalan',
    'sungai',
    'perkebunan',
    'batas_tanah',
    'titik_lokasi',
    'lainnya'
  ));

alter table public.bangunan_rumah
  add column if not exists layer_id uuid
    references public.peta_layer(id) on delete set null,
  add column if not exists warna_garis text,
  add column if not exists warna_area text,
  add column if not exists ketebalan_garis numeric(4,2),
  add column if not exists opasitas_area numeric(3,2);

create index if not exists bangunan_rumah_layer_idx
  on public.bangunan_rumah (desa_id, layer_id);

alter table public.bangunan_rumah
  drop constraint if exists bangunan_rumah_style_check;

alter table public.bangunan_rumah
  add constraint bangunan_rumah_style_check check (
    (warna_garis is null or warna_garis ~ '^#[0-9A-Fa-f]{6}$')
    and (warna_area is null or warna_area ~ '^#[0-9A-Fa-f]{6}$')
    and (ketebalan_garis is null or ketebalan_garis between 1 and 10)
    and (opasitas_area is null or opasitas_area between 0 and 1)
  );

insert into public.peta_layer (
  desa_id, kode_layer, nama, jenis_fitur, tipe_geometri,
  warna_garis, warna_area, ketebalan_garis, opasitas_area,
  urutan, terlihat, bawaan
)
select
  d.id,
  'default-rumah',
  'Rumah',
  'rumah',
  'Polygon',
  '#263238',
  '#36a77a',
  3,
  0.16,
  70,
  true,
  true
from public.desa d
on conflict (desa_id, kode_layer) do update
set
  nama = excluded.nama,
  jenis_fitur = excluded.jenis_fitur,
  tipe_geometri = excluded.tipe_geometri,
  bawaan = true;

update public.bangunan_rumah b
set layer_id = l.id
from public.peta_layer l
where l.desa_id = b.desa_id
  and l.kode_layer = 'default-rumah'
  and b.layer_id is null;
