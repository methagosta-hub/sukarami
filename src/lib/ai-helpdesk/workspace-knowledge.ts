/**
 * Curated, user-facing route manifest for the AI Help Desk.
 * Keep labels aligned with DashboardShell and verify procedures against the page UI.
 */
export type WorkspaceEntry = {
  route: string;
  page: string;
  workspace: "Workflow" | "Data" | "Peta" | "Analitik" | "Pengaturan" | "Bantuan";
  purpose: string;
  procedures: string[];
  actions: string[];
  limitations: string[];
  verification: "verified-navigation" | "verified-workflow";
};

export const WORKSPACE_KNOWLEDGE_VERSION = "workflow-os-2.0-2026-12-11.1";
export const WORKSPACE_KNOWLEDGE_UPDATED_AT = "2026-12-11";

export const WORKSPACE_ENTRIES: WorkspaceEntry[] = [
  { route: "/perangkat/dashboard", page: "Pusat Komando", workspace: "Workflow", purpose: "Titik awal pekerjaan harian dan antrean operasional.", procedures: ["Pilih antrean Permohonan & Verifikasi untuk pekerjaan permohonan warga.", "Pilih Dokumen & Pengesahan untuk pemeriksaan dan penandatanganan surat.", "Buka tugas yang dipilih untuk melihat rincian dan tindakan sesuai kewenangan.", "Mandat Penandatanganan dibuka dari toolbar Pusat Komando; periksa pemberi, penerima, cakupan template, masa berlaku, dan status mandat."], actions: ["Pilih permohonan", "Pilih dokumen", "Buka tugas", "Mandat Penandatanganan"], limitations: ["Jalur permohonan/persetujuan dan jalur surat/penandatanganan berkaitan, tetapi statusnya berbeda.", "Mandat Penandatanganan hanya terkait kewenangan tanda tangan; jangan anggap sebagai mandat persetujuan."], verification: "verified-workflow" },
  { route: "/perangkat/persetujuan", page: "Pusat Komando · Permohonan & Verifikasi", workspace: "Workflow", purpose: "Meninjau antrean permohonan layanan warga.", procedures: ["Cari dan pilih permohonan pada antrean.", "Periksa identitas, lampiran, dan checklist layanan.", "Catat hasil pemeriksaan atau kembalikan untuk perbaikan sesuai tombol dan hak akses yang tersedia."], actions: ["Cari permohonan", "Pilih permohonan", "Periksa kelengkapan"], limitations: ["Persetujuan hanya dapat dilakukan oleh peran yang berwenang dan setelah prasyarat terpenuhi."], verification: "verified-workflow" },
  { route: "/perangkat/penandatanganan", page: "Pusat Komando · Dokumen & Pengesahan", workspace: "Workflow", purpose: "Menelusuri antrean dokumen untuk pemeriksaan dan pengesahan.", procedures: ["Pilih dokumen untuk membuka rincian dan pratinjau.", "Periksa status, penanggung jawab, dan mandat yang berlaku.", "Lakukan pemeriksaan, pengembalian, atau pengesahan hanya bila tindakan tersedia bagi akun."], actions: ["Pilih dokumen", "Buka pratinjau", "Periksa status"], limitations: ["Administrator tidak otomatis menjadi pejabat penandatangan.", "PDF yang dibuat belum berarti surat sudah sah atau ditandatangani."], verification: "verified-workflow" },
  { route: "/perangkat/pelayanan-kependudukan", page: "Meja Pelayanan", workspace: "Workflow", purpose: "Mengerjakan permohonan pelayanan dan memeriksa persyaratan.", procedures: ["Pilih permohonan pada daftar.", "Periksa identitas pemohon, data formulir, checklist, dan riwayat.", "Gunakan tindakan yang tersedia pada rincian pekerjaan sesuai status dan kewenangan."], actions: ["Cari permohonan", "Pilih permohonan", "Periksa checklist"], limitations: ["Data induk kependudukan dikelola pada Data → Data Kependudukan."], verification: "verified-workflow" },
  { route: "/perangkat/kependudukan", page: "Data Kependudukan", workspace: "Data", purpose: "Mengelola data induk penduduk, keluarga, wilayah, dan peristiwa kependudukan.", procedures: ["Pilih tab data yang diperlukan.", "Cari dan saring rekaman sebelum memilih data.", "Gunakan Informasi untuk panduan dan Audit Data untuk melihat hasil audit terakhir atau memperbaruinya.", "Buka detail atau formulir perubahan dan simpan hanya berdasarkan dokumen pendukung."], actions: ["Tambah", "Import", "Export", "Informasi", "Audit Data"], limitations: ["NIK dan nomor KK hanya digunakan oleh petugas berwenang.", "Temuan audit adalah daftar pemeriksaan; jangan menggabungkan atau menghapus data hanya berdasarkan kesamaan nomor."], verification: "verified-workflow" },
  { route: "/perangkat/peta-kependudukan", page: "Peta Kependudukan (Lama) · Rumah Tertaut", workspace: "Peta", purpose: "Melihat peta penduduk dan rumah yang mempunyai relasi data tertaut.", procedures: ["Pilih layer atau objek peta yang tersedia.", "Gunakan pencarian untuk menemukan objek.", "Periksa detail relasi rumah dan KK sebelum melakukan perubahan."], actions: ["Pilih layer", "Cari objek", "Periksa rumah tertaut"], limitations: ["Peta ini tetap dipertahankan sebagai peta dengan data rumah tertaut.", "Hasil atau relasi yang tidak terlihat tidak boleh diasumsikan ada."], verification: "verified-navigation" },
  { route: "/perangkat/peta-google", page: "Peta Google & Data Persil", workspace: "Peta", purpose: "Mengelola visualisasi spasial dan data persil desa.", procedures: ["Pilih layer kerja.", "Pilih objek pada peta untuk membuka detailnya.", "Gunakan alat geometri yang ditampilkan dan tinjau perubahan sebelum menyimpan."], actions: ["Pilih layer", "Cari objek", "Gunakan alat peta"], limitations: ["Nama dan ketersediaan alat mengikuti kontrol yang tampil pada halaman."], verification: "verified-navigation" },
  { route: "/perangkat/administrasi-terpadu", page: "Administrasi Terpadu", workspace: "Data", purpose: "Mengelola dan melihat data administrasi desa yang tersedia pada workspace.", procedures: ["Pilih tab modul yang tersedia.", "Gunakan pencarian dan filter untuk menemukan rekaman.", "Buka detail sebelum mengubah data."], actions: ["Pilih tab", "Cari data", "Buka detail"], limitations: ["Gunakan data dan tindakan yang tersedia sesuai role akun."], verification: "verified-navigation" },
  { route: "/perangkat/pelayanan", page: "Standar Pelayanan & SPM", workspace: "Pengaturan", purpose: "Mengelola katalog layanan, persyaratan, formulir, dan acuan standar pelayanan yang tersedia.", procedures: ["Pilih tab pengaturan layanan yang diperlukan.", "Pilih jenis layanan sebelum mengubah persyaratan atau formulirnya.", "Tinjau perubahan dan simpan melalui kontrol yang tersedia."], actions: ["Katalog layanan", "Persyaratan", "Formulir", "Alur persetujuan", "SPM"], limitations: ["Konfigurasi layanan berbeda dari pemrosesan permohonan harian.", "Pemeriksaan dalam aplikasi tidak menggantikan penetapan resmi SPM."], verification: "verified-navigation" },
  { route: "/perangkat/surat-arsip", page: "Register Surat & Arsip", workspace: "Data", purpose: "Mencari dan meninjau surat masuk, surat keluar, serta dokumen yang tersedia di register.", procedures: ["Pilih kelompok surat yang dicari.", "Gunakan pencarian dan filter status.", "Pilih surat untuk melihat rincian atau dokumen."], actions: ["Cari surat", "Pilih kelompok", "Buka rincian"], limitations: ["Gunakan Buat surat untuk menyiapkan surat baru; register digunakan untuk penelusuran dan arsip."], verification: "verified-navigation" },
  { route: "/perangkat/surat-arsip/buat", page: "Buat Surat", workspace: "Workflow", purpose: "Menyiapkan surat menggunakan template yang tersedia.", procedures: ["Pilih template aktif yang sesuai.", "Lengkapi data dan periksa pratinjau.", "Simpan atau ajukan melalui tindakan yang tersedia."], actions: ["Pilih template", "Isi data surat", "Pratinjau"], limitations: ["Surat terkait permohonan sebaiknya dimulai dari detail permohonan.", "Pembuatan PDF tidak menggantikan pemeriksaan dan penandatanganan."], verification: "verified-navigation" },
  { route: "/perangkat/surat-arsip/draft", page: "Tinjau Draft Surat", workspace: "Workflow", purpose: "Meninjau draft surat yang dipilih sebelum melanjutkan proses.", procedures: ["Periksa data surat dan pratinjau draft yang sedang dibuka.", "Gunakan tindakan yang tampil setelah memastikan isi dan penerima benar."], actions: ["Periksa draft", "Buka pratinjau"], limitations: ["Status draft tidak berarti surat telah disahkan atau ditandatangani.", "Tindakan yang tersedia bergantung pada status surat dan kewenangan akun."], verification: "verified-navigation" },
  { route: "/perangkat/verifikasi-surat", page: "Pemeriksaan Surat", workspace: "Workflow", purpose: "Memeriksa surat terpilih dalam alur pengesahan.", procedures: ["Periksa naskah, pratinjau, status, dan informasi penanggung jawab.", "Gunakan tindakan yang ditampilkan dan tersedia bagi akun."], actions: ["Periksa surat", "Buka pratinjau"], limitations: ["Pemeriksaan, revisi, dan tanda tangan mengikuti status dokumen serta kewenangan pejabat.", "Administrator tidak otomatis berwenang menandatangani."], verification: "verified-navigation" },
  { route: "/perangkat/templat-surat", page: "Master Template Surat", workspace: "Pengaturan", purpose: "Mengelola template surat yang dipakai dalam pembuatan dokumen.", procedures: ["Pilih template atau buat template melalui kontrol yang tersedia.", "Lengkapi isi dan field yang diperlukan.", "Periksa pratinjau sebelum menyimpan atau menerbitkan versi."], actions: ["Pilih template", "Edit template", "Pratinjau"], limitations: ["Template terbit dikelola sebagai versi; jangan mengubah atau menyimpulkan aturan versi tanpa melihat kontrol aktual."], verification: "verified-navigation" },
  { route: "/perangkat/statistik-demografi", page: "Statistik Demografi", workspace: "Analitik", purpose: "Melihat visualisasi dan ringkasan demografi yang tersedia.", procedures: ["Pilih kategori atau filter yang tersedia.", "Tinjau rentang dan sumber ringkasan sebelum menggunakan hasil."], actions: ["Pilih kategori", "Gunakan filter", "Tinjau visualisasi"], limitations: ["Ringkasan bukan pengganti pemeriksaan rekaman sumber."], verification: "verified-navigation" },
  { route: "/perangkat/laporan", page: "Laporan & Akuntabilitas", workspace: "Analitik", purpose: "Memantau ringkasan lintas bidang yang tersedia.", procedures: ["Pilih bidang laporan.", "Atur filter yang tampil.", "Telusuri modul sumber jika angka perlu diperiksa."], actions: ["Pilih bidang", "Gunakan filter", "Buka sumber data"], limitations: ["Gunakan modul sumber untuk memperbaiki rekaman."], verification: "verified-navigation" },
  { route: "/perangkat/hak-akses", page: "Pengguna & Hak Akses", workspace: "Pengaturan", purpose: "Mengelola akun perangkat dan hak akses yang ditampilkan bagi administrator berwenang.", procedures: ["Pilih bagian akun atau hak akses.", "Periksa identitas dan role sebelum melakukan perubahan.", "Simpan perubahan hanya jika tindakan tersedia untuk akun."], actions: ["Pilih bagian", "Cari akun", "Buka detail"], limitations: ["Akun administrator tidak otomatis memiliki kewenangan penandatanganan.", "Jangan membagikan kredensial atau mereset akses tanpa otorisasi."], verification: "verified-navigation" },
  { route: "/perangkat/sistem/tampilan", page: "Tampilan & Layout", workspace: "Pengaturan", purpose: "Mengatur mode antarmuka dan preferensi tata letak yang tersedia.", procedures: ["Buka Pengaturan → Tampilan & Layout.", "Pilih mode antarmuka yang tersedia.", "Gunakan reset tampilan hanya untuk mengembalikan preferensi UI."], actions: ["Pilih mode", "Reset tampilan"], limitations: ["Mengganti mode atau mereset layout tidak mengubah data atau database."], verification: "verified-navigation" },
  { route: "/perangkat/notifikasi", page: "Pusat Notifikasi", workspace: "Workflow", purpose: "Melihat pemberitahuan pekerjaan yang terkait dengan akun.", procedures: ["Buka notifikasi dan pilih pemberitahuan untuk menuju konteks pekerjaan jika tersedia."], actions: ["Buka notifikasi", "Pilih pemberitahuan"], limitations: ["Notifikasi memberi kabar; tindakan operasional dilakukan pada halaman pekerjaan terkait."], verification: "verified-navigation" },
  { route: "/perangkat/panduan", page: "Panduan Kerja", workspace: "Bantuan", purpose: "Membaca panduan kerja perangkat desa yang tersedia.", procedures: ["Cari topik atau pilih panduan sesuai pekerjaan.", "Ikuti prosedur yang sesuai dengan status dan kewenangan akun."], actions: ["Cari panduan", "Pilih topik"], limitations: ["Gunakan label pada aplikasi saat ini jika panduan lama berbeda."], verification: "verified-navigation" },
  { route: "/perangkat/profil", page: "Profil Saya", workspace: "Pengaturan", purpose: "Melihat informasi profil akun perangkat.", procedures: ["Buka Profil Saya melalui menu akun.", "Periksa informasi profil dan gunakan fungsi yang tersedia."], actions: ["Buka profil"], limitations: ["Jangan membagikan password atau kode akses melalui Help Desk."], verification: "verified-navigation" },
  { route: "/perangkat/notifikasi/pengaturan", page: "Preferensi Notifikasi", workspace: "Pengaturan", purpose: "Mengatur preferensi pemberitahuan akun yang tersedia.", procedures: ["Buka Pengaturan → Preferensi notifikasi.", "Periksa preferensi dan simpan bila ada perubahan."], actions: ["Atur preferensi"], limitations: ["Pengaturan ini tidak mengubah status pekerjaan."], verification: "verified-navigation" },
  { route: "/perangkat/administrasi", page: "Administrasi Umum", workspace: "Data", purpose: "Mengelola register administrasi umum yang tersedia.", procedures: ["Pilih jenis register.", "Cari dokumen atau rekaman.", "Buka rincian sebelum menambah atau memperbarui data."], actions: ["Pilih register", "Cari", "Buka rincian"], limitations: ["Gunakan data dokumen resmi sebagai dasar pencatatan."], verification: "verified-navigation" },
  { route: "/perangkat/pemerintahan", page: "Pemerintahan & Perangkat", workspace: "Data", purpose: "Melihat dan mengelola struktur pemerintahan desa sesuai akses akun.", procedures: ["Pilih bagian kerja yang tersedia.", "Tinjau detail sebelum mengubah catatan."], actions: ["Pilih bagian", "Buka detail"], limitations: ["Aplikasi tidak menggantikan keputusan resmi mengenai jabatan atau kewenangan."], verification: "verified-navigation" },
  { route: "/perangkat/pembangunan", page: "Pembangunan", workspace: "Data", purpose: "Memantau rencana dan progres pembangunan yang tercatat.", procedures: ["Pilih program atau kegiatan.", "Periksa target, penanggung jawab, progres, dan bukti yang tersedia."], actions: ["Pilih kegiatan", "Tinjau progres"], limitations: ["Perbarui informasi berdasarkan bukti yang dapat diperiksa."], verification: "verified-navigation" },
  { route: "/perangkat/keuangan-aset", page: "Keuangan & Aset", workspace: "Data", purpose: "Melihat pencatatan anggaran dan aset yang tersedia.", procedures: ["Pilih bidang dan tahun bila tersedia.", "Telusuri rincian sumber ketika perlu memeriksa angka atau aset."], actions: ["Pilih bidang", "Gunakan filter", "Buka rincian"], limitations: ["Aplikasi bukan pengganti pencatatan keuangan resmi."], verification: "verified-navigation" },
  { route: "/perangkat/sosial", page: "Sosial & Masyarakat", workspace: "Data", purpose: "Mengelola catatan kegiatan sosial dan kemasyarakatan yang tersedia.", procedures: ["Pilih bagian kegiatan atau lembaga.", "Periksa rincian dan akses sebelum melihat informasi warga."], actions: ["Pilih bagian", "Cari data", "Buka rincian"], limitations: ["Jaga kerahasiaan data penerima manfaat."], verification: "verified-navigation" },
  { route: "/perangkat/pengaduan", page: "Pengaduan & Aspirasi", workspace: "Workflow", purpose: "Meninjau dan menindaklanjuti pengaduan atau aspirasi yang tersedia.", procedures: ["Pilih pengaduan.", "Periksa kategori, status, penanggung jawab, dan catatan tindak lanjut.", "Batasi akses identitas pelapor sesuai kewenangan."], actions: ["Cari pengaduan", "Pilih pengaduan", "Tinjau tindak lanjut"], limitations: ["Jaga kerahasiaan pelapor dan lampiran."], verification: "verified-navigation" },
  { route: "/perangkat/informasi-publik", page: "Informasi Publik", workspace: "Data", purpose: "Mengelola informasi yang dapat dipublikasikan dan permintaan informasi yang tersedia.", procedures: ["Periksa klasifikasi informasi.", "Tinjau metadata dan status sebelum mengubah publikasi."], actions: ["Pilih informasi", "Tinjau status"], limitations: ["Jangan mempublikasikan data pribadi atau informasi yang dikecualikan."], verification: "verified-navigation" },
  { route: "/perangkat/helpdesk", page: "Pusat Bantuan AI", workspace: "Bantuan", purpose: "Mendapat panduan penggunaan dashboard Sukarami.", procedures: ["Ajukan pertanyaan tanpa NIK, nomor KK, kredensial, atau dokumen pribadi.", "Sebut nama halaman dan langkah terakhir jika melaporkan kendala."], actions: ["Ajukan pertanyaan", "Mulai percakapan baru"], limitations: ["AI memberi panduan dan tidak menyetujui, menandatangani, atau mengubah data."], verification: "verified-workflow" },
];

