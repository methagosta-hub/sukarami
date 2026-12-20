import {defineArrayMember, defineField, defineType} from 'sanity'

const seoFields = [
  defineField({name: 'metaTitle', title: 'Judul SEO', type: 'string', validation: (r) => r.max(60)}),
  defineField({name: 'metaDescription', title: 'Deskripsi SEO', type: 'text', rows: 3, validation: (r) => r.max(160)}),
  defineField({name: 'ogImage', title: 'Gambar Open Graph', type: 'image', options: {hotspot: true}}),
  defineField({name: 'canonicalUrl', title: 'Canonical URL', type: 'url'}),
  defineField({name: 'noIndex', title: 'Jangan indeks mesin pencari', type: 'boolean', initialValue: false}),
]

const seoObject = defineType({
  name: 'seoMetadata', title: 'Metadata SEO', type: 'object',
  fields: seoFields,
})

const imageWithCaption = defineType({
  name: 'imageWithCaption', title: 'Foto dan Keterangan', type: 'object',
  fields: [
    defineField({name: 'image', title: 'Foto', type: 'image', options: {hotspot: true}, validation: (r) => r.required()}),
    defineField({name: 'alt', title: 'Teks alternatif (alt)', type: 'string', description: 'Jelaskan isi foto untuk aksesibilitas dan SEO.', validation: (r) => r.required()}),
    defineField({name: 'caption', title: 'Keterangan foto', type: 'string'}),
    defineField({name: 'credit', title: 'Kredit / sumber foto', type: 'string'}),
  ],
})

const richText = [
  defineArrayMember({type: 'block', styles: [{title: 'Paragraf', value: 'normal'}, {title: 'Judul 2', value: 'h2'}, {title: 'Judul 3', value: 'h3'}, {title: 'Judul 4', value: 'h4'}, {title: 'Kutipan', value: 'blockquote'}], marks: {decorators: [{title: 'Tebal', value: 'strong'}, {title: 'Miring', value: 'em'}, {title: 'Garis bawah', value: 'underline'}], annotations: [{name: 'link', type: 'object', title: 'Tautan', fields: [{name: 'href', type: 'url', title: 'URL', validation: (r) => r.required()}, {name: 'openInNewTab', type: 'boolean', title: 'Buka tab baru', initialValue: true}]}]}}),
  defineArrayMember({type: 'imageWithCaption'}),
]

export const siteSettings = defineType({
  name: 'siteSettings', title: 'Pengaturan Website', type: 'document',
  groups: [{name: 'identity', title: 'Identitas'}, {name: 'contact', title: 'Kontak'}, {name: 'social', title: 'Media Sosial'}, {name: 'footer', title: 'Footer'}, {name: 'seo', title: 'SEO'}],
  fields: [
    defineField({name: 'siteName', title: 'Nama website', type: 'string', group: 'identity', validation: (r) => r.required()}),
    defineField({name: 'officialName', title: 'Nama instansi resmi', type: 'string', group: 'identity'}),
    defineField({name: 'tagline', title: 'Slogan / tagline', type: 'string', group: 'identity'}),
    defineField({name: 'logo', title: 'Logo utama', type: 'image', group: 'identity', options: {hotspot: true}}),
    defineField({name: 'favicon', title: 'Favicon', type: 'image', group: 'identity'}),
    defineField({name: 'address', title: 'Alamat kantor desa', type: 'text', rows: 3, group: 'contact'}),
    defineField({name: 'phone', title: 'Nomor telepon', type: 'string', group: 'contact'}),
    defineField({name: 'email', title: 'Email resmi', type: 'string', group: 'contact'}),
    defineField({name: 'officeHours', title: 'Jam pelayanan', type: 'text', rows: 2, group: 'contact'}),
    defineField({name: 'whatsapp', title: 'WhatsApp layanan', type: 'string', group: 'contact'}),
    defineField({name: 'instagram', title: 'Instagram URL', type: 'url', group: 'social'}),
    defineField({name: 'facebook', title: 'Facebook URL', type: 'url', group: 'social'}),
    defineField({name: 'youtube', title: 'YouTube URL', type: 'url', group: 'social'}),
    defineField({name: 'tiktok', title: 'TikTok URL', type: 'url', group: 'social'}),
    defineField({name: 'footerDescription', title: 'Deskripsi footer', type: 'text', rows: 3, group: 'footer'}),
    defineField({name: 'copyrightText', title: 'Teks hak cipta', type: 'string', group: 'footer'}),
    defineField({name: 'mapEmbedUrl', title: 'URL embed peta', type: 'url', group: 'contact'}),
    defineField({name: 'seo', title: 'SEO website', type: 'seoMetadata', group: 'seo'}),
  ],
  preview: {select: {title: 'siteName', media: 'logo'}},
})

