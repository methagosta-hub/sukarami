# PDF Generator dan Private Document Storage

**Status per 29 November 2026:** mesin PDF, route unduh privat, bucket privat, dan RLS terfokus untuk persuratan serta fasilitasi Dukcapil sudah disiapkan. Seluruh perubahan database dilakukan langsung dengan SQL dalam transaksi; tidak dibuat file migration, tidak ada perubahan bentuk tabel, dan tidak ada record dummy yang dihapus.

## Konfigurasi bucket aktif

- Nama bucket: `arsip-surat-private`
- Mode: **Private** (`public = false`)
- Batas file: 15 MiB
- MIME type: `application/pdf`
- Struktur object: `<desa_id>/<tahun>/<uuid>.pdf`
- Kolom metadata: `surat_terbit.file_path` dan `surat_terbit.hash_dokumen`
- Hash dokumen: SHA-256 dari PDF final
- Unduhan: route aplikasi membuat signed URL selama 90 detik, setelah memeriksa sesi, peran, desa, dan arsip.

Environment lokal telah diatur:

```env
SUPABASE_DOCUMENTS_BUCKET=arsip-surat-private
```

Untuk aset relatif seperti logo di template, isi `PDF_RENDER_BASE_URL` dengan origin aplikasi yang tepercaya. Di Vercel runtime dapat memakai `VERCEL_PROJECT_PRODUCTION_URL` atau `VERCEL_URL`. Di Windows, generator mendeteksi Chrome/Edge di lokasi standar; untuk instalasi lain gunakan `PDF_CHROMIUM_PATH`.

## Policy aktif untuk Storage

Hanya dua policy khusus dibuat pada `storage.objects`:

- `arsip_surat_pdf_insert_village_admin`: mengizinkan upload PDF untuk akun aktif dengan peran pengelola surat dan folder desa yang sesuai.
- `arsip_surat_pdf_select_village_admin`: mengizinkan baca/unduh PDF milik desa sendiri untuk peran yang sama.

Peran yang diizinkan: `administrator_platform`, `kepala_desa`, `sekretaris_desa`, `kasi_pemerintahan`, `operator_desa`, dan `petugas_pelayanan`.

Tidak dibuat policy UPDATE atau DELETE. PDF arsip tidak boleh ditimpa atau dihapus melalui akses aplikasi; PDF hasil TTE nantinya disimpan sebagai object baru.

## RLS pengguna dan peran

Policy uji coba `akses_uji_coba_pengguna_login` dihapus dari:
- `pengguna`
- `pengguna_peran`
- `peran`
- `hak_akses`
- `peran_hak_akses`
- `profil_pengguna`

Kebijakan baru membatasi pembacaan profil, pengubahan profil sendiri, pengelolaan penugasan peran, dan pemetaan hak akses hanya untuk administrator. Kolom `status_akun`, `desa_id`, `auth_user_id`, dan metadata tidak dapat diubah melalui hak kolom pengguna biasa.

Pengguna baru tidak otomatis menjadi administrator ketika tabel penugasan kosong. Administrator pertama harus disiapkan melalui proses provisioning tepercaya. Ini mencegah pembersihan data dummy yang tidak sengaja membuka kesempatan akun baru mengambil alih hak administrator.

Dua fungsi pemeriksaan peran ditempatkan di schema `private` yang tidak diekspos melalui Data API. Fungsi `private.has_active_village_role` menggunakan `SECURITY DEFINER`, `search_path` kosong, dan memeriksa `auth.uid()` terhadap pengguna, desa, penugasan aktif/masa berlaku, serta kode peran. Hak EXECUTE dibatasi ke role `authenticated`.

## RLS persuratan dan fasilitasi Dukcapil

