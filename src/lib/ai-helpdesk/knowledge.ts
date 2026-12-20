export type OperationalArticle = {
  id: string;
  title: string;
  source: string;
  keywords: string[];
  content: string;
};

export const OPERATIONAL_ARTICLES: OperationalArticle[] = [
  {
    id: "alur-permohonan",
    title: "Alur memproses permohonan warga",
    source: "Panduan Kerja Perangkat Desa · /perangkat/panduan · Pusat Komando",
    keywords: [
      "permohonan", "pengajuan warga", "permohonan warga", "permohonan masuk",
      "pengajuan masuk", "proses permohonan", "memproses permohonan", "verifikasi permohonan",
      "cek berkas", "periksa berkas", "persyaratan warga", "pelayanan warga",
      "nomor adm", "nomor registrasi", "antrean permohonan", "status permohonan",
      "surat pengantar", "layanan dukcapil", "mencatat permohonan"
    ],
    content: [
      "Mulai pekerjaan harian dari Pusat Komando, pada bagian Permohonan & Verifikasi.",
      "1. Catat permohonan dengan memilih jenis layanan dan warga. Sistem membuat nomor ADM sebagai nomor pelacakan.",
      "2. Periksa data identitas, wilayah RT/RW bila diperlukan, lampiran, dan checklist persyaratan sesuai jenis layanan.",
      "3. Jika ada kekurangan, kembalikan permohonan untuk perbaikan dan jelaskan kekurangannya kepada pemohon.",
      "4. Jika berkas layak, lanjutkan ke tahap persetujuan sesuai kewenangan desa.",
      "5. Setelah disetujui, siapkan surat pengantar yang ditautkan ke permohonan. Pastikan template sesuai jenis layanan.",
      "6. Periksa naskah dan PDF pada bagian Dokumen & Pengesahan, lalu teruskan kepada pejabat yang berwenang.",
      "7. Untuk layanan Dukcapil, catat berkas telah diteruskan, pantau hasil dari Disdukcapil, dan catat penyerahan hasil kepada warga.",
      "Nomor ADM hanya untuk melacak permohonan. Nomor surat adalah nomor dokumen resmi."
    ].join("\n")
  },
  {
    id: "pusat-komando",
    title: "Menggunakan Pusat Komando dan antrean tugas",
    source: "Panduan Kerja Perangkat Desa · /perangkat/panduan · /perangkat/dashboard",
    keywords: [
      "pusat komando", "dashboard utama", "halaman utama", "tugas harian",
      "antrean tugas", "pekerjaan saya", "pekerjaan yang masuk", "permohonan dan verifikasi",
      "dokumen dan pengesahan", "tab dokumen", "tab permohonan", "mencari pekerjaan",
      "surat menunggu tanda tangan", "surat menunggu pemeriksaan", "tugas perangkat"
    ],
    content: [
      "Pusat Komando adalah titik awal untuk melihat pekerjaan operasional yang harus ditangani.",
      "Bagian Permohonan & Verifikasi digunakan untuk melihat dan mengerjakan permohonan warga yang masih berjalan.",
      "Bagian Dokumen & Pengesahan digunakan untuk menelusuri dokumen yang diajukan untuk pemeriksaan atau penandatanganan.",
      "Pilih bagian sesuai pekerjaan. Permohonan warga dan proses surat saling berkaitan, tetapi statusnya tidak sama.",
      "Jika permohonan sudah disetujui dan perlu dibuatkan surat, lanjutkan dari detail permohonan dengan template yang sesuai.",
      "Jika surat sudah diajukan, pantau dari Dokumen & Pengesahan, bukan dengan membuat surat baru."
    ].join("\n")
  },
  {
    id: "persetujuan-dan-tanda-tangan",
    title: "Pemeriksaan, persetujuan, dan tanda tangan surat",
    source: "Panduan Kerja Perangkat Desa · /perangkat/panduan · Pusat Komando · Dokumen & Pengesahan",
    keywords: [
      "persetujuan surat", "periksa surat", "pemeriksaan surat", "tanda tangan",
      "penandatanganan", "surat ditandatangani", "surat belum ditandatangani",
      "dokumen pengesahan", "dokumen dan pengesahan", "kembalikan surat",
      "revisi surat", "pejabat penandatangan", "menunggu tanda tangan",
      "siapa yang menandatangani", "pdf final"
    ],
    content: [
      "1. Pastikan naskah dan PDF final telah diperiksa sebelum diajukan.",
      "2. Ajukan dokumen kepada pejabat penandatangan yang dituju melalui alur Dokumen & Pengesahan di Pusat Komando.",
      "3. Sekretaris Desa atau Kasi sesuai hak akses dapat menelaah naskah dan mengembalikannya untuk perbaikan.",
      "4. Pejabat yang ditetapkan menandatangani dokumen. Alur kerja saat ini menggunakan tanda tangan fisik dan unggahan salinan hasil pemindaian.",
      "5. Setelah ditandatangani, periksa status surat pada Register Surat & Arsip atau antrean Dokumen & Pengesahan.",
      "PDF yang berhasil dibuat belum berarti surat telah sah atau selesai ditandatangani."
    ].join("\n")
  },
  {
    id: "master-template",
    title: "Membuat dan mengelola Master Template Surat",
    source: "Master Template Surat · /perangkat/templat-surat",
    keywords: [
      "master template", "master templat", "template surat", "templat surat",
      "buat template", "buat templat", "membuat template", "membuat templat",
      "format baku surat", "template pengantar", "surat pengantar", "placeholder",
      "field surat", "revisi template", "terbitkan template", "klasifikasi surat",
      "kop surat", "isi surat", "tanda tangan template", "template layanan"
    ],
    content: [
      "Master Template Surat adalah tempat menyiapkan format baku yang dapat dipakai berulang. Menu ini berbeda dari Buat Surat, yang digunakan untuk membuat dokumen tertentu.",
      "Hak akses pengelolaan template diberikan kepada Administrator Platform, Sekretaris Desa, dan Kasi Pemerintahan.",
      "1. Buka DOKUMEN & ARSIP, lalu pilih Master Template Surat.",
      "2. Pilih template yang sudah ada atau mulai membuat template baru dari format baku yang tersedia.",
      "3. Lengkapi identitas template, kode klasifikasi, nama, uraian penggunaan, dan layanan yang akan memakai template.",
      "4. Susun judul, perihal, sifat surat, penerima, tembusan bila diperlukan, dan isi surat.",
      "5. Untuk data yang diisi saat surat diproses, gunakan menu sisipkan field/placeholder pada paragraf. Field tambahan dapat didefinisikan pada editor, lalu ditempatkan pada isi surat dengan placeholder yang sesuai.",
      "6. Periksa kop dan tata letak, blok penandatangan, serta bagian identitas yang akan dicetak.",
      "7. Buka Pratinjau dan gunakan Export PDF untuk memeriksa hasil. Format tampilan template, pratinjau, dan cetak dibuat konsisten.",
      "8. Simpan sebagai draft terlebih dahulu. Setelah diperiksa, terbitkan versi template.",
      "9. Template yang sudah terbit tidak diedit langsung. Gunakan Buat revisi versi baru agar versi lama dan surat yang sudah menggunakan versi lama tetap tersimpan.",
      "Template mengatur kerangka surat. Template tidak menggantikan pemeriksaan dan persetujuan pejabat berwenang."
    ].join("\n")
  },
  {
    id: "buat-surat",
    title: "Membuat surat umum atau surat dari permohonan",
    source: "Buat Surat · /perangkat/surat-arsip/buat · Panduan Kerja Perangkat Desa",
    keywords: [
      "buat surat", "membuat surat", "surat umum", "buat surat umum",
      "surat dari permohonan", "surat untuk warga", "surat keterangan",
      "cetak surat", "mencetak surat", "print surat", "unduh surat",
      "export pdf", "ekspor pdf", "download pdf", "pratinjau surat",
      "nomor surat", "perihal surat", "penerima surat", "surat keluar"
    ],
    content: [
      "Tentukan dahulu apakah surat dibuat dari permohonan warga atau sebagai surat umum.",
      "Untuk surat yang berkaitan dengan permohonan, buka detail permohonan melalui Pusat Komando dan gunakan template yang ditautkan ke jenis layanan tersebut.",
      "Untuk surat umum, buka DOKUMEN & ARSIP lalu pilih Buat surat umum.",
      "Halaman Buat Surat menggunakan template aktif yang sudah memiliki versi terbit. Template draft atau yang tidak aktif belum tersedia untuk pembuatan surat.",
      "Lengkapi data surat sesuai formulir, termasuk penerima, nomor, perihal, dan data yang diperlukan. Periksa kembali sebelum membuat PDF.",
      "Periksa pratinjau dan pastikan placeholder telah terisi serta tata letak layak dicetak.",
      "Simpan atau export PDF final melalui fungsi yang tersedia, lalu ajukan ke pemeriksaan dan penandatanganan.",
      "Jangan menganggap PDF sebagai surat sah sebelum pemeriksaan dan penandatanganan selesai."
    ].join("\n")
  },
  {
    id: "surat-arsip",
    title: "Mencari dan memantau Surat Masuk, Surat Keluar, dan Arsip",
    source: "Register Surat & Arsip · /perangkat/surat-arsip · Panduan Kerja Perangkat Desa",
    keywords: [
      "register surat", "arsip surat", "surat masuk", "surat keluar",
      "cari surat", "mencari surat", "lihat arsip", "nomor agenda",
      "status surat", "surat diterbitkan", "surat sudah dikirim",
      "surat sudah ditandatangani", "menelusuri dokumen"
    ],
    content: [
      "Gunakan Register Surat & Arsip untuk mencari surat masuk, surat keluar, dan surat yang telah diterbitkan.",
      "1. Pilih kelompok Surat Masuk, Surat Keluar, atau Surat Diterbitkan sesuai dokumen yang dicari.",
      "2. Periksa nomor agenda, nomor surat, tanggal, perihal, penerima/pengirim, dan status.",
      "3. Bedakan status konsep, PDF arsip, dan status tanda tangan. Nomor ADM permohonan tidak sama dengan nomor surat.",
      "Untuk membuat naskah baru, buka Buat surat umum. Untuk dokumen yang sudah diajukan, lanjutkan pemantauan melalui Dokumen & Pengesahan di Pusat Komando.",
      "Jangan mengubah isi PDF yang sudah diajukan untuk tanda tangan dari halaman register."
    ].join("\n")
  },
  {
    id: "nomor-adm-dan-nomor-surat",
    title: "Perbedaan nomor ADM dan nomor surat",
    source: "Panduan Kerja Perangkat Desa · /perangkat/panduan",
    keywords: [
      "nomor adm", "nomor surat", "beda nomor", "perbedaan nomor",
      "nomor permohonan", "nomor registrasi", "kode permohonan",
      "nomor agenda", "nomor pelacakan"
    ],
    content: [
      "Nomor ADM adalah nomor pelacakan satu permohonan layanan warga.",
      "Nomor surat adalah nomor dokumen resmi yang dibuat dengan tata penomoran surat desa.",
      "Satu permohonan dapat menghasilkan atau berkaitan dengan surat, tetapi nomor ADM dan nomor surat tidak sama.",
      "Gunakan nomor ADM ketika mencari status permohonan. Gunakan nomor surat ketika merujuk atau mengarsipkan dokumen resmi."
    ].join("\n")
  },
  {
    id: "data-kependudukan",
    title: "Mengelola data penduduk, Kartu Keluarga, dan wilayah",
    source: "Data Kependudukan · /perangkat/kependudukan · Panduan Kerja Perangkat Desa",
    keywords: [
      "data penduduk", "penduduk", "kependudukan", "data warga",
      "ubah data warga", "perbarui data penduduk", "edit penduduk",
      "data keluarga", "kartu keluarga", "kk", "nomor kk",
      "anggota keluarga", "kepala keluarga", "hubungan keluarga",
      "dusun", "rt", "rw", "alamat warga", "wilayah administratif",
      "peristiwa kependudukan", "kelahiran", "kematian", "pindah datang",
      "cari nik", "cari nama penduduk", "verifikasi kk"
    ],
    content: [
      "Data Kependudukan adalah modul untuk mengelola data induk penduduk, Kartu Keluarga, anggota keluarga, wilayah administratif, serta peristiwa kependudukan.",
      "1. Cari data penduduk atau keluarga yang sudah terdaftar sebelum digunakan sebagai pemohon layanan.",
      "2. Periksa konsistensi nama, alamat, RT/RW, dusun, hubungan keluarga, dan catatan peristiwa kependudukan.",
      "3. Untuk perubahan data, gunakan dokumen pendukung atau hasil verifikasi sebagai dasar. Jangan mengubah data hanya berdasarkan perkiraan.",
      "4. Periksa keterkaitan anggota keluarga dengan Kartu Keluarga yang benar.",
      "5. Batasi tampilan dan penggunaan NIK serta nomor KK hanya untuk keperluan pekerjaan yang berwenang.",
      "Untuk memproses pengajuan layanan warga, kembali ke Pusat Komando. Modul Data Kependudukan adalah data induk, bukan antrean permohonan."
    ].join("\n")
  },
  {
    id: "standar-pelayanan",
    title: "Menyiapkan Standar Pelayanan dan katalog layanan",
    source: "Standar Pelayanan & SPM · /perangkat/pelayanan · Panduan modul",
    keywords: [
      "standar pelayanan", "spm", "standar pelayanan minimal",
      "katalog layanan", "jenis layanan", "jenis pelayanan",
      "persyaratan layanan", "syarat pelayanan", "estimasi pelayanan",
      "waktu layanan", "verifikasi rt rw", "alur persetujuan",
      "mengatur pelayanan", "portal pelayanan", "formulir layanan",
      "syarat pengajuan warga"
    ],
    content: [
      "Standar Pelayanan & SPM digunakan untuk menyiapkan aturan layanan sebelum petugas melayani warga satu per satu. Ini bukan antrean untuk mengubah status permohonan harian.",
      "1. Pada Katalog Layanan, pastikan nama, kode, kelompok, estimasi hari kerja, dan kebutuhan verifikasi sesuai ketentuan desa.",
      "2. Pada Persyaratan Layanan, pilih jenis layanan yang tepat. Tandai syarat umum sebagai wajib dan dokumen khusus skenario sebagai kondisional.",
      "3. Periksa master alur persetujuan yang telah disepakati desa.",
      "4. Gunakan komponen SPM untuk mengenali bagian yang sudah tersedia dan yang masih perlu dilengkapi.",
      "5. Setelah master layanan siap, petugas memproses permohonan warga dari Permohonan & Verifikasi di Pusat Komando.",
      "Pemeriksaan pada halaman ini tidak menggantikan penetapan SPM melalui keputusan Kepala Desa."
    ].join("\n")
  },
  {
    id: "administrasi-pemerintahan",
    title: "Administrasi umum, pemerintahan, dan pembagian tugas",
    source: "Administrasi Umum dan Pemerintahan & Perangkat · Panduan modul",
    keywords: [
      "administrasi umum", "register administrasi", "peraturan desa",
      "perdes", "keputusan kepala desa", "sk kepala desa",
      "pemerintahan desa", "perangkat desa", "struktur organisasi",
      "unit kerja", "jabatan", "uraian tugas", "penugasan",
      "musyawarah", "absensi", "kehadiran perangkat"
    ],
    content: [
      "Administrasi Umum digunakan untuk register administrasi, Peraturan Desa, dan Keputusan Kepala Desa beserta nomor, tanggal, status, dan dokumen pendukung.",
      "Untuk mencatat dokumen, pilih jenis register yang benar, lengkapi identitas dokumen sesuai naskah yang sah, lalu simpan dan arsipkan.",
      "Pemerintahan & Perangkat digunakan untuk struktur unit kerja, jabatan, perangkat, penugasan, musyawarah, dan absensi.",
      "Periksa struktur dan jabatan, catat penugasan beserta hasil yang diharapkan, penanggung jawab dan tenggat, kemudian pantau kegiatan serta kehadiran berdasarkan fakta.",
      "Aplikasi membantu pencatatan administrasi; aplikasi tidak menggantikan keputusan resmi tentang jabatan atau kewenangan."
    ].join("\n")
  },
  {
    id: "pembangunan",
    title: "Mengelola rencana dan progres pembangunan desa",
    source: "Pembangunan · /perangkat/pembangunan · Panduan modul",
    keywords: [
      "pembangunan desa", "rencana pembangunan", "program pembangunan",
      "kegiatan pembangunan", "progres pembangunan", "progress pembangunan",
      "capaian fisik", "capaian keuangan", "volume kegiatan",
      "target waktu", "sumber dana pembangunan", "kendala kegiatan",
      "bukti pelaksanaan"
    ],
    content: [
      "Modul Pembangunan digunakan untuk menata rencana, program, kegiatan, target waktu, sumber dana, serta perkembangan kegiatan.",
      "1. Pastikan kegiatan terhubung dengan rencana dan program yang disepakati.",
      "2. Catat volume, anggaran, sumber dana, penanggung jawab, dan target waktu.",
      "3. Perbarui progres fisik maupun keuangan berdasarkan capaian yang dapat diperiksa.",
      "4. Catat kendala dan bukti pelaksanaan untuk diverifikasi.",
      "Gunakan Laporan & Akuntabilitas untuk pemantauan lintas bidang. Jangan memakai modul ini untuk menggantikan pencatatan transaksi keuangan resmi."
    ].join("\n")
  },
  {
    id: "keuangan-aset",
    title: "Memantau keuangan dan aset desa",
    source: "Keuangan & Aset · /perangkat/keuangan-aset · Panduan modul",
    keywords: [
      "keuangan desa", "anggaran desa", "realisasi anggaran",
      "tahun anggaran", "sumber dana", "program anggaran",
      "aset desa", "inventaris", "barang milik desa",
      "mutasi aset", "pemeliharaan aset", "kondisi aset",
      "bukti transaksi", "pengeluaran", "penerimaan"
    ],
    content: [
      "Modul Keuangan & Aset digunakan untuk melihat ringkasan anggaran, program, realisasi, inventaris aset, mutasi, dan pemeliharaan.",
      "1. Periksa tahun anggaran, sumber dana, dan dokumen penetapan.",
      "2. Catat atau periksa realisasi berdasarkan bukti yang sah. Pastikan nomor bukti, tanggal, uraian, nilai, penerima/penyetor, dan status verifikasi benar.",
      "3. Pada inventaris aset, perbarui kondisi, lokasi, mutasi, dan pemeliharaan berdasarkan dokumen pendukung.",
      "Modul ini bukan pengganti aplikasi penatausahaan resmi atau bukti transaksi."
    ].join("\n")
  },
  {
    id: "sosial-pengaduan",
    title: "Mengelola kegiatan sosial dan pengaduan masyarakat",
    source: "Sosial & Masyarakat dan Pengaduan & Aspirasi · Panduan modul",
    keywords: [
      "sosial", "masyarakat", "lembaga kemasyarakatan", "posyandu",
      "program sosial", "kegiatan warga", "penerima manfaat",
      "pengaduan", "aduan warga", "aspirasi", "keluhan warga",
      "tindak lanjut pengaduan", "laporan pengaduan", "kerahasiaan pelapor"
    ],
    content: [
      "Modul Sosial & Masyarakat digunakan untuk mengelola lembaga kemasyarakatan, program sosial, posyandu, dan kegiatan warga. Perbarui identitas lembaga berdasarkan dokumen, catat rencana program, penyelenggara, sumber dana, jadwal, dan hasil kegiatan.",
      "Modul Pengaduan & Aspirasi digunakan untuk mencatat kategori pengaduan, tingkat kerahasiaan, status, penanggung jawab, dan rekam tindak lanjut.",
      "Terima dan klasifikasikan pengaduan, tentukan jalur penanganan, catat tindakan dan penanggung jawab, lalu tutup dengan alasan hasil yang jelas.",
      "Jaga kerahasiaan identitas pelapor, lokasi sensitif, dan lampiran. Jangan membagikan informasi kepada pihak yang tidak berkepentingan."
    ].join("\n")
  },
  {
    id: "informasi-publik",
    title: "Mengelola informasi publik dan permohonan informasi",
    source: "Informasi Publik · /perangkat/informasi-publik · Panduan modul",
    keywords: [
      "informasi publik", "dokumen publik", "permohonan informasi",
      "ppid", "publikasi dokumen", "status publikasi",
      "klasifikasi informasi", "informasi dikecualikan",
      "rahasia", "unggah dokumen publik"
    ],
    content: [
      "Modul Informasi Publik digunakan untuk mengelola dokumen yang memang berhak dipublikasikan dan memantau permohonan informasi masyarakat.",
      "1. Periksa klasifikasi dokumen dan pastikan dokumen berstatus publik sebelum ditampilkan.",
      "2. Lengkapi metadata seperti judul, kategori, nomor, tanggal, dan status publikasi.",
      "3. Pantau tanggal masuk, batas jawaban, status permohonan informasi, dan alasan bila permohonan ditolak.",
      "Jangan mengunggah data pribadi atau informasi yang dikecualikan tanpa pemeriksaan dan dasar yang sah."
    ].join("\n")
  },
  {
    id: "laporan",
    title: "Menggunakan Laporan dan Akuntabilitas",
    source: "Laporan & Akuntabilitas · /perangkat/laporan · Panduan modul",
    keywords: [
      "laporan desa", "laporan akuntabilitas", "laporan kegiatan",
      "laporan pembangunan", "laporan keuangan", "statistik",
      "evaluasi", "ringkasan lintas bidang", "data laporan",
      "pemantauan kinerja"
    ],
    content: [
      "Laporan & Akuntabilitas digunakan untuk memantau ringkasan lintas bidang seperti pelayanan, keuangan, pembangunan, dan pengaduan.",
      "1. Pilih bidang yang ingin dipantau.",
      "2. Jika angka perlu dikoreksi, telusuri rekaman pada modul sumbernya.",
      "3. Untuk laporan formal, verifikasi data, lengkapi narasi dan dokumen, lalu ikuti prosedur penandatanganan serta penyampaian.",
      "Angka ringkasan bukan otomatis laporan resmi yang telah diverifikasi atau ditandatangani."
    ].join("\n")
  },
  {
    id: "peta-kependudukan",
    title: "Menggunakan Peta Kependudukan dan memeriksa hubungan rumah dengan KK",
    source: "Peta Kependudukan (Lama) · Rumah Tertaut · /perangkat/peta-kependudukan",
    keywords: [
      "peta kependudukan", "peta rumah", "polygon rumah", "poligon rumah",
      "rumah di peta", "data rumah", "bangunan rumah", "peta penduduk",
      "nama penghuni", "nama kepala keluarga", "hubungkan rumah",
      "tautkan rumah", "tautkan kk", "kk di peta", "rumah dan kk",
      "layer rumah", "layer dan tools", "warna rumah", "opacity rumah",
      "dusun berubah", "rt berubah", "rw berubah", "peta tidak berubah",
      "maps tidak berubah", "peta belum update", "realtime peta"
    ],
    content: [
      "Peta Kependudukan (Lama) · Rumah Tertaut menampilkan polygon bangunan rumah dan relasinya dengan Kartu Keluarga agar petugas dapat mengenali rumah serta keluarga yang terkait.",
      "Untuk mengelola wilayah keluarga, periksa data penduduk dan Kartu Keluarga pada menu Data Kependudukan. Pastikan alamat, Dusun, RT, dan RW sudah benar dan tersimpan.",
      "Untuk mengelola hubungan rumah dengan KK, pilih objek rumah pada Peta Kependudukan (Lama) · Rumah Tertaut dan gunakan panel properti/relasi yang tersedia. Pastikan KK yang dipilih memang menempati rumah tersebut.",
      "Peta dirancang memperbarui tampilan setelah perubahan pada data penduduk, Kartu Keluarga, anggota keluarga, bangunan rumah, atau hubungan rumah-KK diterima oleh sistem. Perubahan seharusnya tidak perlu digambar ulang.",
      "Jika perubahan wilayah sudah tersimpan tetapi peta belum menyesuaikan, muat ulang halaman Peta Kependudukan (Lama) · Rumah Tertaut satu kali. Periksa lagi data pada objek rumah yang dipilih.",
      "Jika setelah dimuat ulang nama penghuni atau wilayah tetap tidak sesuai, jangan mengubah polygon atau menghapus relasi untuk memaksa pembaruan. Catat nama halaman, objek yang dipilih, perubahan yang baru disimpan, dan waktu kejadian, lalu hubungi Javawasthu IT Solution (Administrator Sistem/Tim Teknis IT) di 081394562407.",
      "Gunakan Layer & Tools untuk mengatur tampilan layer. Bila warna atau transparansi membuat seluruh peta tertutup, kembalikan pengaturan layer ke nilai semula dan jangan mengubah layer lain."
    ].join("\n")
  },
  {
    id: "peta-google-kml",
    title: "Mengimpor KML atau GeoJSON pada Peta Google & Data Persil",
    source: "Peta Google & Data Persil · /perangkat/peta-google",
    keywords: [
      "peta google", "data persil", "impor kml", "import kml",
      "unggah kml", "upload kml", "file kml", "google earth",
      "geojson", "impor geojson", "polygon bpn", "data bpn",
      "survei gps", "koordinat gps", "polygon persil", "bidang tanah",
      "simpan geometri", "polygon tidak tampil", "kml tidak terbaca"
    ],
    content: [
      "Peta Google & Data Persil adalah workspace geospasial terpisah. Halaman ini menerima file KML, GeoJSON, atau JSON dari data BPN dan sumber pengukuran independen.",
      "1. Buka menu Peta Google & Data Persil.",
      "2. Pada bagian Impor data spasial, tentukan Kategori objek: Bidang tanah/persil, Bangunan hasil survei GPS, atau Objek lainnya.",
      "3. Tentukan Sumber data geometri: Data BPN, Survei GPS, atau GeoJSON independen lainnya.",
      "4. Pilih file melalui tombol Pilih file KML / GeoJSON. Format yang diterima adalah .kml, .geojson, atau .json.",
      "5. Setelah file dibaca, periksa jumlah dan daftar polygon pada bagian Geometri workspace. Hasil impor berstatus belum disimpan.",
      "6. Bila objek sudah benar, tekan Simpan geometri ke Supabase. Periksa jumlah tersimpan setelah proses selesai.",
      "Peta Google menggunakan citra satelit sebagai konteks visual. Jangan menggambar atau menelusuri batas bangunan/persil berdasarkan citra Google; gunakan polygon dari data BPN, GeoJSON independen, atau hasil survei GPS.",
      "Workspace ini berbeda dari Peta Kependudukan. Mengimpor geometri di sini tidak otomatis membuat hubungan rumah dengan Kartu Keluarga pada Peta Kependudukan."
    ].join("\n")
  },
  {
    id: "menu-dashboard",
    title: "Mengenali menu dan fungsi dashboard perangkat desa",
    source: "Navigasi Dashboard · Panduan Kerja Perangkat Desa",
    keywords: [
      "menu dashboard", "menu apa", "mencari menu", "navigasi dashboard",
      "dimana menu", "di mana menu", "menu kependudukan", "menu peta",
      "menu surat", "menu template", "menu bantuan", "menu pembangunan",
      "menu keuangan", "menu pengaduan", "menu notifikasi",
      "fungsi menu", "halaman apa", "buka modul"
    ],
    content: [
      "Bar navigasi utama menyediakan workspace Workflow, Data, Peta, Analitik, dan Pengaturan. Pusat Komando berada di Workflow.",
      "Tombol Semua modul membuka daftar halaman yang dikelompokkan menurut DATA & STANDAR LAYANAN, DOKUMEN & ARSIP, TATA KELOLA DESA, SOSIAL & INFORMASI, MONITORING, PENGATURAN SISTEM, serta BANTUAN & AKUN.",
      "DATA & STANDAR LAYANAN memuat Standar Pelayanan & SPM, Data Kependudukan, Peta Kependudukan (Lama) · Rumah Tertaut, Peta Google & Data Persil, dan Administrasi Terpadu.",
      "DOKUMEN & ARSIP memuat Register Surat & Arsip, Buat surat umum, dan Master Template Surat.",
      "TATA KELOLA DESA memuat Pemerintahan & Perangkat, Administrasi Umum, Pembangunan, serta Keuangan & Aset.",
      "SOSIAL & INFORMASI memuat Sosial & Masyarakat, Pengaduan & Aspirasi, serta Informasi Publik.",
      "MONITORING memuat Statistik Demografi dan Laporan & Akuntabilitas.",
      "PENGATURAN SISTEM memuat Pengguna & Hak Akses, Tampilan & Layout, serta Preferensi Notifikasi untuk akun yang berwenang.",
      "BANTUAN & AKUN memuat Panduan Kerja dan Profil Saya. Asisten Desa dapat dibuka melalui tombol AI di bar navigasi.",
      "Jika menu tidak tampil, menu tersebut mungkin dibatasi berdasarkan hak akses akun. Hubungi administrator desa untuk pemeriksaan akses."
    ].join("\n")
  }
];