export const homePage = defineType({
  name: 'homePage', title: 'Pengaturan Beranda', type: 'document',
  groups: [{name: 'intro', title: 'Pengantar'}, {name: 'sections', title: 'Urutan & Bagian'}, {name: 'seo', title: 'SEO'}],
  fields: [
    defineField({name: 'pageTitle', title: 'Judul halaman', type: 'string', group: 'intro'}),
    defineField({name: 'introText', title: 'Deskripsi pengantar', type: 'text', rows: 4, group: 'intro'}),
    defineField({name: 'sections', title: 'Susunan bagian beranda', type: 'array', group: 'sections', of: [{type: 'object', fields: [{name: 'sectionKey', title: 'Bagian', type: 'string', options: {list: [{title: 'Hero', value: 'hero'}, {title: 'Pengantar', value: 'welcome'}, {title: 'Layanan', value: 'services'}, {title: 'Profil singkat', value: 'profile'}, {title: 'Statistik', value: 'statistics'}, {title: 'Pemerintahan', value: 'government'}, {title: 'Profil tokoh', value: 'figures'}, {title: 'Berita, pengumuman & kegiatan', value: 'news'}, {title: 'Galeri', value: 'gallery'}, {title: 'Dokumen', value: 'documents'}, {title: 'Ajakan', value: 'cta'}]}, validation: (r) => r.required()}, {name: 'label', title: 'Label internal', type: 'string'}, {name: 'visible', title: 'Tampilkan bagian', type: 'boolean', initialValue: true}]}]}),
    defineField({name: 'seo', title: 'SEO beranda', type: 'seoMetadata', group: 'seo'}),
  ],
})

export const heroSection = defineType({
  name: 'heroSection', title: 'Hero Beranda', type: 'document',
  fields: [
    defineField({name: 'eyebrow', title: 'Teks kecil di atas judul', type: 'string'}),
    defineField({name: 'headline', title: 'Headline utama', type: 'string', validation: (r) => r.required().max(100)}),
    defineField({name: 'subheadline', title: 'Deskripsi hero', type: 'text', rows: 3, validation: (r) => r.max(240)}),
    defineField({name: 'backgroundImage', title: 'Foto latar utama', type: 'image', options: {hotspot: true}, validation: (r) => r.required()}),
    defineField({name: 'backgroundAlt', title: 'Alt foto latar', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'overlayOpacity', title: 'Kekuatan overlay gelap (%)', type: 'number', initialValue: 55, validation: (r) => r.min(0).max(90)}),
    defineField({name: 'backgroundPosition', title: 'Posisi fokus foto', type: 'string', description: 'Pilih titik fokus foto. Posisi atas membantu menjaga kepala/wajah tetap terlihat pada berbagai ukuran layar.', initialValue: 'center 20%', options: {list: [{title: 'Atas (paling aman untuk wajah)', value: 'center 15%'}, {title: 'Atas tengah', value: 'center 20%'}, {title: 'Tengah atas', value: 'center 30%'}, {title: 'Tengah', value: 'center center'}, {title: 'Bawah', value: 'center 75%'}]}}),
    defineField({name: 'primaryButtonLabel', title: 'Teks tombol utama', type: 'string'}),
    defineField({name: 'primaryButtonUrl', title: 'Tautan tombol utama', type: 'string'}),
    defineField({name: 'secondaryButtonLabel', title: 'Teks tombol kedua', type: 'string'}),
    defineField({name: 'secondaryButtonUrl', title: 'Tautan tombol kedua', type: 'string'}),
    defineField({name: 'isVisible', title: 'Tampilkan hero', type: 'boolean', initialValue: true}),
  ],
  preview: {select: {title: 'headline', media: 'backgroundImage'}},
})

