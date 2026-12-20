
create table if not exists public.pengaduan_masyarakat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_pengaduan text not null,
  pelapor_penduduk_id uuid references public.penduduk(id) on delete set null,
  pelapor_auth_user_id uuid references auth.users(id) on delete set null,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  kategori_pengaduan text not null,
  judul_pengaduan text not null,
  isi_pengaduan text not null,
  lokasi_kejadian text,
  lampiran_path text,
  tingkat_kerahasiaan text not null default 'terbatas' check (tingkat_kerahasiaan in ('publik','terbatas','rahasia')),
  status_pengaduan text not null default 'diterima'
    check (status_pengaduan in ('diterima','diverifikasi','ditugaskan','ditindaklanjuti','menunggu_pelapor','selesai','ditolak')),
  petugas_penanggung_jawab uuid references public.pengguna(id) on delete set null,
  tanggal_selesai timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_pengaduan)
);

create table if not exists public.tindak_lanjut_pengaduan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pengaduan_id uuid not null references public.pengaduan_masyarakat(id) on delete cascade,
  petugas_id uuid references public.pengguna(id) on delete set null,
  jenis_tindak_lanjut text not null,
  uraian_tindak_lanjut text not null,
  status_hasil text,
  lampiran_path text,
  dapat_dilihat_pelapor boolean not null default false,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.pengumuman_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  judul text not null,
  slug text not null,
  isi text not null,
  ringkasan text,
  gambar_path text,
  prioritas text not null default 'normal' check (prioritas in ('normal','penting','mendesak')),
  mulai_tayang timestamptz,
  berakhir_tayang timestamptz,
  status_publikasi text not null default 'draf' check (status_publikasi in ('draf','terjadwal','terbit','arsip')),
  dibuat_oleh uuid references auth.users(id) on delete set null,
  diterbitkan_oleh uuid references auth.users(id) on delete set null,
  diterbitkan_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, slug)
);

create table if not exists public.kategori_berita (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nama_kategori text not null,
  slug text not null,
  uraian text,
  urutan integer not null default 0,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  unique (desa_id, slug)
);

create table if not exists public.berita_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kategori_berita_id uuid references public.kategori_berita(id) on delete set null,
  judul text not null,
  slug text not null,
  ringkasan text,
  isi text not null,
  gambar_utama_path text,
  penulis text,
  sumber_informasi text,
  status_publikasi text not null default 'draf' check (status_publikasi in ('draf','terjadwal','terbit','arsip')),
  jadwal_tayang timestamptz,
  diterbitkan_pada timestamptz,
  dibuat_oleh uuid references auth.users(id) on delete set null,
  diterbitkan_oleh uuid references auth.users(id) on delete set null,
  jumlah_dilihat bigint not null default 0,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, slug)
);

create table if not exists public.dokumen_publik (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  judul_dokumen text not null,
  kategori_dokumen text,
  nomor_dokumen text,
  tanggal_dokumen date,
  uraian text,
  file_path text not null,
  tipe_mime text,
  ukuran_byte bigint,
  tingkat_akses text not null default 'publik' check (tingkat_akses in ('publik','terbatas')),
  status_publikasi text not null default 'terbit' check (status_publikasi in ('draf','terbit','arsip')),
  diunggah_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.permohonan_informasi_publik (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_permohonan text not null,
  nama_pemohon text not null,
  identitas_pemohon text,
  alamat_pemohon text,
  email_pemohon text,
  telepon_pemohon text,
  rincian_informasi text not null,
  tujuan_penggunaan text,
  cara_penyampaian text,
  tanggal_permohonan date not null default current_date,
  batas_jawaban date,
  status_permohonan text not null default 'diterima'
    check (status_permohonan in ('diterima','diproses','dikabulkan','ditolak','keberatan','selesai')),
  alasan_penolakan text,
  jawaban text,
  dokumen_jawaban_path text,
  petugas_id uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_permohonan)
);

