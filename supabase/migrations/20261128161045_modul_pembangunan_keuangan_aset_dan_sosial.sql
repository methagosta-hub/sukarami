
create table if not exists public.rencana_pembangunan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_rencana text,
  nama_rencana text not null,
  periode_mulai smallint,
  periode_selesai smallint,
  dokumen_perencanaan text,
  status text not null default 'rancangan' check (status in ('rancangan','dibahas','disahkan','berjalan','selesai','dibatalkan')),
  ditetapkan_pada date,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.program_pembangunan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  rencana_pembangunan_id uuid references public.rencana_pembangunan(id) on delete set null,
  kode_program text,
  nama_program text not null,
  bidang text,
  tujuan text,
  indikator_kinerja text,
  tahun_anggaran smallint,
  pagu_indikatif numeric(18,2) not null default 0,
  sumber_dana text,
  status text not null default 'direncanakan' check (status in ('direncanakan','dianggarkan','berjalan','selesai','ditunda','dibatalkan')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.kegiatan_pembangunan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  program_pembangunan_id uuid references public.program_pembangunan(id) on delete set null,
  kode_kegiatan text,
  nama_kegiatan text not null,
  uraian text,
  volume numeric(18,3),
  satuan text,
  anggaran numeric(18,2) not null default 0,
  sumber_dana text,
  tanggal_mulai date,
  tanggal_target_selesai date,
  tanggal_realisasi_selesai date,
  penanggung_jawab text,
  status text not null default 'direncanakan' check (status in ('direncanakan','persiapan','berjalan','terhambat','selesai','dibatalkan')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.lokasi_pembangunan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kegiatan_pembangunan_id uuid not null references public.kegiatan_pembangunan(id) on delete cascade,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  nama_lokasi text,
  alamat_lokasi text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  keterangan text,
  dibuat_pada timestamptz not null default now(),
  check (latitude is null or latitude between -90 and 90),
  check (longitude is null or longitude between -180 and 180)
);

create table if not exists public.tahapan_pembangunan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kegiatan_pembangunan_id uuid not null references public.kegiatan_pembangunan(id) on delete cascade,
  nama_tahapan text not null,
  urutan_tahapan smallint not null,
  bobot_persen numeric(5,2) not null default 0 check (bobot_persen between 0 and 100),
  tanggal_rencana_mulai date,
  tanggal_rencana_selesai date,
  tanggal_realisasi_mulai date,
  tanggal_realisasi_selesai date,
  status text not null default 'belum_dimulai' check (status in ('belum_dimulai','berjalan','selesai','terhambat')),
  dibuat_pada timestamptz not null default now(),
  unique (kegiatan_pembangunan_id, urutan_tahapan)
);

create table if not exists public.progres_pembangunan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kegiatan_pembangunan_id uuid not null references public.kegiatan_pembangunan(id) on delete cascade,
  tahapan_pembangunan_id uuid references public.tahapan_pembangunan(id) on delete set null,
  tanggal_laporan date not null default current_date,
  progres_fisik_persen numeric(5,2) not null default 0 check (progres_fisik_persen between 0 and 100),
  progres_keuangan_persen numeric(5,2) not null default 0 check (progres_keuangan_persen between 0 and 100),
  realisasi_biaya numeric(18,2) not null default 0,
  uraian_pekerjaan text,
  kendala text,
  tindak_lanjut text,
  dilaporkan_oleh uuid references public.pengguna(id) on delete set null,
  diverifikasi_oleh uuid references public.pengguna(id) on delete set null,
  status_verifikasi text not null default 'menunggu' check (status_verifikasi in ('menunggu','diterima','perlu_perbaikan')),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.dokumentasi_pembangunan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kegiatan_pembangunan_id uuid not null references public.kegiatan_pembangunan(id) on delete cascade,
  progres_pembangunan_id uuid references public.progres_pembangunan(id) on delete set null,
  jenis_dokumentasi text not null default 'foto' check (jenis_dokumentasi in ('foto','video','dokumen')),
  nama_file text,
  file_path text not null,
  keterangan text,
  tanggal_dokumentasi date,
  diunggah_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.usulan_masyarakat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  penduduk_id uuid references public.penduduk(id) on delete set null,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  kode_usulan text,
  judul_usulan text not null,
  kategori_usulan text not null,
  uraian_usulan text not null,
  lokasi_usulan text,
  perkiraan_biaya numeric(18,2),
  lampiran_path text,
  status_usulan text not null default 'diajukan'
    check (status_usulan in ('diajukan','diverifikasi','diterima','ditolak','diprioritaskan','direalisasikan')),
  catatan_tindak_lanjut text,
  diproses_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.ringkasan_anggaran (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  tahun_anggaran smallint not null,
  jenis_anggaran text not null default 'apb_desa',
  sumber_dokumen text,
  pendapatan_anggaran numeric(18,2) not null default 0,
  belanja_anggaran numeric(18,2) not null default 0,
  pembiayaan_anggaran numeric(18,2) not null default 0,
  pendapatan_realisasi numeric(18,2) not null default 0,
  belanja_realisasi numeric(18,2) not null default 0,
  pembiayaan_realisasi numeric(18,2) not null default 0,
  catatan text,
  status text not null default 'rancangan' check (status in ('rancangan','ditetapkan','berjalan','ditutup')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, tahun_anggaran, jenis_anggaran)
);