export const welcomePopup = defineType({
  name: 'welcomePopup', title: 'Pop-up Selamat Datang', type: 'document',
  fields: [
    defineField({name: 'image', title: 'Gambar utama', type: 'image', options: {hotspot: true}, validation: (r) => r.required(), description: 'Digunakan jika versi khusus perangkat belum diunggah.'}),
    defineField({name: 'mobileImage', title: 'Gambar HP', type: 'image', description: 'Opsional. Disarankan 1080 × 1350 px (4:5).'}),
    defineField({name: 'desktopImage', title: 'Gambar laptop / PC', type: 'image', description: 'Opsional. Disarankan 1600 × 900 px (16:9).'}),
    defineField({name: 'altText', title: 'Deskripsi gambar (alt)', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'isActive', title: 'Aktifkan pop-up pada website', type: 'boolean', initialValue: false}),
  ],
  preview: {select: {title: 'altText', media: 'image'}, prepare({title, media}) {return {title: title || 'Pop-up pengumuman', media}}},
})
export const villageProfile = defineType({
  name: 'villageProfile', title: 'Profil Desa', type: 'document',
  groups: [{name: 'overview', title: 'Gambaran Umum'}, {name: 'history', title: 'Sejarah'}, {name: 'vision', title: 'Visi & Misi'}, {name: 'geography', title: 'Geografis'}, {name: 'potential', title: 'Potensi Desa'}, {name: 'seo', title: 'SEO'}],
  fields: [
    defineField({name: 'title', title: 'Judul profil', type: 'string', group: 'overview', validation: (r) => r.required()}),
    defineField({name: 'shortDescription', title: 'Ringkasan profil', type: 'text', rows: 4, group: 'overview'}),
    defineField({name: 'coverImage', title: 'Foto sampul', type: 'image', options: {hotspot: true}, group: 'overview'}),
    defineField({name: 'coverAlt', title: 'Alt foto sampul', type: 'string', group: 'overview'}),
    defineField({name: 'historyTitle', title: 'Judul sejarah', type: 'string', group: 'history'}),
    defineField({name: 'history', title: 'Sejarah desa', type: 'array', of: richText, group: 'history'}),
    defineField({name: 'vision', title: 'Visi desa', type: 'text', rows: 3, group: 'vision'}),
    defineField({name: 'missions', title: 'Misi desa', type: 'array', of: [{type: 'string'}], group: 'vision'}),
    defineField({name: 'geographicalDescription', title: 'Deskripsi geografis', type: 'array', of: richText, group: 'geography'}),
    defineField({name: 'areaSize', title: 'Luas wilayah', type: 'string', group: 'geography'}),
    defineField({name: 'borderNorth', title: 'Batas utara', type: 'string', group: 'geography'}),
    defineField({name: 'borderSouth', title: 'Batas selatan', type: 'string', group: 'geography'}),
    defineField({name: 'borderEast', title: 'Batas timur', type: 'string', group: 'geography'}),
    defineField({name: 'borderWest', title: 'Batas barat', type: 'string', group: 'geography'}),
    defineField({name: 'potentials', title: 'Potensi unggulan', type: 'array', of: [{type: 'object', fields: [{name: 'name', title: 'Nama potensi', type: 'string'}, {name: 'description', title: 'Deskripsi', type: 'text'}, {name: 'image', title: 'Foto', type: 'image', options: {hotspot: true}}]}], group: 'potential'}),
    defineField({name: 'seo', title: 'SEO profil', type: 'seoMetadata', group: 'seo'}),
  ],
})

