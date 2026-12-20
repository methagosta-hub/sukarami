# Kesiapan BUDES Master

Audit 15 Desember 2026 atas checkout codex/service-management-studio di 2361700 beserta perubahan lokal, dan engine di workspace saudara desa-digital-manager. Bukti berasal dari source, migrasi, aset, catatan historis dan dokumentasi API publik. Nilai environment, data penduduk, deployment aktif, dan scope kredensial cloud tidak diperiksa.

**FAIL untuk menjadikan checkout sekarang sebagai template. PARTIAL sebagai bahan master.** Identitas tertanam dan baseline yang tertinggal menghambat rilis. Isolasi dan provisioning cloud masih BLOCKED sampai ada bukti pilot.

| Komponen | Status | Risiko dan lokasi | Rekomendasi dan dependensi |
| --- | --- | --- | --- |
| Source dan GitHub Template | FAIL | Tinggi. Working tree berisi pengembangan fitur, build lokal dan migrasi untracked. Ref rilis remote belum terverifikasi. | Pilih commit yang ditinjau dan ekspor snapshot dengan allowlist. Perlu owner, visibility, dan akses GitHub. |
| Identitas dan GIS | FAIL | Kritis. Identitas dan fallback tersebar di src, public, studio dan supabase. | Uji dua identitas sintetis dan scan hasil build. [Inventaris](HARDCODED_IDENTITY_AUDIT.md) |
| Environment | PARTIAL | Kritis. Runtime Supabase dan Sanity menerima konfigurasi, sedangkan Studio dan beberapa tautan admin masih tertambat. | Validasi environment efektif terhadap receipt target. Perlu secret store dan konfigurasi versi. [Skema](VILLAGE_CONFIGURATION_SCHEMA.md) |
| Replay riwayat migrasi | FAIL | Kritis. Uji historis gagal pada schema private dan tabel tanda tangan. | Audit baseline DDM plus migrasi setelah cutoff. [Baseline](DATABASE_BASELINE_PLAN.md) |
| Baseline DDM | PARTIAL | Kritis. database-master memuat DDL dan seed, tetapi belum memuat kontrak portal terbaru. | Pin hash, verifikasi parity dan restore pada database kosong. [Baseline](DATABASE_BASELINE_PLAN.md) |
| Sanity | PARTIAL | Tinggi. Schema dan seeding reusable. Proyek baru, CORS, dan editor belum terbukti. | Project dan dataset per desa, seed netral, tes editor. [API](PROVISIONING_API_MAPPING.md) |
| Feature flags | PARTIAL | Tinggi. Sakelar Hybrid dan visibilitas CMS tersedia. Rute dan API modul lain masih perlu guard. | Tetapkan default aman dan uji akses langsung. [Skema](VILLAGE_CONFIGURATION_SCHEMA.md) |
| Installer dan Update Engine | PARTIAL | Tinggi. Engine, manifest, dan hasil lokal/mock tersedia dalam workspace DDM. Integrasi ke checkout terbaru dan runner belum terbukti. | Gunakan adapter runner untuk engine existing. [Arsitektur](N8N_WORKFLOW_ARCHITECTURE.md) |
| Pemetaan API | PASS | Rendah untuk pemetaan dokumenter. Operasi dasar empat vendor memiliki rujukan publik. | Verifikasi scope, plan, kuota, dan tindakan operator sebelum pilot. [API](PROVISIONING_API_MAPPING.md) |
| Isolasi dan provisioning ujung ke ujung | BLOCKED | Kritis. Belum ada hasil dua instalasi TEST dari snapshot sasaran. | Jalankan acceptance dua desa sintetis setelah baseline, identitas, dan persetujuan TEST tersedia. [Isolasi](SECURITY_AND_DATA_ISOLATION.md) |

## Rancangan template

Usulkan repositori privat <owner>/budes-master dengan template aktif pada pilot. Isi default branch dengan source Next.js dan Studio, lockfile, aset generik berlisensi, contoh konfigurasi tanpa secret, test sintetis, dan manifest berisi versi source, baseline, migrasi dan engine. Simpan artefak baseline yang belum disetujui di penyimpanan terbatas.

Untuk setiap desa, generate repo independen dan verifikasi manifest yang disalin sebelum menulis personalisasi. API generate memakai default branch template dan tidak mematok commit sumber melalui parameter SHA. Serialisasi perubahan default branch dengan pembuatan repo atau cocokkan manifest rilis dan hentikan run bila berbeda. Project Supabase, project dan dataset Sanity, project Vercel, dan domain dimiliki target masing-masing.

| Kontrol | Risiko | Lokasi dan dependensi |
| --- | --- | --- |
| Allowlist template | Kritis | public, docs/release-portal, supabase dan .gitignore. Keluarkan backup, log, dump, direktori build, dan artefak mesin. Perlu review source dan scan secret/data. |
| CI rilis | Tinggi | playwright.config.ts dan .github/workflows/playwright.yml. Nyalakan aplikasi dengan database TEST dan jalankan smoke serta audit identitas dua profil. |
| Update setelah install | Tinggi | DDM BuildUpdatePackage.cjs, ValidateUpdatePackage.cjs, dan UpdateEngine.cjs. Pertahankan manifest, guard target dan jalur rollback per desa. |

Lanjutkan melalui [roadmap](IMPLEMENTATION_ROADMAP.md).