create table if not exists public.program_anggaran (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  ringkasan_anggaran_id uuid not null references public.ringkasan_anggaran(id) on delete cascade,
  program_pembangunan_id uuid references public.program_pembangunan(id) on delete set null,
  kode_rekening text,
  nama_program text not null,
  bidang text,
  sumber_dana text,
  pagu_anggaran numeric(18,2) not null default 0,
  status text not null default 'aktif' check (status in ('aktif','ditunda','selesai','dibatalkan')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.realisasi_anggaran (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  program_anggaran_id uuid not null references public.program_anggaran(id) on delete cascade,
  tanggal_transaksi date not null,
  nomor_bukti text,
  uraian_transaksi text not null,
  jenis_realisasi text not null check (jenis_realisasi in ('pendapatan','belanja','pembiayaan')),
  nilai_realisasi numeric(18,2) not null check (nilai_realisasi >= 0),
  penerima_penyetor text,
  file_bukti_path text,
  dicatat_oleh uuid references public.pengguna(id) on delete set null,
  status_verifikasi text not null default 'menunggu' check (status_verifikasi in ('menunggu','terverifikasi','ditolak')),
  diverifikasi_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.kategori_aset (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_kategori text not null,
  nama_kategori text not null,
  uraian text,
  dibuat_pada timestamptz not null default now(),
  unique (desa_id, kode_kategori)
);

create table if not exists public.aset_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kategori_aset_id uuid references public.kategori_aset(id) on delete set null,
  kode_inventaris text not null,
  nama_aset text not null,
  jenis_aset text,
  lokasi_aset text,
  tanggal_perolehan date,
  sumber_perolehan text,
  nilai_perolehan numeric(18,2) not null default 0,
  jumlah numeric(18,3) not null default 1,
  satuan text,
  kondisi text not null default 'baik' check (kondisi in ('baik','rusak_ringan','rusak_berat','hilang')),
  status_kepemilikan text not null default 'milik_desa',
  dokumen_path text,
  keterangan text,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_inventaris)
);

create table if not exists public.mutasi_aset (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  aset_desa_id uuid not null references public.aset_desa(id) on delete cascade,
  jenis_mutasi text not null check (jenis_mutasi in ('pemindahan','penambahan','pengurangan','penghapusan','perubahan_kondisi')),
  tanggal_mutasi date not null default current_date,
  lokasi_asal text,
  lokasi_tujuan text,
  jumlah_mutasi numeric(18,3),
  nilai_mutasi numeric(18,2),
  alasan text,
  dokumen_path text,
  dicatat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.pemeliharaan_aset (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  aset_desa_id uuid not null references public.aset_desa(id) on delete cascade,
  tanggal_pemeliharaan date not null,
  jenis_pemeliharaan text not null,
  uraian text,
  biaya numeric(18,2) not null default 0,
  penyedia text,
  dokumen_path text,
  status text not null default 'direncanakan' check (status in ('direncanakan','dikerjakan','selesai','dibatalkan')),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.penilaian_kondisi_sosial_keluarga (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kartu_keluarga_id uuid references public.kartu_keluarga(id) on delete set null,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  tanggal_penilaian date not null default current_date,
  kategori_kondisi text,
  indikator jsonb not null default '{}'::jsonb,
  skor_total numeric(10,2),
  catatan_petugas text,
  dinilai_oleh uuid references public.pengguna(id) on delete set null,
  status_verifikasi text not null default 'menunggu' check (status_verifikasi in ('menunggu','terverifikasi','perlu_peninjauan')),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.program_sosial (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_program text,
  nama_program text not null,
  jenis_program text not null,
  penyelenggara text,
  sumber_dana text,
  tanggal_mulai date,
  tanggal_selesai date,
  kuota_penerima integer,
  kriteria_penerima jsonb not null default '{}'::jsonb,
  status text not null default 'direncanakan' check (status in ('direncanakan','dibuka','berjalan','selesai','ditutup')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.data_penerima_manfaat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  program_sosial_id uuid not null references public.program_sosial(id) on delete cascade,
  penduduk_id uuid references public.penduduk(id) on delete set null,
  kartu_keluarga_id uuid references public.kartu_keluarga(id) on delete set null,
  nomor_peserta text,
  tanggal_penetapan date,
  nilai_bantuan numeric(18,2),
  status_penerimaan text not null default 'diusulkan'
    check (status_penerimaan in ('diusulkan','diverifikasi','ditetapkan','disalurkan','ditolak','dibatalkan')),
  catatan text,
  dibuat_pada timestamptz not null default now(),
  unique (program_sosial_id, penduduk_id)
);

create table if not exists public.lembaga_kemasyarakatan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  jenis_lembaga text not null,
  nama_lembaga text not null,
  nomor_sk text,
  tanggal_sk date,
  alamat text,
  ketua_nama text,
  ketua_telepon text,
  status text not null default 'aktif' check (status in ('aktif','nonaktif')),
  dokumen_path text,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.kegiatan_masyarakat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  lembaga_id uuid references public.lembaga_kemasyarakatan(id) on delete set null,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  nama_kegiatan text not null,
  jenis_kegiatan text,
  deskripsi text,
  tanggal_mulai timestamptz,
  tanggal_selesai timestamptz,
  lokasi text,
  anggaran numeric(18,2) not null default 0,
  jumlah_peserta integer,
  dokumentasi_path text,
  status text not null default 'rencana' check (status in ('rencana','berlangsung','selesai','dibatalkan')),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.data_posyandu (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  nama_posyandu text not null,
  alamat text,
  nama_ketua text,
  nomor_telepon text,
  jadwal_kegiatan text,
  jumlah_kader integer not null default 0,
  fasilitas jsonb not null default '{}'::jsonb,
  status text not null default 'aktif' check (status in ('aktif','nonaktif')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);