export function getWorkspaceEntry(route: string): WorkspaceEntry | undefined {
  const normalized = route.split("?")[0].replace(/\/$/, "") || "/";
  return [...WORKSPACE_ENTRIES]
    .sort((a, b) => b.route.length - a.route.length)
    .find((entry) => normalized === entry.route || normalized.startsWith(entry.route + "/"));
}

export function sanitizePageContext(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const route = typeof record.route === "string" && record.route.startsWith("/perangkat/")
    ? record.route.split("?")[0].slice(0, 180)
    : "";
  const entry = getWorkspaceEntry(route);
  if (!entry) return null;
  const safeText = (candidate: unknown) => typeof candidate === "string"
    ? candidate.replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)
    : "";
  const allowedTabs = new Set([
    "Ringkasan", "Penduduk", "Kartu Keluarga", "Anggota Keluarga", "Wilayah", "Peristiwa",
    "Permohonan", "Dokumen", "Antrean", "Board", "Tugas Saya", "Surat Masuk", "Surat Keluar",
    "Surat Diterbitkan", "Katalog Layanan", "Persyaratan", "Formulir", "Alur Persetujuan", "SPM",
    "Akun Perangkat", "Akun Warga", "Peta", "Demografi", "Layer", "Rumah", "Pengaturan"
  ]);
  const candidateTab = safeText(record.activeTab);
  const activeTab = allowedTabs.has(candidateTab) ? candidateTab : "";
  const uiMode = record.uiMode === "classic" ? "classic" : record.uiMode === "workflow-os" ? "workflow-os" : "unknown";
  return { route: entry.route, page: entry.page, workspace: entry.workspace, activeTab, uiMode };
}

