# Workflow OS 2.0 — Integrasi lokal Sukarami

## Batas perubahan

Redesign berjalan pada project utama dengan Supabase yang sudah dikonfigurasi lokal. Implementasi UI (mode, shell, navigasi, style workspace, dua jalur workflow, pengaturan tampilan, dan recovery) tidak menambah kebutuhan tabel atau mengubah operasi database. Operasi workflow, mandat, pengelolaan akun, peta, RLS, dan audit trail tetap memakai route/RPC yang sudah ada.

File `.env.local` dipertahankan dan tidak pernah ditambahkan ke Git. Tidak ada nilai environment rahasia yang disalin dari clone Extreme Design. Startup development memakai `npx next dev` secara langsung, bukan lifecycle `npm run dev`; script `predev` project yang membangun indeks Help Desk tidak perlu dijalankan, dan startup tidak menjalankan migration atau seed.

## Backup sebelum integrasi

- Branch kerja: `feat/workflow-os-local-integration`.
- Branch cadangan sebelum perubahan: `backup/pre-workflow-os-redesign-20261211`, menunjuk commit `b2f85ee`.
- Perubahan tracked dan untracked yang sudah ada sebelum integrasi disimpan di Git stash `pre-workflow-os-redesign-20261211`, lalu dipulihkan ke working tree. Jangan hapus stash sampai pemilik perubahan menyatakan checkpoint tidak diperlukan.
- Source Extreme Design yang dipilih: commit `66aa003`.
- Tidak ada file publik/CMS yang ditimpa dari clone. `globals.css`, layout utama, editor surat, manager tanda tangan/mandat, akun warga, dan pekerjaan GIS lokal dipertahankan; integrasi shell dan CSS dilakukan terpilih.

## Kompatibilitas Supabase

Pemeriksaan production hanya membaca metadata schema dan migration history melalui Supabase MCP. Tidak ada query yang membaca isi data warga atau akun. Project ref yang diperiksa cocok dengan host Supabase di `.env.local`; nama proyek di konsol adalah `database_sekolah`, sedangkan schema berisi model desa Sukarami.

| Kategori | Permukaan | Status |
|---|---|---|
| A — UI only | Mode Classic/Workflow OS, top navigation, shortcut pencarian, style halaman, dual workflow lane, reset layout, recovery | Tidak perlu migration; pilihan layout hanya di browser. |
| B — kompatibel dengan schema yang diperiksa | Dashboard permohonan/surat/mandat, akun warga, administrasi, demografi, **Peta Kependudukan & Rumah Tertaut**, serta Peta Google & Data Persil | Tabel dan kolom yang dipakai pada halaman ini tersedia di schema; RPC penandatanganan, mandat, portal, dan peta yang dipakai juga tersedia. Kedua workspace peta tetap terpisah dan dapat diakses. |
| C — perlu migration | Perubahan yang belum ditemukan objeknya di schema production | Tidak ada perubahan database baru dari integrasi UI ini. Jika fitur berikutnya membutuhkan objek baru, migration harus diuji lokal dan persetujuan production diminta terpisah. |

Metadata memastikan objek inti seperti `permohonan_layanan`, `surat_terbit`, `templat_surat`, `alur_penandatanganan_surat`, `riwayat_penandatanganan_surat`, `mandat_penandatangan_surat`, `pengaitan_akun_penduduk`, `bangunan_blok`, `bangunan_rumah`, `peta_jalan_node`, `peta_jalan_kebutuhan`, administrasi dan statistik tersedia. Kolom verifikasi akun warga, konfigurasi desa, gaya blok rumah, serta mandat pada workflow penandatanganan yang dipakai code juga tersedia.

RLS aktif pada tabel yang diperiksa: permohonan, surat, alur tanda tangan, pengaitan akun warga, elemen peta, blok dan bangunan rumah. Tidak ada policy, grant, Auth, Storage, trigger, atau data yang diubah.

Migration GIS incremental yang sudah berada di working tree dipertahankan sebagai perubahan lokal. Migration history server mencatat migration bernama sama untuk fitur GIS, tetapi beberapa nomor versinya berbeda dari nama file lokal. Karena itu jangan jalankan `db push`, `migration repair`, reset, seed, atau migration lain ke production dari working tree ini. UI tidak bergantung pada menjalankan file migration tersebut saat startup.

## Classic Mode, reset, dan recovery

- Default runtime internal adalah `workflow-os` melalui `NEXT_PUBLIC_INTERNAL_UI_MODE`.
- Pilihan pengguna tersimpan pada `localStorage` dan tidak mengubah akun atau data.
- **Pengaturan → Sistem → Tampilan & Layout** menyediakan Classic Mode dan Workflow OS 2.0.
- Reset hanya menghapus kunci layout, filter, tabel, workspace, dan preferensi visual lokal; tidak menyentuh sesi Auth atau database.
- Recovery tersedia pada `src/app/perangkat/error.tsx`, boundary segmen, dan `src/app/global-error.tsx`.
- Buka `/perangkat/dashboard?ui_mode=classic` untuk memaksa Classic saat troubleshooting. Pemilihan mode berikutnya melepas query override dan menyimpan pilihan pengguna.
- Pulih ke checkpoint Git dengan branch cadangan atau `git stash apply 'stash@{0}'`; ini tidak melibatkan database.

## Pengujian dan batas

- `npm run typecheck`: PASS.
- `npx next build`: PASS; route utama dan API terkompilasi. Build dipanggil langsung agar tidak mengeksekusi `prebuild` pembuat indeks.
- ESLint targeted untuk file redesign: PASS.
- ESLint `src/app`, `src/lib`, `src/types`: tidak ada error; terdapat 13 warning `<img>` di halaman publik.
- ESLint `src/components/perangkat`: 8 error hook dan 1 warning pada komponen existing (`notification-settings-manager`, `population-map-canvas`, `population-map`, `service-template-manager`, `signing-manager`). Komponen tersebut tidak diubah oleh integrasi UI ini; sebagian memang sudah memiliki perubahan lokal sebelumnya.
- ESLint untuk folder komponen lain: 2 error hook di `alamat-indonesia-field.tsx` serta warning gambar/aksesibilitas lama.
- `npm run lint -- --no-warn-ignored`: proses Node kehabisan heap setelah batas dinaikkan ke 8 GB. Karena itu lint penuh belum lulus.
- `http://localhost:3001/perangkat/login`: HTTP 200.
- `http://localhost:3001/perangkat/dashboard`: HTTP 307 tanpa sesi, diarahkan ke login seperti yang diharapkan.

Tidak ada mutasi database dipakai untuk pengujian. Login dengan akun asli dan transaksi permohonan, aktivasi/reset akun, tanda tangan, unggah file, serta operasi GIS terhadap data asli tidak diuji; pengguna dapat masuk sendiri dan memeriksa aplikasi. Preview browser tidak membaca atau menampilkan data warga dalam pemeriksaan ini.

Tidak ada deployment, push remote, migration production, seed production, atau perubahan data production dalam pekerjaan ini.
