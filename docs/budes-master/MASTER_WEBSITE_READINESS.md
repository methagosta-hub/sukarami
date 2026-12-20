# Kesiapan website master

FAIL untuk clone langsung, PARTIAL untuk membangun master dari source yang ada. Matriks utama dan desain Template Repository terdapat pada [laporan kesiapan](MASTER_READINESS_REPORT.md).

| Gate website | Status · risiko | Bukti lokasi, pekerjaan dan dependensi |
| --- | --- | --- |
| Identitas dan branding netral | FAIL · tinggi | src/app/layout.tsx, public/logo, Studio dan public/geo masih spesifik. Perlu schema config, penggantian aset dan render dua desa sintetis. |
| Clean install DB | FAIL · kritis | Riwayat migrasi gagal historis. Kandidat DDM tersedia dengan kontrak terbaru yang belum seluruhnya masuk. Perlu [golden baseline](GOLDEN_DATABASE_BASELINE_PLAN.md). |
| CMS independen | PARTIAL · kritis | Schema Studio mencakup 15 jenis dokumen dan 2 tipe objek menurut verifikasi DDM historis. siteSettings/homePage/villageProfile cocok sebagai seed netral. Perlu runtime dan Studio menunjuk ke project baru yang sama, editor dan CORS. |
| Flags dan operasi | PARTIAL · tinggi | Flags Hybrid dan visibilitas beranda ada. Fitur opsional memerlukan guard per rute dan server. [Kontrak desa](VILLAGE_CONFIGURATION_SCHEMA.md) |
| Artefak template | BLOCKED · tinggi | Belum ada repo template yang diaudit. Perlu commit definitif, allowlist, scan aset/rahasia dan pengujian fresh checkout. |
| Pilot terisolasi | BLOCKED · kritis | Pasangan project TEST baru belum dibuat. Perlu approval lalu uji dua desa sintetis dan verifikasi jalur PDF, katalog, admin, CMS dan Web. |
| Kontrak minimum PWA | PARTIAL · tinggi | RPC bersama ada, versi eksplisit dan unduhan PWA belum lengkap. Uji kontrak kompatibilitas yang dipakai kedua kanal. Finalisasi UI/APK PWA berjalan pada trek sendiri. [Audit PWA](PWA_MULTI_VILLAGE_COMPATIBILITY.md) |

Rilis website master mensyaratkan pemisahan identitas, restore kosong, akses admin yang benar, konten netral, transaksi surat sintetis, dan receipt deployment TEST. Kesiapan fitur PWA diberi status terpisah.
