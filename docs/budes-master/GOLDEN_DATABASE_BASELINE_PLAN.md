# Golden Database Baseline Plan

**Status PARTIAL untuk paket kandidat, BLOCKED untuk penetapan golden.** Rencana ini diajukan untuk persetujuan. Restore, migrasi, fixture filesystem, dan test tulis menunggu persetujuan lingkungan TEST.

| Tahap dan lokasi | Risiko | Tindakan, dependensi dan bukti selesai |
| --- | --- | --- |
| 1. Pin input, database-master-manifest.json dan commit aplikasi yang dipilih | Tinggi | Simpan ID versi, SHA-256, versi PostgreSQL/extension dan cutoff. Review DDL yang memiliki INSERT agar operasi dalam function dibedakan dari seed top-level. Perlu parser SQL dan pemeriksaan manual. |
| 2. Rekonsiliasi definisi, supabase/migrations, docs/sql dan schema-only produksi bila tersedia secara sah | Kritis | Bandingkan pg_catalog/information_schema untuk schema, tabel, tipe/default/nullable kolom, FK/check/unique, indeks, view, function signature+body+grants+search_path, trigger, sequence, publication, policy dan grants. Catat tambah/ubah/hapus, provenance dan pemilik perubahan. Hanya gunakan snapshot DDL terotorisasi. |
| 3. Susun delta, migrasi 12–14 Desember dan kandidat Hybrid | Kritis | Peta dependency, preflight fingerprint, dan guard sebelum apply. Ubah status paket jika fungsi/objek gagal parity. Gunakan manifest delta yang eksplisit. Hindari replay riwayat penuh di atas baseline yang mengandung objek lama. |
| 4. Restore kosong di TEST, DDM ProvisionSupabase.cjs | Kritis | Dua target lokal terisolasi. Jalankan extension/schema, DDL, delta, seed referensi, konfigurasi tenant, Storage dan Auth platform, admin sintetis. Kunci project ref; simpan checkpoint hanya setelah verifikasi. Perlu persetujuan resource dan target TEST. |
| 5. Uji kontrak dan isolasi, tests dan jalur API Web/PWA | Kritis | Periksa hash artefak, katalog efektif, dua identitas, peran anonim/warga/operator/admin, Pengantar KK dari pengajuan ke PDF, multipihak, mandat, QR, lampiran, kategori dan peta. Test penolakan akses silang dan absennya baris operasional awal. |
| 6. Uji pengulangan dan pemulihan, receipt bootstrap | Tinggi | Install baru kedua harus setara secara semantik. Pause/putus setelah tahap tertentu, resume dari receipt, dan tolak target berisi data/versi tak dikenal. Catat diff yang diizinkan. |

Kriteria golden ialah restore berulang pada TEST kosong, parity semantik atas objek yang dibutuhkan, seed allowlist, uji fungsi dan RLS lintas target, kontrak portal yang cocok, serta manifest baseline-plus-delta. Rollback website tidak otomatis mengembalikan database. Rehearsal restore atau perbaikan maju perlu rencana terpisah. [Matriks modul](BASELINE_COMPATIBILITY_MATRIX.md)