export function formatWorkspaceEntry(entry: WorkspaceEntry) {
  return [
    `Halaman: ${entry.page} (${entry.route})`,
    `Workspace: ${entry.workspace}`,
    `Fungsi: ${entry.purpose}`,
    `Langkah yang didukung: ${entry.procedures.join(" ")}`,
    `Tindakan yang diketahui: ${entry.actions.join(", ")}`,
    `Batasan: ${entry.limitations.join(" ")}`,
    `Status verifikasi: ${entry.verification}`
  ].join("\n");
}

export function findRelevantWorkspaceEntries(query: string, limit = 3) {
  const normalizedQuery = query.toLocaleLowerCase("id-ID").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tokens = normalizedQuery.split(/[^\p{L}\p{N}]+/u).filter((token) => token.length > 2);
  return WORKSPACE_ENTRIES.map((entry) => {
    const normalizedPage = entry.page.toLocaleLowerCase("id-ID").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const text = [entry.page, entry.workspace, entry.purpose, ...entry.actions, ...entry.procedures, ...entry.limitations]
      .join(" ").toLocaleLowerCase("id-ID").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const exactPageMatch = normalizedQuery.includes(normalizedPage) ? 10 : 0;
    return { entry, score: exactPageMatch + tokens.reduce((score, token) => score + (text.includes(token) ? 1 : 0), 0) };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((item) => item.entry);
}
