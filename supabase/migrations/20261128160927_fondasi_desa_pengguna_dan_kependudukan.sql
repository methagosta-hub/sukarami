
create table if not exists public.desa (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  slug text not null unique,
  kode_desa text,
  alamat text,
  provinsi text,
  kabupaten text,
  kecamatan text,
  kode_pos text,
  telepon text,
  email text,
  nama_kepala_desa text,
  luas_wilayah_ha numeric(14,2),
  konfigurasi jsonb not null default '{}'::jsonb,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.wilayah_administratif (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  wilayah_induk_id uuid references public.wilayah_administratif(id) on delete set null,
  jenis_wilayah text not null check (jenis_wilayah in ('dusun','rw','rt')),
  kode_wilayah text,
  nama_wilayah text not null,
  ketua_nama text,
  ketua_telepon text,
  alamat_keterangan text,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, jenis_wilayah, kode_wilayah)
);

create table if not exists public.unit_kerja (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_unit text not null,
  nama_unit text not null,
  uraian text,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_unit)
);

create table if not exists public.jabatan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  unit_kerja_id uuid references public.unit_kerja(id) on delete set null,
  kode_jabatan text not null,
  nama_jabatan text not null,
  tingkat_jabatan smallint not null default 1,
  uraian_tugas text,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_jabatan)
);

