
create table if not exists public.jenis_layanan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_layanan text not null,
  nama_layanan text not null,
  kelompok_layanan text not null default 'umum',
  deskripsi text,
  estimasi_hari_kerja smallint not null default 1,
  perlu_verifikasi_rt_rw boolean not null default false,
  dapat_diajukan_daring boolean not null default true,
  tampil_di_masyarakat boolean not null default true,
  aktif boolean not null default true,
  urutan integer not null default 0,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_layanan)
);

create table if not exists public.versi_jenis_layanan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_layanan_id uuid not null references public.jenis_layanan(id) on delete cascade,
  nomor_versi integer not null,
  berlaku_mulai date not null default current_date,
  berlaku_sampai date,
  catatan_perubahan text,
  diterbitkan boolean not null default false,
  dibuat_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  unique (jenis_layanan_id, nomor_versi)
);

create table if not exists public.persyaratan_layanan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_layanan_id uuid not null references public.jenis_layanan(id) on delete cascade,
  versi_jenis_layanan_id uuid references public.versi_jenis_layanan(id) on delete cascade,
  nama_persyaratan text not null,
  uraian text,
  wajib boolean not null default true,
  format_diizinkan text[] not null default array['pdf','jpg','jpeg','png']::text[],
  ukuran_maksimum_mb integer not null default 5,
  urutan integer not null default 0,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.kolom_formulir_layanan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_layanan_id uuid not null references public.jenis_layanan(id) on delete cascade,
  versi_jenis_layanan_id uuid references public.versi_jenis_layanan(id) on delete cascade,
  nama_kolom text not null,
  label_kolom text not null,
  tipe_input text not null
    check (tipe_input in ('teks','angka','tanggal','pilihan','centang','alamat','unggah','area_teks')),
  pilihan jsonb not null default '[]'::jsonb,
  nilai_bawaan jsonb,
  wajib_diisi boolean not null default false,
  petunjuk text,
  aturan_validasi jsonb not null default '{}'::jsonb,
  urutan integer not null default 0,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  unique (jenis_layanan_id, versi_jenis_layanan_id, nama_kolom)
);

create table if not exists public.alur_persetujuan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_layanan_id uuid references public.jenis_layanan(id) on delete cascade,
  nama_alur text not null,
  uraian text,
  berlaku_mulai date,
  berlaku_sampai date,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.tahapan_alur_persetujuan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  alur_persetujuan_id uuid not null references public.alur_persetujuan(id) on delete cascade,
  urutan_tahap smallint not null,
  nama_tahap text not null,
  peran_id uuid references public.peran(id) on delete set null,
  jabatan_id uuid references public.jabatan(id) on delete set null,
  wajib_persetujuan boolean not null default true,
  boleh_mengembalikan boolean not null default true,
  batas_waktu_jam integer,
  dibuat_pada timestamptz not null default now(),
  unique (alur_persetujuan_id, urutan_tahap)
);

create table if not exists public.permohonan_layanan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  kode_permohonan text not null,
  jenis_layanan_id uuid not null references public.jenis_layanan(id) on delete restrict,
  versi_jenis_layanan_id uuid references public.versi_jenis_layanan(id) on delete set null,
  pemohon_penduduk_id uuid references public.penduduk(id) on delete set null,
  pemohon_pengguna_id uuid references public.pengguna(id) on delete set null,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  diajukan_oleh uuid references auth.users(id) on delete set null,
  tanggal_pengajuan timestamptz not null default now(),
  status_permohonan text not null default 'diajukan'
    check (status_permohonan in ('draft','diajukan','verifikasi_rt_rw','verifikasi_desa','perlu_perbaikan','menunggu_persetujuan','disetujui','ditolak','pembuatan_dokumen','ditandatangani','diterbitkan','selesai','dibatalkan')),
  prioritas text not null default 'normal' check (prioritas in ('rendah','normal','tinggi','mendesak')),
  catatan_pemohon text,
  catatan_internal text,
  tanggal_selesai timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_permohonan)
);

