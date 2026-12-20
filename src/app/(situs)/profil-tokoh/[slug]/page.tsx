import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PortableText, type PortableTextComponents } from "@portabletext/react";
import { ArrowLeft, Award, BookOpen, Quote, Sparkles } from "lucide-react";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const revalidate = 60;

type Figure = {
  _id: string;
  fullName: string;
  slug?: { current?: string };
  roleTitle?: string;
  category?: string;
  photo?: unknown;
  photoAlt?: string;
  shortBio?: string;
  biography?: unknown[];
  contributions?: unknown[];
  values?: string;
  inspirationalQuote?: string;
};

async function getFigure(slug: string) {
  return sanityClient.fetch<Figure | null>(
    `*[_type == "villageFigure" && slug.current == $slug && status == "published"][0]{
      _id,fullName,slug,roleTitle,category,photo{asset->{_ref,url}},photoAlt,
      shortBio,biography,contributions,values,inspirationalQuote
    }`,
    { slug },
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const figure = await getFigure(slug);
  if (!figure) return { title: "Profil tokoh tidak ditemukan" };
  return {
    title: figure.fullName + " | Profil Tokoh Desa Sukarami",
    description: figure.shortBio || "Kisah dan kontribusi tokoh Desa Sukarami.",
  };
}

const portableComponents: PortableTextComponents = {
  types: {
    imageWithCaption: ({ value }) => {
      const media = value as unknown as { image?: unknown; alt?: string; caption?: string; credit?: string };
      return (
        <figure className="article-inline-figure">
          {Boolean(media.image) && <img src={sanityImage(media.image, 1100)} alt={media.alt || media.caption || "Dokumentasi tokoh"} />}
          {(media.caption || media.credit) && <figcaption>{media.caption}{media.credit && <span>{media.credit}</span>}</figcaption>}
        </figure>
      );
    },
  },
  block: {
    h2: ({ children }) => <h2>{children}</h2>,
    h3: ({ children }) => <h3>{children}</h3>,
    blockquote: ({ children }) => <blockquote>{children}</blockquote>,
  },
  marks: {
    link: ({ children, value }) => {
      const link = value as unknown as { href?: string; openInNewTab?: boolean };
      return <a href={link.href} target={link.openInNewTab ? "_blank" : undefined} rel={link.openInNewTab ? "noreferrer noopener" : undefined}>{children}</a>;
    },
  },
};

export default async function ProfilTokohDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const figure = await getFigure(slug);
  if (!figure) notFound();
  const image = figure.photo ? sanityImage(figure.photo, 1500) : "";

  return (
    <main className="village-figure-detail">
      <div className="container village-figure-detail__container">
        <Link href="/profil-tokoh" className="public-archive__back"><ArrowLeft size={15} /> Kembali ke daftar tokoh</Link>
        <article>
          <header className="village-figure-detail__hero">
            {image && <div className="village-figure-detail__portrait"><img src={image} alt={figure.photoAlt || figure.fullName} /></div>}
            <div>
              <span className="eyebrow">{figure.category || "TOKOH DESA"}</span>
              <h1>{figure.fullName}</h1>
              {figure.roleTitle && <p className="village-figure-detail__role">{figure.roleTitle}</p>}
              {figure.shortBio && <p className="village-figure-detail__intro">{figure.shortBio}</p>}
            </div>
          </header>

          {figure.inspirationalQuote && (
            <blockquote className="village-figure-quote">
              <Quote size={22} />
              <p>{figure.inspirationalQuote}</p>
              <cite>{figure.fullName}</cite>
            </blockquote>
          )}

          {figure.biography?.length ? (
            <section className="village-figure-detail__section">
              <div className="village-figure-detail__section-heading"><BookOpen size={19} /><h2>Kisah hidup</h2></div>
              <div className="article-content village-profile-richtext">
                <PortableText value={figure.biography as never[]} components={portableComponents} />
              </div>
            </section>
          ) : null}

          {figure.contributions?.length ? (
            <section className="village-figure-detail__section">
              <div className="village-figure-detail__section-heading"><Award size={19} /><h2>Kontribusi untuk desa</h2></div>
              <div className="article-content village-profile-richtext">
                <PortableText value={figure.contributions as never[]} components={portableComponents} />
              </div>
            </section>
          ) : null}

          {figure.values && (
            <section className="village-figure-values">
              <div><Sparkles size={20} /><span className="eyebrow">NILAI KETELADANAN</span></div>
              <p>{figure.values}</p>
            </section>
          )}
        </article>
      </div>
    </main>
  );
}