export const organizationMember = defineType({
  name: 'organizationMember', title: 'Perangkat Desa', type: 'document',
  fields: [
    defineField({name: 'fullName', title: 'Nama lengkap dan gelar', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'position', title: 'Jabatan / peran', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'organizationUnit', title: 'Lembaga / unsur', type: 'string', initialValue: 'Pemerintah Desa', options: {list: [{title: 'Pemerintah Desa', value: 'Pemerintah Desa'}, {title: 'Badan Permusyawaratan Desa (BPD)', value: 'Badan Permusyawaratan Desa (BPD)'}, {title: 'LPM', value: 'LPM'}, {title: 'PKK', value: 'PKK'}, {title: 'Karang Taruna', value: 'Karang Taruna'}, {title: 'Posyandu', value: 'Posyandu'}, {title: 'Lembaga Adat', value: 'Lembaga Adat'}, {title: 'Lainnya', value: 'Lainnya'}]}}),
    defineField({name: 'reportsToId', title: 'Induk / atasan pada bagan', type: 'string', description: 'ID dokumen anggota yang menjadi induk garis bagan. Pengaturan visual tersedia pada Dashboard CMS > Bagan Pemerintahan.'}),
    defineField({name: 'chartX', title: 'Posisi horizontal bagan (0–100)', type: 'number', validation: (r) => r.min(0).max(100)}),
    defineField({name: 'chartY', title: 'Posisi vertikal bagan (0–100)', type: 'number', validation: (r) => r.min(0).max(100)}),
    defineField({name: 'showInChart', title: 'Tampilkan pada bagan pemerintahan', type: 'boolean', initialValue: true}),
    defineField({name: 'photo', title: 'Foto resmi', type: 'image', options: {hotspot: true}}),
    defineField({name: 'photoAlt', title: 'Alt foto', type: 'string'}),
    defineField({name: 'employeeNumber', title: 'NIP / NIK kedinasan (opsional)', type: 'string', description: 'Isi hanya jika memang akan dipublikasikan secara resmi.'}),
    defineField({name: 'termStart', title: 'Awal masa jabatan', type: 'date'}),
    defineField({name: 'termEnd', title: 'Akhir masa jabatan', type: 'date'}),
    defineField({name: 'order', title: 'Urutan tampil', type: 'number', initialValue: 10}),
    defineField({name: 'isActive', title: 'Masih menjabat', type: 'boolean', initialValue: true}),
    defineField({name: 'shortBio', title: 'Profil singkat', type: 'text', rows: 3}),
  ],
  preview: {select: {title: 'fullName', subtitle: 'position', media: 'photo'}},
})

export const villageFigure = defineType({
  name: 'villageFigure', title: 'Profil Tokoh Desa', type: 'document',
  groups: [{name: 'identity', title: 'Identitas Tokoh'}, {name: 'story', title: 'Kisah dan Kiprah'}, {name: 'publishing', title: 'Publikasi'}],
  fields: [
    defineField({name: 'fullName', title: 'Nama lengkap dan gelar', type: 'string', group: 'identity', validation: (r) => r.required()}),
    defineField({name: 'slug', title: 'Slug URL', type: 'slug', group: 'identity', options: {source: 'fullName', maxLength: 96}, validation: (r) => r.required()}),
    defineField({name: 'roleTitle', title: 'Peran / bidang ketokohan', type: 'string', group: 'identity'}),
    defineField({name: 'category', title: 'Kategori tokoh', type: 'string', group: 'identity', options: {list: [{title: 'Tokoh masyarakat', value: 'Tokoh masyarakat'}, {title: 'Tokoh agama', value: 'Tokoh agama'}, {title: 'Tokoh adat', value: 'Tokoh adat'}, {title: 'Tokoh pendidikan', value: 'Tokoh pendidikan'}, {title: 'Tokoh perempuan', value: 'Tokoh perempuan'}, {title: 'Tokoh pemuda', value: 'Tokoh pemuda'}, {title: 'Pelopor pembangunan', value: 'Pelopor pembangunan'}, {title: 'Lainnya', value: 'Lainnya'}]}, validation: (r) => r.required()}),
    defineField({name: 'photo', title: 'Foto tokoh', type: 'image', group: 'identity', options: {hotspot: true}}),
    defineField({name: 'photoAlt', title: 'Teks alternatif foto', type: 'string', group: 'identity'}),
    defineField({name: 'shortBio', title: 'Ringkasan profil', type: 'text', rows: 4, group: 'story', validation: (r) => r.required()}),
    defineField({name: 'biography', title: 'Kisah hidup', type: 'array', of: richText, group: 'story'}),
    defineField({name: 'contributions', title: 'Kontribusi untuk desa', type: 'array', of: richText, group: 'story'}),
    defineField({name: 'values', title: 'Nilai keteladanan', type: 'text', rows: 5, group: 'story'}),
    defineField({name: 'inspirationalQuote', title: 'Kutipan / pesan tokoh', type: 'text', rows: 3, group: 'story'}),
    defineField({name: 'isFeatured', title: 'Tampilkan sebagai tokoh pilihan di beranda', type: 'boolean', initialValue: false, group: 'publishing'}),
    defineField({name: 'order', title: 'Urutan tampil', type: 'number', initialValue: 10, group: 'publishing'}),
    defineField({name: 'status', title: 'Status publikasi', type: 'string', initialValue: 'draft', group: 'publishing', options: {list: [{title: 'Draf', value: 'draft'}, {title: 'Terbit', value: 'published'}, {title: 'Arsip', value: 'archived'}]}, validation: (r) => r.required()}),
  ],
  preview: {select: {title: 'fullName', subtitle: 'category', media: 'photo'}},
})

