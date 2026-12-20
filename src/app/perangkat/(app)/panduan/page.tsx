import Link from "next/link";
import {
  ArrowRight, BookOpen, CheckCircle2, ClipboardCheck, FileCheck2,
  FilePlus2, FileText, FolderOpen, Landmark, ShieldCheck, Users,
} from "lucide-react";

const serviceFlow = [
  ["Catat permohonan", "Petugas memilih jenis layanan dan warga. Sistem membuat nomor ADM sebagai nomor pelacakan permohonan."],
  ["Periksa wilayah dan berkas", "Periksa keterangan RT/RW bila diperlukan, identitas warga, serta checklist persyaratan yang sesuai dengan skenario pengajuan."],
  ["Minta perbaikan atau ajukan persetujuan", "Kembalikan permohonan bila ada kekurangan. Bila berkas layak, lanjutkan ke tahap persetujuan sesuai kewenangan desa."],
  ["Siapkan surat pengantar", "Setelah disetujui, buat surat yang ditautkan ke permohonan. Template harus sesuai jenis layanan; nomor surat berbeda dari nomor ADM."],
  ["Periksa dan tanda tangani", "Dari tab Dokumen & Pengesahan di Pusat Komando, ajukan PDF final, lakukan pemeriksaan naskah, dan teruskan kepada pejabat yang ditunjuk."],
  ["Teruskan dan selesaikan", "Untuk layanan Dukcapil, catat berkas telah diteruskan, pantau hasil dari Disdukcapil, kemudian catat penyerahan hasil kepada warga."],
];

const roles = [
  ["Petugas pelayanan", "Menerima dan mencatat permohonan, memeriksa checklist, mencatat kekurangan, perkembangan, serta penyerahan hasil."],
  ["Operator desa", "Membantu entri data, menyiapkan naskah surat, register, dan kelengkapan administrasi sesuai penugasan."],
  ["Kasi Pemerintahan", "Memeriksa substansi urusan pemerintahan/kependudukan, memeriksa naskah, dan mengelola template sesuai hak akses."],
  ["Sekretaris Desa", "Mengoordinasikan administrasi, menelaah dokumen, mengembalikan untuk perbaikan, dan menjalankan kewenangan sesuai penugasan."],
  ["Kepala Desa", "Memberikan keputusan/pengesahan sesuai kewenangan dan menandatangani dokumen ketika ditetapkan sebagai pejabat penandatangan."],
  ["RT/RW", "Memberikan verifikasi lingkungan sesuai kebutuhan layanan. Saat ini belum tersedia portal/login RT/RW tersendiri; pencatatan tahap masih dilakukan petugas desa."],
  ["Administrator platform", "Mengelola akun, peran, dan dukungan teknis. Peran administrator tidak menggantikan keputusan pejabat desa atas isi pelayanan."],
];