create table if not exists public.halaman_website (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  judul_halaman text not null,
  slug text not null,
  ringkasan text,
  isi_halaman text not null,
  gambar_utama_path text,
  metadata_seo jsonb not null default '{}'::jsonb,
  status_publikasi text not null default 'draf' check (status_publikasi in ('draf','terjadwal','terbit','arsip')),
  jadwal_tayang timestamptz,
  diterbitkan_pada timestamptz,
  dibuat_oleh uuid references auth.users(id) on delete set null,
  diperbarui_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, slug)
);

create table if not exists public.galeri_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  judul_media text,
  jenis_media text not null default 'foto' check (jenis_media in ('foto','video')),
  file_path text not null,
  gambar_pratinjau_path text,
  keterangan text,
  tanggal_kegiatan date,
  kategori text,
  tampil_di_website boolean not null default true,
  urutan integer not null default 0,
  diunggah_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.produk_hukum (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  peraturan_desa_id uuid references public.peraturan_desa(id) on delete set null,
  keputusan_kepala_desa_id uuid references public.keputusan_kepala_desa(id) on delete set null,
  jenis_produk_hukum text not null,
  nomor_produk_hukum text,
  tahun smallint,
  judul text not null,
  tentang text,
  tanggal_penetapan date,
  file_path text,
  status_publikasi text not null default 'terbit' check (status_publikasi in ('draf','terbit','arsip')),
  dibuat_pada timestamptz not null default now(),
  check (num_nonnulls(peraturan_desa_id, keputusan_kepala_desa_id) <= 1)
);

create table if not exists public.menu_website (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  menu_induk_id uuid references public.menu_website(id) on delete set null,
  label_menu text not null,
  tautan text,
  jenis_tautan text not null default 'internal' check (jenis_tautan in ('internal','eksternal','halaman')),
  ikon text,
  urutan integer not null default 0,
  buka_tab_baru boolean not null default false,
  tampil boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.pengaturan_website (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kunci_pengaturan text not null,
  nilai_pengaturan jsonb not null default '{}'::jsonb,
  kelompok_pengaturan text,
  keterangan text,
  diperbarui_oleh uuid references auth.users(id) on delete set null,
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kunci_pengaturan)
);

create table if not exists public.banner_website (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  judul_banner text,
  subjudul_banner text,
  gambar_path text not null,
  tautan_tujuan text,
  teks_tombol text,
  posisi_tampilan text not null default 'hero',
  titik_fokus_x numeric(5,2) not null default 50 check (titik_fokus_x between 0 and 100),
  titik_fokus_y numeric(5,2) not null default 20 check (titik_fokus_y between 0 and 100),
  aktif boolean not null default true,
  urutan integer not null default 0,
  mulai_tayang timestamptz,
  akhir_tayang timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.riwayat_publikasi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nama_tabel_sumber text not null,
  sumber_id uuid not null,
  tindakan text not null check (tindakan in ('dibuat','diperbarui','diterbitkan','ditarik','diarsipkan')),
  status_sebelumnya text,
  status_baru text,
  catatan text,
  dilakukan_oleh uuid references auth.users(id) on delete set null,
  dilakukan_pada timestamptz not null default now()
);

