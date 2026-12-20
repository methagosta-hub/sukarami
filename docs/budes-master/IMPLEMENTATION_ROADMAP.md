# Roadmap implementasi setelah persetujuan

Audit ini hanya menyiapkan laporan. Langkah yang menulis filesystem untuk eksperimen, database TEST, repositori atau layanan cloud menunggu persetujuan ruang lingkup dan target. Produksi Sukarami dikecualikan dari pilot.

| Urutan | Lingkup dan sumber | Risiko dan dependensi | Kriteria selesai |
| --- | --- | --- | --- |
| 0 | Tetapkan commit, owner dan target pengujian. [Readiness](MASTER_WEBSITE_READINESS.md) | Tinggi. Working tree bercampur. Perlu keputusan commit/fitur, izin DB TEST dan apakah metadata DDL tambahan tersedia. | Snapshot rilis disetujui dan identitas target TEST tercatat. |
| 1a | Audit golden baseline, DDM database-master dan delta aplikasi. [Rencana](GOLDEN_DATABASE_BASELINE_PLAN.md) | Kritis. Setelah 0. Untuk uji tulis minta approval dua database TEST, scratch, ruang penyimpanan dan kebijakan cleanup. | Restore dua kali, katalog parity, kontrak SQL lulus, seed bersih dan identitas target berbeda. |
| 1b | Netralisasi data konfigurasi, CMS, aset dan toggles. [Audit identitas](HARDCODED_IDENTITY_AUDIT.md) | Kritis. Dapat dirancang paralel dengan 1a. Implementasi setelah review. Perlu data desa sintetis dan keputusan policy QR. | Dua profil tampil sesuai identitas di Web, CMS, peta dan PDF tanpa fallback asal. |
| 2 | Adaptasi engine untuk CLI JSON lalu worker internal. [Reuse](DESA_DIGITAL_MANAGER_REUSE_AUDIT.md) | Tinggi. Perlu manifest dan contract versi dari 1a/1b. | Dry-run no-mutation, error vendor mock, receipt sanitasi, resume, checksum dan penolakan target silang. |
| 3 | Siapkan budes-master dan workflow n8n di TEST. [API](PROVISIONING_API_MAPPING.md) | Kritis. Perlu izin repo/proyek vendor, budget/region, DNS TEST dan secret store. | Dua job menciptakan pasangan resource independen. Preview lulus dengan receipt lengkap. |
| 4 | Uji skenario warga dan operator serta update. [PWA](PWA_MULTI_VILLAGE_COMPATIBILITY.md) | Kritis. Bergantung 3 dan role TEST. UI/APK PWA punya trek terpisah. | Pengantar KK melalui alur warga ke PDF, pengujian versi portal, dry-run, pause/resume, rollback website dan audit isolasi. |
| 5 | Evaluasi pilot dan rilis terbatas. [Target](TARGET_ARCHITECTURE.md) | Tinggi. Perlu keputusan owner setelah bukti pilot. | Versi master ditandai, runbook dan monitoring tersedia serta seluruh temuan kritis tertutup. |

Persetujuan berikutnya sebaiknya mencakup **1a dan desain 1b**. Ruang lingkup yang diusulkan adalah filesystem scratch dan dua database Supabase lokal terisolasi, memakai data sintetis serta tanpa proyek cloud. Siapkan definisi baseline yang akan dibaca, pemilik, durasi, bukti dan cleanup setelah hasil disetujui. Approval cloud dipisahkan untuk tahap 3.
