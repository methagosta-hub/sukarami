import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, ChartNoAxesColumnIncreasing, Images, MapPin, Newspaper, ShieldCheck } from "lucide-react";
import type { HomepageContent } from "@/types/sanity";
import { sanityImage } from "@/lib/sanity";

export function BagianHero({ data, shortcuts }: {
  data?: HomepageContent["hero"];
  shortcuts: { statistics: boolean; gallery: boolean };
}) {
  const headline = data?.headline || "Membangun desa,\nmelayani masyarakat.";
  const background = data?.backgroundImage;

  return (
    <>
      <section className="village-hero container" id="beranda">
        <div className="village-hero__visual" aria-hidden={!background || !data?.backgroundAlt} data-photo={Boolean(background)}>
          {background ? (
            <>
              {/* Sanity mengirim ukuran dan format gambar sesuai perangkat. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sanityImage(background, 1280)}
                srcSet={[640, 960, 1280, 1920].map((width) => `${sanityImage(background, width)} ${width}w`).join(", ")}
                sizes="(max-width: 1232px) 100vw, 1232px"
                alt={data?.backgroundAlt || ""}
                fetchPriority="high"
                style={{ objectPosition: data?.backgroundPosition || "center 20%" }}
              />
              <span className="village-hero__shade" style={{ opacity: (data?.overlayOpacity ?? 55) / 100 }} />
            </>
          ) : (
            <div className="village-hero__art">
              <div className="village-hero__orb" />
              <div className="village-hero__ribbon" />
            </div>
          )}
        </div>
        <div className="village-hero__copy">
          <p className="village-hero__eyebrow"><ShieldCheck size={15} aria-hidden="true" /> {data?.eyebrow || "Website resmi Pemerintah Desa"}</p>
          <h1>{headline.split("\n").map((line, index) => (
            <span key={index} className={index === 1 ? "village-hero__accent" : undefined}>
              {index > 0 && <br />}{line}
            </span>
          ))}</h1>
          <p className="village-hero__description">
            {data?.subheadline || "Selamat datang di portal resmi Desa Sukarami. Temukan informasi pemerintahan, pelayanan masyarakat, potensi desa, dan kabar terbaru dalam satu tempat."}
          </p>
          <div className="village-hero__actions">
            <Link href={data?.primaryButtonUrl || "#layanan"} className="village-action village-action--primary">{data?.primaryButtonLabel || "Jelajahi Layanan"} <ArrowRight size={17} /></Link>
            <Link href={data?.secondaryButtonUrl || "#profil"} className="village-action village-action--glass">{data?.secondaryButtonLabel || "Mengenal Desa"}</Link>
          </div>
        </div>
        <div className="village-hero__location">
          <MapPin size={19} aria-hidden="true" />
          <div><strong>Desa Sukarami</strong><span>Kecamatan Sekayu · Musi Banyuasin</span></div>
        </div>
      </section>
      <nav className="village-shortcuts container" aria-label="Sorotan beranda">
        {shortcuts.statistics && (
          <Link href="#statistik-desa">
            <span className="village-shortcuts__icon"><ChartNoAxesColumnIncreasing size={22} aria-hidden="true" /></span>
            <span><strong>Desa dalam angka</strong><small>Ringkasan data kependudukan</small></span>
            <ArrowDown size={17} aria-hidden="true" />
          </Link>
        )}
        <Link href="/berita">
          <span className="village-shortcuts__icon"><Newspaper size={22} aria-hidden="true" /></span>
          <span><strong>Kabar desa</strong><small>Berita dari Sukarami</small></span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
        {shortcuts.gallery && (
          <Link href="#galeri">
            <span className="village-shortcuts__icon"><Images size={22} aria-hidden="true" /></span>
            <span><strong>Galeri desa</strong><small>Dokumentasi foto dan video</small></span>
            <ArrowDown size={17} aria-hidden="true" />
          </Link>
        )}
      </nav>
    </>
  );
}