create table if not exists public.jawaban_formulir_permohonan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  permohonan_id uuid not null references public.permohonan_layanan(id) on delete cascade,
  kolom_formulir_id uuid references public.kolom_formulir_layanan(id) on delete set null,
  nama_kolom text not null,
  nilai_jawaban jsonb,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (permohonan_id, nama_kolom)
);

create table if not exists public.lampiran_permohonan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  permohonan_id uuid not null references public.permohonan_layanan(id) on delete cascade,
  persyaratan_id uuid references public.persyaratan_layanan(id) on delete set null,
  nama_file text not null,
  file_path text not null,
  tipe_mime text,
  ukuran_byte bigint,
  status_verifikasi text not null default 'menunggu'
    check (status_verifikasi in ('menunggu','valid','tidak_valid')),
  catatan_verifikasi text,
  diverifikasi_oleh uuid references public.pengguna(id) on delete set null,
  diverifikasi_pada timestamptz,
  diunggah_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.tindakan_persetujuan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  permohonan_id uuid not null references public.permohonan_layanan(id) on delete cascade,
  tahapan_id uuid references public.tahapan_alur_persetujuan(id) on delete set null,
  petugas_id uuid references public.pengguna(id) on delete set null,
  tindakan text not null check (tindakan in ('disetujui','ditolak','dikembalikan','diteruskan','catatan')),
  catatan text,
  dilakukan_pada timestamptz not null default now(),
  alamat_ip inet
);

create table if not exists public.nomor_urut_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_layanan_id uuid references public.jenis_layanan(id) on delete set null,
  kode_klasifikasi text,
  tahun smallint not null,
  awalan_nomor text,
  akhiran_nomor text,
  nomor_terakhir bigint not null default 0 check (nomor_terakhir >= 0),
  pola_nomor text,
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_klasifikasi, tahun)
);

create table if not exists public.templat_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_layanan_id uuid references public.jenis_layanan(id) on delete set null,
  kode_templat text not null,
  nama_templat text not null,
  uraian text,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_templat)
);

create table if not exists public.versi_templat_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  templat_surat_id uuid not null references public.templat_surat(id) on delete cascade,
  nomor_versi integer not null,
  isi_templat text not null,
  konfigurasi_tampilan jsonb not null default '{}'::jsonb,
  berlaku_mulai date not null default current_date,
  diterbitkan boolean not null default false,
  dibuat_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  unique (templat_surat_id, nomor_versi)
);

create table if not exists public.surat_terbit (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  permohonan_id uuid references public.permohonan_layanan(id) on delete set null,
  templat_surat_id uuid references public.templat_surat(id) on delete set null,
  versi_templat_id uuid references public.versi_templat_surat(id) on delete set null,
  nomor_surat text not null,
  tanggal_surat date not null default current_date,
  perihal text,
  nama_penerima text,
  isi_final text,
  file_path text,
  hash_dokumen text,
  status_tanda_tangan text not null default 'belum_ditandatangani'
    check (status_tanda_tangan in ('belum_ditandatangani','ditandatangani','dibatalkan')),
  ditandatangani_oleh uuid references public.pengguna(id) on delete set null,
  ditandatangani_pada timestamptz,
  diterbitkan_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  unique (desa_id, nomor_surat)
);

create table if not exists public.riwayat_status_permohonan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  permohonan_id uuid not null references public.permohonan_layanan(id) on delete cascade,
  status_sebelumnya text,
  status_baru text not null,
  catatan text,
  diubah_oleh uuid references auth.users(id) on delete set null,
  diubah_pada timestamptz not null default now()
);

create table if not exists public.notifikasi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete cascade,
  pengguna_id uuid references public.pengguna(id) on delete cascade,
  judul text not null,
  pesan text not null,
  kategori text not null default 'informasi',
  tautan text,
  data jsonb not null default '{}'::jsonb,
  dibaca boolean not null default false,
  dibaca_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  check (auth_user_id is not null or pengguna_id is not null)
);