export default function PanduanPerangkatPage() {
  return (
    <div className="bj-guide-page">
      <header className="bj-guide-hero">
        <div>
          <span className="bj-eyebrow"><i /> PUSAT BANTUAN INTERNAL</span>
          <h1>Panduan Kerja Perangkat Desa</h1>
          <p>Kenali fungsi setiap halaman, urutan pekerjaan, penanggung jawab, dan halaman mana yang harus dibuka berikutnya.</p>
          <div className="bj-guide-hero__meta"><span><Landmark size={15} /> Pemerintah Desa Sukarami</span><span><ShieldCheck size={15} /> Mengikuti hak akses akun</span></div>
        </div>
        <div className="bj-guide-hero__mark"><BookOpen size={42} /><span>MUDAH DIPAHAMI<br/>MUDAH DIKERJAKAN</span></div>
      </header>

      <section className="bj-guide-principle">
        <span className="bj-guide-principle__icon"><CheckCircle2 size={20} /></span>
        <div><strong>Prinsip penggunaan dashboard</strong><p>Mulai dan cari pekerjaan melalui Pusat Komando. Satu permohonan memiliki satu nomor ADM untuk pelacakan; surat yang dibuat dari permohonan memiliki nomor surat sendiri. Jangan membuat surat dari template yang tidak sesuai hanya agar proses terlihat berjalan.</p></div>
      </section>

      <section className="bj-guide-section">
        <div className="bj-guide-section__heading"><div><span className="bj-eyebrow">MULAI DARI KEBUTUHAN</span><h2>Halaman mana yang harus saya buka?</h2><p>Pilih berdasarkan pekerjaan yang sedang dilakukan, bukan berdasarkan nama tabel database.</p></div></div>
        <div className="bj-guide-choice-grid">
          <article className="bj-guide-choice">
            <span className="bj-guide-choice__icon"><ClipboardCheck size={21} /></span><span className="bj-guide-choice__tag">PERSIAPAN / PENGATURAN</span>
            <h3>Menyiapkan standar pelayanan</h3><p>Atur daftar layanan, persyaratan, estimasi, kebutuhan verifikasi, dan kelengkapan Standar Pelayanan Minimal.</p>
            <strong>Gunakan: Standar Pelayanan & SPM</strong><Link href="/perangkat/pelayanan">Buka pengaturan layanan <ArrowRight size={15} /></Link>
          </article>
          <article className="bj-guide-choice">
            <span className="bj-guide-choice__icon"><Users size={21} /></span><span className="bj-guide-choice__tag">PEKERJAAN HARIAN / TRANSAKSI</span>
            <h3>Memproses permohonan warga</h3><p>Catat pengajuan, periksa berkas, ubah tahapan, buat surat pengantar terkait, dan pantau proses Dukcapil.</p>
            <strong>Gunakan: Pusat Komando · Permohonan & Verifikasi</strong><Link href="/perangkat/dashboard">Buka antrean tugas <ArrowRight size={15} /></Link>
          </article>
          <article className="bj-guide-choice">
            <span className="bj-guide-choice__icon"><FileText size={21} /></span><span className="bj-guide-choice__tag">DOKUMEN / PERSURATAN</span>
            <h3>Membuat dan mengesahkan surat</h3><p>Buat surat dari template yang sesuai, periksa naskah, ajukan tanda tangan, revisi bila dikembalikan, dan arsipkan.</p>
            <strong>Gunakan: Pusat Komando · Dokumen & Pengesahan</strong><Link href="/perangkat/dashboard?tab=dokumen">Buka antrean dokumen <ArrowRight size={15} /></Link>
          </article>
        </div>
      </section>

      <section className="bj-guide-section">
        <div className="bj-guide-section__heading"><div><span className="bj-eyebrow">ALUR PELAYANAN WARGA</span><h2>Ketika permohonan baru masuk, apa langkah berikutnya?</h2><p>Urutan ini menjelaskan alur yang disimpan oleh sistem permohonan saat ini.</p></div><Link href="/perangkat/dashboard">Buka Pusat Komando <ArrowRight size={15} /></Link></div>
        <div className="bj-guide-flow">
          {serviceFlow.map(([title, description], index) => <article className="bj-guide-flow__item" key={title}><span className="bj-guide-flow__number">{String(index + 1).padStart(2, "0")}</span><div><strong>{title}</strong><p>{description}</p></div></article>)}
        </div>
        <aside className="bj-guide-caution"><ShieldCheck size={18} /><p><strong>Catatan kondisi sistem saat ini:</strong> RT/RW belum memiliki akun dan antrean kerja tersendiri. Status verifikasi RT/RW masih dicatat petugas desa. Tahap “Menunggu Persetujuan” juga belum memiliki kotak tugas persetujuan Kepala Desa yang berdiri sendiri; status dikelola dari rincian permohonan oleh petugas dengan hak akses yang tersedia.</p></aside>
      </section>

      <section className="bj-guide-section">
        <div className="bj-guide-section__heading"><div><span className="bj-eyebrow">ALUR PERSURATAN</span><h2>Jika surat diajukan untuk ditandatangani</h2><p>Jalur dokumen terpisah dari jalur status permohonan warga, tetapi dapat saling terhubung.</p></div></div>
        <div className="bj-guide-letter-flow">
          <article><span>1</span><strong>Buat naskah</strong><p>Pilih template yang benar, isi nomor surat, penerima, dan perihal. Simpan PDF final.</p></article>
          <article><span>2</span><strong>Ajukan pemeriksaan</strong><p>Pilih pejabat penandatangan yang dituju dan kirim ke antrean pemeriksaan.</p></article>
          <article><span>3</span><strong>Periksa naskah</strong><p>Sekdes/Kasi sesuai hak akses dapat menyiapkan persetujuan atau mengembalikan naskah untuk revisi.</p></article>
          <article><span>4</span><strong>Tanda tangan</strong><p>Pejabat yang ditetapkan menandatangani secara fisik dan unggah salinan hasil pemindaian. Sistem menyimpan jejak dan hash dokumen.</p></article>
          <article><span>5</span><strong>Arsip dan tindak lanjut</strong><p>Periksa status surat pada Arsip/Surat Keluar. Untuk permohonan Dukcapil, kembali ke rincian permohonan dan catat surat sudah ditandatangani serta diteruskan.</p></article>
        </div>
        <div className="bj-guide-shortcuts"><Link href="/perangkat/surat-arsip/buat"><FilePlus2 size={17} /> Buat surat</Link><Link href="/perangkat/dashboard?tab=dokumen"><FileCheck2 size={17} /> Dokumen & Pengesahan</Link><Link href="/perangkat/templat-surat"><FolderOpen size={17} /> Kelola template</Link></div>
      </section>

      <section className="bj-guide-section">
        <div className="bj-guide-section__heading"><div><span className="bj-eyebrow">PEMBAGIAN TUGAS</span><h2>Siapa mengerjakan apa?</h2><p>Panduan operasional dalam aplikasi. Penetapan akhir tetap mengikuti keputusan dan uraian tugas resmi desa.</p></div></div>
        <div className="bj-guide-role-table">{roles.map(([role, task]) => <article key={role}><strong>{role}</strong><p>{task}</p></article>)}</div>
      </section>

      <section className="bj-guide-section">
        <div className="bj-guide-section__heading"><div><span className="bj-eyebrow">FUNGSI HALAMAN LAIN</span><h2>Gunakan modul sesuai kebutuhan</h2><p>Setiap modul memiliki cakupan kerja sendiri dan tidak perlu dibuka semua untuk satu pekerjaan.</p></div></div>
        <div className="bj-guide-module-grid">
          <article><strong>Surat masuk, keluar & arsip</strong><p>Register surat masuk, surat keluar, dan arsip dokumen yang telah dibuat.</p><Link href="/perangkat/surat-arsip">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Data Kependudukan</strong><p>Data induk penduduk, keluarga, wilayah, dan catatan peristiwa kependudukan.</p><Link href="/perangkat/kependudukan">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Pemerintahan & Perangkat</strong><p>Struktur unit kerja, jabatan, perangkat, musyawarah, penugasan, dan absensi.</p><Link href="/perangkat/pemerintahan">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Administrasi Umum</strong><p>Register administrasi, Peraturan Desa, dan Keputusan Kepala Desa.</p><Link href="/perangkat/administrasi">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Pembangunan</strong><p>Rencana, program, kegiatan, dan progres pembangunan desa.</p><Link href="/perangkat/pembangunan">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Keuangan & Aset</strong><p>Ringkasan anggaran, realisasi, inventaris, mutasi, dan pemeliharaan aset.</p><Link href="/perangkat/keuangan-aset">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Sosial & Masyarakat</strong><p>Lembaga kemasyarakatan, program sosial, posyandu, dan kegiatan warga.</p><Link href="/perangkat/sosial">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Pengaduan & Aspirasi</strong><p>Catat, pantau, dan tindak lanjuti pengaduan dengan memperhatikan kerahasiaan.</p><Link href="/perangkat/pengaduan">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Informasi Publik</strong><p>Kelola dokumen publik dan permohonan informasi masyarakat.</p><Link href="/perangkat/informasi-publik">Buka modul <ArrowRight size={14} /></Link></article>
          <article><strong>Laporan & Akuntabilitas</strong><p>Pantau data lintas modul sebagai bahan penyusunan laporan resmi.</p><Link href="/perangkat/laporan">Buka modul <ArrowRight size={14} /></Link></article>
        </div>
      </section>
    </div>
  );
}
