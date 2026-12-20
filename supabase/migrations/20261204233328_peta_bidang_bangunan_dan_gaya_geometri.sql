-- GIS bidang, gaya batas, snapping/line caps, and classified building footprints.
-- Existing objects keep their current layers and order; legacy building polygons
-- are classified as residential so existing KK links remain valid.

alter table public.peta_layer
  add column if not exists jenis_garis text not null default 'menerus',
  add column if not exists ujung_garis text not null default 'bulat',
  add column if not exists kapasitas_nilai numeric(14,2),
  add column if not exists kapasitas_satuan text;

alter table public.peta_elemen
  add column if not exists jenis_garis text,
  add column if not exists ujung_garis text,
  add column if not exists kategori_bidang text,
  add column if not exists nomor_bidang text,
  add column if not exists pemilik_nama text,
  add column if not exists riwayat_kepemilikan jsonb not null default '[]'::jsonb,
  add column if not exists atribut_bidang jsonb not null default '{}'::jsonb,
  add column if not exists kapasitas_nilai numeric(14,2),
  add column if not exists kapasitas_satuan text;

alter table public.bangunan_rumah
  add column if not exists jenis_bangunan text not null default 'rumah_tinggal',
  add column if not exists nama_bangunan text,
  add column if not exists fungsi_bangunan text,
  add column if not exists pemilik_nama text,
  add column if not exists kapasitas_nilai numeric(14,2),
  add column if not exists kapasitas_satuan text,
  add column if not exists detail_bangunan jsonb not null default '{}'::jsonb,
  add column if not exists riwayat_kepemilikan jsonb not null default '[]'::jsonb;

alter table public.peta_layer
  drop constraint if exists peta_layer_jenis_garis_check,
  drop constraint if exists peta_layer_ujung_garis_check,
  drop constraint if exists peta_layer_kapasitas_nilai_check;

alter table public.peta_layer
  add constraint peta_layer_jenis_garis_check
    check (jenis_garis in ('menerus','putus_putus','titik_titik','campuran','ganda','tanpa')),
  add constraint peta_layer_ujung_garis_check
    check (ujung_garis in ('bulat','datar')),
  add constraint peta_layer_kapasitas_nilai_check
    check (kapasitas_nilai is null or kapasitas_nilai >= 0);

alter table public.peta_elemen
  drop constraint if exists peta_elemen_jenis_garis_check,
  drop constraint if exists peta_elemen_ujung_garis_check,
  drop constraint if exists peta_elemen_kategori_bidang_check,
  drop constraint if exists peta_elemen_riwayat_kepemilikan_check,
  drop constraint if exists peta_elemen_atribut_bidang_check,
  drop constraint if exists peta_elemen_kapasitas_nilai_check;

alter table public.peta_elemen
  add constraint peta_elemen_jenis_garis_check
    check (jenis_garis is null or jenis_garis in ('menerus','putus_putus','titik_titik','campuran','ganda','tanpa')),
  add constraint peta_elemen_ujung_garis_check
    check (ujung_garis is null or ujung_garis in ('bulat','datar')),
  add constraint peta_elemen_kategori_bidang_check
    check (kategori_bidang is null or kategori_bidang in ('tanah','batas_wilayah','batas_dusun','batas_rt','batas_rw','zona','fasilitas_umum','lainnya')),
  add constraint peta_elemen_riwayat_kepemilikan_check
    check (jsonb_typeof(riwayat_kepemilikan) = 'array'),
  add constraint peta_elemen_atribut_bidang_check
    check (jsonb_typeof(atribut_bidang) = 'object'),
  add constraint peta_elemen_kapasitas_nilai_check
    check (kapasitas_nilai is null or kapasitas_nilai >= 0);

alter table public.bangunan_rumah
  drop constraint if exists bangunan_rumah_jenis_bangunan_check,
  drop constraint if exists bangunan_rumah_detail_bangunan_check,
  drop constraint if exists bangunan_rumah_riwayat_kepemilikan_check,
  drop constraint if exists bangunan_rumah_kapasitas_nilai_check;