create table if not exists public.surat_masuk (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nomor_agenda text,
  nomor_surat text,
  tanggal_surat date,
  tanggal_diterima date not null default current_date,
  pengirim text not null,
  perihal text not null,
  ringkasan text,
  sifat_surat text not null default 'biasa' check (sifat_surat in ('biasa','penting','segera','rahasia')),
  file_path text,
  status text not null default 'baru' check (status in ('baru','didisposisikan','diproses','selesai','diarsipkan')),
  dicatat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, nomor_agenda)
);

create table if not exists public.surat_keluar (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nomor_agenda text,
  nomor_surat text,
  tanggal_surat date,
  tujuan text not null,
  perihal text not null,
  ringkasan text,
  file_path text,
  surat_terbit_id uuid references public.surat_terbit(id) on delete set null,
  status text not null default 'konsep' check (status in ('konsep','menunggu_persetujuan','disetujui','terkirim','diarsipkan')),
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, nomor_agenda)
);

create table if not exists public.disposisi_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  surat_masuk_id uuid references public.surat_masuk(id) on delete cascade,
  surat_keluar_id uuid references public.surat_keluar(id) on delete cascade,
  dari_pengguna_id uuid references public.pengguna(id) on delete set null,
  kepada_pengguna_id uuid references public.pengguna(id) on delete set null,
  instruksi text not null,
  batas_waktu date,
  status text not null default 'baru' check (status in ('baru','diterima','diproses','selesai')),
  ditindaklanjuti_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  check (num_nonnulls(surat_masuk_id, surat_keluar_id) = 1)
);

create table if not exists public.peraturan_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_peraturan text not null,
  nomor_peraturan text,
  tahun smallint,
  judul text not null,
  tentang text,
  tanggal_penetapan date,
  tanggal_pengundangan date,
  file_path text,
  status text not null default 'berlaku' check (status in ('rancangan','berlaku','diubah','dicabut')),
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.keputusan_kepala_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nomor_keputusan text,
  tahun smallint,
  judul text not null,
  tentang text,
  tanggal_penetapan date,
  file_path text,
  status text not null default 'berlaku' check (status in ('rancangan','berlaku','dicabut')),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.register_administrasi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_register text not null,
  nomor_register text,
  tanggal_pencatatan date not null default current_date,
  uraian text not null,
  referensi_tabel text,
  referensi_id uuid,
  data_register jsonb not null default '{}'::jsonb,
  dicatat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.musyawarah_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nomor_kegiatan text,
  jenis_musyawarah text not null,
  tema text not null,
  tanggal_mulai timestamptz not null,
  tanggal_selesai timestamptz,
  lokasi text,
  pimpinan text,
  notulen text,
  hasil_keputusan text,
  dokumen_path text,
  status text not null default 'rencana' check (status in ('rencana','berlangsung','selesai','dibatalkan')),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.peserta_musyawarah (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  musyawarah_id uuid not null references public.musyawarah_desa(id) on delete cascade,
  penduduk_id uuid references public.penduduk(id) on delete set null,
  nama_peserta text not null,
  unsur_peserta text,
  nomor_telepon text,
  hadir boolean not null default false,
  tanda_tangan_path text,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.absensi_perangkat_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  perangkat_desa_id uuid not null references public.perangkat_desa(id) on delete cascade,
  tanggal_absensi date not null,
  waktu_masuk timestamptz,
  waktu_pulang timestamptz,
  status_kehadiran text not null default 'hadir'
    check (status_kehadiran in ('hadir','izin','sakit','cuti','dinas_luar','alpa')),
  keterangan text,
  bukti_path text,
  dicatat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  unique (perangkat_desa_id, tanggal_absensi)
);

create table if not exists public.penugasan_perangkat_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  perangkat_desa_id uuid not null references public.perangkat_desa(id) on delete cascade,
  nama_penugasan text not null,
  uraian_tugas text,
  tanggal_mulai date,
  tenggat_waktu date,
  status_penugasan text not null default 'belum_dimulai'
    check (status_penugasan in ('belum_dimulai','berjalan','ditunda','selesai','dibatalkan')),
  prioritas text not null default 'normal' check (prioritas in ('rendah','normal','tinggi','mendesak')),
  hasil_penugasan text,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);