create table if not exists public.pengguna (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  unit_kerja_id uuid references public.unit_kerja(id) on delete set null,
  nama_lengkap text not null,
  email_resmi text,
  nomor_telepon text,
  nip text,
  status_akun text not null default 'menunggu_verifikasi'
    check (status_akun in ('menunggu_verifikasi','aktif','nonaktif','ditangguhkan')),
  terakhir_masuk_pada timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.profil_pengguna (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pengguna_id uuid not null unique references public.pengguna(id) on delete cascade,
  foto_path text,
  tempat_lahir text,
  tanggal_lahir date,
  jenis_kelamin text check (jenis_kelamin in ('laki_laki','perempuan')),
  alamat text,
  tanda_tangan_path text,
  informasi_tambahan jsonb not null default '{}'::jsonb,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.perangkat_desa (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pengguna_id uuid not null references public.pengguna(id) on delete restrict,
  jabatan_id uuid references public.jabatan(id) on delete set null,
  nomor_sk_pengangkatan text,
  tanggal_pengangkatan date,
  tanggal_berakhir date,
  status_kepegawaian text not null default 'aktif'
    check (status_kepegawaian in ('aktif','cuti','nonaktif','berhenti')),
  catatan text,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, pengguna_id)
);

create table if not exists public.peran (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid references public.desa(id) on delete cascade,
  kode_peran text not null unique,
  nama_peran text not null,
  uraian text,
  peran_bawaan boolean not null default false,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table if not exists public.hak_akses (
  id uuid primary key default gen_random_uuid(),
  kode_hak text not null unique,
  modul text not null,
  nama_hak text not null,
  uraian text,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.pengguna_peran (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pengguna_id uuid not null references public.pengguna(id) on delete cascade,
  peran_id uuid not null references public.peran(id) on delete cascade,
  diberikan_oleh uuid references public.pengguna(id) on delete set null,
  berlaku_mulai timestamptz not null default now(),
  berlaku_sampai timestamptz,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  unique (desa_id, pengguna_id, peran_id)
);

create table if not exists public.peran_hak_akses (
  id uuid primary key default gen_random_uuid(),
  peran_id uuid not null references public.peran(id) on delete cascade,
  hak_akses_id uuid not null references public.hak_akses(id) on delete cascade,
  dibuat_pada timestamptz not null default now(),
  unique (peran_id, hak_akses_id)
);

create table if not exists public.penugasan_wilayah_pengguna (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pengguna_id uuid not null references public.pengguna(id) on delete cascade,
  wilayah_id uuid not null references public.wilayah_administratif(id) on delete cascade,
  jenis_penugasan text not null default 'verifikasi',
  berlaku_mulai date,
  berlaku_sampai date,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  unique (desa_id, pengguna_id, wilayah_id, jenis_penugasan)
);

create table if not exists public.penduduk (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  nik text,
  nama_lengkap text not null,
  nomor_kartu_keluarga text,
  tempat_lahir text,
  tanggal_lahir date,
  jenis_kelamin text check (jenis_kelamin in ('laki_laki','perempuan')),
  agama text,
  status_perkawinan text,
  pekerjaan text,
  pendidikan_terakhir text,
  kewarganegaraan text not null default 'WNI',
  alamat text,
  rt text,
  rw text,
  dusun text,
  nomor_telepon text,
  email text,
  status_penduduk text not null default 'aktif'
    check (status_penduduk in ('aktif','pindah','meninggal','tidak_diketahui')),
  tanggal_pindah date,
  tanggal_meninggal date,
  data_tambahan jsonb not null default '{}'::jsonb,
  dibuat_oleh uuid references auth.users(id) on delete set null,
  diperbarui_oleh uuid references auth.users(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, nik)
);

create table if not exists public.kartu_keluarga (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  wilayah_id uuid references public.wilayah_administratif(id) on delete set null,
  nomor_kk text not null,
  kepala_keluarga_id uuid references public.penduduk(id) on delete set null,
  alamat text,
  rt text,
  rw text,
  dusun text,
  tanggal_terbit date,
  status_kk text not null default 'aktif'
    check (status_kk in ('aktif','pindah','tidak_aktif')),
  dokumen_path text,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, nomor_kk)
);

create table if not exists public.anggota_keluarga (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kartu_keluarga_id uuid not null references public.kartu_keluarga(id) on delete cascade,
  penduduk_id uuid not null references public.penduduk(id) on delete restrict,
  hubungan_keluarga text not null,
  nomor_urut smallint,
  tanggal_mulai date,
  tanggal_akhir date,
  status_anggota text not null default 'aktif'
    check (status_anggota in ('aktif','keluar','meninggal')),
  dibuat_pada timestamptz not null default now(),
  unique (desa_id, kartu_keluarga_id, penduduk_id)
);

create table if not exists public.peristiwa_kependudukan (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  penduduk_id uuid not null references public.penduduk(id) on delete restrict,
  jenis_peristiwa text not null
    check (jenis_peristiwa in ('kelahiran','kematian','perkawinan','perceraian','pindah_masuk','pindah_keluar','perubahan_data','lainnya')),
  tanggal_peristiwa date not null,
  nomor_dokumen text,
  keterangan text,
  dokumen_path text,
  status_verifikasi text not null default 'menunggu'
    check (status_verifikasi in ('menunggu','terverifikasi','ditolak')),
  diverifikasi_oleh uuid references public.pengguna(id) on delete set null,
  diverifikasi_pada timestamptz,
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.riwayat_perubahan_penduduk (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  penduduk_id uuid not null references public.penduduk(id) on delete cascade,
  kolom_diubah text not null,
  nilai_sebelum jsonb,
  nilai_sesudah jsonb,
  alasan_perubahan text,
  diubah_oleh uuid references auth.users(id) on delete set null,
  diubah_pada timestamptz not null default now()
);

create table if not exists public.dokumen_penduduk (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  penduduk_id uuid not null references public.penduduk(id) on delete cascade,
  jenis_dokumen text not null,
  nomor_dokumen text,
  nama_file text,
  file_path text not null,
  tipe_mime text,
  ukuran_byte bigint,
  tanggal_dokumen date,
  tanggal_kedaluwarsa date,
  status_verifikasi text not null default 'menunggu'
    check (status_verifikasi in ('menunggu','valid','tidak_valid')),
  dibuat_pada timestamptz not null default now()
);

create table if not exists public.pengaitan_akun_penduduk (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  penduduk_id uuid not null references public.penduduk(id) on delete cascade,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  hubungan_pemohon text,
  status_verifikasi text not null default 'menunggu'
    check (status_verifikasi in ('menunggu','disetujui','ditolak','dicabut')),
  diverifikasi_oleh uuid references public.pengguna(id) on delete set null,
  diverifikasi_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  unique (penduduk_id),
  unique (auth_user_id)
);

insert into public.desa (nama, slug)
values ('Desa Sukarami', 'bandar-jaya')
on conflict (slug) do nothing;
