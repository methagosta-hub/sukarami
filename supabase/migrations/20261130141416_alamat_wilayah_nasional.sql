-- Standarisasi alamat wilayah nasional Indonesia.
-- Kode wilayah dan label disimpan sebagai snapshot JSONB agar alamat arsip tetap terbaca
-- walaupun sumber referensi wilayah berubah di masa mendatang.
-- Kolom alamat teks, RT/RW, dusun dan wilayah_id internal desa tetap dipertahankan.

alter table public.desa
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.penduduk
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.kartu_keluarga
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.profil_pengguna
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.permohonan_informasi_publik
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.data_posyandu
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.lembaga_kemasyarakatan
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.lokasi_pembangunan
  add column if not exists alamat_wilayah jsonb not null default '{}'::jsonb;

alter table public.kegiatan_masyarakat
  add column if not exists lokasi_wilayah jsonb not null default '{}'::jsonb;

alter table public.pengaduan_masyarakat
  add column if not exists lokasi_wilayah jsonb not null default '{}'::jsonb;

alter table public.usulan_masyarakat
  add column if not exists lokasi_wilayah jsonb not null default '{}'::jsonb;

alter table public.peristiwa_kependudukan
  add column if not exists alamat_asal_wilayah jsonb not null default '{}'::jsonb,
  add column if not exists alamat_tujuan_wilayah jsonb not null default '{}'::jsonb;

comment on column public.desa.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia: kode dan nama provinsi, kabupaten, kecamatan, desa, serta kode pos.';

comment on column public.penduduk.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia tempat tinggal penduduk. alamat/RT/RW/dusun tetap disimpan terpisah.';

comment on column public.kartu_keluarga.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia untuk alamat kartu keluarga. alamat/RT/RW/dusun tetap disimpan terpisah.';

comment on column public.profil_pengguna.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia untuk alamat domisili profil pengguna.';

comment on column public.permohonan_informasi_publik.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia untuk alamat pemohon informasi publik.';

comment on column public.data_posyandu.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia untuk lokasi posyandu.';

comment on column public.lembaga_kemasyarakatan.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia untuk alamat lembaga kemasyarakatan.';

comment on column public.lokasi_pembangunan.alamat_wilayah is
  'Snapshot wilayah nasional Indonesia untuk alamat lokasi pembangunan.';

comment on column public.kegiatan_masyarakat.lokasi_wilayah is
  'Snapshot wilayah nasional Indonesia untuk lokasi kegiatan masyarakat.';

comment on column public.pengaduan_masyarakat.lokasi_wilayah is
  'Snapshot wilayah nasional Indonesia untuk lokasi kejadian pengaduan.';

comment on column public.usulan_masyarakat.lokasi_wilayah is
  'Snapshot wilayah nasional Indonesia untuk lokasi usulan masyarakat.';

comment on column public.peristiwa_kependudukan.alamat_asal_wilayah is
  'Snapshot wilayah nasional Indonesia untuk alamat asal perpindahan/peristiwa.';

comment on column public.peristiwa_kependudukan.alamat_tujuan_wilayah is
  'Snapshot wilayah nasional Indonesia untuk alamat tujuan perpindahan/peristiwa.';


-- Sertakan snapshot wilayah nasional pada identitas warga terverifikasi dan saat permohonan dikirim.
-- Fungsi dipatch dari definisi database aktif untuk mempertahankan validasi/workflow yang sudah berjalan.
do $patch_portal_identity$
declare
  v_definition text;
  v_before text;
begin
  v_definition := pg_catalog.pg_get_functiondef('public.portal_identitas_saya()'::regprocedure);
  v_before := '''wilayah_id'', w.wilayah_id';
  if pg_catalog.strpos(v_definition, v_before) = 0 then
    raise exception 'Format portal_identitas_saya() berubah. Patch alamat_wilayah perlu ditinjau manual.';
  end if;
  v_definition := pg_catalog.replace(
    v_definition,
    v_before,
    '''wilayah_id'', w.wilayah_id,
      ''alamat_wilayah'', w.alamat_wilayah'
  );
  execute v_definition;
end;
$patch_portal_identity$;

do $patch_portal_snapshot$
declare
  v_definition text;
  v_before text;
begin
  v_definition := pg_catalog.pg_get_functiondef('public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text)'::regprocedure);
  v_before := '''alamat'', v_resident.alamat,';
  if pg_catalog.strpos(v_definition, v_before) = 0 then
    raise exception 'Format portal_kirim_permohonan() berubah. Patch alamat_wilayah perlu ditinjau manual.';
  end if;
  v_definition := pg_catalog.replace(
    v_definition,
    v_before,
    '''alamat'', v_resident.alamat,
      ''alamat_wilayah'', v_resident.alamat_wilayah,'
  );
  execute v_definition;
end;
$patch_portal_snapshot$;
