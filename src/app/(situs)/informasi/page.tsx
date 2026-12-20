import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarClock, FileText, Info, LockKeyhole, MapPinned, ShieldCheck, UploadCloud } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { sanityClient } from "@/lib/sanity";

export const metadata: Metadata = {
  title: "Informasi Pelayanan Desa",
  description: "Panduan layanan administrasi, persyaratan, alur pengajuan, pemeriksaan, dan pelacakan permohonan Desa Sukarami.",
};
export const dynamic = "force-dynamic";

type Requirement = {
  id: string;
  nama_persyaratan: string;
  uraian?: string | null;
  wajib: boolean;
  format_diizinkan: string[];
  ukuran_maksimum_mb: number;
};
type ServiceTemplate = {
  id: string;
  nama_templat: string;
  kode_templat: string;
  wajib: boolean;
};
type PublicService = {
  id: string;
  kode_layanan: string;
  nama_layanan: string;
  kelompok_layanan: string;
  deskripsi?: string | null;
  estimasi_hari_kerja?: number;
  perlu_verifikasi_rt_rw?: boolean;
  persyaratan?: Requirement[];
  dokumen_akan_diterbitkan?: ServiceTemplate[];
};
type ContentService = {
  _id: string;
  title: string;
  shortDescription?: string;
  requirements?: string[];
  steps?: Array<{ title?: string; description?: string }>;
  serviceTime?: string;
  feeInfo?: string;
  contact?: string;
  externalUrl?: string;
};

const workflow = [
  { title: "Pilih layanan", description: "Baca tujuan layanan dan persyaratannya. Pilih layanan yang sesuai dengan kebutuhan Anda." },
  { title: "Masuk atau pilih kategori pemohon", description: "Portal menyediakan jalur warga terdaftar, warga luar desa, dan pengajuan untuk bayi atau identitas yang belum tercatat." },
  { title: "Isi formulir dan unggah berkas", description: "Lengkapi data yang diminta. Persyaratan dan jenis informasi mengikuti pengaturan layanan pada perangkat desa." },
  { title: "Kirim permohonan", description: "Sistem memberikan nomor registrasi agar pengajuan dapat dikenali dan dilacak." },
  { title: "Pemeriksaan petugas", description: "Petugas memeriksa data dan dokumen. Bila ada kekurangan, warga akan menerima catatan untuk melakukan perbaikan." },
  { title: "Persetujuan dan penyiapan surat", description: "Permohonan yang memenuhi persyaratan diteruskan ke tahap persetujuan dan penyiapan dokumen keluaran sesuai layanan." },
  { title: "Penandatanganan dan penyelesaian", description: "Dokumen mengikuti proses pengesahan yang berlaku. Perkembangan dapat dilihat pada ruang pribadi pemohon." },
];

const portalFeatures = [
  {
    title: "Tiga jalur pengajuan",
    description: "Warga yang sudah terdata di Sukarami menggunakan identitas yang tertaut. Warga dari luar desa mengisi data sesuai dokumen resminya. Pengajuan bayi atau warga yang belum memiliki NIK desa dapat dilakukan oleh orang tua atau wali.",
  },
  {
    title: "Formulir menyesuaikan layanan",
    description: "Kolom isian mengikuti layanan yang dipilih. Sebagian data warga terdaftar dapat diambil dari data kependudukan setelah akun dan identitas tertaut; pemohon luar desa atau wali bayi mengisi data secara manual.",
  },
  {
    title: "Unggah berkas dengan pemeriksaan",
    description: "Setiap dokumen memiliki ketentuan persyaratan, status wajib atau kondisional, format file, dan batas ukuran. Portal memeriksa kelengkapan dan format berkas sebelum pengajuan dikirim.",
  },
  {
    title: "Satu permohonan dapat memuat beberapa surat",
    description: "Untuk layanan yang memiliki paket dokumen keluaran, beberapa surat dapat disiapkan dari satu permohonan. Jenis dan versi template mengikuti konfigurasi layanan di dashboard perangkat.",
  },
  {
    title: "Akses pribadi melalui email",
    description: "Warga masuk menggunakan tautan sekali pakai yang dikirim ke email. Permohonan, catatan petugas, lampiran, dan riwayat proses hanya ditampilkan pada ruang pribadi akun yang berhak.",
  },
  {
    title: "Perbaikan dan pelacakan",
    description: "Saat petugas meminta perbaikan, warga dapat membaca catatan dan mengirim tanggapan. Riwayat status, pemeriksaan berkas, dan informasi surat yang sudah ditandatangani dapat dipantau dari akun.",
  },
];

