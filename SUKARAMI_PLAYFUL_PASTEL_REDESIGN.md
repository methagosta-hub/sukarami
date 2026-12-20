# Sukarami · Little Village, Big Dreams

Redesign lokal Playful Pastel Village pada checkout b058333, 20 Desember 2026. Belum dipush atau dideploy. Pemeriksaan penerimaan masih terbuka karena lint repositori dan ketersediaan konten.

## Sampul dan alur baca

![Sampul Sukarami](docs/sukarami/after-1366.jpg)

Sampul menempatkan judul HTML di langit, anak bermain layang-layang di kiri dan pesepeda di kanan. Komposisi vertikal disiapkan tersendiri. Ilustrasi adalah interpretasi artistik, bukan foto dokumentasi atau peta geografis. Header menggantikan dock bawah. Tiga pintasan mengarah ke statistik, berita dan galeri bila babnya ditampilkan. Urutan dan visibilitas dari Sanity tetap menentukan susunan. Pembatas organik melekat ke bab masing-masing.

Sanity memberikan judul Desa Sukarami. Kolom deskripsi, eyebrow dan dua CTA kosong sehingga dipakai teks cadangan dengan tujuan #profil dan /pelayanan. Jika profil disembunyikan, tautan cadangan menuju /profil-desa. Latar lama menampilkan tulisan Muara Teladan pada baseline. Ilustrasi lokal menggantikan latar hero dan grafik tidak lagi memakai foto hero. Pengaturan latar, posisi dan opacity hero lama tidak mengubah sampul ilustrasi. Gambar berita, tokoh, pemerintahan, galeri dan pengumuman tetap berasal dari CMS. Tidak ada angka demografi pengganti.

## Sistem dan inventaris

- src/app/(situs)/layout.tsx memasang PublicTheme, PublicToolbar, logo resmi, SampulPopup dan footer bersama. page.tsx tetap memanggil getHomepageContent dan getStatistikDemografiDesa. loading.tsx menyediakan status baca.
- public-shell.css mengatur token, fokus, font, navigasi dan sampul. public-content.css mengatur bab, daftar, detail, bagan, dialog serta footer. Boundary .theme-sukarami.village-os tidak memasang kelas di html atau body. Tidak ada perubahan pada globals.css, root layout, CSS portal atau dependensi paket.
- [Inventaris komponen dan status per file](SUKARAMI_COMPONENT_REDESIGN_MATRIX.md) mencakup folder branding, beranda, publik dan tata-letak. Baris B menunjukkan file bersama yang tidak diedit. File kode yang berubah terbatas pada grup (situs), components/beranda dan components/publik.
- Tipografi Fredoka variabel lokal untuk judul dan Plus Jakarta Sans existing untuk teks. public/themes/sukarami/fredoka-latin-wght-normal.woff2 dan LICENSE dari @fontsource-variable/fredoka 5.3.1 (OFL).
- Palet dasar butter #FFF0B3, vanilla #FFF9EB, peach #FFD5BD, pink #F8C8DC, lavender #DCCDF5, sky #C9E7FA, mint #CDEEDB, sage #B7D3A8, coral #F3A99B, terracotta #D99576, forest #355C48, charcoal #35423E.
- Sunshine Storybook memakai langit pagi, Cotton Candy Village kupu-kupu dan kabut merah muda, Little Forest Adventure pohon dan kebun, Rainbow Playground layang-layang dan langit pelangi, Lavender Dreamland bunga senja, Moonlight Story bulan dan bintang. Variasi memakai lanskap yang sama, lapisan langit, warna komponen, motif dan tempo berbeda. Kunci muara-teladan-public-theme dipertahankan, ID lama dipetakan. prefers-reduced-motion mematikan gerak dekoratif.
- public/themes/sukarami/ memuat panorama.webp (371452 byte), pagi.webp (194252 byte), tanam.webp (184930 byte), ketiganya ilustrasi generatif orisinal yang dikonversi ke WebP, serta ombak.svg dan kampung.svg buatan lokal. Lambang fallback /logo/logo_warna.svg berasal dari repo. Ikon SVG berada di src/components/publik/ikon-desa.tsx. Tidak diperlukan placeholder hero.

## Bukti visual

| Viewport | Sebelum | Sesudah |
|---|---|---|
| 390 × 844 | [Baseline](docs/sukarami/before-390.jpg) | [Hasil](docs/sukarami/after-390.jpg) |
| 768 × 1024 | [Baseline](docs/sukarami/before-768.jpg) | [Hasil](docs/sukarami/after-768.jpg) |
| 1366 × 768 | [Baseline](docs/sukarami/before-1366.jpg) | [Hasil](docs/sukarami/after-1366.jpg) |
| 1920 × 1080 | [Baseline](docs/sukarami/before-1920.jpg) | [Hasil](docs/sukarami/after-1920.jpg) |

[Beranda penuh desktop](docs/sukarami/beranda.jpg) · [Beranda penuh ponsel](docs/sukarami/beranda-390.jpg) · [Moonlight Story](docs/sukarami/malam.jpg). Sampul sesudah diambil dari build lokal. Beranda panjang dan pembanding modul menggunakan server dev sehingga ikon pengembangan Next bisa terlihat.

