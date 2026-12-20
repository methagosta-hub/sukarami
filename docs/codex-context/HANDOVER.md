# Sukarami · Playful Pastel Village

## 1 · Audit dan baseline
Checkout b058333. README, AGENTS, konteks proyek, dependency, App Router, panduan CSS/font Next lokal dan konfigurasi paket diperiksa. HANDOVER yang dirujuk PROJECT_CONTEXT belum ada. Perubahan pengguna pada generated-source-index.json dipertahankan. Jalankan next langsung tanpa predev/prebuild.
Batas kerja (situs). (publik) memakai header, footer, tema dan logo standar. Pertahankan komponen bersama dan data getHomepageContent, getSiteSettings, getWelcomePopup, getInstallationBrand, getStatistikDemografiDesa, urutan dan visibilitas CMS. Baseline docs/sukarami/before*.jpg via Playwright port 3000. Statistik kosong dan admin dialihkan ke login sebelum perubahan. Berikutnya token, aset dan navigasi.

## 2 · Sistem visual
PublicTheme dan public-shell.css memuat enam preset, preferensi lama, Fredoka lokal OFL dan Plus Jakarta Sans. IkonDesa serta tiga WebP di public/themes/sukarami. Berikutnya header, hero, bab dan halaman dalam.

## 3 · Sampul
Navigasi dan hero HTML aktif. Baseline latar lama memuat tulisan desa lain. Gambar tersebut tidak lagi dipakai sebagai lapisan grafik atau sampul. Pemeriksaan awal menemukan konflik specificity menu pada 390/768, sudah dikoreksi dan perlu diukur ulang. Popup juga dipakai (publik), batasi melalui wrapper.

## 4–5 · Komponen
Beranda, karusel, indikator, halaman daftar/detail, bagan, peta nonaktif, footer dan varian popup melalui SampulPopup. Empat lebar beranda sesuai setelah perbaikan menu. Berikutnya uji regresi, produksi, dan matriks.

## 6 · Responsif dan aksesibilitas
Playwright mengukur delapan lebar 320–2560. Navigasi sembilan tautan, Escape, persistensi tema, keyboard, jeda dan swipe karusel diuji. Koreksi kontras detail profil terukur ulang dengan axe pada 6 preset × 2 lebar. Tambahan CSS keterbacaan metadata dan footer setelah build. Lihat matriks untuk cabang data kosong.

## 7 · Hasil
Baca [laporan](../../SUKARAMI_PLAYFUL_PASTEL_REDESIGN.md) dan [matriks](../../SUKARAMI_COMPONENT_REDESIGN_MATRIX.md). Typecheck dan satu production build lokal berhasil. Lint publik 0 error, 17 peringatan. Lint seluruh repo terhalang 8 error di file terlindungi. Screenshot login admin dan pelayanan identik pada dua lebar. Tidak ada push atau deploy. Sisa uji memerlukan konten Sanity terbit, demografi sah dan sesi berwenang. Jangan ulangi audit atau mengubah data untuk mengisi tampilan kosong.
