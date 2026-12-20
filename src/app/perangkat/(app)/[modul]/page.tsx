import { notFound } from "next/navigation";
import { ModuleWorkspace, type ModuleGuide } from "@/components/perangkat/module-workspace";
import { ServiceTemplateManager } from "@/components/perangkat/service-template-manager";
import { ResidentAccountManager } from "@/components/perangkat/resident-account-manager";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { getFormSchema, getWriteDisabledReason } from "@/lib/perangkat-form-schemas";
import type { FormOption } from "@/lib/perangkat-form-schemas";

type Field = { key: string; label: string; format?: "date" | "age" | "datetime" | "time" | "money" | "boolean" | "percent" | "status" | "json" | "relation_name" | "relation_number" };
type SectionSpec = {
  key: string; title: string; description: string; table: string; select: string; orderBy: string;
  ascending?: boolean; filter?: { column: string; value: string }; exclude?: { column: string; value: string };
  detailHref?: string; detailKey?: string; writeDisabledReason?: string; columns: Field[];
};
type Regulation = { label: string; url: string; note: string };
type ChecklistItem = { label: string; state: "tersedia" | "perlu_dilengkapi" | "modul_terpisah"; note: string };
type ModuleSpec = {
  title: string; eyebrow: string; description: string; note?: string;
  sections: SectionSpec[]; regulations: Regulation[]; checklist?: ChecklistItem[];
};
type QueryResult = { data: Record<string, unknown>[] | null; error: { message: string } | null; count: number | null };
type DynamicQuery = {
  eq: (column: string, value: string) => DynamicQuery;
  neq: (column: string, value: string) => DynamicQuery;
  order: (column: string, options: { ascending: boolean; nullsFirst?: boolean }) => DynamicQuery;
  limit: (value: number) => Promise<QueryResult>;
  range: (from: number, to: number) => Promise<QueryResult>;
};
type DynamicClient = {
  from: (table: string) => { select: (columns: string, options?: { count: "exact" | "estimated"; head?: boolean }) => DynamicQuery };
};

const pp16: Regulation = {
  label: "PP Nomor 16 Tahun 2026", url: "https://peraturan.bpk.go.id/Details/349409/pp-no-16-tahun-2026",
  note: "Peraturan pelaksanaan UU Desa; berlaku sejak 27 Maret 2026.",
};
const permendagri2: Regulation = {
  label: "Permendagri Nomor 2 Tahun 2017", url: "https://peraturan.bpk.go.id/Details/111305/permendagri-no-2-tahun-2017",
  note: "Standar Pelayanan Minimal Desa.",
};
const uu25: Regulation = {
  label: "UU Nomor 25 Tahun 2009", url: "https://peraturan.bpk.go.id/Download/28077/UU%20Nomor%2025%20Tahun%202009.pdf",
  note: "Pelayanan Publik, termasuk 14 komponen standar pelayanan pada Pasal 21.",
};
const uu14: Regulation = {
  label: "UU Nomor 14 Tahun 2008", url: "https://peraturan.bpk.go.id/Details/39047/uu-no-14-tahun-2008",
  note: "Keterbukaan Informasi Publik dan informasi yang dikecualikan.",
};
const permendagri20: Regulation = {
  label: "Permendagri Nomor 20 Tahun 2018", url: "https://peraturan.bpk.go.id/Details/139714/permendagri-no-20-tahun-2018",
  note: "Pengelolaan Keuangan Desa; status berlaku pada JDIH BPK.",
};

