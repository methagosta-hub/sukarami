# Audit identitas tertanam

Pemeriksaan mencakup identitas eksplisit dan pengikatan implisit melalui default, domain, aset, SQL, dan konfigurasi. Lokator hasil pencarian eksplisit terdapat di bagian akhir. Aset biner, teks tersirat pada media, dan konten CMS aktif perlu pemeriksaan tersendiri.

| ID | Lokasi dan temuan | Risiko | Rekomendasi dan dependensi |
| --- | --- | --- | --- |
| ID-01 | src/app/layout.tsx, src/app/(publik), src/components/beranda, src/components/tata-letak dan src/app/globals.css. Judul, SEO, teks fallback, kontak dan merek publik. | Tinggi | Gunakan identitas terstruktur untuk metadata. Pertahankan Sanity untuk editorial dan uji fallback kosong dengan dua profil. |
| ID-02 | src/components/branding/logo-desa.tsx, public/logo, src/components/perangkat/login-panel.tsx, dashboard-shell.tsx, src/components/cms/cms-login.tsx. Logo desa/kabupaten, identitas kantor dan label internal. | Tinggi | Aset per desa dan fallback generik. Perlu hak penggunaan, alternatif teks, ukuran dan uji visual. |
| ID-03 | src/lib/perangkat/office-address.ts, draft-office-address.ts, alamat-wilayah.ts, letter-recipient-fields.ts, src/lib/perangkat-form-schemas.ts dan src/components/pelayanan/portal-pelayanan.tsx. Alamat kantor, prefix NIK/KK, dan default wilayah. | Kritis | Ambil kode dari konfigurasi target. Perlakukan prefix sebagai saran dengan aturan resmi yang berlaku dan pisahkan alamat kantor dari snapshot pemohon. Perlu referensi wilayah tervalidasi. |
| ID-04 | src/lib/perangkat/letter-presets.ts, letter-berita-acara-presets.ts, document-studio-presets.ts dan docs/release-portal. Aturan urut di migrasi 20261129141450 dan 20261202012331 serta API surat-arsip. | Kritis | Netralisasi kop dan placeholder, isi prefix/sufiks dan klasifikasi menurut kebijakan desa, serta mulai counter independen. Pertahankan versi templat dan transaksi nomor. Perlu uji konkurensi dan pergantian bulan. |
| ID-05 | studio/schemaTypes/index.ts, src/app/(publik)/pemerintahan/page.tsx, src/app/api/perangkat/mandat/route.ts dan src/lib/perangkat.ts. Identitas pejabat publik, jabatan dan kewenangan. | Kritis | Pisahkan profil editorial dari akun, role, dan mandat. Isi pejabat resmi saat konfigurasi target. Perlu bootstrap admin dan verifikasi peran. |
| ID-06 | public/geo, population-map-canvas.tsx, public-population-map.tsx, src/app/perangkat/(app)/peta-google/page.tsx, src/lib/maps/google-maps-loader.ts dan supabase/backfill_alamat_wilayah_bandar_jaya.sql. Pusat peta, batas, elevasi, referensi dan data lokal. | Kritis | Pasok pusat/batas dan aset GIS dari target dengan lisensi yang diperiksa. Geometri rumah/relasi KK tetap privat. Perlu uji GIS tanpa aset bawaan. |
| ID-07 | studio/sanity.config.ts, studio/sanity.cli.ts, src/app/admin/page.tsx, src/app/admin/[module]/page.tsx dan src/lib/sanity.ts. Project/dataset Studio dan URL editor tertanam. | Kritis | Sinkronkan Studio serta runtime melalui receipt. Perlu dataset, CORS dan URL Studio milik target. |
| ID-08 | src/lib/ai-helpdesk/workspace-knowledge.ts, docs/ai-helpdesk/SYSTEM-PROMPT.md, build-helpdesk-source-index.mjs, generated-source-index.json, notification-center.tsx dan ui-preferences.ts. Pengetahuan, nama pada notifikasi dan key preferensi. | Tinggi | Netralisasi aset pengetahuan, regenerasi indeks dari allowlist source dan beri scope preferensi. Perlu uji keluaran AI dan notifikasi per desa. |
| ID-09 | supabase/migrations/20261128160927_fondasi_desa_pengguna_dan_kependudukan.sql, 20261130145004_default_alamat_lokasi_tambahan.sql, 20261213222852_portal_contract_production.sql, dan docs/bersihkan_data_layanan_dan_persuratan.sql. Seed, default dan asumsi lokal dalam SQL. | Kritis | Pisahkan DDL dan seed kurasi, exclude cleanup/backfill asal. Perlu restore kosong dan pemeriksaan data. |
| ID-10 | next.config.ts, src/app/api/perangkat/surat-arsip, src/app/api/peta/lokasi/route.ts, src/app/api/wilayah/route.ts dan src/app/test-google-maps/page.tsx. Origin dev, renderer PDF, geocoding dan layanan wilayah. | Tinggi | Gunakan origin dan provider per target dengan allowlist. Perlu uji aset PDF serta fallback jika provider belum tersedia. |

