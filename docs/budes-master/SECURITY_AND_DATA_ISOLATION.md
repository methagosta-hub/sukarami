# Keamanan dan isolasi data

**Status BLOCKED untuk bukti isolasi cloud.** Target desain adalah satu project Supabase, satu project Sanity dengan dataset milik desa, satu project Vercel dan satu repo GitHub per desa. Registry menyimpan metadata target/receipt. Data aplikasi tetap pada infrastruktur masing-masing.

| Permukaan dan lokasi acuan | Risiko | Kontrol dan dependensi |
| --- | --- | --- |
| Template dan source, public, supabase, docs/release-portal dan indeks Help Desk | Kritis | Ekspor allowlist. Scan file tracked, media, fixture, output build dan manifest. Jangan sertakan NIK/KK, alamat rumah, akun, catatan warga, riwayat permohonan/surat/nomor, foto, dokumen, log, secret atau dump. Perlu review artefak final. |
| DB dan seed, DDM database-master | Kritis | Izinkan DDL yang ditinjau, klasifikasi regulasi generik, role/permission referensi, tipe layanan dan layout netral. Konfigurasi desa dan pejabat aktual masuk melalui onboarding target. Uji isi seed serta grants dan RLS. |
| Auth dan admin, src/lib/supabase dan DDM ProvisionAdministrator.cjs | Kritis | Admin pertama per desa, credential singkat/scoped, redirect dan domain milik target. Jangan ekstrak user Auth, password hash, atau JWT asal. Validasi issuer/ref, sesi, revoked credential dan peran. |
| Storage privat dan QR, API surat-arsip dan migrasi 20261129160805 serta 20261130060756 | Kritis | Periksa jalur existing yang mengarah ke salinan PDF untuk QR. Putuskan bentuk verifikasi publik sebelum rilis. Jalur default yang diusulkan memaparkan metadata minimum yang disetujui. PDF lengkap tetap tersedia pada jalur terotorisasi. Uji anon, pemilik, warga lain dan lintas desa. |
| CMS, studio/schemaTypes/index.ts, src/app/api/cms dan DDM ProvisionSanity.cjs | Kritis | Dataset publik hanya untuk editorial yang telah disetujui. Seed netral siteSettings/homePage/villageProfile, tanpa berita, foto, profil pejabat lokal atau dokumen asal. Perlu CORS target, origin Studio, API token server dan pengujian role. |
| Secrets dan log, n8n dan DDM engine | Kritis | n8n credential store atau vault menyimpan secret provisioning. Worker menerima referensi, scope dan TTL. Redaksi request/response, stdout, receipt, n8n execution history, build log dan alert. Pisahkan token operator, editor, admin, service role dan public key. |
| Preview, production dan updater, DDM VercelEnvironment.cjs dan DeployVillageUpdate.cjs | Kritis | Verifikasi target dari team/ref/receipt sebelum operasi. Preview tidak mendapat akses database desa live sebagai default. Guard penolakan origin Sukarami dan binding silang. Rollback website per target. |
| GIS, public/geo dan peta kependudukan | Tinggi | Hanya batas administrasi publik yang berizin boleh dipautkan ke situs. Lokasi rumah dan hubungan KK tetap privat. Perlu uji policy dan render publik tanpa layer privat. |

Bukti isolasi pilot mencakup probe konfirmasi tuple provider, role anon/pemilik/akun lain, permintaan silang dua desa, no-secrets scan pada artefak dan log, serta verifikasi URL PDF/CMS/Auth. Simpan status, waktu, release commit dan receipt sanitasi.