const modules: Record<string, ModuleSpec> = {
  pelayanan: {
    title: "Standar Pelayanan & SPM", eyebrow: "PERSIAPAN DAN PENGENDALIAN LAYANAN PUBLIK",
    description: "Atur master jenis pelayanan, persyaratan, estimasi, kebutuhan verifikasi, dan komponen SPM. Ini halaman persiapan standar, bukan meja untuk memproses permohonan warga satu per satu.",
    note: "Permendagri 2/2017 mengatur lima lingkup SPM Desa: informasi pelayanan, data kependudukan dan pertanahan, surat keterangan, penyederhanaan pelayanan, serta pengaduan. Kepala Desa menetapkan SPM melalui Keputusan Kepala Desa. Halaman ini memeriksa data yang sudah tersedia; belum menyatakan SPM desa telah ditetapkan atau seluruh komponen telah terpenuhi.",
    sections: [
      { key: "katalog-layanan", title: "Katalog layanan", description: "Jenis layanan, kanal pengajuan, verifikasi wilayah, dan estimasi hari kerja.", table: "jenis_layanan", writeDisabledReason: "Perubahan pelayanan hanya dapat dilakukan melalui Service Management Studio agar pemeriksaan kesiapan publikasi dan otorisasi diterapkan.", select: "id,kode_layanan,nama_layanan,kelompok_layanan,estimasi_hari_kerja,perlu_verifikasi_rt_rw,gunakan_template_surat,templat_surat_id,dapat_diajukan_daring,tampil_di_masyarakat,aktif", orderBy: "urutan", ascending: true, columns: [
        { key: "kode_layanan", label: "Kode" }, { key: "nama_layanan", label: "Nama layanan" }, { key: "kelompok_layanan", label: "Kelompok" }, { key: "estimasi_hari_kerja", label: "Estimasi (hari)" }, { key: "perlu_verifikasi_rt_rw", label: "Verifikasi RT/RW", format: "boolean" }, { key: "dapat_diajukan_daring", label: "Daring", format: "boolean" }, { key: "aktif", label: "Aktif", format: "boolean" },
      ] },
      { key: "kolom-formulir", title: "Field formulir layanan", description: "Field yang tampil pada wizard Portal Pelayanan. Field manual dapat ditambah untuk layanan tanpa template. Field yang berasal dari Master Template tersinkron otomatis dan hanya-baca di sini.", table: "kolom_formulir_layanan", select: "id,jenis_layanan_id,nama_kolom,label_kolom,tipe_input,pilihan,wajib_diisi,sumber_template_surat,template_token,petunjuk,aktif", orderBy: "urutan", columns: [
        { key: "nama_kolom", label: "Token / nama field" }, { key: "label_kolom", label: "Label pada portal" }, { key: "tipe_input", label: "Jenis input", format: "status" }, { key: "wajib_diisi", label: "Wajib", format: "boolean" }, { key: "sumber_template_surat", label: "Sinkron template", format: "boolean" }, { key: "petunjuk", label: "Petunjuk" }, { key: "aktif", label: "Aktif", format: "boolean" },
      ] },
      { key: "persyaratan", title: "Persyaratan layanan", description: "Daftar persyaratan, kewajiban, format dokumen, dan batas ukuran.", table: "persyaratan_layanan", select: "id,nama_persyaratan,uraian,wajib,format_diizinkan,ukuran_maksimum_mb,aktif", orderBy: "urutan", ascending: true, columns: [
        { key: "nama_persyaratan", label: "Persyaratan" }, { key: "uraian", label: "Keterangan" }, { key: "wajib", label: "Wajib", format: "boolean" }, { key: "format_diizinkan", label: "Format file" }, { key: "ukuran_maksimum_mb", label: "Maks. MB" }, { key: "aktif", label: "Aktif", format: "boolean" },
      ] },
      { key: "alur", title: "Master alur persetujuan", description: "Daftar master alur yang ditautkan ke jenis layanan. Ini bukan antrean persetujuan permohonan yang sedang berjalan.", table: "alur_persetujuan", select: "id,nama_alur,uraian,berlaku_mulai,berlaku_sampai,aktif", orderBy: "dibuat_pada", columns: [
        { key: "nama_alur", label: "Nama alur" }, { key: "uraian", label: "Uraian" }, { key: "berlaku_mulai", label: "Berlaku mulai", format: "date" }, { key: "berlaku_sampai", label: "Berlaku sampai", format: "date" }, { key: "aktif", label: "Aktif", format: "boolean" },
      ] },
      { key: "permohonan", title: "Permohonan warga (ringkasan)", description: "Lihat status dan tanggal pengajuan secara ringkas. Untuk memeriksa checklist, mencatat tindakan, dan mengubah tahapan, buka antrean Permohonan & Verifikasi di Pusat Komando.", table: "permohonan_layanan", select: "id,kode_permohonan,status_permohonan,prioritas,tanggal_pengajuan,tanggal_selesai", orderBy: "tanggal_pengajuan", columns: [
        { key: "kode_permohonan", label: "Nomor permohonan" }, { key: "status_permohonan", label: "Status", format: "status" }, { key: "prioritas", label: "Prioritas", format: "status" }, { key: "tanggal_pengajuan", label: "Tanggal masuk", format: "date" }, { key: "tanggal_selesai", label: "Selesai pada", format: "date" },
      ] },
    ],
    regulations: [permendagri2, uu25, pp16],
    checklist: [
      { label: "Dasar hukum layanan", state: "perlu_dilengkapi", note: "Belum ada kolom dasar hukum per jenis layanan yang terverifikasi pada struktur katalog saat ini." },
      { label: "Persyaratan", state: "tersedia", note: "Tersedia pada katalog persyaratan dan dapat dipilah wajib/tidak wajib." },
      { label: "Sistem, mekanisme, dan prosedur", state: "tersedia", note: "Struktur alur persetujuan dan tahapan alur tersedia." },
      { label: "Jangka waktu penyelesaian", state: "tersedia", note: "Katalog menyediakan estimasi hari kerja; perlu ditetapkan per layanan." },
      { label: "Biaya atau tarif", state: "perlu_dilengkapi", note: "Belum ada data tarif/biaya layanan pada struktur yang diperiksa." },
      { label: "Produk pelayanan", state: "tersedia", note: "Keluaran surat dan templat surat tersedia dalam modul persuratan." },
      { label: "Sarana, prasarana, dan fasilitas", state: "perlu_dilengkapi", note: "Belum ada inventaris fasilitas pelayanan pada data layanan." },
      { label: "Kompetensi pelaksana", state: "perlu_dilengkapi", note: "Perlu pemetaan kompetensi petugas terhadap jenis layanan." },
      { label: "Pengawasan internal", state: "perlu_dilengkapi", note: "Perlu penanggung jawab dan mekanisme pengawasan yang ditetapkan." },
      { label: "Pengaduan, saran, dan masukan", state: "modul_terpisah", note: "Penerimaan dan tindak lanjut tersedia pada modul Pengaduan & Aspirasi." },
      { label: "Jumlah pelaksana", state: "perlu_dilengkapi", note: "Perlu penetapan jumlah petugas untuk setiap jenis pelayanan." },
      { label: "Jaminan pelayanan", state: "perlu_dilengkapi", note: "Perlu rumusan komitmen kepastian layanan dan maklumat pelayanan." },
      { label: "Jaminan keamanan dan keselamatan", state: "perlu_dilengkapi", note: "Perlu rumusan pengamanan proses dan dokumen pelayanan." },
      { label: "Evaluasi kinerja pelaksana", state: "perlu_dilengkapi", note: "Perlu indikator dan evaluasi berkala atas mutu pelayanan." },
    ],
  },
  kependudukan: {
    title: "Data Kependudukan", eyebrow: "DATA DASAR DESA",
    description: "Kelola gambaran penduduk, keluarga, wilayah administratif, serta peristiwa kependudukan untuk mendukung layanan dan perencanaan desa.",
    note: "NIK dan nomor KK ditampilkan untuk kebutuhan administrasi internal petugas yang berwenang pada Dashboard Perangkat Desa. Data ini tidak ditampilkan pada Portal Pelayanan publik. Jangan menyalin, mengunduh, atau membagikan data pribadi di luar keperluan kedinasan.",
    sections: [
      { key: "penduduk", title: "Penduduk", description: "Cari dan kelola data penduduk berdasarkan nama, NIK, nomor KK, umur, jenis kelamin, status, dan wilayah.", table: "penduduk", select: "id,nama_lengkap,nik,nomor_kartu_keluarga,tanggal_lahir,jenis_kelamin,alamat_wilayah,rt,rw,dusun,status_penduduk,dibuat_pada,diperbarui_pada", orderBy: "nama_lengkap", ascending: true, columns: [
        { key: "nama_lengkap", label: "Nama penduduk" }, { key: "nik", label: "NIK" }, { key: "nomor_kartu_keluarga", label: "Nomor KK" }, { key: "tanggal_lahir", label: "Umur", format: "age" }, { key: "jenis_kelamin", label: "Jenis kelamin" }, { key: "dusun", label: "Dusun" }, { key: "rw", label: "RW" }, { key: "rt", label: "RT" }, { key: "status_penduduk", label: "Status", format: "status" },
      ] },
      { key: "keluarga", title: "Kartu Keluarga", description: "Kelola nomor KK, kepala keluarga, alamat lengkap, penanda perlu verifikasi, dan status tautan ke polygon rumah pada Peta Kependudukan.", table: "kartu_keluarga", select: "id,nomor_kk,kepala_keluarga_id,kepala_keluarga:penduduk!kartu_keluarga_kepala_keluarga_id_fkey(nama_lengkap),alamat_wilayah,alamat,rt,rw,dusun,tanggal_terbit,status_kk,perlu_verifikasi,catatan_verifikasi,diperbarui_pada", orderBy: "nomor_kk", ascending: true, columns: [
        { key: "nomor_kk", label: "Nomor KK" }, { key: "kepala_keluarga", label: "Kepala keluarga", format: "relation_name" }, { key: "alamat_wilayah", label: "Alamat lengkap" }, { key: "perlu_verifikasi", label: "Perlu verifikasi", format: "boolean" }, { key: "catatan_verifikasi", label: "Catatan verifikasi" }, { key: "status_kk", label: "Status KK", format: "status" },
      ] },
      { key: "anggota-keluarga", title: "Anggota Keluarga", description: "Periksa hubungan setiap penduduk terhadap satu Kartu Keluarga, nomor urut, masa berlaku, dan status keanggotaannya.", table: "anggota_keluarga", select: "id,kartu_keluarga:kartu_keluarga!anggota_keluarga_kartu_keluarga_id_fkey(nomor_kk),penduduk:penduduk!anggota_keluarga_penduduk_id_fkey(nama_lengkap,nik),hubungan_keluarga,nomor_urut,tanggal_mulai,tanggal_akhir,status_anggota,dibuat_pada", orderBy: "nomor_urut", ascending: true, columns: [
        { key: "penduduk", label: "Nama penduduk", format: "relation_name" }, { key: "kartu_keluarga", label: "Nomor KK", format: "relation_number" }, { key: "hubungan_keluarga", label: "Hubungan", format: "status" }, { key: "nomor_urut", label: "No. urut" }, { key: "tanggal_mulai", label: "Mulai", format: "date" }, { key: "tanggal_akhir", label: "Akhir", format: "date" }, { key: "status_anggota", label: "Status anggota", format: "status" },
      ] },
      { key: "peristiwa", title: "Peristiwa kependudukan", description: "Pencatatan dan verifikasi peristiwa yang memengaruhi data penduduk.", table: "peristiwa_kependudukan", select: "id,jenis_peristiwa,tanggal_peristiwa,status_verifikasi,keterangan,dibuat_pada", orderBy: "tanggal_peristiwa", columns: [
        { key: "jenis_peristiwa", label: "Jenis peristiwa" }, { key: "tanggal_peristiwa", label: "Tanggal", format: "date" }, { key: "status_verifikasi", label: "Verifikasi", format: "status" }, { key: "keterangan", label: "Keterangan" },
      ] },
      { key: "wilayah", title: "Wilayah administratif", description: "Struktur dusun, RW, dan RT beserta status keaktifannya.", table: "wilayah_administratif", select: "id,jenis_wilayah,kode_wilayah,nama_wilayah,ketua_nama,aktif", orderBy: "nama_wilayah", ascending: true, columns: [
        { key: "jenis_wilayah", label: "Jenis wilayah", format: "status" }, { key: "kode_wilayah", label: "Kode" }, { key: "nama_wilayah", label: "Nama wilayah" }, { key: "ketua_nama", label: "Ketua wilayah" }, { key: "aktif", label: "Aktif", format: "boolean" },
      ] },
    ],
    regulations: [pp16],
  },
  "surat-arsip": {
    title: "Surat & Arsip", eyebrow: "TATA NASKAH DINAS",
    description: "Pantau surat masuk, surat keluar, surat keterangan yang diterbitkan, dan status pengarsipannya.",
    note: "Pisahkan surat biasa, penting, segera, dan rahasia. Informasi yang dikecualikan tidak boleh dipublikasikan hanya karena dokumennya sudah tersimpan secara digital.",
    sections: [
      { key: "surat-masuk", title: "Surat masuk", description: "Agenda, asal, perihal, sifat, dan status surat masuk; surat bersifat rahasia tidak ditampilkan di daftar umum.", table: "surat_masuk", select: "id,nomor_agenda,nomor_surat,tanggal_surat,tanggal_diterima,pengirim,perihal,sifat_surat,status", orderBy: "tanggal_diterima", exclude: { column: "sifat_surat", value: "rahasia" }, columns: [
        { key: "nomor_agenda", label: "Agenda" }, { key: "nomor_surat", label: "Nomor surat" }, { key: "tanggal_diterima", label: "Diterima", format: "date" }, { key: "pengirim", label: "Pengirim" }, { key: "perihal", label: "Perihal" }, { key: "sifat_surat", label: "Sifat", format: "status" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "draft-surat", title: "Draft surat", description: "Draft yang dibuat otomatis dari permohonan warga atau melalui PDF Generator. Buka untuk memeriksa naskah, merevisi bila perlu, lalu teruskan ke pemeriksaan.", table: "surat_keluar", select: "id,surat_terbit_id,nomor_surat,tanggal_surat,tujuan,perihal,status,dibuat_pada", orderBy: "dibuat_pada", filter: { column: "status", value: "konsep" }, detailHref: "/perangkat/surat-arsip/draft/:id", detailKey: "surat_terbit_id", writeDisabledReason: "Draft dibuat dari permohonan warga atau melalui PDF Generator, bukan ditambahkan manual di register.", columns: [
        { key: "nomor_surat", label: "Nomor draft" }, { key: "tanggal_surat", label: "Tanggal", format: "date" }, { key: "tujuan", label: "Tujuan" }, { key: "perihal", label: "Perihal" }, { key: "dibuat_pada", label: "Dibuat", format: "datetime" },
      ] },
      { key: "surat-keluar", title: "Surat keluar", description: "Agenda surat yang sudah diteruskan ke proses pemeriksaan, penandatanganan, pengiriman, atau arsip.", table: "surat_keluar", select: "id,nomor_agenda,nomor_surat,tanggal_surat,tujuan,perihal,status", orderBy: "dibuat_pada", exclude: { column: "status", value: "konsep" }, columns: [
        { key: "nomor_agenda", label: "Agenda" }, { key: "nomor_surat", label: "Nomor surat" }, { key: "tanggal_surat", label: "Tanggal", format: "date" }, { key: "tujuan", label: "Tujuan" }, { key: "perihal", label: "Perihal" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "surat-terbit", title: "Surat diterbitkan", description: "Surat yang telah ditandatangani. Draft dan surat yang menunggu tanda tangan tetap berada pada kelompok Draft Surat atau Pusat Persetujuan.", table: "surat_terbit", select: "id,nomor_surat,tanggal_surat,perihal,nama_penerima,status_tanda_tangan", orderBy: "tanggal_surat", filter: { column: "status_tanda_tangan", value: "ditandatangani" }, columns: [
        { key: "nomor_surat", label: "Nomor surat" }, { key: "tanggal_surat", label: "Tanggal", format: "date" }, { key: "perihal", label: "Perihal" }, { key: "nama_penerima", label: "Penerima" }, { key: "status_tanda_tangan", label: "Tanda tangan", format: "status" },
      ] },
    ],
    regulations: [pp16],
  },
  administrasi: {
    title: "Administrasi Umum Desa", eyebrow: "ADMINISTRASI PEMERINTAHAN",
    description: "Tempat kerja untuk register administrasi, produk hukum desa, dan keputusan Kepala Desa.",
    note: "Dokumen hukum perlu mempunyai nomor, tahun, tanggal penetapan/pengundangan, status, dan berkas final yang dapat ditelusuri. Status dokumen di aplikasi tidak menggantikan prosedur pembentukan dan pengundangan produk hukum desa.",
    sections: [
      { key: "register", title: "Register administrasi", description: "Pencatatan agenda administrasi desa berdasarkan jenis register.", table: "register_administrasi", select: "id,jenis_register,nomor_register,tanggal_pencatatan,uraian", orderBy: "tanggal_pencatatan", columns: [
        { key: "jenis_register", label: "Jenis register" }, { key: "nomor_register", label: "Nomor" }, { key: "tanggal_pencatatan", label: "Tanggal catat", format: "date" }, { key: "uraian", label: "Uraian" },
      ] },
      { key: "peraturan", title: "Peraturan Desa", description: "Daftar Perdes dan status penetapannya/pengundangannya.", table: "peraturan_desa", select: "id,jenis_peraturan,nomor_peraturan,tahun,judul,tanggal_penetapan,tanggal_pengundangan,status", orderBy: "tanggal_penetapan", columns: [
        { key: "jenis_peraturan", label: "Jenis" }, { key: "nomor_peraturan", label: "Nomor" }, { key: "tahun", label: "Tahun" }, { key: "judul", label: "Judul" }, { key: "tanggal_penetapan", label: "Ditetapkan", format: "date" }, { key: "tanggal_pengundangan", label: "Diundangkan", format: "date" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "keputusan", title: "Keputusan Kepala Desa", description: "Register keputusan Kepala Desa beserta nomor dan tanggal penetapan.", table: "keputusan_kepala_desa", select: "id,nomor_keputusan,tahun,judul,tanggal_penetapan,status", orderBy: "tanggal_penetapan", columns: [
        { key: "nomor_keputusan", label: "Nomor keputusan" }, { key: "tahun", label: "Tahun" }, { key: "judul", label: "Judul" }, { key: "tanggal_penetapan", label: "Tanggal penetapan", format: "date" }, { key: "status", label: "Status", format: "status" },
      ] },
    ],
    regulations: [pp16],
  },
  pemerintahan: {
    title: "Pemerintahan & Perangkat Desa", eyebrow: "TATA KELOLA PEMERINTAHAN",
    description: "Pantau struktur organisasi, jabatan, perangkat, musyawarah desa, kehadiran, dan penugasan.",
    note: "Pengangkatan, pemberhentian, penugasan, dan pembagian kewenangan harus mengikuti ketentuan peraturan dan keputusan pejabat berwenang. Dashboard berfungsi sebagai catatan administrasi dan pemantauan, bukan penetapan jabatan.",
    sections: [
      { key: "unit-kerja", title: "Unit kerja", description: "Bagian/unit kerja yang membentuk struktur pelaksanaan urusan desa.", table: "unit_kerja", select: "id,kode_unit,nama_unit,uraian,aktif", orderBy: "nama_unit", ascending: true, columns: [
        { key: "kode_unit", label: "Kode unit" }, { key: "nama_unit", label: "Nama unit" }, { key: "uraian", label: "Uraian" }, { key: "aktif", label: "Aktif", format: "boolean" },
      ] },
      { key: "jabatan", title: "Jabatan", description: "Daftar jabatan, tingkat jabatan, dan uraian tugas.", table: "jabatan", select: "id,kode_jabatan,nama_jabatan,tingkat_jabatan,uraian_tugas,aktif", orderBy: "tingkat_jabatan", ascending: true, columns: [
        { key: "kode_jabatan", label: "Kode" }, { key: "nama_jabatan", label: "Nama jabatan" }, { key: "tingkat_jabatan", label: "Tingkat" }, { key: "uraian_tugas", label: "Uraian tugas" }, { key: "aktif", label: "Aktif", format: "boolean" },
      ] },
      { key: "perangkat", title: "Perangkat desa", description: "Status kepegawaian dan catatan pengangkatan perangkat.", table: "perangkat_desa", select: "id,nomor_sk_pengangkatan,tanggal_pengangkatan,tanggal_berakhir,status_kepegawaian,catatan", orderBy: "dibuat_pada", columns: [
        { key: "nomor_sk_pengangkatan", label: "Nomor SK" }, { key: "tanggal_pengangkatan", label: "Tanggal diangkat", format: "date" }, { key: "tanggal_berakhir", label: "Akhir masa tugas", format: "date" }, { key: "status_kepegawaian", label: "Status", format: "status" }, { key: "catatan", label: "Catatan" },
      ] },
      { key: "akun", title: "Akun pengguna", description: "Akun internal yang terdaftar untuk mendukung layanan dan administrasi desa.", table: "pengguna", select: "id,nama_lengkap,email_resmi,status_akun", orderBy: "nama_lengkap", ascending: true, columns: [
        { key: "nama_lengkap", label: "Nama pengguna" }, { key: "email_resmi", label: "Email resmi" }, { key: "status_akun", label: "Status akun", format: "status" },
      ] },
      { key: "penugasan", title: "Penugasan perangkat", description: "Tugas, tenggat, prioritas, dan hasil pelaksanaan tugas perangkat desa.", table: "penugasan_perangkat_desa", select: "id,nama_penugasan,uraian_tugas,tanggal_mulai,tenggat_waktu,status_penugasan,prioritas,hasil_penugasan", orderBy: "dibuat_pada", columns: [
        { key: "nama_penugasan", label: "Nama penugasan" }, { key: "tanggal_mulai", label: "Mulai", format: "date" }, { key: "tenggat_waktu", label: "Tenggat", format: "date" }, { key: "status_penugasan", label: "Status", format: "status" }, { key: "prioritas", label: "Prioritas", format: "status" }, { key: "hasil_penugasan", label: "Hasil" },
      ] },
      { key: "musyawarah", title: "Musyawarah desa", description: "Agenda, tema, waktu, tempat, dan status pelaksanaan musyawarah.", table: "musyawarah_desa", select: "id,nomor_kegiatan,jenis_musyawarah,tema,tanggal_mulai,tanggal_selesai,lokasi,lokasi_wilayah,pimpinan,status", orderBy: "tanggal_mulai", columns: [
        { key: "nomor_kegiatan", label: "Nomor kegiatan" }, { key: "jenis_musyawarah", label: "Jenis" }, { key: "tema", label: "Tema" }, { key: "tanggal_mulai", label: "Tanggal", format: "datetime" }, { key: "lokasi_wilayah", label: "Wilayah nasional" }, { key: "lokasi", label: "Nama tempat / patokan" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "absensi", title: "Absensi perangkat", description: "Rekap status kehadiran perangkat desa per tanggal.", table: "absensi_perangkat_desa", select: "id,tanggal_absensi,status_kehadiran,waktu_masuk,waktu_pulang,keterangan", orderBy: "tanggal_absensi", columns: [
        { key: "tanggal_absensi", label: "Tanggal", format: "date" }, { key: "status_kehadiran", label: "Kehadiran", format: "status" }, { key: "waktu_masuk", label: "Waktu masuk", format: "time" }, { key: "waktu_pulang", label: "Waktu pulang", format: "time" }, { key: "keterangan", label: "Keterangan" },
      ] },
    ],
    regulations: [pp16],
  },
  pembangunan: {
    title: "Pembangunan Desa", eyebrow: "PERENCANAAN DAN PELAKSANAAN",
    description: "Pantau rencana pembangunan, program, kegiatan, lokasi, tahapan, dokumentasi, dan perkembangan fisik/keuangan.",
    note: "Perencanaan dan pelaksanaan pembangunan perlu terhubung dengan dokumen perencanaan desa, musyawarah, tahun anggaran, sumber dana, target, serta hasil yang dapat dipertanggungjawabkan.",
    sections: [
      { key: "rencana", title: "Rencana pembangunan", description: "Periode dan dokumen rencana pembangunan desa.", table: "rencana_pembangunan", select: "id,kode_rencana,nama_rencana,periode_mulai,periode_selesai,status,ditetapkan_pada", orderBy: "dibuat_pada", columns: [
        { key: "kode_rencana", label: "Kode" }, { key: "nama_rencana", label: "Nama rencana" }, { key: "periode_mulai", label: "Mulai" }, { key: "periode_selesai", label: "Selesai" }, { key: "ditetapkan_pada", label: "Ditetapkan", format: "date" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "program", title: "Program pembangunan", description: "Bidang, tahun anggaran, pagu indikatif, dan sumber dana program.", table: "program_pembangunan", select: "id,kode_program,nama_program,bidang,tahun_anggaran,pagu_indikatif,sumber_dana,status", orderBy: "tahun_anggaran", columns: [
        { key: "kode_program", label: "Kode" }, { key: "nama_program", label: "Nama program" }, { key: "bidang", label: "Bidang" }, { key: "tahun_anggaran", label: "Tahun" }, { key: "pagu_indikatif", label: "Pagu indikatif", format: "money" }, { key: "sumber_dana", label: "Sumber dana" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "kegiatan", title: "Kegiatan pembangunan", description: "Nilai kegiatan, penanggung jawab, jadwal, dan status pelaksanaan.", table: "kegiatan_pembangunan", select: "id,kode_kegiatan,nama_kegiatan,volume,satuan,anggaran,sumber_dana,tanggal_mulai,tanggal_target_selesai,penanggung_jawab,status", orderBy: "dibuat_pada", columns: [
        { key: "kode_kegiatan", label: "Kode" }, { key: "nama_kegiatan", label: "Nama kegiatan" }, { key: "anggaran", label: "Anggaran", format: "money" }, { key: "tanggal_mulai", label: "Mulai", format: "date" }, { key: "tanggal_target_selesai", label: "Target selesai", format: "date" }, { key: "penanggung_jawab", label: "Penanggung jawab" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "lokasi", title: "Lokasi pembangunan", description: "Lokasi pelaksanaan pembangunan dengan referensi wilayah nasional.", table: "lokasi_pembangunan", select: "id,nama_lokasi,alamat_wilayah,alamat_lokasi,latitude,longitude,keterangan", orderBy: "nama_lokasi", ascending: true, columns: [
        { key: "nama_lokasi", label: "Nama lokasi" }, { key: "alamat_wilayah", label: "Provinsi / kabupaten / desa" }, { key: "alamat_lokasi", label: "Alamat / patokan" }, { key: "latitude", label: "Latitude" }, { key: "longitude", label: "Longitude" }, { key: "keterangan", label: "Keterangan" },
      ] },
      { key: "progres", title: "Progres kegiatan", description: "Laporan perkembangan fisik dan keuangan yang memerlukan verifikasi.", table: "progres_pembangunan", select: "id,tanggal_laporan,progres_fisik_persen,progres_keuangan_persen,realisasi_biaya,uraian_pekerjaan,kendala,status_verifikasi", orderBy: "tanggal_laporan", columns: [
        { key: "tanggal_laporan", label: "Tanggal laporan", format: "date" }, { key: "progres_fisik_persen", label: "Fisik", format: "percent" }, { key: "progres_keuangan_persen", label: "Keuangan", format: "percent" }, { key: "realisasi_biaya", label: "Realisasi biaya", format: "money" }, { key: "uraian_pekerjaan", label: "Uraian pekerjaan" }, { key: "kendala", label: "Kendala" }, { key: "status_verifikasi", label: "Verifikasi", format: "status" },
      ] },
    ],
    regulations: [pp16],
  },
  "keuangan-aset": {
    title: "Keuangan & Aset Desa", eyebrow: "PENGELOLAAN SUMBER DAYA DESA",
    description: "Pantau ringkasan anggaran, alokasi program, realisasi transaksi, inventaris, mutasi, dan pemeliharaan aset.",
    note: "PP 16/2026 Pasal 112 membagi pengelolaan keuangan desa menjadi perencanaan, pelaksanaan, penatausahaan, pelaporan, dan pertanggungjawaban; tahun anggaran berlangsung 1 Januari–31 Desember. Dashboard ini adalah alat pantau dan tidak menggantikan aplikasi/sistem resmi atau bukti transaksi yang diwajibkan.",
    sections: [
      { key: "anggaran", title: "Ringkasan anggaran", description: "Anggaran dan realisasi pendapatan, belanja, serta pembiayaan per tahun.", table: "ringkasan_anggaran", select: "id,tahun_anggaran,jenis_anggaran,pendapatan_anggaran,belanja_anggaran,pembiayaan_anggaran,pendapatan_realisasi,belanja_realisasi,pembiayaan_realisasi,status", orderBy: "tahun_anggaran", columns: [
        { key: "tahun_anggaran", label: "Tahun" }, { key: "jenis_anggaran", label: "Jenis anggaran" }, { key: "pendapatan_anggaran", label: "Pendapatan", format: "money" }, { key: "belanja_anggaran", label: "Belanja", format: "money" }, { key: "pembiayaan_anggaran", label: "Pembiayaan", format: "money" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "program-anggaran", title: "Program anggaran", description: "Pagu menurut kode rekening, program, bidang, dan sumber dana.", table: "program_anggaran", select: "id,kode_rekening,nama_program,bidang,sumber_dana,pagu_anggaran,status", orderBy: "dibuat_pada", columns: [
        { key: "kode_rekening", label: "Kode rekening" }, { key: "nama_program", label: "Program" }, { key: "bidang", label: "Bidang" }, { key: "sumber_dana", label: "Sumber dana" }, { key: "pagu_anggaran", label: "Pagu", format: "money" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "realisasi", title: "Realisasi anggaran", description: "Tanggal transaksi, jenis realisasi, nominal, dan status verifikasi.", table: "realisasi_anggaran", select: "id,tanggal_transaksi,nomor_bukti,uraian_transaksi,jenis_realisasi,nilai_realisasi,penerima_penyetor,status_verifikasi", orderBy: "tanggal_transaksi", columns: [
        { key: "tanggal_transaksi", label: "Tanggal", format: "date" }, { key: "nomor_bukti", label: "Nomor bukti" }, { key: "uraian_transaksi", label: "Uraian" }, { key: "jenis_realisasi", label: "Jenis", format: "status" }, { key: "nilai_realisasi", label: "Nilai", format: "money" }, { key: "status_verifikasi", label: "Verifikasi", format: "status" },
      ] },
      { key: "mutasi", title: "Mutasi aset", description: "Riwayat perpindahan atau perubahan aset desa dan dokumen pendukungnya.", table: "mutasi_aset", select: "id,jenis_mutasi,tanggal_mutasi,lokasi_asal,lokasi_asal_wilayah,lokasi_tujuan,lokasi_tujuan_wilayah,jumlah_mutasi,nilai_mutasi,alasan", orderBy: "tanggal_mutasi", columns: [
        { key: "jenis_mutasi", label: "Jenis mutasi" }, { key: "tanggal_mutasi", label: "Tanggal", format: "date" }, { key: "lokasi_asal_wilayah", label: "Wilayah asal" }, { key: "lokasi_asal", label: "Patokan asal" }, { key: "lokasi_tujuan_wilayah", label: "Wilayah tujuan" }, { key: "lokasi_tujuan", label: "Patokan tujuan" }, { key: "jumlah_mutasi", label: "Jumlah" }, { key: "nilai_mutasi", label: "Nilai", format: "money" }, { key: "alasan", label: "Alasan" },
      ] },
      { key: "pemeliharaan", title: "Pemeliharaan aset", description: "Jadwal pemeliharaan, biaya, penyedia, dan status pekerjaan.", table: "pemeliharaan_aset", select: "id,tanggal_pemeliharaan,jenis_pemeliharaan,uraian,biaya,penyedia,status", orderBy: "tanggal_pemeliharaan", columns: [
        { key: "tanggal_pemeliharaan", label: "Tanggal", format: "date" }, { key: "jenis_pemeliharaan", label: "Jenis" }, { key: "uraian", label: "Uraian" }, { key: "biaya", label: "Biaya", format: "money" }, { key: "penyedia", label: "Penyedia" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "aset", title: "Inventaris aset", description: "Kode inventaris, nilai, jumlah, lokasi, dan kondisi aset desa.", table: "aset_desa", select: "id,kode_inventaris,nama_aset,jenis_aset,lokasi_wilayah,lokasi_aset,tanggal_perolehan,nilai_perolehan,jumlah,satuan,kondisi,status_kepemilikan", orderBy: "dibuat_pada", columns: [
        { key: "kode_inventaris", label: "Kode inventaris" }, { key: "nama_aset", label: "Nama aset" }, { key: "jenis_aset", label: "Jenis" }, { key: "lokasi_wilayah", label: "Wilayah" }, { key: "lokasi_aset", label: "Patokan lokasi" }, { key: "tanggal_perolehan", label: "Perolehan", format: "date" }, { key: "nilai_perolehan", label: "Nilai", format: "money" }, { key: "kondisi", label: "Kondisi", format: "status" },
      ] },
    ],
    regulations: [pp16, permendagri20],
  },
  sosial: {
    title: "Sosial & Kemasyarakatan", eyebrow: "PEMBERDAYAAN MASYARAKAT",
    description: "Pantau lembaga kemasyarakatan, program sosial, posyandu, dan kegiatan warga di wilayah desa.",
    note: "Data calon/penerima manfaat sosial dapat memuat informasi pribadi dan kondisi rentan. Daftar pada halaman ini tidak menampilkan identitas penerima; pemrosesan rinci harus dibatasi pada petugas yang berwenang dan tujuan yang sah.",
    sections: [
      { key: "lembaga", title: "Lembaga kemasyarakatan", description: "Jenis lembaga, legalitas, ketua, dan status kelembagaan.", table: "lembaga_kemasyarakatan", select: "id,jenis_lembaga,nama_lembaga,nomor_sk,tanggal_sk,alamat_wilayah,alamat,ketua_nama,status", orderBy: "nama_lembaga", ascending: true, columns: [
        { key: "jenis_lembaga", label: "Jenis lembaga" }, { key: "nama_lembaga", label: "Nama lembaga" }, { key: "alamat_wilayah", label: "Wilayah nasional" }, { key: "nomor_sk", label: "Nomor SK" }, { key: "tanggal_sk", label: "Tanggal SK", format: "date" }, { key: "ketua_nama", label: "Ketua" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "program", title: "Program sosial", description: "Program, penyelenggara, sumber dana, jadwal, kuota, dan status.", table: "program_sosial", select: "id,kode_program,nama_program,jenis_program,penyelenggara,sumber_dana,tanggal_mulai,tanggal_selesai,kuota_penerima,status", orderBy: "dibuat_pada", columns: [
        { key: "kode_program", label: "Kode" }, { key: "nama_program", label: "Nama program" }, { key: "jenis_program", label: "Jenis" }, { key: "penyelenggara", label: "Penyelenggara" }, { key: "sumber_dana", label: "Sumber dana" }, { key: "kuota_penerima", label: "Kuota" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "posyandu", title: "Data posyandu", description: "Lokasi layanan kesehatan berbasis masyarakat dan kesiapan kader.", table: "data_posyandu", select: "id,nama_posyandu,alamat_wilayah,alamat,nama_ketua,jadwal_kegiatan,jumlah_kader,status", orderBy: "nama_posyandu", ascending: true, columns: [
        { key: "nama_posyandu", label: "Nama posyandu" }, { key: "alamat_wilayah", label: "Wilayah nasional" }, { key: "alamat", label: "Alamat jalan" }, { key: "nama_ketua", label: "Ketua" }, { key: "jadwal_kegiatan", label: "Jadwal" }, { key: "jumlah_kader", label: "Kader" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "kegiatan", title: "Kegiatan masyarakat", description: "Kegiatan lembaga dan warga berikut jadwal, lokasi, anggaran, dan peserta.", table: "kegiatan_masyarakat", select: "id,nama_kegiatan,jenis_kegiatan,tanggal_mulai,tanggal_selesai,lokasi,lokasi_wilayah,anggaran,jumlah_peserta,status", orderBy: "tanggal_mulai", columns: [
        { key: "nama_kegiatan", label: "Nama kegiatan" }, { key: "jenis_kegiatan", label: "Jenis" }, { key: "tanggal_mulai", label: "Mulai", format: "date" }, { key: "lokasi_wilayah", label: "Wilayah nasional" }, { key: "lokasi", label: "Nama lokasi / patokan" }, { key: "anggaran", label: "Anggaran", format: "money" }, { key: "jumlah_peserta", label: "Peserta" }, { key: "status", label: "Status", format: "status" },
      ] },
    ],
    regulations: [pp16],
  },
  pengaduan: {
    title: "Pengaduan & Aspirasi", eyebrow: "RESPONS DAN PENGAWASAN WARGA",
    description: "Pantau penerimaan pengaduan, tingkat kerahasiaan, penanggung jawab, dan tindak lanjutnya.",
    note: "Daftar ini sengaja tidak menampilkan nama pelapor, judul, isi pengaduan, lokasi kejadian, atau lampiran. Data pengaduan berstatus rahasia/terbatas hanya boleh dibuka melalui proses akses petugas berwenang.",
    sections: [
      { key: "pengaduan", title: "Daftar pengaduan", description: "Nomor, kategori, kerahasiaan, dan status tanpa isi aduan/pelapor.", table: "pengaduan_masyarakat", select: "id,kode_pengaduan,kategori_pengaduan,tingkat_kerahasiaan,status_pengaduan,tanggal_selesai,dibuat_pada", orderBy: "dibuat_pada", columns: [
        { key: "kode_pengaduan", label: "Kode pengaduan" }, { key: "kategori_pengaduan", label: "Kategori" }, { key: "tingkat_kerahasiaan", label: "Kerahasiaan", format: "status" }, { key: "status_pengaduan", label: "Status", format: "status" }, { key: "dibuat_pada", label: "Tanggal masuk", format: "date" }, { key: "tanggal_selesai", label: "Tanggal selesai", format: "date" },
      ] },
      { key: "tindak-lanjut", title: "Tindak lanjut", description: "Riwayat langkah penyelesaian, hasil, dan visibilitas kepada pelapor.", table: "tindak_lanjut_pengaduan", select: "id,jenis_tindak_lanjut,status_hasil,dapat_dilihat_pelapor,dibuat_pada", orderBy: "dibuat_pada", columns: [
        { key: "jenis_tindak_lanjut", label: "Jenis tindak lanjut" }, { key: "status_hasil", label: "Hasil" }, { key: "dapat_dilihat_pelapor", label: "Dapat dilihat pelapor", format: "boolean" }, { key: "dibuat_pada", label: "Tanggal", format: "date" },
      ] },
      { key: "usulan", title: "Usulan masyarakat", description: "Usulan pembangunan dan aspirasi warga beserta wilayah lokasi dan status tindak lanjut.", table: "usulan_masyarakat", select: "id,kode_usulan,judul_usulan,kategori_usulan,lokasi_wilayah,lokasi_usulan,status_usulan,dibuat_pada", orderBy: "dibuat_pada", columns: [
        { key: "kode_usulan", label: "Kode usulan" }, { key: "judul_usulan", label: "Judul" }, { key: "kategori_usulan", label: "Kategori" }, { key: "lokasi_wilayah", label: "Wilayah nasional" }, { key: "lokasi_usulan", label: "Lokasi / patokan" }, { key: "status_usulan", label: "Status", format: "status" }, { key: "dibuat_pada", label: "Tanggal", format: "date" },
      ] },
    ],
    regulations: [uu25, pp16],
  },
  "informasi-publik": {
    title: "Informasi Publik", eyebrow: "TRANSPARANSI DESA",
    description: "Kelola daftar dokumen publik dan pantau permohonan informasi dari masyarakat.",
    note: "Klasifikasi publik/terbatas dan keputusan pengecualian wajib diperiksa sebelum dokumen dipublikasikan. Hindari mengunggah data pribadi atau informasi yang dikecualikan ke daftar publik tanpa dasar yang sah.",
    sections: [
      { key: "dokumen", title: "Dokumen publik", description: "Daftar dokumen berklasifikasi publik; dokumen terbatas/rahasia tidak ditampilkan pada daftar ini.", table: "dokumen_publik", select: "id,judul_dokumen,kategori_dokumen,nomor_dokumen,tanggal_dokumen,tingkat_akses,status_publikasi", orderBy: "tanggal_dokumen", filter: { column: "tingkat_akses", value: "publik" }, columns: [
        { key: "judul_dokumen", label: "Judul dokumen" }, { key: "kategori_dokumen", label: "Kategori" }, { key: "nomor_dokumen", label: "Nomor" }, { key: "tanggal_dokumen", label: "Tanggal", format: "date" }, { key: "tingkat_akses", label: "Tingkat akses", format: "status" }, { key: "status_publikasi", label: "Publikasi", format: "status" },
      ] },
      { key: "permohonan", title: "Permohonan informasi", description: "Nomor registrasi, tanggal masuk, batas jawaban, dan status. Identitas pemohon tidak ditampilkan.", table: "permohonan_informasi_publik", select: "id,kode_permohonan,tanggal_permohonan,batas_jawaban,status_permohonan,alasan_penolakan", orderBy: "tanggal_permohonan", columns: [
        { key: "kode_permohonan", label: "Nomor permohonan" }, { key: "tanggal_permohonan", label: "Tanggal masuk", format: "date" }, { key: "batas_jawaban", label: "Batas jawaban", format: "date" }, { key: "status_permohonan", label: "Status", format: "status" }, { key: "alasan_penolakan", label: "Alasan penolakan" },
      ] },
    ],
    regulations: [uu14, uu25, pp16],
  },
  laporan: {
    title: "Laporan & Akuntabilitas", eyebrow: "MONITORING KINERJA DESA",
    description: "Konsolidasikan indikator layanan, pemerintahan, pembangunan, keuangan, pengaduan, dan administrasi sebagai bahan laporan resmi.",
    note: "Halaman ini merupakan ringkasan pemantauan dari data aplikasi, bukan laporan formal. PP 16/2026 Pasal 52 mewajibkan informasi penyelenggaraan Pemerintahan Desa disebarkan melalui media yang mudah diakses masyarakat setiap akhir tahun anggaran. Pasal 54 mengatur laporan kepada BPD paling lambat 3 bulan setelah akhir tahun anggaran, sedangkan Pasal 55 mengatur laporan kepada Bupati/Wali Kota melalui camat dengan tenggat yang sama. Laporan formal tetap perlu disusun, diverifikasi, ditandatangani, dan disampaikan melalui prosedur serta format pemerintah.",
    sections: [
      { key: "layanan", title: "Kinerja pelayanan", description: "Volume permohonan dan status proses pelayanan warga.", table: "permohonan_layanan", select: "id,kode_permohonan,status_permohonan,prioritas,tanggal_pengajuan,tanggal_selesai", orderBy: "tanggal_pengajuan", columns: [
        { key: "kode_permohonan", label: "Nomor permohonan" }, { key: "status_permohonan", label: "Status", format: "status" }, { key: "prioritas", label: "Prioritas", format: "status" }, { key: "tanggal_pengajuan", label: "Masuk", format: "date" }, { key: "tanggal_selesai", label: "Selesai", format: "date" },
      ] },
      { key: "keuangan", title: "Kinerja keuangan", description: "Ringkasan anggaran desa per tahun dan status penetapannya.", table: "ringkasan_anggaran", select: "id,tahun_anggaran,jenis_anggaran,pendapatan_anggaran,belanja_anggaran,pendapatan_realisasi,belanja_realisasi,status", orderBy: "tahun_anggaran", columns: [
        { key: "tahun_anggaran", label: "Tahun" }, { key: "jenis_anggaran", label: "Jenis" }, { key: "pendapatan_anggaran", label: "Pendapatan anggaran", format: "money" }, { key: "pendapatan_realisasi", label: "Pendapatan realisasi", format: "money" }, { key: "belanja_anggaran", label: "Belanja anggaran", format: "money" }, { key: "belanja_realisasi", label: "Belanja realisasi", format: "money" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "pembangunan", title: "Kinerja pembangunan", description: "Kegiatan desa dan indikator progres fisik/keuangan.", table: "kegiatan_pembangunan", select: "id,kode_kegiatan,nama_kegiatan,anggaran,tanggal_mulai,tanggal_target_selesai,status", orderBy: "dibuat_pada", columns: [
        { key: "kode_kegiatan", label: "Kode" }, { key: "nama_kegiatan", label: "Kegiatan" }, { key: "anggaran", label: "Anggaran", format: "money" }, { key: "tanggal_mulai", label: "Mulai", format: "date" }, { key: "tanggal_target_selesai", label: "Target", format: "date" }, { key: "status", label: "Status", format: "status" },
      ] },
      { key: "pengaduan", title: "Respons pengaduan", description: "Pantau volume pengaduan menurut status tanpa membuka identitas atau isi aduan.", table: "pengaduan_masyarakat", select: "id,kode_pengaduan,kategori_pengaduan,tingkat_kerahasiaan,status_pengaduan,dibuat_pada", orderBy: "dibuat_pada", columns: [
        { key: "kode_pengaduan", label: "Kode" }, { key: "kategori_pengaduan", label: "Kategori" }, { key: "tingkat_kerahasiaan", label: "Kerahasiaan", format: "status" }, { key: "status_pengaduan", label: "Status", format: "status" }, { key: "dibuat_pada", label: "Tanggal masuk", format: "date" },
      ] },
    ],
    regulations: [pp16, permendagri20, uu25],
  },
};


const moduleGuides: Record<string, ModuleGuide> = {
  pelayanan: {
    title: "Halaman ini untuk menyiapkan aturan layanan sebelum petugas melayani warga.",
    purpose: "Gunakan halaman ini untuk mengatur katalog jenis layanan, persyaratan yang wajib atau kondisional, estimasi penyelesaian, kebutuhan verifikasi wilayah, dan komponen Standar Pelayanan Minimal. Pengaturan di sini menjadi acuan kerja petugas.",
    audience: "Sekretaris Desa, Kasi Pemerintahan, administrator yang diberi tugas, dan petugas pengelola standar pelayanan.",
    notFor: "Mencatat satu permohonan warga atau mengubah status harian. Semua tugas tersebut dikerjakan dari antrean Permohonan & Verifikasi di Pusat Komando.",
    steps: [
      { title: "Katalog layanan", description: "Pastikan nama, kode, kelompok, estimasi hari kerja, dan kebutuhan verifikasi benar. Nonaktifkan layanan yang tidak lagi digunakan; jangan menghapus riwayat pelayanan." },
      { title: "Persyaratan layanan", description: "Pilih jenis layanan yang tepat. Tandai persyaratan umum sebagai wajib dan dokumen yang hanya berlaku pada skenario tertentu sebagai kondisional." },
      { title: "Alur persetujuan", description: "Catat master alur yang disepakati desa. Status dan riwayat permohonan yang sedang berjalan dikelola dari antrean Permohonan & Verifikasi di Pusat Komando." },
      { title: "Komponen SPM", description: "Gunakan daftar komponen untuk mengenali bagian yang sudah tersedia dan yang masih perlu dilengkapi. Pemeriksaan struktur bukan pengganti penetapan SPM melalui keputusan Kepala Desa." }
    ],
    nextLinks: [
      { label: "Pusat Komando · Permohonan & Verifikasi", href: "/perangkat/dashboard", description: "Gunakan setelah master layanan dan persyaratan siap." },
      { label: "Template & format surat", href: "/perangkat/templat-surat", description: "Tautkan template yang sesuai ke setiap jenis layanan." }
    ]
  },
  kependudukan: {
    title: "Halaman ini untuk mengelola data induk kependudukan desa.",
    purpose: "Gunakan untuk melihat dan memperbarui data penduduk, keluarga, wilayah administratif, serta catatan peristiwa kependudukan yang menjadi rujukan pelayanan.",
    audience: "Petugas/operator kependudukan dan pejabat yang diberi kewenangan atas data warga.",
    notFor: "Memproses satu permohonan layanan atau membuat surat. Mulai pekerjaan dari Pusat Komando, lalu lanjutkan pembuatan dokumen dari detail permohonan.",
    steps: [
      { title: "Cari data induk", description: "Pastikan warga atau keluarga sudah terdaftar sebelum dipakai sebagai pemohon layanan." },
      { title: "Periksa konsistensi", description: "Periksa alamat, RT/RW, dusun, hubungan keluarga, dan catatan peristiwa sebelum memperbarui data." },
      { title: "Simpan seperlunya", description: "Ubah hanya data yang didukung dokumen atau hasil verifikasi. Batasi tampilan dan penggunaan NIK/nomor KK untuk kebutuhan tugas." }
    ],
    nextLinks: [{ label: "Pusat Komando · Permohonan & Verifikasi", href: "/perangkat/dashboard", description: "Catat dan proses pengajuan warga menggunakan data induk." }]
  },
  "surat-arsip": {
    title: "Halaman ini adalah register dan tempat penelusuran surat desa.",
    purpose: "Gunakan untuk mencari surat masuk, surat keluar, dan dokumen surat yang telah dibuat. Periksa nomor, perihal, penerima, status, serta arsipnya.",
    audience: "Petugas tata usaha, operator surat, Sekretaris Desa, dan pejabat sesuai hak akses.",
    notFor: "Mengubah isi naskah PDF yang sudah diajukan untuk tanda tangan. Buat atau koreksi surat dari konteks pekerjaannya; pemeriksaan dan tanda tangan dilanjutkan pada tab Dokumen & Pengesahan di Pusat Komando.",
    steps: [
      { title: "Catat atau temukan surat", description: "Gunakan kelompok Surat Masuk, Surat Keluar, atau Surat Diterbitkan untuk menemukan rekaman sesuai kebutuhan." },
      { title: "Periksa status", description: "Bedakan konsep register, PDF arsip, dan status tanda tangan. Nomor ADM permohonan bukan nomor surat keluar." },
      { title: "Lanjutkan ke proses yang benar", description: "Untuk naskah baru gunakan Buat Surat. Untuk surat yang sudah diajukan buka tab Dokumen & Pengesahan di Pusat Komando." }
    ],
    nextLinks: [
      { label: "Buat surat", href: "/perangkat/surat-arsip/buat", description: "Susun naskah dan simpan PDF final." },
      { label: "Pusat Komando · Dokumen & Pengesahan", href: "/perangkat/dashboard?tab=dokumen", description: "Lanjutkan surat yang siap diperiksa." }
    ]
  },
  administrasi: {
    title: "Halaman ini untuk register administrasi dan produk hukum desa.",
    purpose: "Gunakan untuk mencatat register administrasi, Peraturan Desa, dan Keputusan Kepala Desa beserta nomor, tanggal, status, serta dokumen pendukungnya.",
    audience: "Sekretaris Desa, Kasi terkait, dan petugas tata usaha yang ditugaskan.",
    notFor: "Membuat surat keterangan warga atau memproses permohonan Dukcapil.",
    steps: [
      { title: "Pilih jenis register", description: "Masukkan rekaman pada kelompok data yang benar agar mudah ditemukan kembali." },
      { title: "Lengkapi identitas dokumen", description: "Pastikan nomor, tahun, judul, tanggal penetapan/pengundangan, serta status sesuai dokumen yang sah." },
      { title: "Simpan dan arsipkan", description: "Pastikan naskah final dan bukti pendukung disimpan pada tempat arsip yang sesuai." }
    ]
  },
  pemerintahan: {
    title: "Halaman ini untuk tata kelola internal pemerintahan desa.",
    purpose: "Gunakan untuk melihat struktur unit kerja, jabatan, perangkat, penugasan, musyawarah, dan absensi sebagai dasar koordinasi pekerjaan.",
    audience: "Kepala Desa, Sekretaris Desa, Kasi, dan petugas pengelola kepegawaian/administrasi.",
    notFor: "Mengubah kewenangan formal atau menetapkan jabatan tanpa keputusan resmi.",
    steps: [
      { title: "Pastikan struktur dan jabatan", description: "Periksa unit kerja, jabatan, dan uraian tugas agar pembagian tanggung jawab terbaca." },
      { title: "Catat penugasan", description: "Gunakan penugasan untuk menyebut hasil yang diharapkan, penanggung jawab, dan tenggat." },
      { title: "Pantau kegiatan dan kehadiran", description: "Catat musyawarah dan absensi sesuai fakta serta dokumen administrasi." }
    ]
  },
  pembangunan: {
    title: "Halaman ini untuk mengelola siklus kegiatan pembangunan desa.",
    purpose: "Gunakan untuk menata rencana, program, kegiatan, target waktu, sumber dana, dan perkembangan kegiatan.",
    audience: "Kasi/Kaur yang menangani pembangunan, pelaksana kegiatan, Sekretaris Desa, dan Kepala Desa sebagai pengarah/pengawas sesuai penugasan.",
    notFor: "Mencatat transaksi keuangan harian tanpa bukti atau menggantikan sistem penatausahaan keuangan resmi.",
    steps: [
      { title: "Pastikan rencana", description: "Hubungkan kegiatan dengan rencana dan program yang disepakati." },
      { title: "Catat kegiatan", description: "Lengkapi volume, anggaran, sumber dana, penanggung jawab, dan target waktu." },
      { title: "Perbarui progres", description: "Catat capaian fisik/keuangan, kendala, dan bukti pelaksanaan untuk diverifikasi." }
    ],
    nextLinks: [{ label: "Laporan & Akuntabilitas", href: "/perangkat/laporan", description: "Gunakan data kegiatan untuk pemantauan lintas bidang." }]
  },
  "keuangan-aset": {
    title: "Halaman ini untuk memantau anggaran, realisasi, dan aset desa.",
    purpose: "Gunakan untuk melihat ringkasan anggaran, program, realisasi, inventaris aset, mutasi, dan pemeliharaan.",
    audience: "Kaur Keuangan, pengelola aset, Sekretaris Desa, dan pejabat yang diberi kewenangan.",
    notFor: "Mengganti aplikasi penatausahaan resmi, bukti transaksi, atau prosedur verifikasi keuangan.",
    steps: [
      { title: "Periksa tahun dan anggaran", description: "Pastikan data anggaran sesuai tahun, sumber dana, dan dokumen penetapan." },
      { title: "Catat realisasi berdasarkan bukti", description: "Pastikan nomor bukti, tanggal, uraian, nilai, penerima/penyetor, dan status verifikasi benar." },
      { title: "Rawat register aset", description: "Perbarui kondisi, lokasi, mutasi, dan pemeliharaan berdasarkan dokumen pendukung." }
    ]
  },
  sosial: {
    title: "Halaman ini untuk program sosial dan kegiatan kemasyarakatan.",
    purpose: "Gunakan untuk mengelola lembaga kemasyarakatan, program sosial, posyandu, dan kegiatan warga.",
    audience: "Kasi/Kaur yang menangani sosial dan pemberdayaan, kader/pengelola program, serta pejabat pembina sesuai penugasan.",
    notFor: "Membuka atau menyebarluaskan data pribadi penerima manfaat yang tidak diperlukan untuk pekerjaan.",
    steps: [
      { title: "Perbarui data lembaga", description: "Pastikan nama, legalitas, ketua, dan status kelembagaan sesuai dokumen." },
      { title: "Rencanakan program", description: "Catat penyelenggara, sumber dana, jadwal, kuota, dan status." },
      { title: "Pantau kegiatan", description: "Catat lokasi, peserta, jadwal, dan hasil pelaksanaan seperlunya." }
    ]
  },
  pengaduan: {
    title: "Halaman ini untuk mencatat dan memantau tindak lanjut pengaduan warga.",
    purpose: "Gunakan untuk melihat nomor pengaduan, kategori, tingkat kerahasiaan, status, dan rekam tindak lanjut tanpa membuka informasi pelapor yang tidak diperlukan.",
    audience: "Petugas pengelola pengaduan dan pejabat yang ditunjuk untuk menindaklanjuti.",
    notFor: "Membagikan isi aduan, identitas pelapor, lokasi sensitif, atau lampiran kepada pihak yang tidak berkepentingan.",
    steps: [
      { title: "Terima dan klasifikasikan", description: "Tentukan kategori, tingkat kerahasiaan, dan jalur penanganan." },
      { title: "Tentukan tindak lanjut", description: "Catat tindakan, penanggung jawab, dan status hasil sesuai kewenangan." },
      { title: "Tutup dengan alasan yang jelas", description: "Pastikan hasil tercatat dan informasi yang ditampilkan kepada pelapor sudah diperiksa." }
    ]
  },
  "informasi-publik": {
    title: "Halaman ini untuk pengelolaan dokumen publik dan permohonan informasi.",
    purpose: "Gunakan untuk mengelola dokumen yang memang berhak dipublikasikan serta memantau permohonan informasi dari masyarakat.",
    audience: "Petugas informasi/PPID desa dan pejabat yang diberi tugas memeriksa klasifikasi dokumen.",
    notFor: "Mengunggah dokumen berisi data pribadi atau informasi yang dikecualikan tanpa pemeriksaan dan dasar yang sah.",
    steps: [
      { title: "Periksa klasifikasi", description: "Pastikan dokumen berstatus publik sebelum ditampilkan pada daftar informasi." },
      { title: "Lengkapi metadata", description: "Isi judul, kategori, nomor, tanggal, dan status publikasi." },
      { title: "Pantau permohonan informasi", description: "Periksa tanggal masuk, batas jawaban, status, dan alasan bila permohonan ditolak." }
    ]
  },
  laporan: {
    title: "Halaman ini untuk melihat ringkasan lintas bidang sebagai bahan evaluasi.",
    purpose: "Gunakan untuk memantau data pelayanan, keuangan, pembangunan, dan pengaduan. Data di halaman ini membantu menyiapkan laporan formal tetapi bukan laporan resmi yang otomatis selesai.",
    audience: "Kepala Desa, Sekretaris Desa, Kasi/Kaur, dan perangkat penyusun laporan.",
    notFor: "Menganggap angka agregat sebagai laporan formal yang sudah diverifikasi, ditandatangani, atau disampaikan.",
    steps: [
      { title: "Pilih bidang pemantauan", description: "Lihat kelompok pelayanan, keuangan, pembangunan, atau pengaduan." },
      { title: "Periksa sumber data", description: "Telusuri rekaman pada modul asal bila ada angka yang perlu dikoreksi." },
      { title: "Susun laporan resmi", description: "Verifikasi data, lengkapi narasi dan dokumen, lalu ikuti prosedur penandatanganan dan penyampaian." }
    ]
  }
};

export default async function ModulPerangkatPage({
  params,
}: Readonly<{ params: Promise<{ modul: string }> }>) {
  const { modul } = await params;
  const spec = modules[modul];
  if (!spec) notFound();

  const context = await requirePerangkatContext();
  const supabase = await createClient();
  const dynamicClient = supabase as unknown as DynamicClient;
  const readAll = async (createQuery: () => DynamicQuery): Promise<QueryResult> => {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += 1000) {
      const result = await createQuery().order("id", { ascending: true }).range(from, from + 999);
      if (result.error) return { data: null, error: result.error, count: result.count };
      const batch = result.data ?? [];
      rows.push(...batch);
      if (batch.length < 1000) break;
    }
    return { data: rows, error: null, count: rows.length };
  };

  const sectionSpecs = spec.sections.map((section) => ({
    ...section,
    formFields: getFormSchema(section.table),
    writeDisabledReason: section.writeDisabledReason ?? getWriteDisabledReason(section.table),
  }));

  const lookupDefinitions: Record<string, { table: string; columns: string; orderBy: string; label: (row: Record<string, unknown>) => string }> = {
    layanan: { table: "jenis_layanan", columns: "id,kode_layanan,nama_layanan", orderBy: "nama_layanan", label: (row) => String(row.kode_layanan ?? "") + " · " + String(row.nama_layanan ?? "") },
    template_surat: { table: "templat_surat", columns: "id,kode_templat,nama_templat,aktif,diarsipkan_pada", orderBy: "nama_templat", label: (row) => String(row.kode_templat ?? "") + " · " + String(row.nama_templat ?? "Template") },
    penduduk: { table: "penduduk", columns: "id,nama_lengkap", orderBy: "nama_lengkap", label: (row) => String(row.nama_lengkap ?? "Penduduk") },
    kartu_keluarga: { table: "kartu_keluarga", columns: "id,nomor_kk", orderBy: "nomor_kk", label: (row) => String(row.nomor_kk ?? "Kartu keluarga") },
    wilayah: { table: "wilayah_administratif", columns: "id,nama_wilayah", orderBy: "nama_wilayah", label: (row) => String(row.nama_wilayah ?? "Wilayah") },
    permohonan: { table: "permohonan_layanan", columns: "id,kode_permohonan", orderBy: "tanggal_pengajuan", label: (row) => String(row.kode_permohonan ?? "Permohonan") },
    unit_kerja: { table: "unit_kerja", columns: "id,nama_unit", orderBy: "nama_unit", label: (row) => String(row.nama_unit ?? "Unit kerja") },
    pengguna: { table: "pengguna", columns: "id,nama_lengkap,status_akun", orderBy: "nama_lengkap", label: (row) => String(row.nama_lengkap ?? "Pengguna") },
    jabatan: { table: "jabatan", columns: "id,nama_jabatan", orderBy: "nama_jabatan", label: (row) => String(row.nama_jabatan ?? "Jabatan") },
    perangkat: { table: "perangkat_desa", columns: "id,pengguna_id", orderBy: "dibuat_pada", label: () => "Perangkat desa" },
    rencana: { table: "rencana_pembangunan", columns: "id,nama_rencana", orderBy: "nama_rencana", label: (row) => String(row.nama_rencana ?? "Rencana") },
    program_pembangunan: { table: "program_pembangunan", columns: "id,nama_program", orderBy: "nama_program", label: (row) => String(row.nama_program ?? "Program") },
    kegiatan_pembangunan: { table: "kegiatan_pembangunan", columns: "id,nama_kegiatan", orderBy: "nama_kegiatan", label: (row) => String(row.nama_kegiatan ?? "Kegiatan") },
    anggaran: { table: "ringkasan_anggaran", columns: "id,tahun_anggaran,jenis_anggaran", orderBy: "tahun_anggaran", label: (row) => String(row.tahun_anggaran ?? "") + " · " + String(row.jenis_anggaran ?? "") },
    program_anggaran: { table: "program_anggaran", columns: "id,nama_program", orderBy: "nama_program", label: (row) => String(row.nama_program ?? "Program anggaran") },
    kategori_aset: { table: "kategori_aset", columns: "id,nama_kategori", orderBy: "nama_kategori", label: (row) => String(row.nama_kategori ?? "Kategori") },
    aset: { table: "aset_desa", columns: "id,kode_inventaris,nama_aset", orderBy: "nama_aset", label: (row) => String(row.kode_inventaris ?? "") + " · " + String(row.nama_aset ?? "Aset") },
    lembaga: { table: "lembaga_kemasyarakatan", columns: "id,nama_lembaga", orderBy: "nama_lembaga", label: (row) => String(row.nama_lembaga ?? "Lembaga") },
    pengaduan: { table: "pengaduan_masyarakat", columns: "id,kode_pengaduan,kategori_pengaduan", orderBy: "dibuat_pada", label: (row) => String(row.kode_pengaduan ?? "") + " · " + String(row.kategori_pengaduan ?? "") },
  };
  const neededLookupKeys = Array.from(new Set(sectionSpecs.flatMap((section) => section.formFields.map((field) => field.optionsKey).filter((key): key is string => Boolean(key)))));
  if (neededLookupKeys.includes("perangkat") && !neededLookupKeys.includes("pengguna")) neededLookupKeys.push("pengguna");
  const lookupRows = await Promise.all(neededLookupKeys.map(async (key) => {
    const definition = lookupDefinitions[key];
    if (!definition) return [key, []] as const;
    const result = await readAll(() => dynamicClient.from(definition.table).select(definition.columns)
      .eq("desa_id", context.desaId).order(definition.orderBy, { ascending: true }));
    return [key, result.data ?? []] as const;
  }));
  const rowsByLookup = Object.fromEntries(lookupRows) as Record<string, Record<string, unknown>[]>;
  const usersById = new Map((rowsByLookup.pengguna ?? []).map((row) => [String(row.id), String(row.nama_lengkap ?? "Pengguna")]));
  const lookups: Record<string, FormOption[]> = {};
  for (const key of neededLookupKeys) {
    const definition = lookupDefinitions[key];
    if (!definition) continue;
    const rows = rowsByLookup[key] ?? [];
    lookups[key] = key === "pengguna"
      ? rows.filter((row) => row.status_akun === "aktif").map((row) => ({ value: String(row.id), label: String(row.nama_lengkap ?? "Pengguna") }))
      : key === "perangkat"
        ? rows.map((row) => ({ value: String(row.id), label: usersById.get(String(row.pengguna_id)) ?? "Perangkat desa" }))
        : key === "template_surat"
          ? rows.filter((row) => row.aktif === true && !row.diarsipkan_pada).map((row) => ({ value: String(row.id), label: definition.label(row) }))
          : rows.map((row) => ({ value: String(row.id), label: definition.label(row) }));
  }

  const sections = await Promise.all(sectionSpecs.map(async (section, index) => {
    const loadInitialRows = index === 0;
    try {
      let query = dynamicClient
        .from(section.table)
        .select(loadInitialRows ? section.select : "id", { count: "exact", head: !loadInitialRows })
        .eq("desa_id", context.desaId);
      if (section.filter) query = query.eq(section.filter.column, section.filter.value);
      if (section.exclude) query = query.neq(section.exclude.column, section.exclude.value);
      const result = await query
        .order(section.orderBy, { ascending: section.ascending ?? false, nullsFirst: false })
        .order("id", { ascending: true })
        .range(0, 49);
      return {
        key: section.key, title: section.title, description: section.description, table: section.table,
        select: section.select, orderBy: section.orderBy, ascending: section.ascending,
        filter: section.filter, exclude: section.exclude, detailHref: section.detailHref, detailKey: section.detailKey, loaded: loadInitialRows,
        columns: section.columns, formFields: section.formFields, writeDisabledReason: section.writeDisabledReason,
        rows: loadInitialRows ? result.data ?? [] : [], count: result.count ?? 0,
        error: result.error?.message ?? null,
      };
    } catch (error) {
      return {
        key: section.key, title: section.title, description: section.description, table: section.table,
        select: section.select, orderBy: section.orderBy, ascending: section.ascending,
        filter: section.filter, exclude: section.exclude, detailHref: section.detailHref, detailKey: section.detailKey, loaded: true,
        columns: section.columns, formFields: section.formFields, writeDisabledReason: section.writeDisabledReason,
        rows: [], count: 0,
        error: error instanceof Error ? error.message : "Terjadi kesalahan saat memuat data.",
      };
    }
  }));

  const populationRegionResult = modul === "kependudukan"
    ? await readAll(() => dynamicClient.from("wilayah_administratif")
        .select("jenis_wilayah,kode_wilayah,nama_wilayah")
        .eq("desa_id", context.desaId)
        .order("nama_wilayah", { ascending: true }))
    : { data: [], error: null, count: null };
  const regionRows = populationRegionResult.data ?? [];
  const populationRegions = {
    dusun: Array.from(new Set(regionRows
      .filter((row) => row.jenis_wilayah === "dusun")
      .map((row) => String(row.nama_wilayah ?? "").trim())
      .filter(Boolean))),
    rw: Array.from(new Set(regionRows
      .filter((row) => row.jenis_wilayah === "rw")
      .map((row) => {
        const code = String(row.kode_wilayah ?? "").match(/-RW(.+)$/i)?.[1];
        const nameParts = String(row.nama_wilayah ?? "").trim().split(" ").filter(Boolean);
        return code ?? nameParts.slice(1).join(" ") ?? "";
      })
      .filter(Boolean))),
    rt: Array.from(new Set(regionRows
      .filter((row) => row.jenis_wilayah === "rt")
      .map((row) => {
        const code = String(row.kode_wilayah ?? "").match(/-RT(.+)$/i)?.[1];
        const nameParts = String(row.nama_wilayah ?? "").trim().split(" ").filter(Boolean);
        return code ?? nameParts.slice(1).join(" ") ?? "";
      })
      .filter(Boolean))),
  };

  let serviceTemplateServices: Array<{ id: string; kode_layanan: string; nama_layanan: string }> = [];
  let serviceTemplateOptions: Array<{ id: string; kode_templat: string; nama_templat: string; nomor_versi: number }> = [];
  let serviceTemplateLinks: Array<{ id: string; jenis_layanan_id: string; templat_surat_id: string; urutan: number; wajib: boolean; aktif: boolean }> = [];
  let serviceTemplateError = "";

  if (modul === "pelayanan") {
    const [serviceResult, templateResult, versionResult, linkResult] = await Promise.all([
      readAll(() => dynamicClient.from("jenis_layanan")
        .select("id,kode_layanan,nama_layanan")
        .eq("desa_id", context.desaId)
        .order("nama_layanan", { ascending: true })),
      readAll(() => dynamicClient.from("templat_surat")
        .select("id,kode_templat,nama_templat,aktif,diarsipkan_pada")
        .eq("desa_id", context.desaId)
        .eq("aktif", "true")
        .order("nama_templat", { ascending: true })),
      readAll(() => dynamicClient.from("versi_templat_surat")
        .select("id,templat_surat_id,nomor_versi,berlaku_mulai,diterbitkan")
        .eq("desa_id", context.desaId)
        .eq("diterbitkan", "true")
        .order("nomor_versi", { ascending: false })),
      readAll(() => dynamicClient.from("layanan_template_surat")
        .select("id,jenis_layanan_id,templat_surat_id,urutan,wajib,aktif")
        .eq("desa_id", context.desaId)
        .order("urutan", { ascending: true })),
    ]);

    serviceTemplateError = serviceResult.error?.message
      ?? templateResult.error?.message
      ?? versionResult.error?.message
      ?? linkResult.error?.message
      ?? "";

    if (!serviceTemplateError) {
      serviceTemplateServices = (serviceResult.data ?? []).map((row) => ({
        id: String(row.id ?? ""),
        kode_layanan: String(row.kode_layanan ?? ""),
        nama_layanan: String(row.nama_layanan ?? ""),
      })).filter((row) => row.id);
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      const publishedVersions = (versionResult.data ?? [])
        .filter((version) => String(version.berlaku_mulai ?? "") <= today)
        .sort((a, b) =>
          Number(b.nomor_versi ?? 0) - Number(a.nomor_versi ?? 0),
        );
      const latestByTemplate = new Map<string, number>();
      for (const version of publishedVersions) {
        const templateId = String(version.templat_surat_id ?? "");
        if (templateId && !latestByTemplate.has(templateId)) {
          latestByTemplate.set(templateId, Number(version.nomor_versi ?? 0));
        }
      }
      serviceTemplateOptions = (templateResult.data ?? [])
        .filter((template) => !template.diarsipkan_pada && latestByTemplate.has(String(template.id)))
        .map((template) => ({
          id: String(template.id),
          kode_templat: String(template.kode_templat ?? ""),
          nama_templat: String(template.nama_templat ?? "Master Template"),
          nomor_versi: latestByTemplate.get(String(template.id)) ?? 0,
        }));
      serviceTemplateLinks = (linkResult.data ?? []).map((link) => ({
        id: String(link.id ?? ""),
        jenis_layanan_id: String(link.jenis_layanan_id ?? ""),
        templat_surat_id: String(link.templat_surat_id ?? ""),
        urutan: Number(link.urutan ?? 10),
        wajib: link.wajib !== false,
        aktif: link.aktif !== false,
      }));
    }
  }

  return (
    <div className={modul === "pelayanan" ? "bj-service-workbench" : undefined}>
    {modul === "kependudukan" && context.roles.some((role) => [
      "administrator_platform", "sekretaris_desa", "kasi_pemerintahan",
      "operator_desa", "petugas_pelayanan", "kepala_desa",
    ].includes(role.kode)) && (
      <section id="akses-portal-warga" aria-label="Manajemen Akun Warga">
        <ResidentAccountManager />
      </section>
    )}
    <ModuleWorkspace
      title={spec.title}
      eyebrow={spec.eyebrow}
      description={spec.description}
      sections={sections}
      note={spec.note}
      regulations={spec.regulations}
      checklist={spec.checklist}
      guide={moduleGuides[modul]}
      desaId={context.desaId}
      penggunaId={context.penggunaId}
      authUserId={context.authUserId}
      canManageHouseholdMembers={context.roles.some((role) => [
        "administrator_platform", "kepala_desa", "sekretaris_desa", "kasi_pemerintahan", "operator_desa",
      ].includes(role.kode))}
      lookups={lookups}
      populationRegions={populationRegions}
    />
    {modul === "pelayanan" && (
      serviceTemplateError
        ? <section className="bj-service-template-manager bj-panel">
            <strong>Pengaturan Multi Master Template belum siap dimuat.</strong>
            <p>{serviceTemplateError}</p>
            <small>Terapkan migrasi multi-template yang tersedia di folder supabase/migrations agar relasi dokumen dapat digunakan.</small>
          </section>
        : <ServiceTemplateManager
            services={serviceTemplateServices}
            templates={serviceTemplateOptions}
            initialLinks={serviceTemplateLinks}
          />
    )}
    </div>
  );
}
