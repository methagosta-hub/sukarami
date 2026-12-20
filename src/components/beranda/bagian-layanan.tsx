import { IkonDesa } from "../publik/ikon-desa";
import Link from "next/link";
import { ArrowUpRight, FileText, Users, House, HeartHandshake, BriefcaseBusiness, ClipboardList, MessageCircle, SearchCheck, BookOpen } from "lucide-react";
import { daftarLayanan } from "@/data/layanan";
import { JudulBagian } from "@/components/ui/judul-bagian";
import type { HomepageContent } from "@/types/sanity";

const iconMap = { "file-text": FileText, users: Users, house: House, "heart-handshake": HeartHandshake, briefcase: BriefcaseBusiness, "clipboard-list": ClipboardList, "message-circle": MessageCircle, "search-check": SearchCheck, "book-open": BookOpen };

export function BagianLayanan({data}: {data?: HomepageContent["services"]}) {
  const items = data?.length
    ? data.map((item, index) => ({id: item._id, nomor: String(index + 1).padStart(2, "0"), judul: item.title, deskripsi: item.shortDescription || "", tujuan: item.externalUrl || "/pelayanan", labelTautan: "Informasi layanan", iconName: item.iconName || "file-text"}))
    : daftarLayanan.map((item) => ({id: item.nomor, nomor: item.nomor, judul: item.judul, deskripsi: item.deskripsi, tujuan: item.tujuan, labelTautan: item.labelTautan, iconName: ""}));
  return (
    <section className="section services-section" id="layanan">
      <div className="container">
        <JudulBagian label="LAYANAN UNTUK MASYARAKAT" judul="Urusan desa, lebih mudah dijangkau." deskripsi="Mulai dari informasi administrasi hingga penyampaian aspirasi. Temukan jalur layanan dan persyaratan yang Anda perlukan."
          sisiKanan={<span className="section-note"><span className="status-dot" />Pusat informasi pelayanan</span>} />
        <div className="services-grid">
          {items.map((layanan,index) => {
            const Ikon = (layanan.iconName ? iconMap[layanan.iconName as keyof typeof iconMap] : undefined) || FileText;
            return <article className="service-card" key={layanan.id}>
              <div className="service-card__top"><span className="service-card__number">{layanan.nomor}</span><span className="service-card__icon">{layanan.iconName ? <Ikon size={32} strokeWidth={1.7} /> : <IkonDesa name={ (["letter","people","home","folder"] as const)[index % 4]} size={48} />}</span></div>
              <h3>{layanan.judul}</h3><p>{layanan.deskripsi}</p>
              <Link href={layanan.tujuan} className="service-card__link">{layanan.labelTautan}<ArrowUpRight size={16} strokeWidth={1.8} /></Link>
            </article>
          })}
        </div>
        <p className="services-footnote">* Ketersediaan layanan digital dan kanal pengajuan akan diinformasikan setelah ditetapkan oleh Pemerintah Desa.</p>
      </div>
    </section>
  );
}
