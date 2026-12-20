# Rencana database baseline

Sumber kandidat adalah DDM database-master/master-schema-live.sql, master-global-seed.sql, master-classification-seed.sql, master-verification.json dan database-master-manifest.json. Empat berkas cocok checksum dan ukuran manifest pada audit. Kecocokan tersebut membuktikan integritas paket terhadap manifest yang tersedia.

| Temuan dan lokasi | Status · risiko | Rekomendasi dan dependensi |
| --- | --- | --- |
| Replay repo gagal historis pada 20261129041334, schema private dan alur_penandatanganan_surat. Lihat [laporan dependensi](../database-reproducibility/dependency-report.md). | FAIL · kritis | Ambil kandidat DDM sebagai titik awal diff. Pertahankan migrasi historis sebagai arsip dan gunakan manifest cutoff. |
| Kandidat DDM tanggal 7 Desember, sedangkan migrasi kontrak portal lokal mencapai 14 Desember. | PARTIAL · kritis | Petakan delta semantik dan precondition SQL sebelum menentukan urutan. Perlu [matriks kompatibilitas](BASELINE_COMPATIBILITY_MATRIX.md). |
| DDM master-global-seed.sql mengarah ke hak_akses, peran, peran_hak_akses. Seed klasifikasi terpisah menuju klasifikasi_surat. | PARTIAL · tinggi | Kurasi metadata role dan klasifikasi generik, cek regulasi/versi, foreign key, dan lisensi. Akses pengguna tetap ditetapkan pasca-install. |
| Migrasi/backfill, docs/sql, dan public/geo mencampur konfigurasi target serta kandidat SQL historis. | FAIL · kritis | Allowlist paket: DDL, seed referensi, konfigurasi desa, delta, smoke sintetis. Exclude data warga, akun, counter, lampiran, surat, backup, konten asal dan geometri privat. |

Prosedur clean install, definisi perbandingan, dan persetujuan TEST terdapat pada [Golden Database Baseline Plan](GOLDEN_DATABASE_BASELINE_PLAN.md).
