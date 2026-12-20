# Kandidat baseline database Sukarami

Status: **BLOCKED — metadata production tersedia; schema-only dump lengkap belum tersedia.**

Dokumen ini sengaja tidak berisi `baseline.sql` yang direka dari metadata parsial. Baseline yang dapat dipakai harus dibuat dari schema-only dump PostgreSQL terverifikasi, ditinjau untuk menghapus schema platform Supabase dan data/configuration, lalu berhasil direstore pada project lokal kosong.

## Bukti yang dikumpulkan

- Project produksi yang cocok dengan URL aplikasi ditemukan melalui konektor Supabase; pemeriksaan hanya membaca katalog dan riwayat migrasi.
- Metadata produksi: PostgreSQL 17.12; 116 tabel, 1 view, 112 function, 98 trigger, 149 policy; schema aplikasi `public` dan `private`; extension `pg_stat_statements`, `pgcrypto`, `plpgsql`, `postgis`, `supabase_vault`, dan `uuid-ossp`.
- `public.alur_penandatanganan_surat` ada di production dengan RLS aktif.
- Clean install repository gagal pada `20261129041334_harden_letter_signing_workflow.sql` karena relation `public.alur_penandatanganan_surat` belum ada. Sebelumnya dibutuhkan schema `private`; bootstrap schema temporer membuat migrasi berlanjut, namun tidak memperbaiki hilangnya tabel.
- Repository memiliki file `.sql.bak` yang tidak diterapkan CLI. Salah satunya mempunyai versi 20261202020745 yang juga tercatat di history production. File backup tidak otomatis dimasukkan ke sejarah clean install.

## Cara menghasilkan baseline berikutnya

1. Dapatkan akses schema-only dump production melalui koneksi Postgres read-only atau tooling Supabase yang dapat mengekspor DDL lengkap. Jangan gunakan service-role key sebagai pengganti password Postgres.
2. Simpan dump mentah di luar repository dengan akses terbatas. Hasilkan kandidat bersih terpisah dengan hanya schema aplikasi yang disetujui (`public`/`private`), objek aplikasi, grants dan policies; jangan salin schema Auth/Storage internal.
3. Verifikasi dump tidak berisi `COPY`, `INSERT`, nilai konfigurasi, secrets, akun, atau baris data.
4. Restore ke project Supabase Local TEST kosong dan bandingkan definisi objek dengan metadata katalog production.
5. Baru setelah lolos, pindahkan kandidat SQL yang ditinjau ke `supabase/baseline-candidate/baseline.sql`, isi manifest version/hash, dan buat synthetic seed khusus TEST.
6. Gunakan baseline untuk pembuatan project kosong. Jangan replay migrasi historis di atas baseline; pertahankan migration history lama sebagai arsip.

## Validasi lokal

Jalankan `validate-baseline.ps1 -ConnectionString <LOCAL_TEST_URL>` setelah baseline schema-only tersedia. Script menolak host remote, memastikan objek inti hadir dan RLS aktif, serta memeriksa extension inti. Script tidak menjalankan mutation.

## Yang belum bisa diverifikasi

Konektor metadata menyediakan kolom, constraints/FK, RLS state, daftar objek, dan riwayat migrasi, tetapi bukan definisi DDL lengkap sequence/index/function/RPC/trigger/view/policy/grants. Tidak ada password koneksi Postgres produksi yang tersedia secara aman di environment lokal untuk `pg_dump --schema-only`. Karena itu baseline runnable dan parity lengkap belum dibuat.