Policy uji coba terbuka juga dihapus dan diganti dengan pemeriksaan desa serta peran pada tabel:
- `penduduk`
- `jenis_layanan`
- `persyaratan_layanan`
- `permohonan_layanan`
- `jawaban_formulir_permohonan`
- `riwayat_status_permohonan`
- `tindakan_persetujuan`
- `templat_surat`
- `versi_templat_surat`
- `surat_terbit`
- `surat_keluar`

Pemisahan peran:
- Petugas layanan dapat membaca data warga yang diperlukan, membuat/memproses permohonan, menyimpan checklist, melihat riwayat, membuat arsip surat, dan membaca register surat keluar.
- Pembaruan data penduduk dibatasi kepada administrator, kepala desa, sekretaris desa, kasi pemerintahan, dan operator desa.
- Pengelolaan template dan versi surat dibatasi kepada administrator, sekretaris desa, dan kasi pemerintahan. Route `/perangkat/templat-surat` kini memeriksa peran tersebut di server.
- Riwayat status dan tindakan persetujuan bersifat append-only dari aplikasi; tidak dibuat policy edit/hapus.
- Setiap relasi permohonan, penduduk, jenis layanan, template, versi, dan surat keluar diperiksa agar tetap dalam desa yang sama.

## Uji yang telah dijalankan

Simulasi RLS sebagai role `authenticated` dengan identitas administrator yang sudah ada menghasilkan:
- 1 profil pengguna terlihat.
- 1 penugasan peran terlihat.
- 14 peran global, 40 definisi hak akses, dan 67 pemetaan peran-hak akses terlihat.
- 1 penduduk, 2 jenis layanan, 1 persyaratan layanan, 4 template, dan 4 versi template terlihat pada desa.
- Pemeriksaan administrator desa menghasilkan `true`.
- Tidak ada policy uji coba `ALL true` yang tertinggal pada 17 tabel pengguna, persuratan, dan Dukcapil yang menjadi lingkup tahap ini.

Simulasi dengan identitas tanpa profil/peran menghasilkan nol baris untuk pengguna, penduduk, permohonan, template, versi, surat terbit, surat keluar, dan object Storage; pemeriksaan peran menghasilkan `false`.

Konfigurasi bucket diverifikasi sebagai private, 15 MiB, PDF-only; RLS pada `storage.objects` aktif dan dua policy di atas tercatat.

## Batas keamanan yang masih tersisa

Audit menemukan **71 tabel lain** di schema `public` yang masih memakai policy uji coba `akses_uji_coba_pengguna_login` dengan `ALL true`. Tabel-tabel tersebut berada di luar lingkup persuratan dan Dukcapil tahap ini, termasuk beberapa modul kependudukan, lampiran, administrasi, aset, dan website.

Karena itu, jangan masukkan data masyarakat nyata atau menganggap seluruh dashboard sudah aman untuk produksi. Modul-modul lain perlu audit dan RLS terpisah sebelum dipakai dengan data riil. Policy luas di luar lingkup ini sengaja tidak saya hapus massal karena dapat memutus modul dashboard lain yang masih sedang dibangun.

## Pengujian end-to-end yang masih diperlukan

Belum dilakukan upload dan unduhan HTTP end-to-end melalui sesi browser pengguna, dan belum ada PDF warga yang disimpan. Sebelum memasukkan data masyarakat, uji dengan PDF dummy:
1. Upload PDF dummy dari akun administrator.
2. Pastikan URL publik tanpa autentikasi tidak dapat membuka file.
3. Unduh melalui route dashboard; signed URL harus kedaluwarsa setelah 90 detik.
4. Uji akun tanpa peran, akun tidak aktif, dan akun dari desa lain.
5. Cocokkan hash SHA-256 file unduhan dengan `surat_terbit.hash_dokumen`.

## Batas tahap ini

Belum ada integrasi BSrE/TTE. PDF baru berstatus **belum ditandatangani**. Tidak ada data dummy yang dibersihkan. Tidak ada migration file atau migration history baru; perubahan policy, fungsi, dan bucket diterapkan langsung ke proyek Supabase dalam transaksi SQL.
