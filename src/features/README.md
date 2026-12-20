# Struktur fitur (domain)

Setiap fitur bisnis ditempatkan dalam folder berdasarkan domain, bukan berdasarkan jenis file secara global.

Pola yang digunakan saat modul bertambah:

```text
features/
  nama-fitur/
    components/       Komponen khusus fitur
    data/             Konfigurasi dan data referensi
    services/         Akses data dan aturan bisnis
    schemas/          Validasi input
    types/            Tipe data fitur
    index.ts          Ekspor publik fitur
```

Domain yang direncanakan:
- `berita/` dan `informasi-publik/`
- `profil-desa/` dan `pemerintahan/`
- `pelayanan/` dan `permohonan-surat/`
- `kependudukan/`
- `produk-hukum/`
- `pembangunan/`
- `pengaduan/`

Prinsip:
1. Komponen lintas fitur berada di `components/`.
2. Komponen yang hanya dipakai satu domain berada di domain fitur.
3. Aturan bisnis tidak diletakkan di komponen tampilan.
4. Akses database dan penyimpanan file kelak melewati lapisan layanan.
5. Data pribadi tidak pernah diekspor ke komponen website publik.