create table if not exists public.catatan_audit (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid references public.desa(id) on delete set null,
  auth_user_id uuid references auth.users(id) on delete set null,
  pengguna_id uuid references public.pengguna(id) on delete set null,
  tindakan text not null,
  nama_tabel text,
  data_id uuid,
  data_sebelum jsonb,
  data_sesudah jsonb,
  alasan text,
  alamat_ip inet,
  informasi_perangkat jsonb not null default '{}'::jsonb,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.catatan_akses (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid references public.desa(id) on delete set null,
  auth_user_id uuid references auth.users(id) on delete set null,
  jenis_akses text not null,
  sumber_akses text,
  hasil_akses text not null,
  alamat_ip inet,
  informasi_perangkat jsonb not null default '{}'::jsonb,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.kebijakan_penyimpanan_data (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid references public.desa(id) on delete cascade,
  nama_kebijakan text not null,
  nama_tabel text not null,
  masa_simpan_hari integer not null check (masa_simpan_hari >= 0),
  tindakan_setelah_masa_simpan text not null
    check (tindakan_setelah_masa_simpan in ('arsip','anonimisasi','hapus','tinjau_manual')),
  aktif boolean not null default true,
  uraian text,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.permohonan_hak_data_pribadi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pemohon_auth_user_id uuid references auth.users(id) on delete set null,
  pemohon_penduduk_id uuid references public.penduduk(id) on delete set null,
  jenis_permohonan text not null
    check (jenis_permohonan in ('akses','perbaikan','pembaruan','penghapusan','pembatasan','keberatan')),
  uraian_permohonan text not null,
  bukti_identitas_path text,
  status_permohonan text not null default 'diterima'
    check (status_permohonan in ('diterima','verifikasi','diproses','disetujui','ditolak','selesai')),
  tanggapan text,
  petugas_id uuid references public.pengguna(id) on delete set null,
  tanggal_diselesaikan timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.koneksi_integrasi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nama_integrasi text not null,
  penyedia text not null,
  jenis_integrasi text,
  alamat_layanan text,
  referensi_rahasia_vault uuid,
  konfigurasi_publik jsonb not null default '{}'::jsonb,
  aktif boolean not null default false,
  status_koneksi text not null default 'belum_diuji'
    check (status_koneksi in ('belum_diuji','terhubung','terputus','bermasalah')),
  terakhir_diuji_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, nama_integrasi)
);

create table if not exists public.antrean_integrasi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  koneksi_integrasi_id uuid references public.koneksi_integrasi(id) on delete set null,
  jenis_peristiwa text not null,
  muatan jsonb not null default '{}'::jsonb,
  status_antrean text not null default 'menunggu'
    check (status_antrean in ('menunggu','diproses','berhasil','gagal','dibatalkan')),
  jumlah_percobaan integer not null default 0,
  batas_percobaan integer not null default 5,
  jadwal_proses timestamptz not null default now(),
  diproses_pada timestamptz,
  selesai_pada timestamptz,
  pesan_kesalahan text,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.catatan_pencadangan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid references public.desa(id) on delete cascade,
  jenis_pencadangan text not null,
  lokasi_penyimpanan text,
  nama_berkas text,
  ukuran_byte bigint,
  checksum text,
  status_pencadangan text not null default 'dimulai'
    check (status_pencadangan in ('dimulai','berhasil','gagal','dipulihkan')),
  dimulai_pada timestamptz not null default now(),
  selesai_pada timestamptz,
  dilakukan_oleh uuid references auth.users(id) on delete set null,
  catatan text
);

create table if not exists public.pengaturan_sistem (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid references public.desa(id) on delete cascade,
  kunci_pengaturan text not null,
  nilai_pengaturan jsonb not null default '{}'::jsonb,
  kelompok_pengaturan text,
  rahasia boolean not null default false,
  keterangan text,
  diperbarui_oleh uuid references auth.users(id) on delete set null,
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kunci_pengaturan)
);

