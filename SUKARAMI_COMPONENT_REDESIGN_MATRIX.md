# Matriks komponen Sukarami

Semua path relatif terhadap src/components kecuali yang diawali app. Kolom pemakaian **S** berarti hanya grup (situs) atau komponen miliknya. **B** berarti dependensi bersama yang dipertahankan tanpa edit. Peta tidak dirender. REDESIGNED menandakan kode tersedia tetapi data nyata atau kondisi pemicu belum tersedia untuk uji. TESTED mencakup kondisi yang disebutkan saja. Styling presentasional berada di app/(situs)/public-shell.css dan public-content.css, termasuk varian untuk file B.

Bukti **H** = [beranda](docs/sukarami/beranda.jpg), [ponsel](docs/sukarami/beranda-390.jpg). **C** = [sampul](docs/sukarami/after-1366.jpg), [ponsel](docs/sukarami/after-390.jpg). **T** = [malam](docs/sukarami/malam.jpg). **A** = [arsip](docs/sukarami/after-pengumuman1366.jpg). **P** = [pemerintahan](docs/sukarami/after-pemerintahan1366.jpg). Status perlindungan merujuk pada sumber asli. Hasil uji dalam kolom terakhir berlaku bagi varian situs.

| File dan fungsi awal | Pakai | Konsep, tata letak dan gaya | Aset dan gerak | Status | Uji, bukti dan risiko tersisa |
|---|---|---|---|---|---|
| beranda/bagian-hero.tsx · judul dan tautan | S | Sampul penuh, judul HTML bertingkat, CTA tengah, pintasan terpisah | panorama/pagi, ikon, gelombang | TESTED | C, 4 ukuran. Uji lagi judul CMS panjang |
| beranda/bagian-pengantar.tsx · sambutan | S | Pembuka asimetris ikon dan teks, kolom pada ponsel | Rumah, gerak perlahan | REDESIGNED | Sanity tidak memberikan pengantar |
| beranda/bagian-profil.tsx · ringkasan wilayah | S | Lengkung kartu, foto bila tersedia, peta dekoratif, ID ganda dibuang | Peta SVG, tombol | TESTED | H, tautan dan fallback. Foto belum ada |
| beranda/bagian-pemerintahan.tsx · struktur ringkas | S | Bab lavender, bagan di atas kertas krem | Rumah, gelombang | TESTED | H, kondisi kosong, belum ada pejabat |
| beranda/bagian-tokoh.tsx · tokoh | S | Foto melengkung dan bingkai miring, nama tautan | Bunga, hover | REDESIGNED | Tidak tampil bila daftar kosong |
| beranda/bagian-layanan.tsx · jalur pelayanan | S | Kartu berjenjang multicolor, hierarki ikon dan nomor | Surat, keluarga, rumah, folder, hover | TESTED | H, tautan bawaan, ikon pilihan CMS tetap tersedia |
| beranda/bagian-statistik.tsx · ringkasan demografi | S | Ringkasan dua kolom, angka besar, latar biru | Ikon kategori, gelombang | TESTED | H, nilai kosong, agregasi tanpa edit |
| beranda/bagian-indikator-cms.tsx · indikator publik | S | Baris kartu bersumber dan bertanggal, pita warna | Grafik SVG, statis | REDESIGNED | Data indikator kosong |
| beranda/karusel-statistik.tsx · grafik interaktif | S | Batang sesuai rasio asli, halaman dan label, tombol | Ikon grafik, transisi halaman | TESTED | H, tombol, panah, jeda dan swipe. Nilai nyata belum tersedia |
| beranda/karusel-statistik.module.css · visual grafik | S | Garis bantu, batang pastel, indikator pil | Rise dan turn, reduced motion | TESTED | H, kontrol dan keadaan kosong |
| beranda/bagian-berita.tsx · berita dan agenda | S | Majalah peach dengan dua catatan berperekat | Buku, megafon, kalender | TESTED | H, tautan tiga arsip dan kondisi kosong |
| beranda/slider-berita.tsx · berita geser | S | Cerita utama besar, pratinjau berikut, panah keyboard | Foto CMS, scroll snap | REDESIGNED | Belum ada artikel, uji geser saat terbit |
| beranda/bagian-galeri.tsx · foto dan video | S | Album bertingkat, kartu berbingkai | Kamera, zoom ringan | TESTED | H, hanya tampilan kosong |
| beranda/bagian-dokumen.tsx · dokumen | S | Rak buku dengan punggung warna, tombol 44px | Buku, folder, hover | TESTED | H, fallback kontak. File belum ada |
| beranda/bagian-ajakan.tsx · penutup | S | Teks dan keluarga menanam, susun vertikal mobile | tanam.webp, CTA tekan | TESTED | H, latar khusus CMS belum diuji |
| beranda/peta-interaktif-trigger.tsx · pemicu peta | S | Tombol mint membulat | Peta lipat, hover | REDESIGNED | Tidak diaktifkan, tidak membuka data peta |
| publik/bagan-pemerintahan.tsx · hubungan jabatan | S | Node akar kuning, anak biru/mint, konektor lembut | Foto asli, tanpa animasi posisi | REDESIGNED | P kosong, periksa jarak nama panjang ketika tersedia |
| publik/halaman-daftar-konten.tsx · pengumuman dan kegiatan | S | Bab bergambar, unggulan dua kolom, kembali ke beranda | Kampung dan buku, hover | TESTED | A kosong, belum ada detail |
| publik/public-navigation.tsx · toolbar dan dock | S | Header sticky, empat tujuan utama dan menu lengkap | IkonDesa, masuk lembut | TESTED | C, 9 tautan ponsel dan Escape |
| publik/public-theme.tsx · preferensi | S | Enam preset dan swatch, pemetaan ID lama | Bunga, kupu-kupu, pohon, layang-layang, bulan | TESTED | T, keenam pilihan, reload midnight |
| branding/installation-brand.ts · RPC identitas | B | getInstallationBrand tetap dipakai | Tanpa modifikasi | PROTECTED — SHARED COMPONENT | C, instalasi lain tidak diuji |
| branding/logo-desa.tsx · lambang dan nama | B | Varian story-brand, fallback lambang kabupaten di layout | logo_warna.svg asli, statis | PROTECTED — SHARED COMPONENT | C, logo CMS belum tersedia |
| branding/logo-desa.module.css · framing | B | Aturan lokal story-brand di shell | Ukuran responsif | PROTECTED — SHARED COMPONENT | C, periksa logo khusus jika diunggah |
| tata-letak/site-header.tsx · header portal | B | PublicToolbar pada situs | Ikon dan menu bergerak | PROTECTED — SHARED COMPONENT | C, portal di luar wrapper |
| tata-letak/site-footer.tsx · kontak dan tautan | B | Varian footer bertingkat menuju lanskap hijau | kampung.svg, hover tautan | PROTECTED — SHARED COMPONENT | H, alamat dan tautan bawaan |
| tata-letak/theme-provider.tsx · tema portal | B | PublicTheme khusus grup situs | Preset dan transisi lokal | PROTECTED — SHARED COMPONENT | T, key portal tidak diubah |
| tata-letak/theme-selector.tsx · pemilih portal | B | PublicThemePicker khusus situs | Swatch dan ikon | PROTECTED — SHARED COMPONENT | T, pemulihan tema |
| tata-letak/welcome-image-popup.tsx · sambutan bersyarat | B | SampulPopup, bingkai gambar terpisah dari slider, batas fokus | panorama/pagi, animasi masuk | PROTECTED — SHARED COMPONENT | Varian REDESIGNED, popup CMS tidak aktif |
| publik/ikon-desa.tsx · baru | S | Piktogram SVG berwarna | 13 gambar, rotasi hover | TESTED | C, H, T |
| publik/sampul-popup.tsx · baru | S | Mengikuti mount dialog, Tab dan pemulihan fokus | Latar responsif melalui CSS | REDESIGNED | Perlu popup aktif untuk pengujian runtime |
| app/(situs)/loading.tsx · baru | S | Status memuat dalam bab | Buku dan kampung | REDESIGNED | Lolos kompilasi, keadaan sementara |
