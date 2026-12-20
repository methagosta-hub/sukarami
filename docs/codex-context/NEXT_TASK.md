# Prioritas pekerjaan berikutnya

## 1. Cocokkan versi yang berjalan dengan sumbernya

Gunakan akses baca-saja untuk mengidentifikasi commit Vercel Production dan Preview, versi distribusi PWA, dan riwayat migrasi Supabase yang diterapkan. Cocokkan hasilnya dengan checkout utama serta worktree preview. Catat commit atau versi, lingkungan, tanggal, dan bukti yang dapat dirujuk. Konfirmasi lokasi repo GitHub dan sumber resmi PWA jika akses saat ini belum menampilkan keduanya.

## 2. Pulihkan database TEST yang bisa dibuat ulang

Dapatkan jalur yang disetujui untuk memperoleh schema-only dump. Simpan dump mentah di lokasi dengan akses terbatas dan tinjau kandidat baseline sebelum mengujinya. Ukur keberhasilan dari restore pada database TEST kosong, verifikasi objek inti dan RLS, serta kemampuan menyiapkan akun dan data sintetis. [Rencana baseline](../database-reproducibility/README.md)

## 3. Uji perjalanan warga hingga surat terbit

Setelah TEST siap, gunakan Pengantar KK dan Surat Keterangan Kematian sebagai skenario awal melalui Web dan PWA. Jalankan katalog, pengisian formulir, validasi, pengajuan, unggah lampiran dan percobaan ulang, verifikasi, persetujuan, penomoran, penandatanganan atau mandat, penerbitan PDF, unduh, dan verifikasi QR. Sertakan permohonan lama dengan versi templat yang dipatok.

Periksa hasil tiap langkah pada kedua kanal, termasuk penolakan untuk peran yang tidak berwenang. Tambahkan skenario kegagalan simpan atau publikasi Hybrid dan penyimpanan versi bersamaan. Catat hasil PDF, versi templat yang dipakai, dan bukti uji yang sudah dibersihkan dari data pribadi.

## 4. Jadikan validasi rilis dapat diulang

Siapkan proses lokal dan CI yang menjalankan aplikasi dengan Supabase TEST sebelum Playwright dimulai. Jalankan build, typecheck, lint, dan pengujian yang relevan terhadap commit yang sama. Perbarui [handover](HANDOVER.md) dengan hasil, tanggal, lingkungan, dan bukti. Jika status rilis mulai membutuhkan riwayat terpisah, tambahkan catatan pengujian dan deployment di direktori ini.