## Lokator identitas eksplisit

Lokasi hasil scan source dan konfigurasi di bawah dicetak tanpa isi baris. Kategori, risiko, rekomendasi dan dependensi mengikuti ID-01 sampai ID-10.

- .env.example · 6
- package.json · 2
- public/geo/copernicus-glo30-bandar-jaya.json · 25
- README.md · 1, 3, 52
- src/app/(publik)/berita/[slug]/page.tsx · 69, 72, 73, 183
- src/app/(publik)/berita/page.tsx · 8, 9, 63, 65, 142
- src/app/(publik)/informasi/page.tsx · 9, 63, 169
- src/app/(publik)/kegiatan/[slug]/page.tsx · 49, 50, 106
- src/app/(publik)/kegiatan/page.tsx · 7, 43, 44
- src/app/(publik)/pelayanan/page.tsx · 6
- src/app/(publik)/pemerintahan/page.tsx · 9, 29, 32
- src/app/(publik)/pengumuman/[slug]/page.tsx · 40, 41, 94
- src/app/(publik)/pengumuman/page.tsx · 7, 45
- src/app/(publik)/profil-desa/page.tsx · 8, 9, 90, 91, 92, 154
- src/app/(publik)/profil-tokoh/[slug]/page.tsx · 44, 45
- src/app/(publik)/profil-tokoh/page.tsx · 8, 35
- src/app/admin/[module]/page.tsx · 13
- src/app/admin/page.tsx · 7, 57, 58, 76
- src/app/admin/struktur-pemerintahan/page.tsx · 8, 32
- src/app/api/cms/route.ts · 170
- src/app/api/pelayanan/login-nik/route.ts · 11, 16, 18
- src/app/api/perangkat/akun-warga/route.ts · 8, 59
- src/app/api/perangkat/helpdesk/route.ts · 33, 231
- src/app/api/perangkat/mandat/route.ts · 33
- src/app/api/perangkat/peta-lokasi/route.ts · 19, 38
- src/app/globals.css · 592, 872, 1073, 1142, 3899, 10305, 10968
- src/app/layout.tsx · 22, 23, 26, 27
- src/app/perangkat/(app)/panduan/page.tsx · 34
- src/app/perangkat/(app)/peta-google/page.tsx · 22
- src/app/perangkat/(app)/templat-surat/studio/actions.ts · 111
- src/app/perangkat/(app)/verifikasi-surat/[id]/page.tsx · 94
- src/app/perangkat/(auth)/login/page.tsx · 6
- src/app/test-google-maps/page.tsx · 5, 32
- src/app/verifikasi/[id]/page.tsx · 100, 142, 147
- src/components/beranda/bagian-ajakan.tsx · 14, 16
- src/components/beranda/bagian-berita.tsx · 7
- src/components/beranda/bagian-galeri.tsx · 7
- src/components/beranda/bagian-hero.tsx · 16, 23
- src/components/beranda/bagian-pemerintahan.tsx · 18
- src/components/beranda/bagian-pengantar.tsx · 12
- src/components/beranda/bagian-profil.tsx · 19, 21, 25
- src/components/beranda/bagian-statistik.tsx · 101, 152, 175
- src/components/beranda/bagian-tokoh.tsx · 15
- src/components/beranda/slider-berita.tsx · 19, 22
- src/components/branding/logo-desa.tsx · 24, 27, 30, 32
- src/components/cms/cms-login.tsx · 72, 73, 84, 88, 96, 100, 109, 110, 122, 193
- src/components/maps/google-geospatial-workspace.tsx · 538
- src/components/maps/google-satellite-map.tsx · 78, 99
- src/components/pelayanan/portal-pelayanan.tsx · 16, 113, 120, 121, 140, 141, 1076, 1186, 1200, 1203, 1218, 1343, 1354
- src/components/perangkat/ai-helpdesk-chat.tsx · 27, 140, 146
- src/components/perangkat/dashboard-shell.tsx · 185, 186, 196, 264, 271, 309
- src/components/perangkat/letter-template-manager.tsx · 119, 120, 121, 122, 136, 137, 138, 139, 149, 150, 157, 158, 495, 502, 506, 523, 542, 892, 893, 1543, 1546, 1564, 1676
- src/components/perangkat/letter-transaction-manager.tsx · 934
- src/components/perangkat/login-panel.tsx · 108, 113, 119, 122, 130, 212
- src/components/perangkat/notification-center.tsx · 23, 24, 456
- src/components/perangkat/notification-settings-manager.tsx · 179
- src/components/perangkat/population-map-canvas.tsx · 498, 502, 509, 559, 564
- src/components/perangkat/population-map.tsx · 425, 6335, 8081, 8112
- src/components/perangkat/profile-form.tsx · 8, 23, 55, 79, 84
- src/components/perangkat/public-population-map.tsx · 365, 371, 587
- src/components/perangkat/service-management/service-management-studio.tsx · 91
- src/components/perangkat/template-library.tsx · 44, 46
- src/components/publik/halaman-daftar-konten.tsx · 73
- src/components/tata-letak/site-footer.tsx · 25, 40, 76
- src/components/tata-letak/site-header.tsx · 25, 28
- src/components/tata-letak/theme-provider.tsx · 29, 37
- src/components/tata-letak/welcome-image-popup.tsx · 18, 28, 55, 64
- src/lib/ai-helpdesk/generated-database-index.json · 14904, 14917, 15407, 15832
- src/lib/ai-helpdesk/workspace-knowledge.ts · 49
- src/lib/cms-fields.ts · 95
- src/lib/maps/google-maps-loader.ts · 8, 18, 29, 32, 33
- src/lib/perangkat-form-schemas.ts · 45, 88
- src/lib/perangkat.ts · 78, 93
- src/lib/perangkat/alamat-wilayah.ts · 122, 124, 126, 128, 130, 136, 137
- src/lib/perangkat/document-studio-presets.ts · 20, 22, 24
- src/lib/perangkat/document-studio.ts · 168, 172
- src/lib/perangkat/letter-berita-acara-presets.ts · 4, 21, 120
- src/lib/perangkat/letter-presets.ts · 13, 16, 31, 40, 41, 51, 53, 59, 61, 67, 85, 86, 87, 88, 89, 90, 91
- src/lib/perangkat/letter-recipient-fields.ts · 459
- src/lib/perangkat/office-address.ts · 12, 23
- src/lib/statistik-desa.ts · 31
- src/lib/ui-preferences.ts · 54
- studio/package-lock.json · 2, 8
- studio/package.json · 2
- studio/sanity.config.ts · 8, 9
- studio/schemaTypes/index.ts · 179
- studio/structure.ts · 17
- supabase/backfill_alamat_wilayah_bandar_jaya.sql · 1, 13, 15, 17, 19, 31, 35, 38, 39, 54, 55, 56
- supabase/migrations/20261128160927_fondasi_desa_pengguna_dan_kependudukan.sql · 296
- supabase/migrations/20261129042237_remove_insecure_test_access_policies.sql · 32
- supabase/migrations/20261129141450_monthly_letter_numbering.sql · 13
- supabase/migrations/20261130060747_portal_pelayanan_masyarakat.sql · 77, 193, 197
- supabase/migrations/20261130060805_portal_pengaitan_akun_penduduk.sql · 33
- supabase/migrations/20261130145004_default_alamat_lokasi_tambahan.sql · 2
- supabase/migrations/20261130152625_service_template_two_way_auto_drafts.sql · 500, 805, 809
- supabase/migrations/20261201084740_master_template_population_fields_and_inline_questions.sql · 175
- supabase/migrations/20261201144345_portal_catalog_document_bundle.sql · 167
- supabase/migrations/20261202132344_peta_kependudukan.sql · 1, 2
- supabase/migrations/20261202132611_peta_kependudukan.sql · 1, 2
- supabase/migrations/20261202160609_peta_tema_multi_polygon.sql · 2
- supabase/migrations/20261202212847_peta_kependudukan_publik.sql · 1, 121, 129
- supabase/migrations/20261203030900_sync_anggota_keluarga_nomor_kk_automatis.sql · 411
- supabase/migrations/20261203040147_public_demographic_statistics.sql · 7, 9, 19, 121, 122, 123
- supabase/migrations/20261203162631_public_population_age_distribution.sql · 5, 15
- supabase/migrations/20261203175038_administrasi_desa_terpadu_dynamic_engine.sql · 523
- supabase/migrations/20261204032114_peta_google_geometri_asal_independen.sql · 1
- supabase/migrations/20261213143000_portal_field_contract.sql · 580, 584
- supabase/migrations/20261213222852_portal_contract_production.sql · 3, 709, 713, 1412
