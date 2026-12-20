import { IkonDesa } from "../publik/ikon-desa";
import Link from "next/link";
import { ArrowUpRight, BookOpenText, FileBadge, FolderOpen, LockKeyhole } from "lucide-react";
import { JudulBagian } from "@/components/ui/judul-bagian";
import type { HomepageContent } from "@/types/sanity";

const kelompokDokumen = [
  {ikon: BookOpenText, judul: "Peraturan Desa", deskripsi: "Peraturan desa yang telah ditetapkan dan dapat diakses oleh publik.", kode: "01 / REGULASI"},
  {ikon: FileBadge, judul: "Keputusan Kepala Desa", deskripsi: "Informasi keputusan kepala desa yang telah disetujui untuk dipublikasikan.", kode: "02 / KEPUTUSAN"},
  {ikon: FolderOpen, judul: "Dokumen Publik", deskripsi: "Dokumen dan laporan desa yang tersedia sesuai ketentuan keterbukaan informasi.", kode: "03 / ARSIP PUBLIK"},
];

export function BagianDokumen({data}: {data?: HomepageContent["documents"]}) {
  const items = data?.length ? data.map((item, index) => ({id: item._id, judul: item.title, deskripsi: item.description || item.documentNumber || item.category || "Dokumen publik desa", kode: item.category || "DOKUMEN PUBLIK", href: item.file?.asset?.url || "/informasi", icon: index % 2 === 0 ? BookOpenText : FileBadge})) : kelompokDokumen.map((item) => ({id: item.kode, judul: item.judul, deskripsi: item.deskripsi, kode: item.kode, href: "#kontak", icon: item.ikon}));
  return (
    <section className="section documents-section" id="dokumen">
      <div className="container">
        <div className="documents-heading">
          <JudulBagian label="TRANSPARANSI DAN PRODUK HUKUM" judul="Informasi publik, dalam jangkauan." deskripsi="Temukan dokumen resmi desa. Hanya dokumen yang telah diverifikasi dan dinyatakan terbuka untuk publik yang akan ditampilkan." />
          <div className="documents-privacy"><LockKeyhole size={16} /> Publikasi terverifikasi</div>
        </div>
        <div className="documents-grid">
          {items.map((dokumen,index) => {
            const Ikon = dokumen.icon;
            return <article className="document-card" key={dokumen.id}>
              <div className="document-card__top"><span className="document-card__icon">{index % 3 === 1 ? <Ikon size={32} strokeWidth={1.6} /> : <IkonDesa name={index % 3 ? "folder" : "book"} size={42} />}</span><span className="document-card__code">{dokumen.kode}</span></div>
              <h3>{dokumen.judul}</h3><p>{dokumen.deskripsi}</p>
              <div className="document-card__bottom"><span>Dokumen publik resmi</span><Link href={dokumen.href} target={dokumen.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" aria-label={`Buka ${dokumen.judul}`}><ArrowUpRight size={17} /></Link></div>
            </article>
          })}
        </div>
      </div>
    </section>
  );
}
