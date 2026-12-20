# Memori proyek Sukarami

Sistem Digital Manajemen Desa Sukarami menghubungkan website publik, portal pelayanan warga, PWA, dashboard perangkat desa, dan penerbitan surat. Catatan ini menghimpun hasil pemulihan konteks per 15 Desember 2026. Baca [handover](HANDOVER.md) untuk status terakhir dan [prioritas](NEXT_TASK.md) untuk pekerjaan berikutnya.

## Peta sistem

| Bagian | Tanggung jawab dan hubungan |
| --- | --- |
| Aplikasi utama | Next.js 16.4.6, React 19, TypeScript, dan Tailwind CSS 4. App Router menaungi situs publik, dashboard perangkat, dan API. Sanity menyediakan konten publik. |
| Data dan akses | Supabase menyediakan PostgreSQL, Auth, RPC, dan Storage. Pemeriksaan sesi, peran, serta lingkup desa berjalan di aplikasi dan melalui kebijakan RLS di database. |
| Kependudukan | Dashboard mengelola penduduk, KK, peta, administrasi terpadu, dan statistik demografi. Pemetaan menggunakan Leaflet, Leaflet-Geoman, Turf.js, serta jalur Google Maps dan Terra Draw. |
| Pelayanan | Portal Web dan PWA memakai RPC Supabase untuk katalog, pengajuan, dan riwayat. Keduanya memiliki implementasi kontrak layanan sendiri. Service Management Studio mengelola kategori, konfigurasi layanan, persyaratan, dan kaitan templat. |
| Persuratan | Master Template Library dan editor Hybrid memasok templat ke alur permohonan, verifikasi, persetujuan, penomoran, penandatanganan, dan penerbitan. PDF menggunakan renderer Chromium dan penyimpanan privat. QR mengarah ke rute verifikasi. |
| AI Help Desk | Bantuan berbasis pengetahuan proyek dan konteks peran di dashboard. Evaluator lokal menguji routing pengetahuan serta pemeriksaan konteks dan privasi. |

## Dokumentasi rujukan

| Topik | Rujukan |
| --- | --- |
| Aturan kerja dan orientasi repo | [AGENTS.md](../../AGENTS.md) dan [README awal](../../README.md). Bagian arsitektur README mencerminkan fase awal situs publik. |
| Hybrid dan kontrak templat | [Dokumentasi Hybrid](../hybrid-document-studio.md) dan [keputusan lintas modul](DECISION_LOG.md). Baca bersama kode saat menilai fitur simpan dan publikasi terbaru. |
| Database dan pemulihan baseline | [Kandidat baseline](../database-reproducibility/README.md) dan [laporan dependensi](../database-reproducibility/dependency-report.md). Saat snapshot, kedua dokumen berada di direktori untracked pada checkout utama. |
| PDF dan kebijakan arsip | [PDF Generator dan Private Document Storage](../pdf-generator-private-storage.md). |
| Workflow dan UI | [Integrasi Workflow OS](../WORKFLOW-OS-LOCAL-INTEGRATION.md), [matriks modul](../ui-standardization/MODULE-CONSISTENCY-MATRIX.md), dan [pengujian visual](../ui-standardization/VISUAL-TEST-RESULTS.md). |
| AI Help Desk | [Pengetahuan workspace](../ai-helpdesk/WORKSPACE-KNOWLEDGE.md), [pengetahuan workflow](../ai-helpdesk/WORKFLOW-KNOWLEDGE.md), dan [hasil evaluasi](../ai-helpdesk/EVALUATION-RESULTS.md). |

Saat memperbarui memori, catat tanggal, commit, lingkungan, dan lingkup bukti. Tandai hasil dokumentasi lama sebagai historis. Simpan kredensial, materi akses internal, dan data warga di luar dokumentasi repo. Gunakan data sintetis untuk contoh dan bukti pengujian.
