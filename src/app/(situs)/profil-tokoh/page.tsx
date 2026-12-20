import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Award, BookOpen } from "lucide-react";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const metadata: Metadata = {
  title: "Profil Tokoh Desa",
  description: "Mengenal tokoh masyarakat, agama, adat, pendidikan, perempuan, dan pemuda yang memberi teladan bagi Desa Sukarami.",
};
export const revalidate = 60;

type Figure = {
  _id: string;
  fullName: string;
  slug?: { current?: string };
  roleTitle?: string;
  category?: string;
  shortBio?: string;
  photo?: unknown;
  photoAlt?: string;
};

export default async function ProfilTokohPage() {
  const figures = await sanityClient.fetch<Figure[]>(
    `*[_type == "villageFigure" && status == "published"] | order(order asc,fullName asc){
      _id,fullName,slug,roleTitle,category,shortBio,photo{asset->{_ref,url}},photoAlt
    }`,
  );

  return (
    <main className="village-figures-page">
      <div className="container village-figures-page__container">
        <header className="village-figures-hero">
          <span className="eyebrow">TELADAN DARI DESA</span>
          <h1>Profil Tokoh Desa Sukarami</h1>
          <p>Menghargai orang-orang yang memberi sumbangsih bagi masyarakat. Kisah, karya, dan nilai keteladanan mereka menjadi bagian dari ingatan bersama desa.</p>
        </header>

        {figures?.length ? (
          <div className="village-figures-grid">
            {figures.map((figure) => {
              const slug = figure.slug?.current;
              if (!slug) return null;
              const photo = figure.photo ? sanityImage(figure.photo, 800) : "";
              return (
                <article className="village-figure-card" key={figure._id}>
                  <Link href={"/profil-tokoh/" + slug} className="village-figure-card__photo" aria-label={"Baca profil " + figure.fullName}>
                    {photo ? <img src={photo} alt={figure.photoAlt || figure.fullName} loading="lazy" /> : <Award size={35} />}
                  </Link>
                  <div className="village-figure-card__body">
                    <span>{figure.category || "Tokoh Desa"}</span>
                    <h2><Link href={"/profil-tokoh/" + slug}>{figure.fullName}</Link></h2>
                    {figure.roleTitle && <strong>{figure.roleTitle}</strong>}
                    {figure.shortBio && <p>{figure.shortBio}</p>}
                    <Link className="village-figure-card__link" href={"/profil-tokoh/" + slug}>
                      Baca profil lengkap <ArrowUpRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="village-figures-empty">
            <BookOpen size={27} />
            <h2>Profil tokoh belum diterbitkan</h2>
            <p>Profil akan ditampilkan setelah redaksi desa menambahkan kisah tokoh dan menerbitkannya melalui Dashboard CMS.</p>
          </div>
        )}
      </div>
    </main>
  );
}
