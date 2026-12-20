export type CmsFieldType =
  | "text" | "long" | "number" | "date" | "datetime"
  | "boolean" | "image" | "file" | "list" | "rich" | "json";

export type CmsField = {
  name: string;
  label: string;
  type?: CmsFieldType;
  options?: string[];
  required?: boolean;
  hint?: string;
};

export const cmsModules = [
  {
    slug: "berita", type: "newsArticle", title: "Berita Desa", singular: "Berita",
    description: "Tulis, sunting, dan terbitkan berita desa.", titleField: "headline",
    fields: [
      ["headline", "Headline", "text", true], ["slug", "Slug URL", "text"],
      ["deck", "Subjudul", "text"], ["summary", "Ringkasan berita", "long", true],
      ["category", "Rubrik", "list", true, ["Pemerintahan", "Pelayanan Publik", "Pembangunan", "Pemberdayaan Masyarakat", "Sosial & Kesehatan", "Pendidikan", "Lingkungan", "Ekonomi & UMKM", "Budaya & Olahraga", "Lainnya"]],
      ["authorName", "Nama penulis", "text", true], ["authorRole", "Jabatan penulis", "text"],
      ["editorName", "Editor", "text"], ["dateline", "Lokasi peliputan", "text"],
      ["coverImage", "Foto utama", "image", true], ["coverAlt", "Alt foto utama", "text", true],
      ["coverCaption", "Caption foto", "text"], ["coverCredit", "Kredit foto", "text"],
      ["videoUrl", "URL video", "text"], ["body", "Naskah berita", "rich", true],
      ["sourceNote", "Catatan sumber", "long"], ["location", "Lokasi peristiwa", "text"],
      ["eventDate", "Tanggal peristiwa", "date"], ["publishedAt", "Tanggal terbit", "datetime", true],
      ["status", "Status", "list", true, ["draft", "review", "published", "archived"]],
      ["isFeatured", "Berita unggulan", "boolean"], ["isPinned", "Sematkan di atas", "boolean"],
      ["tags", "Tag (satu per baris)", "long"],
    ],
  },
  {
    slug: "pengumuman", type: "announcement", title: "Pengumuman", singular: "Pengumuman",
    description: "Terbitkan informasi resmi dan lampiran.", titleField: "title",
    fields: [
      ["title", "Judul pengumuman", "text", true], ["slug", "Slug URL", "text"],
      ["summary", "Ringkasan", "long"], ["body", "Isi pengumuman", "rich", true],
      ["coverImage", "Gambar pengumuman", "image"], ["attachment", "Lampiran dokumen", "file"],
      ["attachmentTitle", "Nama lampiran", "text"], ["announcementNumber", "Nomor surat", "text"],
      ["issuer", "Penerbit", "text"], ["publishedAt", "Tanggal terbit", "datetime", true],
      ["validUntil", "Berlaku sampai", "datetime"],
      ["priority", "Prioritas", "list", false, ["normal", "important", "urgent"]],
      ["status", "Status", "list", false, ["draft", "published", "archived"]],
      ["isPinned", "Sematkan di atas", "boolean"],
    ],
  },
  {
    slug: "kegiatan", type: "villageActivity", title: "Kegiatan Desa", singular: "Kegiatan",
    description: "Kelola agenda, dokumentasi, lokasi, dan status kegiatan.", titleField: "title",
    fields: [
      ["title", "Nama kegiatan", "text", true], ["slug", "Slug URL", "text"],
      ["category", "Kategori", "list", false, ["Pemerintahan", "Musyawarah", "Pembangunan", "Sosial", "Keagamaan", "Pendidikan", "Kesehatan", "Olahraga", "Pemberdayaan", "Lainnya"]],
      ["description", "Deskripsi", "rich"], ["startAt", "Waktu mulai", "datetime", true],
      ["endAt", "Waktu selesai", "datetime"], ["location", "Lokasi", "text"],
      ["organizer", "Penyelenggara", "text"], ["coverImage", "Foto sampul", "image"],
      ["registrationUrl", "Tautan pendaftaran", "text"],
      ["status", "Status kegiatan", "list", true, ["upcoming", "ongoing", "completed", "cancelled"]],
      ["isFeatured", "Kegiatan unggulan", "boolean"],
    ],
  },
  {
    slug: "profil", type: "villageProfile", title: "Profil Desa", singular: "Profil Desa",
    description: "Kelola gambaran umum, sejarah, visi misi, geografis, dan potensi.", titleField: "title", single: true,
    fields: [
      ["title", "Judul profil", "text", true], ["shortDescription", "Ringkasan profil", "long"],
      ["coverImage", "Foto sampul", "image"], ["coverAlt", "Alt foto sampul", "text"],
      ["historyTitle", "Judul sejarah", "text"], ["history", "Sejarah desa", "rich"],
      ["vision", "Visi desa", "long"], ["missions", "Misi (satu per baris)", "long"],
      ["geographicalDescription", "Deskripsi geografis", "rich"],
      ["areaSize", "Luas wilayah", "text"], ["borderNorth", "Batas utara", "text"],
      ["borderSouth", "Batas selatan", "text"], ["borderEast", "Batas timur", "text"],
      ["borderWest", "Batas barat", "text"], ["potentials", "Potensi desa (JSON)", "json"],
    ],
  },
  {
    slug: "perangkat", type: "organizationMember", title: "Perangkat & Unsur Pemerintahan",
    singular: "Pejabat / Unsur Pemerintahan",
    description: "Kelola Kepala Desa, Sekretaris Desa, perangkat, BPD, dan unsur kelembagaan. Atur posisi bagan melalui menu Bagan Pemerintahan.",
    titleField: "fullName",
    fields: [
      ["fullName", "Nama lengkap dan gelar", "text", true], ["position", "Jabatan / peran", "text", true],
      ["organizationUnit", "Lembaga / unsur", "list", true, ["Pemerintah Desa", "Badan Permusyawaratan Desa (BPD)", "LPM", "PKK", "Karang Taruna", "Posyandu", "Lembaga Adat", "Lainnya"]],
      ["photo", "Foto resmi", "image"], ["photoAlt", "Alt foto", "text"],
      ["employeeNumber", "NIP kedinasan (opsional)", "text"],
      ["termStart", "Awal masa jabatan", "date"], ["termEnd", "Akhir masa jabatan", "date"],
      ["order", "Urutan tampil", "number"], ["isActive", "Masih menjabat / aktif", "boolean"],
      ["showInChart", "Tampilkan pada bagan pemerintahan", "boolean"],
      ["shortBio", "Profil singkat", "long"],
    ],
  },
  {
    slug: "tokoh", type: "villageFigure", title: "Profil Tokoh Desa", singular: "Profil Tokoh",
    description: "Terbitkan kisah, kiprah, kontribusi, dan nilai keteladanan tokoh Desa Sukarami.",
    titleField: "fullName",
    fields: [
      ["fullName", "Nama lengkap dan gelar", "text", true], ["slug", "Slug URL", "text"],
      ["roleTitle", "Peran / bidang ketokohan", "text"], ["category", "Kategori tokoh", "list", true, ["Tokoh masyarakat", "Tokoh agama", "Tokoh adat", "Tokoh pendidikan", "Tokoh perempuan", "Tokoh pemuda", "Pelopor pembangunan", "Lainnya"]],
      ["photo", "Foto tokoh", "image"], ["photoAlt", "Alt foto", "text"],
      ["shortBio", "Ringkasan profil", "long", true], ["biography", "Kisah hidup", "rich"],
      ["contributions", "Kontribusi untuk desa", "rich"], ["values", "Nilai keteladanan", "long"],
      ["inspirationalQuote", "Kutipan / pesan tokoh", "long"],
      ["isFeatured", "Tampilkan sebagai tokoh pilihan di beranda", "boolean"],
      ["order", "Urutan tampil", "number"],
      ["status", "Status publikasi", "list", true, ["draft", "published", "archived"]],
    ],
  },
  {
    slug: "layanan", type: "villageService", title: "Layanan Desa", singular: "Layanan",
    description: "Atur informasi umum layanan desa dan tautan layanan online.", titleField: "title",
    fields: [
      ["title", "Nama layanan", "text", true], ["slug", "Slug URL", "text"],
      ["shortDescription", "Deskripsi singkat", "long"], ["iconName", "Nama ikon Lucide", "text"],
      ["requirements", "Persyaratan (satu per baris)", "long"], ["steps", "Langkah layanan (JSON)", "json"],
      ["serviceTime", "Estimasi waktu", "text"], ["feeInfo", "Biaya / tarif resmi", "text"],
      ["contact", "Kontak layanan", "text"], ["externalUrl", "Tautan layanan online", "text"],
      ["order", "Urutan tampil", "number"], ["isActive", "Aktif ditampilkan", "boolean"],
    ],
  },
  {
    slug: "dokumen", type: "publicDocument", title: "Dokumen Publik", singular: "Dokumen",
    description: "Unggah dokumen yang sudah diperiksa dan layak dipublikasikan.", titleField: "title",
    fields: [
      ["title", "Nama dokumen", "text", true], ["documentNumber", "Nomor dokumen", "text"],
      ["category", "Kategori", "list", true, ["Peraturan Desa", "Keputusan Kepala Desa", "Anggaran & Realisasi", "Laporan", "Informasi Publik", "Formulir", "Lainnya"]],
      ["description", "Keterangan", "long"], ["file", "File PDF", "file", true],
      ["fileSizeLabel", "Ukuran file", "text"], ["issuedBy", "Penerbit", "text"],
      ["issuedAt", "Tanggal dokumen", "date"], ["publishedAt", "Tanggal ditayangkan", "datetime"],
      ["isPublic", "Layak dipublikasikan", "boolean"], ["isFeatured", "Dokumen unggulan", "boolean"],
    ],
  },
  {
    slug: "galeri", type: "galleryItem", title: "Galeri Foto & Video", singular: "Item Galeri",
    description: "Unggah dokumentasi dan atur media yang tampil di website.", titleField: "title",
    fields: [
      ["title", "Judul dokumentasi", "text", true], ["description", "Keterangan", "long"],
      ["mediaType", "Jenis media", "list", false, ["photo", "video"]], ["image", "Foto", "image"],
      ["videoUrl", "URL video", "text"], ["alt", "Alt text", "text"], ["credit", "Kredit dokumentasi", "text"],
      ["takenAt", "Tanggal dokumentasi", "date"],
      ["category", "Kategori", "list", false, ["Pemerintahan", "Pembangunan", "Kegiatan Warga", "Sosial", "Budaya", "Pendidikan", "Lainnya"]],
      ["isPublished", "Tampilkan di website", "boolean"],
    ],
  },
  {
    slug: "statistik", type: "villageStatistic", title: "Statistik Desa", singular: "Indikator Statistik",
    description: "Masukkan indikator, sumber data, tanggal, dan status verifikasi.", titleField: "label",
    fields: [
      ["label", "Nama indikator", "text", true], ["value", "Nilai angka", "number"],
      ["displayValue", "Nilai tampilan", "text"], ["unit", "Satuan", "text"],
      ["source", "Sumber data resmi", "text", true], ["asOfDate", "Data per tanggal", "date", true],
      ["order", "Urutan tampil", "number"], ["isVerified", "Sudah diverifikasi", "boolean"],
      ["isVisible", "Tampilkan di website", "boolean"],
    ],
  },
  {
    slug: "popup", type: "welcomePopup", title: "Pop-up Selamat Datang", singular: "Pop-up Pengumuman",
    description: "Atur gambar sambutan untuk beranda. Gambar utama digunakan jika versi khusus perangkat belum diunggah.",
    titleField: "altText", single: true,
    fields: [
      ["image", "Gambar utama (cadangan untuk semua perangkat)", "image", true],
      ["mobileImage", "Gambar HP (opsional, 1080 × 1350 px)", "image"],
      ["desktopImage", "Gambar laptop / PC (opsional, 1600 × 900 px)", "image"],
      ["altText", "Deskripsi gambar (alt)", "text", true],
      ["isActive", "Aktifkan pop-up", "boolean"],
    ],
  },  {
    slug: "website", type: "siteSettings", title: "Pengaturan Website", singular: "Pengaturan Website",
    description: "Atur identitas, logo, alamat, kontak, media sosial, footer, dan SEO.", titleField: "siteName", single: true,
    fields: [
      ["siteName", "Nama website", "text", true], ["officialName", "Nama instansi resmi", "text"],
      ["tagline", "Slogan / tagline", "text"], ["logo", "Logo utama", "image"],
      ["favicon", "Favicon", "image"], ["address", "Alamat kantor desa", "long"],
      ["phone", "Nomor telepon", "text"], ["email", "Email resmi", "text"],
      ["officeHours", "Jam pelayanan", "long"], ["whatsapp", "WhatsApp layanan", "text"],
      ["instagram", "Instagram URL", "text"], ["facebook", "Facebook URL", "text"],
      ["youtube", "YouTube URL", "text"], ["tiktok", "TikTok URL", "text"],
      ["footerDescription", "Deskripsi footer", "long"], ["copyrightText", "Teks hak cipta", "text"],
      ["mapEmbedUrl", "URL embed peta", "text"],
    ],
  },
  {
    slug: "beranda", type: "homePage", title: "Pengaturan Beranda", singular: "Pengaturan Beranda",
    description: "Atur pengantar, urutan, dan visibilitas semua bagian halaman utama.", titleField: "pageTitle", single: true,
    fields: [
      ["pageTitle", "Judul halaman", "text"], ["introText", "Deskripsi pengantar", "long"],
      ["sections", "Susunan dan visibilitas bagian beranda (JSON)", "json"],
    ],
  },
  {
    slug: "hero", type: "heroSection", title: "Hero & Banner Beranda", singular: "Hero Beranda",
    description: "Ubah headline, foto latar, deskripsi, dan tombol halaman utama.", titleField: "headline", single: true,
    fields: [
      ["eyebrow", "Teks kecil di atas judul", "text"], ["headline", "Headline utama", "text", true],
      ["subheadline", "Deskripsi hero", "long"], ["backgroundImage", "Foto latar utama", "image", true],
      ["backgroundAlt", "Alt foto latar", "text", true], ["overlayOpacity", "Kekuatan overlay (%)", "number"],
      ["backgroundPosition", "Posisi fokus foto", "list", false, ["center 15%", "center 20%", "center 30%", "center center", "center 75%"]],
      ["primaryButtonLabel", "Teks tombol utama", "text"], ["primaryButtonUrl", "Tautan tombol utama", "text"],
      ["secondaryButtonLabel", "Teks tombol kedua", "text"], ["secondaryButtonUrl", "Tautan tombol kedua", "text"],
      ["isVisible", "Tampilkan hero", "boolean"],
    ],
  },
  {
    slug: "cta", type: "callToAction", title: "Banner Ajakan", singular: "Banner Ajakan",
    description: "Kelola banner ajakan dan tombol di bagian bawah beranda.", titleField: "headline", single: true,
    fields: [
      ["eyebrow", "Label kecil", "text"], ["headline", "Judul ajakan", "text", true],
      ["description", "Deskripsi", "long"], ["backgroundImage", "Foto latar", "image"],
      ["buttonLabel", "Teks tombol", "text"], ["buttonUrl", "Tautan tombol", "text"],
      ["isVisible", "Tampilkan banner", "boolean"],
    ],
  },
] as const;
