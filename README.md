# Sukarami

Website resmi Pemerintah Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, Sumatera Selatan.

Repositori ini menjadi fondasi terintegrasi untuk:
- Website publik desa.
- Portal pelayanan masyarakat.
- Dashboard pemerintahan desa.
- Pengelolaan konten dan dokumen publik.

## Teknologi

- Next.js App Router dan TypeScript
- React
- Tailwind CSS 4 melalui PostCSS
- Lucide React untuk ikon antarmuka
- CSS design tokens dan komponen lokal

## Menjalankan secara lokal

Persyaratan: Node.js 20.9 atau lebih baru.

```bash
npm install
npm run dev
```

Buka http://localhost:3000.

## Pemeriksaan

```bash
npm run lint
npm run build
```

## Struktur proyek

```text
src/
  app/                  Routing dan metadata aplikasi
  components/
    branding/           Logo dan identitas visual
    navigasi/           Navbar dan navigasi responsif
    tata-letak/         Header, footer, dan kerangka halaman
    beranda/            Section halaman utama
    ui/                 Komponen antarmuka reusable
  data/                 Data navigasi dan konten awal
  lib/                  Fungsi bantu
  types/                Tipe data bersama
public/
  logo/                 Aset SVG identitas Sukarami
```

## Prinsip konten

Konten yang membutuhkan data resmi (jumlah penduduk, nama pejabat, kontak, berita, Perdes, statistik, dan dokumen) tidak diisi dengan data contoh yang seolah-olah faktual. Konten tersebut akan dikelola melalui dashboard setelah diverifikasi dan disetujui Pemerintah Desa.

## Catatan arsitektur

Tahap ini berfokus pada website publik dan design system. Database, autentikasi, penyimpanan dokumen penduduk, serta integrasi pemerintah belum diaktifkan. Penentuan infrastruktur produksi dan kepatuhan penyimpanan data harus diselesaikan sebelum data pribadi digunakan.
# sukarami