| Halaman HTTP 200 | Desktop | Ponsel |
|---|---|---|
| /profil-desa | [1366](docs/sukarami/after-profil-desa1366.jpg) | [390](docs/sukarami/after-profil-desa390.jpg) |
| /pemerintahan | [1366](docs/sukarami/after-pemerintahan1366.jpg) | [390](docs/sukarami/after-pemerintahan390.jpg) |
| /profil-tokoh | [1366](docs/sukarami/after-profil-tokoh1366.jpg) | [390](docs/sukarami/after-profil-tokoh390.jpg) |
| /berita | [1366](docs/sukarami/after-berita1366.jpg) | [390](docs/sukarami/after-berita390.jpg) |
| /pengumuman | [1366](docs/sukarami/after-pengumuman1366.jpg) | [390](docs/sukarami/after-pengumuman390.jpg) |
| /kegiatan | [1366](docs/sukarami/after-kegiatan1366.jpg) | [390](docs/sukarami/after-kegiatan390.jpg) |
| /informasi | [1366](docs/sukarami/after-informasi1366.jpg) | [390](docs/sukarami/after-informasi390.jpg) |

Profil memuat sejarah dan visi/misi sesuai ketersediaan data. Struktur berada di pemerintahan. Statistik, galeri, dokumen dan kontak menggunakan anchor beranda. Tidak ada rute baru untuk konten tersebut. Template detail berita, pengumuman, kegiatan dan tokoh mendapat gaya melalui CSS situs. Slug yang tidak ada menampilkan Halaman tidak ditemukan dan tautan kembali pada keempat rute. Respons streaming lokal tercatat 200. Detail terbit belum dapat diuji.

## Verifikasi dan batas hasil

| Pemeriksaan | Hasil |
|---|---|
| npm run typecheck | Berhasil, exit 0 |
| node node_modules/next/dist/bin/next build | Berhasil sekali, 43/43 halaman statis. Langsung via Next untuk menghindari regenerasi indeks pengguna. Perbaikan CSS kontras, metadata, footer dan gerak terakhir diuji di dev setelah build |
| ESLint (situs), beranda, publik | 0 error, 17 peringatan, exit 0 |
| ESLint seluruh repo | Gagal, 8 error dan 28 peringatan. notification-settings-manager.tsx:98, population-map-canvas.tsx:2453, population-map.tsx:723/2218/2401, signing-manager.tsx:366, ui/alamat-indonesia-field.tsx:58/115. Semua file sumber error di luar perubahan |
| Playwright Chromium | Delapan halaman utama, satu H1, tidak ada error console/hydration yang tercatat pada pemeriksaan screenshot. Tidak ada overflow dokumen pada lebar 320, 390, 768, 1024, 1191, 1366, 1920, 2560 |
| Tautan dan interaksi | href internal yang tampil dicocokkan dengan rute dan ID. Sembilan tautan mobile, Escape, enam preset dan reload malam, panah keyboard, tombol, pause dan swipe statistik diuji. Tidak ada transaksi atau pengiriman formulir |
| axe-core 4.14.1 | Pemeriksaan otomatis WCAG 2 A/AA dan 2.1 AA pada wrapper publik. Setelah koreksi paragraf profil, delapan halaman pada 390 tanpa temuan. Kontras beranda pada enam preset 390 dan 1366 tanpa temuan. Bukan sertifikasi aksesibilitas manual |
| Sanity baca saja | getHomepageContent berhasil. Hero tersedia, homePage, settings, profile, CTA tidak ada, daftar kosong. getWelcomePopup tanpa gambar aktif. Integrasi tulis dan perubahan frekuensi tidak diuji |
| Isolasi | /admin menuju /admin-login, /pelayanan dan /perangkat/login menampilkan nol wrapper tema. Hash SHA-256 screenshot login admin dan pelayanan sebelum/sesudah identik pada 390 dan 1366. [Admin awal](docs/sukarami/before-admin1366.jpg) · [akhir](docs/sukarami/after-admin1366.jpg) · [Pelayanan awal](docs/sukarami/before-pelayanan390.jpg) · [akhir](docs/sukarami/after-pelayanan390.jpg) · [Login perangkat](docs/sukarami/after-perangkat-login1366.jpg) |
| Git | git diff --check bersih. Tidak ada perubahan pada dashboard, CMS, Studio, pelayanan, PWA, API, database, auth, konfigurasi atau paket. SHA-256 perubahan lokal awal src/lib/ai-helpdesk/generated-source-index.json tetap E8B811C7EFE73BDE8C66BFE3638851D636D6033DED047C60E22EB8E68EE8DD30 |

## Pekerjaan tersisa

Verifikasi konten terbit dan foto resmi pada data yang disediakan pemilik situs, termasuk pengantar, struktur, tokoh, detail artikel, galeri, indikator, dokumen dan gambar popup desktop/ponsel. Uji fokus dialog dan unduhan nyata saat tersedia. Periksa grafik kategori berisi data agregat yang sah. Tidak ada data dummy atau publikasi untuk memancing pengujian. Regresi login tidak mencakup dashboard terautentikasi, operasi CMS, PWA terpasang atau pengajuan layanan. Tangani error lint modul lain dalam pekerjaan terpisah dengan izin sesuai cakupan.