const statusDescriptions = [
  ["diajukan", "Permohonan Anda telah diterima dan menunggu pemeriksaan petugas."],
  ["verifikasi_rt_rw", "Keterangan wilayah atau pengantar lingkungan sedang diperiksa, jika layanan memerlukannya."],
  ["verifikasi_desa", "Petugas desa sedang memeriksa identitas dan kelengkapan berkas."],
  ["perlu_perbaikan", "Ada data atau dokumen yang perlu dilengkapi. Baca catatan petugas dan kirim tanggapan melalui akun Anda."],
  ["menunggu_persetujuan", "Permohonan sedang menunggu pemeriksaan pejabat yang berwenang."],
  ["disetujui", "Pemeriksaan desa selesai. Dokumen sedang disiapkan."],
  ["pembuatan_dokumen", "Dokumen administrasi sedang disiapkan oleh perangkat desa."],
  ["ditandatangani", "Dokumen telah ditandatangani dan menunggu tahapan penyerahan."],
  ["diterbitkan", "Dokumen sudah tersedia sesuai proses layanan."],
  ["ditolak", "Permohonan tidak dapat dilanjutkan. Hubungi petugas untuk informasi lebih lanjut."],
  ["selesai", "Proses layanan telah ditutup oleh perangkat desa."],
  ["dibatalkan", "Permohonan ini telah dibatalkan."]
];

