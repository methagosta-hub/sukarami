import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MessageCircle } from "lucide-react";
import type { HomepageContent } from "@/types/sanity";
import { sanityImage } from "@/lib/sanity";

export function BagianAjakan({data}: {data?: HomepageContent["cta"]}) {
  const background = data?.backgroundImage ? sanityImage(data.backgroundImage, 1600) : "";
  return (
    <section className="closing-section">
      <div className="container">
        <div className="closing-panel" data-cover={Boolean(background)} style={background ? {backgroundImage: `linear-gradient(90deg, rgba(13,43,34,.94), rgba(13,43,34,.68)), url("${background}")`, backgroundSize: "cover", backgroundPosition: "center"} : undefined}>
          <div className="closing-panel__pattern" aria-hidden="true" />
          <div className="closing-panel__content">
            <span className="eyebrow eyebrow--light">{data?.eyebrow || "PEMERINTAH DESA Sukarami"}</span>
            <h2>{data?.headline || "Desa yang maju dimulai dari masyarakat yang terhubung."}</h2>
            <p>{data?.description || "Sampaikan pertanyaan atau temukan informasi pelayanan melalui kanal resmi yang disediakan Pemerintah Desa Sukarami."}</p>
            <div className="closing-panel__actions">
              <Link href={data?.buttonUrl || "#layanan"} className="button button--lime">{data?.buttonLabel || "Lihat layanan"} <ArrowRight size={17} /></Link>
              <Link href="#kontak" className="closing-panel__contact"><MessageCircle size={17} /> Informasi kontak</Link>
            </div>
          </div>
          <Image className="story-plant" src="/themes/sukarami/tanam.webp" width={900} height={600} alt="" unoptimized />
        </div>
      </div>
    </section>
  );
}
