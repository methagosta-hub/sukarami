# Kontrak konfigurasi desa yang diusulkan

Status PARTIAL. Rancangan berikut merupakan kontrak data, tanpa nilai produksi. Pisahkan village.config.json yang boleh menjadi bagian source, provision receipt internal, dan secret store. Validasi schemaVersion dan tolak field tak dikenal. Konfigurasi publik memiliki satu sumber identitas. Saat bootstrap, lakukan proyeksi satu arah ke master desa, seed Sanity dan metadata Next.js. Perubahan editorial Sanity tidak mengubah kode wilayah, penomoran atau otorisasi.

| Field atau grup | Tipe dan validasi | Lokasi existing · risiko | Rekomendasi dan dependensi |
| --- | --- | --- | --- |
| schemaVersion, villageId, slug | Versi integer, ID internal immutable, slug DNS lower-case unik | PrepareVillage.cjs, MasterRegistryStore.cs · tinggi | Jaga mapping antara ID, kode administrasi, repo dan project. Perlu registry per target. |
| identity.officialName, displayName, region | Nama desa/kecamatan/kabupaten/provinsi dan kode resmi bertipe string | src/lib/perangkat/alamat-wilayah.ts · kritis | Pertahankan nol awal. Validasi hirarki terhadap referensi wilayah; gunakan kode sebagai data. |
| office, contacts, branding | Komponen alamat, kontak resmi, logo, favicon, warna, zona waktu IANA | office-address.ts, public/logo, studio/schemaTypes/index.ts · tinggi | ID aset lokal/host diizinkan; fallback netral. Gunakan zona waktu untuk tanggal dan periode nomor. |
| domain, studioOrigin, verificationOrigin | Origin HTTPS tervalidasi tanpa kredensial atau path bebas | src/app/admin dan API surat-arsip · kritis | Origin harus cocok dengan receipt/ownership. Preview target memiliki origin terpisah. |
| letters | Versi kebijakan nomor, kode wilayah/surat, format, klasifikasi seed, template key dan jabatan | Migrasi penomoran dan presets · kritis | Pasok parameter typed melalui bootstrap, uji format. Nama pejabat, tanda tangan, mandat dan counter masuk data target. |
| map | Center latitude/longitude, zoom, bbox, referensi GeoJSON/elevasi opsional | public/geo dan population-map-canvas.tsx · tinggi | Validasi rentang, urutan koordinat, lisensi dan wilayah; data rumah privat terpisah. |
| features | Boolean dengan default eksplisit dan dependency per flag | Hybrid actions dan route layout · tinggi | Gunakan sakelar server sebagai otoritas. UI/navigasi mengikuti status server. |
| versions | Versi konfigurasi, kontrak portal, baseline, seed, aplikasi dan min PWA | package.json dan manifest DDM · tinggi | Pin saat rilis dan hentikan provisioning pada ketidakcocokan. |
| receipt | Repo/commit, provider project/team, CMS dataset, environment, hash, tahap dan receipt ID | DDM MasterRegistryStore.cs · kritis | Simpan di registry internal per desa. Referensi secret disimpan terpisah. |

## Inventaris environment menurut fungsi

| Grup | Nama dan lokasi | Risiko | Perlakuan dan dependensi |
| --- | --- | --- | --- |
| Supabase | NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY di src/lib/supabase/**, SUPABASE_DOCUMENTS_BUCKET di API surat | Kritis | Turunkan URL dan public key dari target yang sama, jangan fallback lintas desa. Service role hanya server target. Verifikasi RLS dan bucket. |
| Sanity | NEXT_PUBLIC_SANITY_PROJECT_ID, NEXT_PUBLIC_SANITY_DATASET, SANITY_API_TOKEN di src/lib/sanity.ts dan API CMS. DDM PrepareVillage.cjs menyiapkan NEXT_PUBLIC_SANITY_STUDIO_URL | Kritis | Hilangkan binding Studio literal; pisahkan token pembentuk proyek dari token editor. Uji preview, dataset dan host Studio. |
| PDF dan origin | PDF_RENDER_BASE_URL, PDF_VILLAGE_OFFICE_ADDRESS, PDF_CHROMIUM_PATH, VERCEL_PROJECT_PRODUCTION_URL, VERCEL_URL di API surat dan src/lib/perangkat | Tinggi | Validasi origin dan alamat hasil render. Chromium path hanya opsional lokal. Perlu verifikasi font/asset dan pemisahan Preview. |
| Peta | NEXT_PUBLIC_GOOGLE_MAPS_API_KEY, NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN, NEXT_PUBLIC_VILLAGE_REFERENCE_READY, NOMINATIM_BASE_URL pada komponen peta dan API geocoding | Tinggi | Batasi key ke origin dan API sesuai provider. Publikasi referensi peta setelah review. |
| Fitur/Build | BUDES_HYBRID_DB_DRAFTS, BUDES_HYBRID_PUBLICATION, NEXT_PUBLIC_INTERNAL_UI_MODE, NEXT_BUILD_DIR, NODE_ENV | Tinggi | Dua flag Hybrid existing ditegakkan server. UI mode dan build dir adalah konfigurasi penampilan/build. Pisahkan dari flag akses. |
| AI | GROQ_API_KEY, GROQ_MODEL di API Help Desk | Tinggi | Opsional per deployment. Perlu guard endpoint dan pengetahuan netral bila fitur diaktifkan. |

Rencana flag fase awal mencakup peta publik, provider GIS, AI Help Desk, portal daring, Hybrid draft/publish, serta popup dan bagian beranda. Visibilitas editorial Sanity saat ini cocok untuk komposisi beranda. Portal dan Hybrid bergantung pada baseline dan role/RLS. Modul internal inti seperti login, role, dan audit menjadi prasyarat administrasi. Flag roda baru untuk statistik atau modul tambahan diperkenalkan setelah audit entry point dan dependency.