export const newsArticle = defineType({
  name: 'newsArticle', title: 'Berita', type: 'document',
  groups: [{name: 'editorial', title: 'Informasi Editorial'}, {name: 'media', title: 'Foto & Media'}, {name: 'content', title: 'Isi Berita'}, {name: 'publishing', title: 'Publikasi'}, {name: 'seo', title: 'SEO & Distribusi'}],
  fields: [
    defineField({name: 'headline', title: 'Judul berita / headline', type: 'string', group: 'editorial', validation: (r) => r.required().min(12).max(120)}),
    defineField({name: 'slug', title: 'Slug URL', type: 'slug', group: 'editorial', options: {source: 'headline', maxLength: 96}, validation: (r) => r.required()}),
    defineField({name: 'deck', title: 'Subjudul / dek berita', type: 'string', group: 'editorial', validation: (r) => r.max(180)}),
    defineField({name: 'summary', title: 'Ringkasan / lead untuk kartu berita', type: 'text', rows: 3, group: 'editorial', validation: (r) => r.required().min(40).max(320)}),
    defineField({name: 'category', title: 'Rubrik berita', type: 'string', group: 'editorial', options: {list: [{title: 'Pemerintahan', value: 'Pemerintahan'}, {title: 'Pelayanan Publik', value: 'Pelayanan Publik'}, {title: 'Pembangunan', value: 'Pembangunan'}, {title: 'Pemberdayaan Masyarakat', value: 'Pemberdayaan Masyarakat'}, {title: 'Sosial & Kesehatan', value: 'Sosial & Kesehatan'}, {title: 'Pendidikan', value: 'Pendidikan'}, {title: 'Lingkungan', value: 'Lingkungan'}, {title: 'Ekonomi & UMKM', value: 'Ekonomi & UMKM'}, {title: 'Budaya & Olahraga', value: 'Budaya & Olahraga'}, {title: 'Lainnya', value: 'Lainnya'}]}, validation: (r) => r.required()}),
    defineField({name: 'authorName', title: 'Nama penulis / reporter', type: 'string', group: 'editorial', validation: (r) => r.required()}),
    defineField({name: 'authorRole', title: 'Jabatan / instansi penulis', type: 'string', group: 'editorial'}),
    defineField({name: 'editorName', title: 'Editor / penyunting', type: 'string', group: 'editorial'}),
    defineField({name: 'dateline', title: 'Lokasi peliputan (dateline)', type: 'string', group: 'editorial'}),
    defineField({name: 'coverImage', title: 'Foto utama / featured image', type: 'image', group: 'media', options: {hotspot: true}, validation: (r) => r.required()}),
    defineField({name: 'coverAlt', title: 'Alt text foto utama', type: 'string', group: 'media', validation: (r) => r.required()}),
    defineField({name: 'coverCaption', title: 'Caption foto utama', type: 'string', group: 'media'}),
    defineField({name: 'coverCredit', title: 'Kredit foto utama', type: 'string', group: 'media', description: 'Contoh: Dokumentasi Pemerintah Desa Sukarami / Nama fotografer.'}),
    defineField({name: 'gallery', title: 'Galeri foto pendukung', type: 'array', group: 'media', of: [{type: 'imageWithCaption'}]}),
    defineField({name: 'videoUrl', title: 'Tautan video (YouTube)', type: 'url', group: 'media'}),
    defineField({name: 'body', title: 'Naskah berita lengkap', type: 'array', group: 'content', of: richText, validation: (r) => r.required().min(1)}),
    defineField({name: 'sourceNote', title: 'Catatan sumber / dokumen pendukung', type: 'text', rows: 2, group: 'content'}),
    defineField({name: 'location', title: 'Lokasi kegiatan / peristiwa', type: 'string', group: 'content'}),
    defineField({name: 'eventDate', title: 'Tanggal peristiwa', type: 'date', group: 'content'}),
    defineField({name: 'publishedAt', title: 'Tanggal & waktu terbit', type: 'datetime', group: 'publishing', validation: (r) => r.required()}),
    defineField({name: 'updatedAtEditorial', title: 'Terakhir diperbarui secara editorial', type: 'datetime', group: 'publishing'}),
    defineField({name: 'status', title: 'Status publikasi', type: 'string', group: 'publishing', options: {list: [{title: 'Draf', value: 'draft'}, {title: 'Siap ditinjau', value: 'review'}, {title: 'Terbit', value: 'published'}, {title: 'Arsip', value: 'archived'}]}, initialValue: 'draft', validation: (r) => r.required()}),
    defineField({name: 'isFeatured', title: 'Berita unggulan di beranda', type: 'boolean', group: 'publishing', initialValue: false}),
    defineField({name: 'isPinned', title: 'Sematkan di bagian atas', type: 'boolean', group: 'publishing', initialValue: false}),
    defineField({name: 'allowComments', title: 'Izinkan komentar (fitur mendatang)', type: 'boolean', group: 'publishing', initialValue: false}),
    defineField({name: 'tags', title: 'Kata kunci / tag', type: 'array', group: 'seo', of: [{type: 'string'}], options: {layout: 'tags'}}),
    defineField({name: 'seo', title: 'Metadata SEO', type: 'seoMetadata', group: 'seo'}),
    defineField({name: 'socialShareText', title: 'Teks berbagi media sosial', type: 'text', rows: 2, group: 'seo'}),
  ],
  preview: {select: {title: 'headline', subtitle: 'category', media: 'coverImage'}, prepare({title, subtitle, media}) {return {title, subtitle, media}}},
  orderings: [{title: 'Terbaru terbit', name: 'publishedAtDesc', by: [{field: 'publishedAt', direction: 'desc'}]}, {title: 'Headline A-Z', name: 'headlineAsc', by: [{field: 'headline', direction: 'asc'}]}],
})