-- Hak akses awal dan peran operasional dasar.
insert into public.peran (kode_peran, nama_peran, uraian, peran_bawaan)
values
 ('administrator_platform','Administrator Platform','Pengelolaan teknis dan konfigurasi lintas modul',true),
 ('kepala_desa','Kepala Desa','Pimpinan dan pengesahan kebijakan desa',true),
 ('sekretaris_desa','Sekretaris Desa','Koordinasi administrasi dan perangkat desa',true),
 ('kasi_pemerintahan','Kasi Pemerintahan','Administrasi pemerintahan dan kependudukan',true),
 ('kasi_kesejahteraan','Kasi Kesejahteraan','Pembangunan dan kesejahteraan masyarakat',true),
 ('kaur_keuangan','Kaur Keuangan','Pengelolaan keuangan desa',true),
 ('kaur_umum','Kaur Umum','Administrasi umum, arsip dan aset',true),
 ('operator_desa','Operator Desa','Pengelolaan data dan layanan operasional',true),
 ('petugas_pelayanan','Petugas Pelayanan','Pemrosesan permohonan pelayanan',true),
 ('kepala_dusun','Kepala Dusun','Verifikasi dan pelayanan tingkat dusun',true),
 ('ketua_rw','Ketua RW','Verifikasi wilayah RW',true),
 ('ketua_rt','Ketua RT','Verifikasi wilayah RT',true),
 ('bpd','BPD','Akses informasi sesuai kewenangan',true),
 ('masyarakat','Masyarakat','Pengajuan dan pemantauan layanan milik sendiri',true)
on conflict (kode_peran) do nothing;

insert into public.hak_akses (kode_hak, modul, nama_hak, uraian)
select m.modul || '.' || a.aksi,
       m.modul,
       case a.aksi when 'baca' then 'Melihat ' else 'Mengelola ' end || m.label,
       case a.aksi when 'baca' then 'Hak membaca data modul ' else 'Hak membuat, mengubah dan menghapus data modul ' end || m.label
from (values
 ('dashboard','dashboard'),('kependudukan','kependudukan'),('pelayanan','pelayanan'),
 ('administrasi','administrasi umum'),('surat','surat dan arsip'),('aparatur','aparatur'),
 ('pembangunan','pembangunan'),('keuangan','keuangan'),('aset','aset'),
 ('sosial','sosial dan kemasyarakatan'),('pengaduan','pengaduan'),
 ('informasi','informasi publik'),('laporan','laporan'),('pengaturan','pengaturan'),
 ('akses','pengguna dan hak akses'),('audit','audit'),('integrasi','integrasi'),
 ('pencadangan','pencadangan'),('privasi','data pribadi')
) as m(modul,label)
cross join (values ('baca'),('kelola')) as a(aksi)
on conflict (kode_hak) do nothing;

insert into public.hak_akses (kode_hak, modul, nama_hak, uraian)
values
 ('pelayanan.persetujuan','pelayanan','Menyetujui permohonan','Persetujuan atau penolakan layanan'),
 ('pelayanan.penerbitan','pelayanan','Menerbitkan surat','Penerbitan dan pengesahan surat')
on conflict (kode_hak) do nothing;

insert into public.peran_hak_akses (peran_id, hak_akses_id)
select r.id, h.id
from public.peran r cross join public.hak_akses h
where r.kode_peran = 'administrator_platform'
on conflict (peran_id, hak_akses_id) do nothing;

-- Administrator desa awal memperoleh hak administrasi penuh dalam desa yang ditugaskan.
insert into public.peran_hak_akses (peran_id, hak_akses_id)
select r.id, h.id
from public.peran r
cross join public.hak_akses h
where r.kode_peran = 'kepala_desa'
  and h.kode_hak in (
    'dashboard.baca','kependudukan.baca','pelayanan.baca','pelayanan.persetujuan',
    'pelayanan.penerbitan','administrasi.baca','surat.baca','aparatur.baca',
    'pembangunan.baca','keuangan.baca','aset.baca','sosial.baca',
    'pengaduan.baca','informasi.baca','laporan.baca','audit.baca'
  )
on conflict (peran_id, hak_akses_id) do nothing;

insert into public.peran_hak_akses (peran_id, hak_akses_id)
select r.id, h.id
from public.peran r
cross join public.hak_akses h
where r.kode_peran = 'sekretaris_desa'
  and h.kode_hak in (
    'dashboard.baca','pelayanan.baca','administrasi.baca','administrasi.kelola',
    'surat.baca','surat.kelola','aparatur.baca','pembangunan.baca',
    'informasi.baca','informasi.kelola','laporan.baca'
  )
on conflict (peran_id, hak_akses_id) do nothing;
