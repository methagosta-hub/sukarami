import { SkyMotif } from "../publik/public-theme";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Compass } from "lucide-react";
import type { HomepageContent } from "@/types/sanity";
import { IkonDesa } from "../publik/ikon-desa";

export function BagianHero({ data, shortcuts }: {
  data?: HomepageContent["hero"];
  shortcuts: { profile: boolean; statistics: boolean; gallery: boolean };
}) {
  const title = data?.headline || "Desa Sukarami";
  return (
    <>
      <section className="story-cover" id="beranda">
        <picture>
          <source media="(max-width: 700px)" srcSet="/themes/sukarami/pagi.webp" />
          {/* Art direction uses a separate portrait composition. */}
          <img src="/themes/sukarami/panorama.webp" alt="" fetchPriority="high" />
        </picture>
        <SkyMotif />
        <div className="cover-copy">
          <p className="cover-label">{data?.eyebrow || "Portal resmi Pemerintah Desa"}</p>
          <h1>{/^desa\s/i.test(title.trim()) && <small>Selamat Datang di</small>}{title}</h1>
          {!data?.subheadline && <p className="cover-tagline">Desa Ceria, Sejuta Cerita.</p>}
          <p className="cover-description">{data?.subheadline || "Bersama membangun desa yang ramah, kreatif, harmonis, dan penuh harapan untuk generasi masa depan."}</p>
          <div className="cover-actions">
            <Link href={data?.primaryButtonUrl || (shortcuts.profile ? "#profil" : "/profil-desa")}><Compass size={19} />{data?.primaryButtonLabel || "Jelajahi Desa"}</Link>
            <Link href={data?.secondaryButtonUrl || "/pelayanan"}><IkonDesa name="letter" size={24} />{data?.secondaryButtonLabel || "Layanan Masyarakat"}</Link>
          </div>
        </div>
      </section>
      <nav className="village-shortcuts container" aria-label="Sorotan beranda">
        {shortcuts.statistics && (
          <Link href="#statistik-desa">
            <span className="village-shortcuts__icon"><IkonDesa name="chart" size={44} /></span>
            <span><strong>Desa dalam angka</strong><small>Ringkasan data kependudukan</small></span>
            <ArrowDown size={17} aria-hidden="true" />
          </Link>
        )}
        <Link href="/berita">
          <span className="village-shortcuts__icon"><IkonDesa name="book" size={44} /></span>
          <span><strong>Kabar desa</strong><small>Berita dari Sukarami</small></span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
        {shortcuts.gallery && (
          <Link href="#galeri">
            <span className="village-shortcuts__icon"><IkonDesa name="camera" size={44} /></span>
            <span><strong>Galeri desa</strong><small>Dokumentasi foto dan video</small></span>
            <ArrowDown size={17} aria-hidden="true" />
          </Link>
        )}
      </nav>
    </>
  );
}