export const announcement = defineType({
  name: 'announcement', title: 'Pengumuman', type: 'document',
  fields: [
    defineField({name: 'title', title: 'Judul pengumuman', type: 'string', validation: (r) => r.required().max(120)}),
    defineField({name: 'slug', title: 'Slug URL', type: 'slug', options: {source: 'title'}, validation: (r) => r.required()}),
    defineField({name: 'summary', title: 'Ringkasan', type: 'text', rows: 3}),
    defineField({name: 'body', title: 'Isi pengumuman', type: 'array', of: richText, validation: (r) => r.required()}),
    defineField({name: 'coverImage', title: 'Gambar pengumuman', type: 'image', options: {hotspot: true}}),
    defineField({name: 'attachment', title: 'Lampiran PDF / dokumen', type: 'file', options: {accept: '.pdf,.doc,.docx,.xls,.xlsx'} }),
    defineField({name: 'attachmentTitle', title: 'Nama lampiran', type: 'string'}),
    defineField({name: 'announcementNumber', title: 'Nomor surat / pengumuman', type: 'string'}),
    defineField({name: 'issuer', title: 'Penerbit', type: 'string'}),
    defineField({name: 'publishedAt', title: 'Tanggal terbit', type: 'datetime', validation: (r) => r.required()}),
    defineField({name: 'validUntil', title: 'Berlaku sampai', type: 'datetime'}),
    defineField({name: 'priority', title: 'Prioritas', type: 'string', options: {list: [{title: 'Normal', value: 'normal'}, {title: 'Penting', value: 'important'}, {title: 'Mendesak', value: 'urgent'}]}, initialValue: 'normal'}),
    defineField({name: 'status', title: 'Status', type: 'string', options: {list: [{title: 'Draf', value: 'draft'}, {title: 'Terbit', value: 'published'}, {title: 'Arsip', value: 'archived'}]}, initialValue: 'draft'}),
    defineField({name: 'isPinned', title: 'Sematkan di atas', type: 'boolean', initialValue: false}),
    defineField({name: 'seo', title: 'SEO', type: 'seoMetadata'}),
  ],
  preview: {select: {title: 'title', subtitle: 'announcementNumber', media: 'coverImage'}},
})