function prettyStatus(value: string) {
  const labels: Record<string, string> = {
    diajukan: "Menunggu verifikasi perangkat",
    verifikasi_rt_rw: "Verifikasi RT/RW",
    verifikasi_desa: "Verifikasi desa",
    perlu_perbaikan: "Perlu perbaikan",
    menunggu_persetujuan: "Menunggu persetujuan",
    disetujui: "Berkas lengkap",
    pembuatan_dokumen: "Menyiapkan dokumen",
    ditandatangani: "Menunggu penyerahan",
    diterbitkan: "Dokumen siap",
    ditolak: "Ditolak",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan",
  };
  return labels[value] || value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function prettyGroup(value: string) {
  const labels: Record<string, string> = {
    kependudukan: "Administrasi Kependudukan",
    pemerintahan: "Administrasi Pemerintahan",
    umum: "Layanan Umum",
    sosial: "Layanan Sosial",
    pembangunan: "Pembangunan",
  };
  return labels[value] || value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default async function InformasiPelayananPage() {
  let services: PublicService[] = [];
  let catalogUnavailable = false;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("portal_katalog_layanan");
    if (error) {
      catalogUnavailable = true;
      console.error("[informasi-publik] Katalog layanan:", error.message);
    } else if (Array.isArray(data)) {
      services = data as PublicService[];
    }
  } catch (error) {
    catalogUnavailable = true;
    console.error("[informasi-publik] Tidak dapat menyiapkan katalog:", error);
  }

  let contentServices: ContentService[] = [];
  try {
    contentServices = await sanityClient.fetch<ContentService[]>(
      `*[_type == "villageService" && isActive == true] | order(order asc){_id,title,shortDescription,requirements,steps,serviceTime,feeInfo,contact,externalUrl}`,
    );
  } catch (error) {
    console.error("[informasi-publik] Konten layanan CMS:", error);
  }

  const contentServiceByName = new Map(contentServices.map((service) => [service.title.trim().toLowerCase(), service]));
  const groups = Array.from(new Set(services.map((service) => service.kelompok_layanan || "umum")));

  return (
    <main className="village-information-page">
      <div className="container village-information-page__container">
        <header className="village-information-hero">
          <span className="eyebrow">PANDUAN UNTUK MASYARAKAT</span>
          <h1>Informasi Pelayanan Desa</h1>
          <p>Pelajari jenis layanan yang tersedia, dokumen yang perlu disiapkan, cara mengajukan permohonan, dan bagaimana memantau prosesnya.</p>
          <div className="village-information-hero__actions">
            <Link href="/pelayanan">Buka Layanan Online <ArrowRight size={16} /></Link>
            <span><ShieldCheck size={16} /> Gunakan kanal resmi Pemerintah Desa Sukarami</span>
          </div>
        </header>

        <section className="village-information-section">
          <div className="village-information-heading">
            <span className="eyebrow">JENIS LAYANAN</span>
            <h2>Layanan yang dikonfigurasi desa</h2>
            <p>Daftar berikut diambil dari katalog portal pelayanan. Persyaratan dapat berbeda untuk setiap jenis pengajuan.</p>
          </div>

          {catalogUnavailable ? (
            <div className="village-information-notice"><Info size={18} /><span>Katalog layanan belum dapat dimuat saat ini. Anda tetap dapat membaca alur umum di halaman ini, atau membuka portal pelayanan untuk memeriksa ketersediaan terbaru.</span></div>
          ) : services.length ? (
            <div className="village-information-services">
              {groups.map((group) => (
                <section className="village-information-service-group" key={group}>
                  <h3>{prettyGroup(group)}</h3>
                  <div className="village-information-service-grid">
                    {services.filter((service) => (service.kelompok_layanan || "umum") === group).map((service) => {
                      const cms = contentServiceByName.get(service.nama_layanan.trim().toLowerCase());
                      return (
                        <article className="village-information-service-card" key={service.id}>
                          <div className="village-information-service-card__top">
                            <span>{service.kode_layanan}</span>
                            {typeof service.estimasi_hari_kerja === "number" && <small><CalendarClock size={13} /> {service.estimasi_hari_kerja} hari kerja</small>}
                          </div>
                          <h4>{service.nama_layanan}</h4>
                          <p>{cms?.shortDescription || service.deskripsi || "Pelajari persyaratan dan ajukan melalui Portal Pelayanan Masyarakat."}</p>
                          {service.perlu_verifikasi_rt_rw && <span className="village-information-service-card__tag"><MapPinned size={13} /> Memerlukan verifikasi wilayah</span>}
                          <div className="village-information-service-card__facts">
                            <span>{service.persyaratan?.length || 0} persyaratan terdaftar</span>
                            {service.dokumen_akan_diterbitkan?.length ? <span>{service.dokumen_akan_diterbitkan.length} dokumen keluaran</span> : null}
                          </div>
                          {service.persyaratan?.length ? (
                            <details>
                              <summary>Lihat dokumen yang perlu disiapkan</summary>
                              <ul>
                                {service.persyaratan.map((requirement) => (
                                  <li key={requirement.id}>
                                    <strong>{requirement.nama_persyaratan}</strong>
                                    <small>{requirement.wajib ? "Wajib" : "Kondisional"} · {requirement.format_diizinkan?.join(", ").toUpperCase() || "Format mengikuti petunjuk layanan"} · Maks. {requirement.ukuran_maksimum_mb || 5} MB</small>
                                    {requirement.uraian && <p>{requirement.uraian}</p>}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          ) : null}
                          {cms?.steps?.length ? (
                            <details>
                              <summary>Langkah pelayanan</summary>
                              <ol>{cms.steps.map((step, index) => <li key={index}><strong>{step.title || "Langkah " + (index + 1)}</strong>{step.description && <p>{step.description}</p>}</li>)}</ol>
                            </details>
                          ) : null}
                          {service.dokumen_akan_diterbitkan?.length ? (
                            <details>
                              <summary>Dokumen keluaran</summary>
                              <ul>{service.dokumen_akan_diterbitkan.map((document) => <li key={document.id}><strong>{document.nama_templat}</strong><small>{document.wajib ? "Dokumen wajib dalam paket" : "Dokumen opsional dalam paket"}</small></li>)}</ul>
                            </details>
                          ) : null}
                          <Link href="/pelayanan">Ajukan layanan ini <ArrowRight size={15} /></Link>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="village-information-empty"><FileText size={25} /><h3>Katalog belum memiliki layanan yang ditampilkan</h3><p>Jenis layanan akan muncul setelah diaktifkan pada Dashboard Perangkat Desa.</p></div>
          )}
        </section>

        {contentServices.length ? (
          <section className="village-information-section">
            <div className="village-information-heading">
              <span className="eyebrow">PENJELASAN LAYANAN</span>
              <h2>Informasi tambahan dari pemerintah desa</h2>
              <p>Konten yang diterbitkan melalui CMS untuk membantu masyarakat memahami layanan.</p>
            </div>
            <div className="village-information-guides">
              {contentServices.map((service) => (
                <article key={service._id}>
                  <h3>{service.title}</h3>
                  {service.shortDescription && <p>{service.shortDescription}</p>}
                  {service.requirements?.length ? <div><strong>Persyaratan umum</strong><ul>{service.requirements.map((requirement, index) => <li key={index}>{requirement}</li>)}</ul></div> : null}
                  {service.serviceTime && <p><strong>Waktu:</strong> {service.serviceTime}</p>}
                  {service.feeInfo && <p><strong>Biaya:</strong> {service.feeInfo}</p>}
                  {service.contact && <p><strong>Kontak:</strong> {service.contact}</p>}
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <section className="village-information-section">
          <div className="village-information-heading">
            <span className="eyebrow">CARA MENGAJUKAN</span>
            <h2>Bagaimana proses pelayanan berlangsung?</h2>
            <p>Ikuti langkah berikut dari pengajuan sampai dokumen selesai.</p>
          </div>
          <ol className="village-information-workflow">
            {workflow.map((step, index) => (
              <li key={step.title}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div><h3>{step.title}</h3><p>{step.description}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="village-information-section">
          <div className="village-information-heading">
            <span className="eyebrow">FITUR PORTAL MASYARAKAT</span>
            <h2>Pengajuan yang lebih mudah dan dapat dipantau</h2>
            <p>Berikut fasilitas yang tersedia pada Portal Pelayanan Masyarakat. Ketersediaan tiap layanan dan tahap pengajuannya mengikuti pengaturan layanan di dashboard perangkat desa.</p>
          </div>
          <div className="village-information-feature-grid">
            {portalFeatures.map((feature, index) => (
              <article key={feature.title}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div><h3>{feature.title}</h3><p>{feature.description}</p></div>
              </article>
            ))}
          </div>
        </section>

        <section className="village-information-section village-information-status">
          <div className="village-information-heading">
            <span className="eyebrow">PELACAKAN PERMOHONAN</span>
            <h2>Arti status permohonan</h2>
            <p>Status berikut menjelaskan perkembangan yang dapat dilihat pemohon pada ruang pribadi.</p>
          </div>
          <div className="village-information-status-grid">
            {statusDescriptions.map(([status, description]) => (
              <article key={status}>
                <BadgeCheck size={17} />
                <div><strong>{prettyStatus(status)}</strong><p>{description}</p></div>
              </article>
            ))}
          </div>
        </section>

        <section className="village-information-section village-information-security">
          <div><LockKeyhole size={24} /><h2>Jaga keamanan data pribadi</h2></div>
          <p>Masukkan data milik Anda sendiri dan gunakan dokumen yang benar. Informasi kependudukan dan status permohonan pribadi hanya dapat dibuka melalui akun pemohon atau mekanisme pengaitan identitas yang diverifikasi petugas. Jangan membagikan tautan masuk atau dokumen pribadi kepada orang lain.</p>
        </section>

        <section className="village-information-cta">
          <div><UploadCloud size={23} /><span className="eyebrow">SIAP MENGAJUKAN?</span><h2>Mulai permohonan dari portal resmi.</h2><p>Portal menampilkan formulir, persyaratan, dan paket surat sesuai layanan yang dipilih.</p></div>
          <Link href="/pelayanan">Masuk ke Layanan Online <ArrowRight size={17} /></Link>
        </section>
      </div>
    </main>
  );
}
