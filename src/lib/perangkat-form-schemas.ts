export type FormFieldType = "text" | "textarea" | "number" | "date" | "datetime-local" | "email" | "select" | "checkbox" | "array" | "json" | "address";

export type FormOption = { value: string; label: string };
export type FormField = {
  key: string;
  label: string;
  type: FormFieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  defaultValue?: string | boolean;
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  options?: FormOption[];
  optionsKey?: string;
};

const choices = (values: string[]): FormOption[] =>
  values.map((value) => ({ value, label: value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) }));

const text = (key: string, label: string, required = false, help?: string): FormField =>
  ({ key, label, type: "text", required, help });

const area = (key: string, label: string, required = false, help?: string): FormField =>
  ({ key, label, type: "textarea", required, help });

const number = (key: string, label: string, required = false, defaultValue = "0", step = 1): FormField =>
  ({ key, label, type: "number", required, defaultValue, min: 0, step });

const date = (key: string, label: string, required = false): FormField =>
  ({ key, label, type: "date", required });

const select = (key: string, label: string, options: string[], required = false, defaultValue = ""): FormField =>
  ({ key, label, type: "select", options: choices(options), required, defaultValue });

const relation = (key: string, label: string, optionsKey: string, required = false, help?: string): FormField =>
  ({ key, label, type: "select", optionsKey, required, help });

const bool = (key: string, label: string, defaultValue = true): FormField =>
  ({ key, label, type: "checkbox", defaultValue });

const address = (key: string, label = "Wilayah administratif nasional", required = false): FormField =>
  ({ key, label, type: "address", required, help: "Rekomendasi awal: Desa Sukarami, Kecamatan Sekayu. Jika alamat berada di luar wilayah ini, pilih provinsi/kabupaten/kecamatan/desa yang sesuai." });

