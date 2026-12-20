import { IkonDesa } from "../publik/ikon-desa";
import Link from "next/link";
import { ArrowUpRight, Award } from "lucide-react";
import { sanityImage } from "@/lib/sanity";
import type { HomepageContent } from "@/types/sanity";

export function BagianTokoh({ data }: { data?: HomepageContent["figures"] }) {
  if (!data?.length) return null;
  return (
    <section className="section homepage-figures-section" id="tokoh">
      <div className="container">
        <div className="homepage-figures-heading">
          <div>
            <IkonDesa name="flower" size={42} /><span className="eyebrow">TELADAN DARI DESA</span>
            <h2>Menghargai kiprah dan keteladanan.</h2>
            <p>Mengenal sosok yang memberi kontribusi dan inspirasi bagi masyarakat Desa Sukarami.</p>
          </div>
          <Link href="/profil-tokoh">Semua profil tokoh <ArrowUpRight size={16} /></Link>
        </div>
        <div className="homepage-figures-grid">
          {data.map((figure) => {
            const slug = figure.slug?.current;
            if (!slug) return null;
            const photo = figure.photo ? sanityImage(figure.photo, 700) : "";
            return (
              <article key={figure._id} className="homepage-figure-card">
                <Link href={"/profil-tokoh/" + slug} className="homepage-figure-card__media" aria-label={figure.fullName}>
                  {photo ? <img src={photo} alt={figure.photoAlt || figure.fullName} loading="lazy" /> : <Award size={34} />}
                </Link>
                <div>
                  <span>{figure.category || "Tokoh Desa"}</span>
                  <h3><Link href={"/profil-tokoh/" + slug}>{figure.fullName}</Link></h3>
                  {figure.roleTitle && <strong>{figure.roleTitle}</strong>}
                  <p>{figure.shortBio}</p>
                  <Link className="homepage-figure-card__link" href={"/profil-tokoh/" + slug}>Kisah dan kontribusi <ArrowUpRight size={14} /></Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