alter table public.bangunan_rumah
  add constraint bangunan_rumah_jenis_bangunan_check
    check (jenis_bangunan in ('rumah_tinggal','bangunan_umum','sekolah','rumah_ibadah','kantor','kesehatan','gudang','pabrik','usaha','lainnya')),
  add constraint bangunan_rumah_detail_bangunan_check
    check (jsonb_typeof(detail_bangunan) = 'object'),
  add constraint bangunan_rumah_riwayat_kepemilikan_check
    check (jsonb_typeof(riwayat_kepemilikan) = 'array'),
  add constraint bangunan_rumah_kapasitas_nilai_check
    check (kapasitas_nilai is null or kapasitas_nilai >= 0);

create index if not exists bangunan_rumah_jenis_bangunan_idx
  on public.bangunan_rumah (desa_id, jenis_bangunan);

create index if not exists peta_elemen_kategori_bidang_idx
  on public.peta_elemen (desa_id, kategori_bidang);

comment on column public.peta_layer.urutan is
  'Urutan z-index layer; nilai lebih tinggi dirender di atas layer dengan nilai lebih rendah.';
comment on column public.peta_layer.jenis_garis is
  'Pola garis default layer: menerus, putus_putus, titik_titik, campuran, ganda, atau tanpa.';
comment on column public.peta_layer.ujung_garis is
  'Bentuk ujung garis default layer: bulat atau datar.';
comment on column public.peta_elemen.kategori_bidang is
  'Klasifikasi objek polygon: tanah, batas wilayah, zona, fasilitas umum, atau lainnya.';
comment on column public.peta_elemen.riwayat_kepemilikan is
  'Riwayat perubahan kepemilikan bidang dalam format JSON array.';
comment on column public.bangunan_rumah.jenis_bangunan is
  'Jenis footprint: hunian rumah tinggal atau bangunan umum/nonhunian.';
comment on column public.bangunan_rumah.detail_bangunan is
  'Spesifikasi fleksibel bangunan, disesuaikan dengan jenis bangunan.';

create or replace function private.validasi_tautan_kk_hanya_rumah_tinggal()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_jenis_bangunan text;
begin
  select b.jenis_bangunan
    into v_jenis_bangunan
  from public.bangunan_rumah b
  where b.id = new.bangunan_id
    and b.desa_id = new.desa_id;

  if v_jenis_bangunan is distinct from 'rumah_tinggal' then
    raise exception 'Tautan Kartu Keluarga hanya dapat dibuat untuk bangunan berjenis Rumah Tinggal.';
  end if;

  return new;
end;
$function$;

drop trigger if exists bangunan_rumah_kk_only_residential on public.bangunan_rumah_kartu_keluarga;
create trigger bangunan_rumah_kk_only_residential
before insert or update of bangunan_id, desa_id
on public.bangunan_rumah_kartu_keluarga
for each row
execute function private.validasi_tautan_kk_hanya_rumah_tinggal();

create or replace function private.jaga_jenis_bangunan_dengan_kk_aktif()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.jenis_bangunan is distinct from old.jenis_bangunan
     and new.jenis_bangunan <> 'rumah_tinggal'
     and exists (
       select 1
       from public.bangunan_rumah_kartu_keluarga relasi
       where relasi.desa_id = old.desa_id
         and relasi.bangunan_id = old.id
         and relasi.berlaku_sampai is null
     ) then
    raise exception 'Bangunan masih memiliki tautan KK aktif. Akhiri relasi KK terlebih dahulu sebelum mengubah jenis bangunan.';
  end if;

  return new;
end;
$function$;

drop trigger if exists bangunan_rumah_guard_jenis_bangunan on public.bangunan_rumah;
create trigger bangunan_rumah_guard_jenis_bangunan
before update of jenis_bangunan
on public.bangunan_rumah
for each row
execute function private.jaga_jenis_bangunan_dengan_kk_aktif();

revoke all on function private.validasi_tautan_kk_hanya_rumah_tinggal() from public, anon, authenticated;
revoke all on function private.jaga_jenis_bangunan_dengan_kk_aktif() from public, anon, authenticated;