const schemas: Record<string, FormField[]> = {
  jenis_layanan: [
    text("kode_layanan", "Kode layanan", true), text("nama_layanan", "Nama layanan", true),
    select("kelompok_layanan", "Kelompok layanan", ["umum", "administrasi", "kependudukan", "pembangunan", "sosial", "informasi"], true, "umum"),
    area("deskripsi", "Deskripsi layanan"), number("estimasi_hari_kerja", "Estimasi hari kerja", true, "1"),
    bool("perlu_verifikasi_rt_rw", "Memerlukan verifikasi RT/RW", false),
    bool("dapat_diajukan_daring", "Dapat diajukan daring", true),
    bool("tampil_di_masyarakat", "Tampilkan pada portal masyarakat", true), bool("aktif", "Layanan aktif", true), number("urutan", "Urutan tampilan", true, "0"),
  ],
  kolom_formulir_layanan: [
    relation("jenis_layanan_id", "Jenis layanan", "layanan", true),
    text("nama_kolom", "Nama token / key field", true, "Gunakan huruf kecil dan garis bawah, contoh: keperluan, tujuan_surat, nama_usaha."),
    text("label_kolom", "Label yang dilihat masyarakat", true),
    select("tipe_input", "Jenis isian", ["teks", "area_teks", "angka", "tanggal", "pilihan", "centang", "alamat", "unggah"], true, "teks"),
    { key: "pilihan", label: "Opsi pilihan", type: "array", defaultValue: "", help: "Untuk dropdown/radio/checkbox. Pisahkan setiap opsi dengan koma." },
    bool("wajib_diisi", "Wajib diisi", false),
    area("petunjuk", "Petunjuk pengisian"),
    number("urutan", "Urutan tampil", true, "0"),
    bool("aktif", "Field aktif", true),
  ],
  persyaratan_layanan: [
    relation("jenis_layanan_id", "Jenis layanan", "layanan", true), text("nama_persyaratan", "Nama persyaratan", true),
    area("uraian", "Uraian/petunjuk"), bool("wajib", "Persyaratan wajib", true),
    { key: "format_diizinkan", label: "Format file yang diizinkan", type: "array", defaultValue: "pdf, jpg, jpeg, png", help: "Pisahkan dengan koma." },
    number("ukuran_maksimum_mb", "Ukuran maksimum (MB)", true, "5"), number("urutan", "Urutan", true, "0"), bool("aktif", "Persyaratan aktif", true),
  ],
  alur_persetujuan: [
    relation("jenis_layanan_id", "Jenis layanan (opsional)", "layanan"), text("nama_alur", "Nama alur persetujuan", true),
    area("uraian", "Uraian alur"), date("berlaku_mulai", "Berlaku mulai"), date("berlaku_sampai", "Berlaku sampai"), bool("aktif", "Alur aktif", true),
  ],
  permohonan_layanan: [
    text("kode_permohonan", "Nomor/kode permohonan", true), relation("jenis_layanan_id", "Jenis layanan", "layanan", true),
    relation("pemohon_penduduk_id", "Pemohon (penduduk)", "penduduk"), relation("wilayah_id", "Wilayah pemohon", "wilayah"),
    { key: "tanggal_pengajuan", label: "Tanggal dan waktu pengajuan", type: "datetime-local", required: true },
    select("status_permohonan", "Status permohonan", ["draft", "diajukan", "verifikasi_rt_rw", "verifikasi_desa", "perlu_perbaikan", "menunggu_persetujuan", "disetujui", "ditolak", "pembuatan_dokumen", "ditandatangani", "diterbitkan", "selesai", "dibatalkan"], true, "diajukan"),
    select("prioritas", "Prioritas", ["rendah", "normal", "tinggi", "mendesak"], true, "normal"),
    area("catatan_pemohon", "Catatan pemohon"), area("catatan_internal", "Catatan internal"),
  ],
  penduduk: [
    { ...text("nik", "NIK (16 digit)", false, "Masukkan persis seperti dokumen Dukcapil. Sistem akan memeriksa panjang, duplikasi, serta kecocokan tanggal lahir untuk ditinjau petugas."), maxLength: 16, placeholder: "Masukkan NIK dari KTP-el" },
    text("nama_lengkap", "Nama lengkap", true),
    { ...text("nomor_kartu_keluarga", "Nomor KK (16 digit)", false, "Rekomendasi enam digit awal untuk dokumen yang diterbitkan di Kecamatan Sekayu adalah 160601. Salin seluruh nomor persis seperti tercetak pada KK; jangan membuat digit tanggal atau nomor urut sendiri."), maxLength: 16, placeholder: "Masukkan nomor KK dari dokumen" },
    text("tempat_lahir", "Tempat lahir"), date("tanggal_lahir", "Tanggal lahir"),
    text("nama_ayah", "Nama ayah"), text("nama_ibu", "Nama ibu"),
    select("jenis_kelamin", "Jenis kelamin", ["laki_laki", "perempuan"]), select("agama", "Agama", ["islam", "kristen", "katolik", "hindu", "buddha", "konghucu", "lainnya"]),
    select("status_perkawinan", "Status perkawinan", ["belum_kawin", "kawin", "cerai_hidup", "cerai_mati"]),
    select("golongan_darah", "Golongan darah", ["A", "B", "AB", "O", "Tidak Tahu"]),
    text("pekerjaan", "Pekerjaan"), text("pendidikan_terakhir", "Pendidikan terakhir"),
    { ...text("kewarganegaraan", "Kewarganegaraan", true), defaultValue: "WNI" },
    address("alamat_wilayah", "Alamat lengkap · wilayah nasional", true),
    area("alamat", "Nama jalan / patokan alamat"), text("rt", "RT"), text("rw", "RW"), text("dusun", "Dusun"),
    text("nomor_telepon", "Nomor telepon"), { key: "email", label: "Email", type: "email" },
    select("status_penduduk", "Status penduduk", ["aktif", "pindah", "meninggal"], true, "aktif"),
    date("tanggal_pindah", "Tanggal pindah"), date("tanggal_meninggal", "Tanggal meninggal"),
  ],
  kartu_keluarga: [
    { ...text("nomor_kk", "Nomor kartu keluarga (16 digit)", true, "Masukkan persis seperti dokumen KK. Sistem memeriksa format, nomor ganda, dan hubungan anggota keluarga."), maxLength: 16, placeholder: "Masukkan nomor KK dari dokumen" },
    relation("kepala_keluarga_id", "Kepala keluarga", "penduduk"), address("alamat_wilayah", "Alamat lengkap · wilayah nasional", true),
    area("alamat", "Nama jalan / patokan alamat"), text("rt", "RT"), text("rw", "RW"),
    text("dusun", "Dusun"), date("tanggal_terbit", "Tanggal terbit"),
    select("status_kk", "Status kartu keluarga", ["aktif", "pindah", "tidak_aktif"], true, "aktif"),
    bool("perlu_verifikasi", "KK ini perlu diverifikasi", false),
    area("catatan_verifikasi", "Catatan verifikasi / alasan perlu diperiksa"),
  ],
  anggota_keluarga: [
    relation("kartu_keluarga_id", "Kartu keluarga", "kartu_keluarga", true),
    relation("penduduk_id", "Penduduk", "penduduk", true),
    select("hubungan_keluarga", "Hubungan dalam keluarga", ["kepala_keluarga", "suami", "istri", "anak", "menantu", "cucu", "orang_tua", "mertua", "famili_lain", "lainnya"], true),
    number("nomor_urut", "Nomor urut dalam KK", false, "0"),
    date("tanggal_mulai", "Mulai tercatat"),
    date("tanggal_akhir", "Akhir hubungan (jika keluar)"),
    select("status_anggota", "Status anggota", ["aktif", "keluar"], true, "aktif"),
  ],
  peristiwa_kependudukan: [
    relation("penduduk_id", "Penduduk", "penduduk", true),
    select("jenis_peristiwa", "Jenis peristiwa", ["kelahiran", "kematian", "perkawinan", "perceraian", "pindah_masuk", "pindah_keluar", "perubahan_data", "lainnya"], true),
    date("tanggal_peristiwa", "Tanggal peristiwa", true), text("nomor_dokumen", "Nomor dokumen"),
    address("alamat_asal_wilayah", "Wilayah asal"), address("alamat_tujuan_wilayah", "Wilayah tujuan"),
    area("keterangan", "Keterangan"), select("status_verifikasi", "Status verifikasi", ["menunggu", "terverifikasi", "ditolak"], true, "menunggu"),
  ],
  lokasi_pembangunan: [
    relation("kegiatan_pembangunan_id", "Kegiatan pembangunan", "kegiatan_pembangunan"),
    relation("wilayah_id", "Wilayah internal (Dusun/RW/RT)", "wilayah"),
    text("nama_lokasi", "Nama lokasi", true), address("alamat_wilayah", "Provinsi sampai desa/kelurahan"),
    area("alamat_lokasi", "Nama jalan / patokan lokasi"),
    { key: "latitude", label: "Latitude", type: "number", step: 0.000001 },
    { key: "longitude", label: "Longitude", type: "number", step: 0.000001 },
    area("keterangan", "Keterangan lokasi"),
  ],
  usulan_masyarakat: [
    text("kode_usulan", "Kode usulan", true), relation("penduduk_id", "Pengusul (penduduk)", "penduduk"),
    relation("wilayah_id", "Wilayah internal (Dusun/RW/RT)", "wilayah"),
    text("judul_usulan", "Judul usulan", true),
    select("kategori_usulan", "Kategori usulan", ["pembangunan", "infrastruktur", "sosial", "lingkungan", "pelayanan", "lainnya"], true, "pembangunan"),
    area("uraian_usulan", "Uraian usulan", true),
    address("lokasi_wilayah", "Provinsi sampai desa/kelurahan lokasi usulan"),
    area("lokasi_usulan", "Nama jalan / patokan lokasi"),
    number("perkiraan_biaya", "Perkiraan biaya", false, "0"),
    select("status_usulan", "Status usulan", ["diajukan", "diverifikasi", "diterima", "ditolak", "diprioritaskan", "direalisasikan"], true, "diajukan"),
    area("catatan_tindak_lanjut", "Catatan tindak lanjut"),
    relation("diproses_oleh", "Petugas penanggung jawab", "pengguna"),
  ],
  wilayah_administratif: [
    relation("wilayah_induk_id", "Wilayah induk (untuk RW/RT)", "wilayah"),
    select("jenis_wilayah", "Jenis wilayah", ["dusun", "rw", "rt"], true),
    text("kode_wilayah", "Kode wilayah"), text("nama_wilayah", "Nama wilayah", true),
    text("ketua_nama", "Nama ketua"), text("ketua_telepon", "Telepon ketua"),
    area("alamat_keterangan", "Alamat/keterangan"), bool("aktif", "Wilayah aktif", true),
  ],
  surat_masuk: [
    text("nomor_agenda", "Nomor agenda"), text("nomor_surat", "Nomor surat pengirim"), date("tanggal_surat", "Tanggal surat"),
    date("tanggal_diterima", "Tanggal diterima", true), text("pengirim", "Pengirim", true), text("perihal", "Perihal", true),
    area("ringkasan", "Ringkasan isi surat"), select("sifat_surat", "Sifat surat", ["biasa", "penting", "segera", "rahasia"], true, "biasa"),
    select("status", "Status", ["baru", "didisposisikan", "diproses", "selesai", "diarsipkan"], true, "baru"),
    text("file_path", "Path dokumen di Supabase Storage", false, "Fitur unggah berkas akan disambungkan ke Storage; untuk sementara isi path jika file sudah tersedia."),
  ],
  surat_keluar: [
    text("nomor_agenda", "Nomor agenda"), text("nomor_surat", "Nomor surat"), date("tanggal_surat", "Tanggal surat"),
    text("tujuan", "Tujuan/penerima", true), text("perihal", "Perihal", true), area("ringkasan", "Ringkasan surat"),
    text("file_path", "Path file surat"), select("status", "Status", ["konsep", "menunggu_persetujuan", "disetujui", "terkirim", "diarsipkan"], true, "konsep"),
  ],
  surat_terbit: [
    text("nomor_surat", "Nomor surat", true), date("tanggal_surat", "Tanggal surat", true),
    relation("permohonan_id", "Permohonan terkait", "permohonan"),
    text("perihal", "Perihal"), text("nama_penerima", "Nama penerima"),
    area("isi_final", "Isi final surat"), text("file_path", "Path file surat"),
    select("status_tanda_tangan", "Status tanda tangan", ["belum_ditandatangani", "ditandatangani", "dibatalkan"], true, "belum_ditandatangani"),
  ],
  register_administrasi: [
    text("jenis_register", "Jenis register", true), text("nomor_register", "Nomor register"),
    date("tanggal_pencatatan", "Tanggal pencatatan", true), area("uraian", "Uraian pencatatan", true),
    text("referensi_tabel", "Referensi tabel"), text("referensi_id", "ID referensi (UUID)"),
    { key: "data_register", label: "Data tambahan (JSON)", type: "json", defaultValue: "{}", help: "Opsional; harus berupa JSON yang valid." },
  ],
  peraturan_desa: [
    select("jenis_peraturan", "Jenis peraturan", ["peraturan_desa", "peraturan_bersama_kepala_desa", "peraturan_kepala_desa"], true),
    text("nomor_peraturan", "Nomor peraturan"), number("tahun", "Tahun", false, "2026"),
    text("judul", "Judul peraturan", true), area("tentang", "Tentang"),
    date("tanggal_penetapan", "Tanggal penetapan"), date("tanggal_pengundangan", "Tanggal pengundangan"),
    text("file_path", "Path naskah final"), select("status", "Status", ["rancangan", "berlaku", "diubah", "dicabut"], true, "rancangan"),
  ],
  keputusan_kepala_desa: [
    text("nomor_keputusan", "Nomor keputusan"), number("tahun", "Tahun", false, "2026"),
    text("judul", "Judul keputusan", true), area("tentang", "Tentang"), date("tanggal_penetapan", "Tanggal penetapan"),
    text("file_path", "Path dokumen keputusan"), select("status", "Status", ["rancangan", "berlaku", "dicabut"], true, "rancangan"),
  ],
  unit_kerja: [text("kode_unit", "Kode unit kerja", true), text("nama_unit", "Nama unit kerja", true), area("uraian", "Uraian"), bool("aktif", "Unit kerja aktif", true)],
  jabatan: [
    relation("unit_kerja_id", "Unit kerja", "unit_kerja"), text("kode_jabatan", "Kode jabatan", true),
    text("nama_jabatan", "Nama jabatan", true), number("tingkat_jabatan", "Tingkat jabatan", true, "1"),
    area("uraian_tugas", "Uraian tugas"), bool("aktif", "Jabatan aktif", true),
  ],
  perangkat_desa: [
    relation("pengguna_id", "Akun pengguna yang sudah terdaftar", "pengguna", true),
    relation("jabatan_id", "Jabatan", "jabatan"), text("nomor_sk_pengangkatan", "Nomor SK pengangkatan"),
    date("tanggal_pengangkatan", "Tanggal pengangkatan"), date("tanggal_berakhir", "Tanggal berakhir"),
    select("status_kepegawaian", "Status kepegawaian", ["aktif", "cuti", "nonaktif", "berhenti"], true, "aktif"),
    area("catatan", "Catatan"),
  ],
  penugasan_perangkat_desa: [
    relation("perangkat_desa_id", "Perangkat yang ditugaskan", "perangkat", true),
    text("nama_penugasan", "Nama penugasan", true), area("uraian_tugas", "Uraian tugas"),
    date("tanggal_mulai", "Tanggal mulai"), date("tenggat_waktu", "Tenggat waktu"),
    select("status_penugasan", "Status penugasan", ["belum_dimulai", "berjalan", "ditunda", "selesai", "dibatalkan"], true, "belum_dimulai"),
    select("prioritas", "Prioritas", ["rendah", "normal", "tinggi", "mendesak"], true, "normal"), area("hasil_penugasan", "Hasil penugasan"),
  ],
  musyawarah_desa: [
    text("nomor_kegiatan", "Nomor kegiatan"),
    select("jenis_musyawarah", "Jenis musyawarah", ["musyawarah_desa", "musrenbang_desa", "musyawarah_perencanaan", "musyawarah_khusus", "lainnya"], true),
    text("tema", "Tema musyawarah", true),
    { key: "tanggal_mulai", label: "Tanggal dan waktu mulai", type: "datetime-local", required: true },
    { key: "tanggal_selesai", label: "Tanggal dan waktu selesai", type: "datetime-local" },
    address("lokasi_wilayah", "Wilayah nasional lokasi musyawarah"),
    text("lokasi", "Nama tempat / gedung / patokan"), text("pimpinan", "Pimpinan musyawarah"), area("notulen", "Notulen"),
    area("hasil_keputusan", "Hasil keputusan"), select("status", "Status", ["rencana", "berlangsung", "selesai", "dibatalkan"], true, "rencana"),
  ],
  absensi_perangkat_desa: [
    relation("perangkat_desa_id", "Perangkat desa", "perangkat", true), date("tanggal_absensi", "Tanggal absensi", true),
    select("status_kehadiran", "Status kehadiran", ["hadir", "izin", "sakit", "cuti", "dinas_luar", "alpa"], true, "hadir"),
    { key: "waktu_masuk", label: "Waktu masuk", type: "datetime-local" }, { key: "waktu_pulang", label: "Waktu pulang", type: "datetime-local" },
    area("keterangan", "Keterangan"),
  ],
  rencana_pembangunan: [
    text("kode_rencana", "Kode rencana"), text("nama_rencana", "Nama rencana", true),
    number("periode_mulai", "Tahun/periode mulai", false, "2026"), number("periode_selesai", "Tahun/periode selesai", false, "2030"),
    text("dokumen_perencanaan", "Path dokumen perencanaan"),
    select("status", "Status", ["rancangan", "ditetapkan", "berjalan", "selesai"], true, "rancangan"), date("ditetapkan_pada", "Tanggal ditetapkan"),
  ],
  program_pembangunan: [
    relation("rencana_pembangunan_id", "Rencana pembangunan", "rencana"),
    text("kode_program", "Kode program"), text("nama_program", "Nama program", true),
    text("bidang", "Bidang"), area("tujuan", "Tujuan"), area("indikator_kinerja", "Indikator kinerja"),
    number("tahun_anggaran", "Tahun anggaran", false, "2026"), number("pagu_indikatif", "Pagu indikatif", true, "0"),
    text("sumber_dana", "Sumber dana"), select("status", "Status", ["direncanakan", "dianggarkan", "berjalan", "selesai", "ditunda", "dibatalkan"], true, "direncanakan"),
  ],
  kegiatan_pembangunan: [
    relation("program_pembangunan_id", "Program pembangunan", "program_pembangunan"),
    text("kode_kegiatan", "Kode kegiatan"), text("nama_kegiatan", "Nama kegiatan", true), area("uraian", "Uraian kegiatan"),
    number("volume", "Volume", false, "0", 0.01), text("satuan", "Satuan"), number("anggaran", "Anggaran", true, "0"),
    text("sumber_dana", "Sumber dana"), date("tanggal_mulai", "Tanggal mulai"), date("tanggal_target_selesai", "Target selesai"),
    text("penanggung_jawab", "Penanggung jawab"), select("status", "Status", ["direncanakan", "persiapan", "berjalan", "terhambat", "selesai", "dibatalkan"], true, "direncanakan"),
  ],
  progres_pembangunan: [
    relation("kegiatan_pembangunan_id", "Kegiatan pembangunan", "kegiatan_pembangunan", true),
    date("tanggal_laporan", "Tanggal laporan", true), number("progres_fisik_persen", "Progres fisik (%)", true, "0", 0.01),
    number("progres_keuangan_persen", "Progres keuangan (%)", true, "0", 0.01),
    number("realisasi_biaya", "Realisasi biaya", true, "0"), area("uraian_pekerjaan", "Uraian pekerjaan"),
    area("kendala", "Kendala"), area("tindak_lanjut", "Tindak lanjut"),
    select("status_verifikasi", "Status verifikasi", ["menunggu", "diterima", "perlu_perbaikan"], true, "menunggu"),
  ],
  ringkasan_anggaran: [
    number("tahun_anggaran", "Tahun anggaran", true, "2026"),
    select("jenis_anggaran", "Jenis anggaran", ["APBDes", "Perubahan APBDes", "Realisasi", "Lainnya"], true, "APBDes"),
    text("sumber_dokumen", "Sumber dokumen"),
    number("pendapatan_anggaran", "Pendapatan anggaran", true, "0"), number("belanja_anggaran", "Belanja anggaran", true, "0"),
    number("pembiayaan_anggaran", "Pembiayaan anggaran", true, "0"), number("pendapatan_realisasi", "Pendapatan realisasi", true, "0"),
    number("belanja_realisasi", "Belanja realisasi", true, "0"), number("pembiayaan_realisasi", "Pembiayaan realisasi", true, "0"),
    area("catatan", "Catatan"), select("status", "Status", ["rancangan", "ditetapkan", "berjalan", "ditutup"], true, "rancangan"),
  ],
  program_anggaran: [
    relation("ringkasan_anggaran_id", "Ringkasan anggaran", "anggaran", true),
    relation("program_pembangunan_id", "Program pembangunan", "program_pembangunan"),
    text("kode_rekening", "Kode rekening"), text("nama_program", "Nama program", true),
    text("bidang", "Bidang"), text("sumber_dana", "Sumber dana"), number("pagu_anggaran", "Pagu anggaran", true, "0"),
    select("status", "Status", ["aktif", "ditunda", "selesai", "dibatalkan"], true, "aktif"),
  ],
  realisasi_anggaran: [
    relation("program_anggaran_id", "Program anggaran", "program_anggaran", true),
    date("tanggal_transaksi", "Tanggal transaksi", true), text("nomor_bukti", "Nomor bukti"),
    area("uraian_transaksi", "Uraian transaksi", true),
    select("jenis_realisasi", "Jenis realisasi", ["pendapatan", "belanja", "pembiayaan"], true),
    number("nilai_realisasi", "Nilai realisasi", true, "0"), text("penerima_penyetor", "Penerima/penyetor"),
    text("file_bukti_path", "Path bukti transaksi"), select("status_verifikasi", "Status verifikasi", ["menunggu", "terverifikasi", "ditolak"], true, "menunggu"),
  ],
  aset_desa: [
    relation("kategori_aset_id", "Kategori aset", "kategori_aset"), text("kode_inventaris", "Kode inventaris", true),
    text("nama_aset", "Nama aset", true), text("jenis_aset", "Jenis aset"),
    address("lokasi_wilayah", "Wilayah nasional lokasi aset"), area("lokasi_aset", "Nama tempat / gedung / patokan lokasi"),
    date("tanggal_perolehan", "Tanggal perolehan"), text("sumber_perolehan", "Sumber perolehan"),
    number("nilai_perolehan", "Nilai perolehan", true, "0"), number("jumlah", "Jumlah", true, "1", 0.01),
    text("satuan", "Satuan"), select("kondisi", "Kondisi aset", ["baik", "rusak_ringan", "rusak_berat", "hilang"], true, "baik"),
    select("status_kepemilikan", "Status kepemilikan", ["milik_desa", "dikuasai_desa", "lainnya"], true, "milik_desa"),
    area("keterangan", "Keterangan"),
  ],
  mutasi_aset: [
    relation("aset_desa_id", "Aset", "aset", true), select("jenis_mutasi", "Jenis mutasi", ["pemindahan", "penambahan", "pengurangan", "penghapusan", "perubahan_kondisi"], true),
    date("tanggal_mutasi", "Tanggal mutasi", true),
    address("lokasi_asal_wilayah", "Wilayah nasional lokasi asal"), area("lokasi_asal", "Nama tempat / gedung / patokan asal"),
    address("lokasi_tujuan_wilayah", "Wilayah nasional lokasi tujuan"), area("lokasi_tujuan", "Nama tempat / gedung / patokan tujuan"),
    number("jumlah_mutasi", "Jumlah mutasi", false, "0", 0.01), number("nilai_mutasi", "Nilai mutasi", false, "0"),
    area("alasan", "Alasan mutasi"), text("dokumen_path", "Path dokumen pendukung"),
  ],
  pemeliharaan_aset: [
    relation("aset_desa_id", "Aset", "aset", true), date("tanggal_pemeliharaan", "Tanggal pemeliharaan", true),
    text("jenis_pemeliharaan", "Jenis pemeliharaan", true), area("uraian", "Uraian pekerjaan"),
    number("biaya", "Biaya pemeliharaan", true, "0"), text("penyedia", "Penyedia jasa"), text("dokumen_path", "Path bukti"),
    select("status", "Status", ["direncanakan", "dikerjakan", "selesai", "dibatalkan"], true, "direncanakan"),
  ],
  lembaga_kemasyarakatan: [
    relation("wilayah_id", "Wilayah", "wilayah"), text("jenis_lembaga", "Jenis lembaga", true),
    text("nama_lembaga", "Nama lembaga", true), text("nomor_sk", "Nomor SK"), date("tanggal_sk", "Tanggal SK"),
    address("alamat_wilayah", "Provinsi sampai desa/kelurahan"), area("alamat", "Nama jalan / alamat"),
    text("ketua_nama", "Nama ketua"), text("ketua_telepon", "Telepon ketua"),
    select("status", "Status", ["aktif", "nonaktif"], true, "aktif"),
  ],
  program_sosial: [
    text("kode_program", "Kode program"), text("nama_program", "Nama program", true), text("jenis_program", "Jenis program", true),
    text("penyelenggara", "Penyelenggara"), text("sumber_dana", "Sumber dana"), date("tanggal_mulai", "Tanggal mulai"),
    date("tanggal_selesai", "Tanggal selesai"), number("kuota_penerima", "Kuota penerima", false, "0"),
    { key: "kriteria_penerima", label: "Kriteria penerima (JSON)", type: "json", defaultValue: "{}", help: "Isi JSON valid, misalnya {\"usia_min\": 60}." },
    select("status", "Status", ["direncanakan", "dibuka", "berjalan", "selesai", "ditutup"], true, "direncanakan"),
  ],
  data_posyandu: [
    relation("wilayah_id", "Wilayah internal (Dusun/RW/RT)", "wilayah"), text("nama_posyandu", "Nama posyandu", true),
    address("alamat_wilayah", "Provinsi sampai desa/kelurahan"), area("alamat", "Nama jalan / alamat"),
    text("nama_ketua", "Nama ketua"), text("nomor_telepon", "Nomor telepon"), text("jadwal_kegiatan", "Jadwal kegiatan"),
    number("jumlah_kader", "Jumlah kader", true, "0"), { key: "fasilitas", label: "Fasilitas (JSON)", type: "json", defaultValue: "{}" },
    select("status", "Status", ["aktif", "nonaktif"], true, "aktif"),
  ],
  kegiatan_masyarakat: [
    relation("lembaga_id", "Lembaga penyelenggara", "lembaga"), relation("wilayah_id", "Wilayah internal (Dusun/RW/RT)", "wilayah"),
    text("nama_kegiatan", "Nama kegiatan", true), text("jenis_kegiatan", "Jenis kegiatan"), area("deskripsi", "Deskripsi"),
    { key: "tanggal_mulai", label: "Tanggal dan waktu mulai", type: "datetime-local" },
    { key: "tanggal_selesai", label: "Tanggal dan waktu selesai", type: "datetime-local" },
    text("lokasi", "Nama lokasi / titik kegiatan"), address("lokasi_wilayah", "Wilayah nasional lokasi kegiatan"),
    number("anggaran", "Anggaran", true, "0"), number("jumlah_peserta", "Jumlah peserta", false, "0"),
    text("dokumentasi_path", "Path dokumentasi"),
    select("status", "Status", ["rencana", "berlangsung", "selesai", "dibatalkan"], true, "rencana"),
  ],
  pengaduan_masyarakat: [
    text("kode_pengaduan", "Kode pengaduan", true), relation("pelapor_penduduk_id", "Pelapor (penduduk)", "penduduk"),
    relation("wilayah_id", "Wilayah internal (Dusun/RW/RT)", "wilayah"), text("kategori_pengaduan", "Kategori", true),
    text("judul_pengaduan", "Judul pengaduan", true), area("isi_pengaduan", "Isi pengaduan", true),
    address("lokasi_wilayah", "Wilayah nasional lokasi kejadian"), text("lokasi_kejadian", "Nama jalan / patokan lokasi"), text("lampiran_path", "Path lampiran"),
    select("tingkat_kerahasiaan", "Tingkat kerahasiaan", ["publik", "terbatas", "rahasia"], true, "terbatas"),
    select("status_pengaduan", "Status", ["diterima", "diverifikasi", "ditugaskan", "ditindaklanjuti", "menunggu_pelapor", "selesai", "ditolak"], true, "diterima"),
  ],
  tindak_lanjut_pengaduan: [
    relation("pengaduan_id", "Pengaduan", "pengaduan", true), text("jenis_tindak_lanjut", "Jenis tindak lanjut", true),
    area("uraian_tindak_lanjut", "Uraian tindak lanjut", true), text("status_hasil", "Status/hasil"),
    text("lampiran_path", "Path lampiran"), bool("dapat_dilihat_pelapor", "Dapat dilihat pelapor", false),
  ],
  dokumen_publik: [
    text("judul_dokumen", "Judul dokumen", true), text("kategori_dokumen", "Kategori"),
    text("nomor_dokumen", "Nomor dokumen"), date("tanggal_dokumen", "Tanggal dokumen"), area("uraian", "Uraian"),
    text("file_path", "Path file di Supabase Storage", true, "File harus sudah diunggah ke bucket Storage sebelum metadata disimpan."),
    select("tingkat_akses", "Tingkat akses", ["publik"], true, "publik"),
    select("status_publikasi", "Status publikasi", ["draf", "terbit", "ditarik"], true, "draf"),
  ],
  permohonan_informasi_publik: [
    text("kode_permohonan", "Kode permohonan", true), text("nama_pemohon", "Nama pemohon", true),
    text("identitas_pemohon", "Identitas pemohon"), address("alamat_wilayah", "Provinsi sampai desa/kelurahan"),
    area("alamat_pemohon", "Nama jalan / alamat pemohon"),
    { key: "email_pemohon", label: "Email pemohon", type: "email" }, text("telepon_pemohon", "Telepon pemohon"),
    area("rincian_informasi", "Informasi yang diminta", true), area("tujuan_penggunaan", "Tujuan penggunaan"),
    select("cara_penyampaian", "Cara penyampaian", ["email", "diambil_langsung", "pos", "lainnya"]),
    date("tanggal_permohonan", "Tanggal permohonan", true), date("batas_jawaban", "Batas jawaban"),
    select("status_permohonan", "Status permohonan", ["diterima", "diproses", "dikabulkan", "ditolak", "keberatan", "selesai"], true, "diterima"),
    area("alasan_penolakan", "Alasan penolakan (jika ada)"), area("jawaban", "Jawaban"),
  ],
};

export function getFormSchema(table: string) {
  // Surat terbit hanya dibuat melalui PDF Generator. Status tanda tangan dikelola
  // melalui Manajemen Penandatanganan, bukan formulir CRUD umum.
  if (table === "surat_terbit") return [];
  return schemas[table] ?? [];
}

export function getWriteDisabledReason(table: string) {
  if (table === "pengguna") return "Akun perangkat dibuat melalui proses registrasi/login Supabase Auth. Tambahkan pengguna melalui halaman login/undangan resmi, bukan dengan membuat baris pengguna tanpa akun autentikasi.";
  if (table === "surat_terbit") return "Surat diterbitkan melalui PDF Generator. Pengajuan, pemeriksaan, dan penandatanganan dikelola melalui menu Manajemen Penandatanganan agar riwayat dan bukti tanda tangan tetap tercatat.";
  return "";
}