export const villageActivity = defineType({
  name: 'villageActivity', title: 'Kegiatan Desa', type: 'document',
  fields: [
    defineField({name: 'title', title: 'Nama kegiatan', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'slug', title: 'Slug URL', type: 'slug', options: {source: 'title'}, validation: (r) => r.required()}),
    defineField({name: 'category', title: 'Kategori kegiatan', type: 'string', options: {list: ['Pemerintahan', 'Musyawarah', 'Pembangunan', 'Sosial', 'Keagamaan', 'Pendidikan', 'Kesehatan', 'Olahraga', 'Pemberdayaan', 'Lainnya'] .map((v) => ({title: v, value: v}))}}),
    defineField({name: 'description', title: 'Deskripsi kegiatan', type: 'array', of: richText}),
    defineField({name: 'startAt', title: 'Waktu mulai', type: 'datetime', validation: (r) => r.required()}),
    defineField({name: 'endAt', title: 'Waktu selesai', type: 'datetime'}),
    defineField({name: 'location', title: 'Lokasi', type: 'string'}),
    defineField({name: 'organizer', title: 'Penyelenggara', type: 'string'}),
    defineField({name: 'coverImage', title: 'Foto sampul kegiatan', type: 'image', options: {hotspot: true}}),
    defineField({name: 'gallery', title: 'Dokumentasi foto', type: 'array', of: [{type: 'imageWithCaption'}]}),
    defineField({name: 'registrationUrl', title: 'Tautan pendaftaran', type: 'url'}),
    defineField({name: 'status', title: 'Status kegiatan', type: 'string', options: {list: [{title: 'Akan datang', value: 'upcoming'}, {title: 'Berlangsung', value: 'ongoing'}, {title: 'Selesai', value: 'completed'}, {title: 'Dibatalkan', value: 'cancelled'}]}, initialValue: 'upcoming'}),
    defineField({name: 'isFeatured', title: 'Tampilkan sebagai unggulan', type: 'boolean', initialValue: false}),
  ],
  preview: {select: {title: 'title', subtitle: 'startAt', media: 'coverImage'}},
})

export const villageService = defineType({
  name: 'villageService', title: 'Layanan Desa', type: 'document',
  fields: [
    defineField({name: 'title', title: 'Nama layanan', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'slug', title: 'Slug URL', type: 'slug', options: {source: 'title'}}),
    defineField({name: 'shortDescription', title: 'Deskripsi singkat', type: 'text', rows: 3}),
    defineField({name: 'iconName', title: 'Nama ikon Lucide', type: 'string', description: 'Contoh: file-text, users, house, heart-handshake.'}),
    defineField({name: 'requirements', title: 'Persyaratan', type: 'array', of: [{type: 'string'}]}),
    defineField({name: 'steps', title: 'Alur / langkah pelayanan', type: 'array', of: [{type: 'object', fields: [{name: 'title', title: 'Langkah', type: 'string'}, {name: 'description', title: 'Penjelasan', type: 'text'}]}]}),
    defineField({name: 'serviceTime', title: 'Estimasi waktu pelayanan', type: 'string'}),
    defineField({name: 'feeInfo', title: 'Biaya / tarif', type: 'string', description: 'Cantumkan informasi resmi; misalnya gratis atau sesuai ketentuan.'}),
    defineField({name: 'contact', title: 'Kontak layanan', type: 'string'}),
    defineField({name: 'externalUrl', title: 'Tautan layanan online', type: 'url'}),
    defineField({name: 'order', title: 'Urutan tampil', type: 'number', initialValue: 10}),
    defineField({name: 'isActive', title: 'Aktif ditampilkan', type: 'boolean', initialValue: true}),
  ],
  preview: {select: {title: 'title', subtitle: 'shortDescription'}},
})

export const publicDocument = defineType({
  name: 'publicDocument', title: 'Dokumen Publik', type: 'document',
  fields: [
    defineField({name: 'title', title: 'Nama dokumen', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'documentNumber', title: 'Nomor dokumen', type: 'string'}),
    defineField({name: 'category', title: 'Kategori dokumen', type: 'string', options: {list: ['Peraturan Desa', 'Keputusan Kepala Desa', 'Anggaran & Realisasi', 'Laporan', 'Informasi Publik', 'Formulir', 'Lainnya'].map((v) => ({title: v, value: v}))}, validation: (r) => r.required()}),
    defineField({name: 'description', title: 'Keterangan', type: 'text', rows: 3}),
    defineField({name: 'file', title: 'File dokumen', type: 'file', options: {accept: '.pdf'}, validation: (r) => r.required()}),
    defineField({name: 'fileSizeLabel', title: 'Ukuran file (opsional)', type: 'string'}),
    defineField({name: 'issuedBy', title: 'Penerbit', type: 'string'}),
    defineField({name: 'issuedAt', title: 'Tanggal dokumen', type: 'date'}),
    defineField({name: 'publishedAt', title: 'Tanggal ditayangkan', type: 'datetime'}),
    defineField({name: 'isPublic', title: 'Layak dipublikasikan', type: 'boolean', initialValue: false, description: 'Pastikan dokumen tidak memuat NIK, nomor KK, tanda tangan pribadi, atau data sensitif yang tidak boleh dipublikasikan.'}),
    defineField({name: 'isFeatured', title: 'Dokumen unggulan', type: 'boolean', initialValue: false}),
  ],
  preview: {select: {title: 'title', subtitle: 'category'}},
})

