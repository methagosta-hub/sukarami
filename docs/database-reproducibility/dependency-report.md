# Dependency report migrasi

## Root causes terkonfirmasi

1. **Bootstrap `private` tidak ada sebelum pemakaian pertama.** Clean install melewati enam file SQL pertama, lalu gagal pada `20261129041334_harden_letter_signing_workflow.sql` dengan `schema "private" does not exist`. Bootstrap `create schema private` hanya dicoba pada staging sementara untuk menemukan dependency selanjutnya; itu bukan perubahan repository dan bukan baseline.
2. **`public.alur_penandatanganan_surat` direferensikan sebelum dibuat pada riwayat yang tersedia.** Setelah bootstrap sementara, migrasi yang sama gagal dengan `relation "public.alur_penandatanganan_surat" does not exist`. Pencarian seluruh migrasi tracked tidak menemukan `CREATE TABLE` untuk relasi tersebut. Production read-only metadata mengonfirmasi tabel itu memang ada dan memiliki RLS.
3. **Riwayat tracked tidak mereproduksi struktur production.** Production memiliki 116 tabel aplikasi, schema `public`/`private`, 112 function, 98 trigger, 149 policy, dan enam extension. Project kosong yang hanya menjalankan file `.sql` tracked berhenti pada migrasi kedelapan.
4. **File migration backup tidak diterapkan CLI.** CLI melewati file bernama `*.sql.bak`; salah satunya memiliki timestamp versi yang juga tercatat pada migration history production. Menyertakan atau mengurutkannya tanpa mengaudit isi dan dependency tidak aman.

## Dependency yang masih perlu dipetakan

| Objek | Bukti | Status |
|---|---|---|
| Schema `private` | tidak tersedia pada awal clean install; application functions/policies memberikan grant/reference ke schema tersebut | dependency hilang di bootstrap |
| `public.alur_penandatanganan_surat` | dibutuhkan pada migration 20261129041334; tidak ditemukan `CREATE TABLE` di file tracked | sumber DDL belum diketahui |
| function/RPC, trigger, view, indexes, sequences, grants | metadata production menunjukkan jumlah objek, tetapi interface metadata tidak memberikan DDL lengkap | perlu schema-only dump |
| extensions | production metadata: `pg_stat_statements`, `pgcrypto`, `plpgsql`, `postgis`, `supabase_vault`, `uuid-ossp` | versi dan schema placement perlu dump |
| Auth, Storage, seed master | dikelola Supabase / data konfigurasi; bukan bagian baseline aplikasi yang aman untuk disalin mentah | perlu konfigurasi TEST sintetis |

## Riwayat sementara

Production migration history dibaca via katalog konektor read-only. Versi historis ada termasuk 20261129041334; versi 20261202020745 juga tercatat meski file repository saat ini berakhiran `.sql.bak`. Ini menandakan rename/kehilangan file historis atau drift repository. Tidak ada migration history production yang diubah.
