# AI Help Desk Sukarami — Fondasi Pengetahuan

Status: rancangan fondasi lokal. Belum mengubah runtime aplikasi, skema Supabase, atau deployment.

## Batas produk

AI Help Desk adalah asisten operasional untuk perangkat desa. Jawaban ditujukan kepada pengguna non-teknis dengan bahasa Indonesia sederhana, langkah bernomor, dan nama menu yang sama dengan dashboard.

AI boleh memanfaatkan pemahaman internal atas source code dan skema database untuk memastikan panduan sesuai perilaku aplikasi. Namun, pengetahuan teknis mentah tidak boleh ditampilkan atau diambil ke konteks percakapan perangkat desa.

## Dua ruang pengetahuan yang wajib dipisahkan

1. **OPERASIONAL (dapat diakses perangkat desa):** panduan penggunaan yang sudah diverifikasi, SOP, FAQ, alur pelayanan, cara membuat dan mencetak surat, Master Template, kependudukan, notifikasi, peta, dan modul dashboard lainnya.
2. **TEKNIS-INTERNAL (khusus tim IT berwenang):** peta source code, endpoint/API, skema tabel dan relasi, RLS, function, trigger, migrasi, konfigurasi, serta ringkasan diagnostik. Ruang ini tidak boleh menjadi sumber jawaban untuk akun perangkat desa.

Jangan menggabungkan kedua ruang tersebut hanya dengan prompt instruksi. Terapkan pemisahan retrieval dan pemeriksaan hak akses di server.

## Aturan jawaban perangkat desa

- Pertanyaan cara menggunakan fitur: jawab dengan panduan yang singkat, runtut, dan praktis.
- Pertanyaan tentang alur kerja: jelaskan langkah sesuai panduan operasional yang telah diverifikasi.
- Masalah yang masih dapat diselesaikan pengguna melalui menu/formulir: berikan langkah pemeriksaan non-teknis.
- Pertanyaan tentang source code, SQL, tabel/relasi, RLS, API, token, server, deployment, migrasi, atau perbaikan data: jangan menjelaskan solusi teknis. Arahkan kepada Administrator Sistem/Tim Teknis IT.
- Dugaan bug atau masalah yang tidak dapat diselesaikan melalui langkah pengguna: jangan menebak penyebab. Minta pengguna menghubungi Tim Teknis IT dan menyertakan nama halaman, langkah terakhir, waktu kejadian, serta tangkapan layar yang sudah menutupi data pribadi.
- Jika panduan terverifikasi belum tersedia atau AI tidak yakin: katakan belum memiliki panduan yang cukup; jangan mengarang langkah.

Pesan eskalasi standar:
> Kendala ini memerlukan pemeriksaan oleh Tim Teknis IT Sukarami. AI Help Desk hanya menangani panduan penggunaan dashboard dan tidak memberikan instruksi perubahan teknis. Silakan hubungi Administrator Sistem/Tim Teknis IT dengan menyertakan nama halaman dan uraian singkat kendala. Jangan kirim password, token, NIK, nomor KK, atau dokumen pribadi melalui chat.

## Sumber dan batas pengindeksan

**Sumber operasional awal:** halaman panduan internal `/perangkat/panduan`, label navigasi pada `src/components/perangkat/dashboard-shell.tsx`, serta halaman dan komponen yang benar-benar digunakan tiap modul. Konten operasional harus diverifikasi sebelum diterbitkan ke indeks operasional.

**Sumber teknis internal:** `src/app/perangkat`, `src/components/perangkat`, `src/lib`, dokumentasi proyek, migrasi Supabase, dan metadata skema live Supabase (nama tabel/kolom, tipe, PK/FK, RLS, function, trigger). Catat commit Git dan versi migrasi agar jawaban tidak mencampur versi.

**Jangan indeks:** file `.env*`, secret/API key/token, kredensial, isi tabel penduduk atau dokumen warga, file upload privat, `node_modules`, `.next`, `.git`, hasil build, dan arsip/recovery yang bukan sumber aktif. Jangan mengirim baris data pribadi ke penyedia AI.

## Arsitektur yang dituju

- Pengguna diautentikasi melalui sesi Supabase yang sudah digunakan dashboard.
- Server memeriksa peran dan mengklasifikasikan intent sebelum retrieval.
- Perangkat desa hanya mencari pada indeks OPERASIONAL.
- Indeks TEKNIS-INTERNAL tidak pernah tersedia untuk peran perangkat desa.
- Model AI dipanggil dari server; API key model tidak pernah berada di browser.
- Diagnostik untuk perangkat desa dibatasi pada status dan instruksi non-teknis yang aman.
- Tidak ada aksi tulis otomatis ke database, perubahan kode, migrasi, atau deployment.
- Jawaban menyertakan judul panduan/halaman sumber dan penanda versi pengetahuan.
- Pembaruan indeks dilakukan setelah perubahan kode/migrasi diverifikasi, bukan dengan membaca semua data produksi.

## Kondisi awal yang telah diverifikasi

- Repositori: `methagosta-hub/bandar-jaya`.
- Workspace lokal: branch `feat/homepage-website-publik`, commit `5a26b866e4f24ce8a0df3adea647635176aa44e2`.
- Stack: Next.js App Router, React, TypeScript, Supabase SSR/JS, dan Sanity.
- Workspace memakai Supabase project ref `bjsqpapffkyguiuyvtrs`; tabel `public.desa` mengidentifikasi `Desa Sukarami`, Kecamatan Sekayu, Kabupaten Musi Banyuasin.
- Inventaris live yang dibaca secara read-only: 115 tabel (114 public, 1 private). Tidak ada baris data pribadi yang diambil.
- Halaman `/perangkat/panduan` sudah tersedia dan menjadi titik awal knowledge base operasional.

## Tahapan implementasi

1. Buat inventaris codebase dan skema live yang terikat commit/migration version.
2. Susun panduan operasional per modul dari alur UI nyata; tandai sumber dan status verifikasinya.
3. Siapkan penyimpanan indeks terpisah untuk operasional dan teknis-internal.
4. Implementasikan server-side retrieval dan gerbang eskalasi berbasis peran.
5. Uji pertanyaan perangkat desa, pertanyaan teknis, dan percobaan meminta data pribadi.
6. Bangun UI Help Desk setelah gerbang keamanan dan kualitas jawaban lolos pengujian lokal.

Tidak ada migrasi database atau perubahan produksi pada tahap inventarisasi ini.
