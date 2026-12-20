# Keputusan lintas modul

Keputusan ini dirangkum pada 15 Desember 2026 dari implementasi, catatan teknis, dan handover yang tersedia.

| Keputusan | Implikasi untuk perubahan berikutnya |
| --- | --- |
| Hybrid Document Studio adalah editor alternatif untuk Master Template. | Pertahankan integrasi dengan pustaka templat, klasifikasi, hubungan layanan, persetujuan, mandat, dan penerbitan yang sudah ada. [Dokumentasi Hybrid](../hybrid-document-studio.md) |
| Versi templat yang dipatok menjadi acuan transaksi historis. | Saat mengubah atau menerbitkan templat, uji bahwa permohonan lama, jawaban, nomor, dan PDF arsip tetap mengacu ke versi yang benar. [Dokumentasi Hybrid](../hybrid-document-studio.md) |
| Web dan PWA memakai kontrak RPC portal yang sama. | Pertahankan identitas field yang stabil dan urutan field yang independen dari tata letak. Simpan jawaban mentah secara terpisah dari pemformatan dokumen. [Kontrak Web](../../src/lib/service-contract.ts) · [Dokumentasi Hybrid](../hybrid-document-studio.md) |
| Akses arsip dan penandatanganan mengikuti kewenangan perangkat desa. | Verifikasi sesi, peran, lingkup desa, mandat, dan status dokumen. Tata letak blok tanda tangan mengikuti alur otorisasi yang berlaku. [Kebijakan arsip privat](../pdf-generator-private-storage.md) |
