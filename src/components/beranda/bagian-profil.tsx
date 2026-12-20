import { IkonDesa } from "../publik/ikon-desa";
import Link from "next/link";
import { ArrowRight, Check, Landmark, MapPin, Sprout } from "lucide-react";
import { JudulBagian } from "@/components/ui/judul-bagian";
import type { HomepageContent } from "@/types/sanity";
import { sanityImage } from "@/lib/sanity";

const fokusProfil = ["Sejarah, visi, dan misi desa", "Kondisi wilayah dan potensi desa", "Pemerintahan serta kelembagaan desa"];

export function BagianProfil({data}: {data?: HomepageContent["profile"]}) {
  const cover = data?.coverImage ? sanityImage(data.coverImage, 1000) : "";
  return (
    <section className="section profile-section" id="profil">
      <div className="container profile-grid">
        <div className="profile-visual">
          <div className="profile-visual__backdrop" />
          <div className="profile-card" style={cover ? {backgroundImage: `linear-gradient(180deg, rgba(14,35,29,.12), rgba(14,35,29,.82)), url("${cover}")`, backgroundSize: "cover", backgroundPosition: "center"} : undefined}>
            <div className="profile-card__top"><span className="profile-card__tag">TENTANG KAMI</span><span className="profile-card__symbol"><Landmark size={22} strokeWidth={1.5} /></span></div>
            <div className="profile-card__monogram"><IkonDesa name="map" size={108} /></div>
            <div className="profile-card__bottom"><span>DESA SUKARAMI</span><span>KECAMATAN SEKAYU</span></div>
          </div>
          <div className="profile-coordinate"><MapPin size={16} /><span>Musi Banyuasin, Sumatera Selatan</span></div>
          <div className="profile-visual__leaf"><Sprout size={64} strokeWidth={0.9} /></div>
        </div>
        <div className="profile-copy">
          <JudulBagian label="MENGENAL Sukarami" judul={data?.title || "Tumbuh bersama, melayani dengan terbuka."} deskripsi={data?.shortDescription || "Website ini menjadi ruang bagi masyarakat untuk mengenal Desa Sukarami, mengikuti informasi pemerintahan, serta mengetahui program dan pelayanan yang tersedia."} />
          <p className="profile-copy__detail">Informasi profil, sejarah, kondisi wilayah, potensi, serta struktur pemerintahan disajikan berdasarkan data resmi yang telah diverifikasi oleh pemerintah desa.</p>
          <ul className="profile-checklist">{fokusProfil.map((item) => <li key={item}><span><Check size={14} /></span>{item}</li>)}</ul>
          <Link href="/profil-desa" className="button button--outline">Kenali lebih dekat <ArrowRight size={17} /></Link>
        </div>
      </div>
    </section>
  );
}