const STOP_WORDS = new Set([
  "apa", "apakah", "bagaimana", "mengapa", "kenapa", "siapa", "dimana",
  "mana", "kapan", "berapa", "saya", "aku", "kami", "kita", "anda",
  "tolong", "mohon", "bisa", "dapat", "ingin", "mau", "cara", "untuk",
  "dari", "dengan", "pada", "dalam", "yang", "dan", "atau", "ke",
  "di", "ini", "itu", "nya", "adalah", "apakah", "sudah", "belum",
  "terus", "lalu", "kemudian", "setelah", "sebelum", "ketika", "kalau",
  "jika", "agar", "supaya", "the", "how", "to", "of"
]);

const TOKEN_ALIASES: Record<string, string> = {
  "mencetak": "cetak",
  "dicetak": "cetak",
  "cetakan": "cetak",
  "printing": "cetak",
  "print": "cetak",
  "mengurus": "urus",
  "pengurusan": "urus",
  "diurus": "urus",
  "membuat": "buat",
  "dibuat": "buat",
  "pembuatan": "buat",
  "membikin": "buat",
  "mengajukan": "ajukan",
  "diajukan": "ajukan",
  "pengajuan": "ajukan",
  "memproses": "proses",
  "diproses": "proses",
  "pemrosesan": "proses",
  "memeriksa": "periksa",
  "diperiksa": "periksa",
  "pemeriksaan": "periksa",
  "mengecek": "cek",
  "pengecekan": "cek",
  "mengubah": "ubah",
  "diubah": "ubah",
  "perubahan": "ubah",
  "memperbarui": "perbarui",
  "pembaruan": "perbarui",
  "ditandatangani": "tandatangan",
  "menandatangani": "tandatangan",
  "penandatanganan": "tandatangan",
  "persetujuan": "setuju",
  "disetujui": "setuju",
  "menyetujui": "setuju",
  "permintaan": "permintaan"
};