export const galleryItem = defineType({
  name: 'galleryItem', title: 'Galeri Foto & Video', type: 'document',
  fields: [
    defineField({name: 'title', title: 'Judul dokumentasi', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'description', title: 'Keterangan', type: 'text', rows: 3}),
    defineField({name: 'mediaType', title: 'Jenis media', type: 'string', options: {list: [{title: 'Foto', value: 'photo'}, {title: 'Video', value: 'video'}]}, initialValue: 'photo'}),
    defineField({name: 'image', title: 'Foto', type: 'image', options: {hotspot: true}}),
    defineField({name: 'videoUrl', title: 'URL video', type: 'url'}),
    defineField({name: 'alt', title: 'Alt text', type: 'string'}),
    defineField({name: 'credit', title: 'Kredit dokumentasi', type: 'string'}),
    defineField({name: 'takenAt', title: 'Tanggal dokumentasi', type: 'date'}),
    defineField({name: 'category', title: 'Kategori', type: 'string', options: {list: ['Pemerintahan', 'Pembangunan', 'Kegiatan Warga', 'Sosial', 'Budaya', 'Pendidikan', 'Lainnya'].map((v) => ({title: v, value: v}))}}),
    defineField({name: 'isPublished', title: 'Tampilkan di website', type: 'boolean', initialValue: false}),
  ],
  preview: {select: {title: 'title', subtitle: 'category', media: 'image'}},
})

export const statistics = defineType({
  name: 'villageStatistic', title: 'Statistik Desa', type: 'document',
  fields: [
    defineField({name: 'label', title: 'Nama indikator', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'value', title: 'Nilai angka', type: 'number', validation: (r) => r.min(0)}),
    defineField({name: 'displayValue', title: 'Nilai tampilan', type: 'string', description: 'Contoh: 1.250 jiwa, 320 KK. Isi jika format khusus.'}),
    defineField({name: 'unit', title: 'Satuan', type: 'string'}),
    defineField({name: 'source', title: 'Sumber data resmi', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'asOfDate', title: 'Data per tanggal', type: 'date', validation: (r) => r.required()}),
    defineField({name: 'order', title: 'Urutan tampil', type: 'number', initialValue: 10}),
    defineField({name: 'isVerified', title: 'Sudah diverifikasi', type: 'boolean', initialValue: false}),
    defineField({name: 'isVisible', title: 'Tampilkan di website', type: 'boolean', initialValue: false}),
  ],
  preview: {select: {title: 'label', subtitle: 'source'}},
})

export const callToAction = defineType({
  name: 'callToAction', title: 'Banner Ajakan Beranda', type: 'document',
  fields: [
    defineField({name: 'eyebrow', title: 'Label kecil', type: 'string'}),
    defineField({name: 'headline', title: 'Judul ajakan', type: 'string', validation: (r) => r.required()}),
    defineField({name: 'description', title: 'Deskripsi', type: 'text', rows: 3}),
    defineField({name: 'backgroundImage', title: 'Foto latar', type: 'image', options: {hotspot: true}}),
    defineField({name: 'buttonLabel', title: 'Teks tombol', type: 'string'}),
    defineField({name: 'buttonUrl', title: 'Tautan tombol', type: 'string'}),
    defineField({name: 'isVisible', title: 'Tampilkan banner', type: 'boolean', initialValue: true}),
  ],
})

export const schemaTypes = [seoObject, imageWithCaption, siteSettings, homePage, heroSection, welcomePopup, villageProfile, organizationMember, villageFigure, newsArticle, announcement, villageActivity, villageService, publicDocument, galleryItem, statistics, callToAction]
