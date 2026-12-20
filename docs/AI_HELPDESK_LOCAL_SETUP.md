# Pusat Bantuan AI Sukarami — Uji Lokal

## Model dan endpoint

- Provider: Groq Cloud API
- Model default: qwen/qwen3.8-27b
- Endpoint: https://api.groq.com/openai/v1/chat/completions
- API key hanya dibaca oleh server melalui environment variable GROQ_API_KEY.
- Versi uji coba menggunakan respons non-streaming dan tidak menyimpan riwayat chat.

## Menyiapkan kunci Groq di komputer lokal

1. Buat atau masuk ke akun Groq di https://console.groq.com/.
2. Buat API key di console Groq.
3. Buka file .env.local di workspace lokal.
4. Tambahkan:
   GROQ_API_KEY=isi_kunci_groq_di_sini
   GROQ_MODEL=qwen/qwen3.8-27b
5. Simpan file dan mulai ulang server Next.js.
6. Jangan kirim API key ke chat, jangan commit .env.local, dan jangan masukkan key dengan awalan NEXT_PUBLIC_.

File .env.example hanya memuat nama variabel dan placeholder, bukan kunci rahasia.

## Pengamanan versi uji coba

- Route API memeriksa sesi Supabase dan peran perangkat desa.
- Pertanyaan teknis (kode, SQL, database, API, RLS, migrasi, server, Git, dan deployment) dihentikan sebelum permintaan dikirim ke Groq.
- Pertanyaan yang berisi pola nomor identitas 16 digit dihentikan sebelum permintaan dikirim.
- Groq menerima hanya artikel panduan, potongan source code yang relevan, metadata struktur database terpilih, serta konteks live non-pribadi yang telah dibatasi. Seluruh repository dan seluruh isi database tidak dikirim sekaligus.
- Source index mengecualikan .env*, kredensial, folder build/dependensi, .git, CAD/recovery, file biner, dan blok SQL yang berisi operasi penulisan data.
- Database live dibaca menggunakan sesi Supabase pengguna, dibatasi dengan desa_id akun yang sedang login dan tetap tunduk pada RLS. Yang dibaca hanya jumlah rekaman dan nama referensi operasional non-pribadi; tidak ada pembacaan data identitas warga atau isi dokumen.
- Riwayat percakapan hanya berada di memori halaman browser dan dikirim terbatas untuk konteks jawaban. Riwayat tidak disimpan oleh aplikasi.
- Ada pembatasan sederhana 8 pertanyaan per menit per pengguna per instance server. Untuk produksi, ganti dengan rate limit terdistribusi.
- Tidak ada fungsi untuk mengubah database, mengubah source code, menjalankan migrasi, atau deployment.

## Empat lapis sumber pengetahuan

### 1. Panduan kerja
Panduan operasional yang telah diperiksa tersimpan di `src/lib/ai-helpdesk/knowledge.ts`. Ini adalah sumber utama untuk menjelaskan langkah yang harus dilakukan perangkat desa.

### 2. Source code repository
`build-helpdesk-source-index.mjs` memindai file sumber yang diizinkan pada:
- `src/` (halaman, komponen, API, library, dan fitur);
- `studio/schemaTypes/` serta konfigurasi Studio;
- `supabase/migrations/` untuk definisi struktur dan aturan database;
- dokumen Markdown dalam `docs/`;
- konfigurasi proyek yang diizinkan di root repository.

Pada snapshot uji lokal, pemindaian mencakup 258 file dan menghasilkan 2.265 potongan source code, dengan 7 potongan sensitif dan 182 blok SQL penulisan data dilewati. Angka akan berubah sesuai isi repository. Source code yang terpilih dibaca secara internal oleh model; source code tidak ditampilkan kepada petugas.

Folder `.env*`, `node_modules`, `.git`, `.next`, `public/`, `CAD_WORKSPACE/`, `_recovery/`, file biner, dan aset lokal tidak dipindai. File migration SQL hanya diindeks untuk pemahaman struktur; blok yang mengandung INSERT/COPY/UPDATE/DELETE dikecualikan.

### 3. Peta arsitektur kode
Indeks juga membentuk peta dependency statis dari 150 file: hubungan import antarfile, halaman dan komponen, referensi endpoint API, metode endpoint, serta nama tabel Supabase yang digunakan langsung oleh file. Saat pertanyaan masuk, sistem memilih file awal berdasarkan kecocokan topik, kemudian mengikuti hubungan import dan API untuk mengambil konteks dari file yang saling terhubung. Pada snapshot saat ini ditemukan 234 hubungan import, 11 hubungan pemanggilan API yang terdeteksi, dan 12 endpoint API.

Peta ini adalah analisis dependency statis, bukan jaminan bahwa semua pemanggilan dinamis berhasil terdeteksi. Hubungan yang tidak eksplisit dalam import atau string endpoint tetap perlu dikonfirmasi dari kode terkait.

### 4. Database Supabase
`src/lib/ai-helpdesk/generated-database-index.json` adalah snapshot metadata dari database Supabase aktif Desa Sukarami, bukan file buatan prompt. Snapshot berisi nama tabel, kolom, tipe, kunci utama, relasi, status RLS, fungsi, kebijakan, view, dan trigger. Snapshot saat ini mencatat 115 tabel, 1.499 kolom, 322 relasi foreign key unik, 110 fungsi, 145 kebijakan akses, 1 view, dan 126 trigger. Tidak ada isi baris penduduk yang dibaca ketika snapshot dibuat.

Setiap pertanyaan yang relevan juga dapat menjalankan pembacaan live yang dibatasi oleh sesi Supabase akun perangkat desa, `desa_id`, dan RLS. Pembacaan live hanya mengambil jumlah rekaman dan referensi non-pribadi seperti daftar layanan aktif, nama template aktif, dan nama layer peta. Data NIK, nama, alamat, KK, isi permohonan, surat, dan lampiran tidak dibaca atau dikirim ke Groq.

**Batas pembaruan database:** struktur di `generated-database-index.json` adalah snapshot yang perlu diperbarui ketika skema database berubah. Aplikasi tidak memiliki kredensial database admin atau koneksi PostgreSQL read-only untuk mengekstrak katalog skema secara otomatis pada setiap build. Pembacaan data live yang dibatasi di atas tetap berjalan menggunakan sesi pengguna. Jangan menambahkan service-role key ke client atau mengakali RLS untuk mengatasi keterbatasan ini.

## Memperbarui indeks

- Repository: jalankan `npm run helpdesk:index`. Perintah ini otomatis dijalankan sebelum `npm run dev` dan `npm run build`.
- Database schema: refresh `generated-database-index.json` dari katalog Supabase dengan akses administrasi baca-saja melalui proses terkontrol. Jangan membaca isi tabel warga untuk memperbarui katalog.

## Batasan pengetahuan

Indeks repository mencakup file sumber yang diizinkan di atas, bukan seluruh binary, aset desain, folder recovery, build, atau dependensi. Snapshot database memotret struktur pada waktu pembaruan terakhir. Pembacaan agregat live mengikuti izin RLS akun saat itu. Panduan prosedural yang baru harus tetap diverifikasi sebelum dianggap sebagai langkah operasional resmi.

## Menjalankan

Jalankan dari folder proyek dengan perintah npm run dev.

Buka http://localhost:3000/perangkat/helpdesk dan login menggunakan akun perangkat desa yang berhak. Jangan menguji dengan data penduduk asli.