function normalizeText(value: string) {
  return value
    .toLocaleLowerCase("id-ID")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string) {
  return normalizeText(value)
    .split(" ")
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .map((word) => TOKEN_ALIASES[word] ?? word);
}

export function findOperationalArticles(query: string, limit = 4) {
  const normalizedQuery = normalizeText(query);
  const queryWords = new Set(tokenize(query));
  if (!normalizedQuery || queryWords.size === 0) return [];

  return OPERATIONAL_ARTICLES
    .map((article) => {
      let score = 0;
      const matchedKeywordTokens = new Set<string>();

      for (const keyword of article.keywords) {
        const normalizedKeyword = normalizeText(keyword);
        const keywordWords = tokenize(keyword);
        if (!keywordWords.length) continue;

        if (normalizedKeyword.length > 3 && normalizedQuery.includes(normalizedKeyword)) {
          score += normalizedKeyword.includes(" ") ? 5.5 : 3.2;
        }

        const overlap = keywordWords.filter((word) => queryWords.has(word));
        if (overlap.length === keywordWords.length) {
          score += keywordWords.length > 1 ? 2.2 : 1.35;
        } else if (overlap.length >= 2) {
          score += 0.75 * overlap.length;
        } else if (overlap.length === 1) {
          matchedKeywordTokens.add(overlap[0]);
        }
      }

      score += Math.min(matchedKeywordTokens.size * 0.35, 1.4);

      const titleWords = tokenize(article.title);
      const titleOverlap = titleWords.filter((word) => queryWords.has(word));
      if (titleWords.length > 0 && titleOverlap.length === titleWords.length) score += 2.5;
      else if (titleOverlap.length >= 2) score += 1.25;

      const contentWords = new Set(tokenize(article.content));
      let contentOverlap = 0;
      for (const word of queryWords) {
        if (contentWords.has(word)) contentOverlap += 1;
      }
      score += Math.min(contentOverlap * 0.08, 0.8);

      return { article, score };
    })
    .filter((item) => item.score >= 0.85)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.article);
}
