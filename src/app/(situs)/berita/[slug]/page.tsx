import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PortableText, type PortableTextComponents } from "@portabletext/react";
import { ArrowLeft, CalendarDays, MapPin, Newspaper } from "lucide-react";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const revalidate = 60;

type GalleryItem = {
  _key?: string;
  alt?: string;
  caption?: string;
  credit?: string;
  image?: unknown;
};

type Article = {
  _id: string;
  headline: string;
  deck?: string;
  summary?: string;
  slug: { current: string };
  category?: string;
  authorName?: string;
  authorRole?: string;
  editorName?: string;
  dateline?: string;
  coverImage?: unknown;
  coverAlt?: string;
  coverCaption?: string;
  coverCredit?: string;
  body?: unknown[];
  publishedAt?: string;
  updatedAtEditorial?: string;
  location?: string;
  eventDate?: string;
  gallery?: GalleryItem[];
  videoUrl?: string;
};

async function getArticle(slug: string) {
  return sanityClient.fetch<Article | null>(
    `*[_type == "newsArticle" && slug.current == $slug && status == "published" && publishedAt <= now()][0]{_id,headline,deck,summary,slug,category,authorName,authorRole,editorName,dateline,coverImage,coverAlt,coverCaption,coverCredit,body,publishedAt,updatedAtEditorial,location,eventDate,gallery[]{_key,alt,caption,credit,image},videoUrl}`,
    { slug },
  );
}

function dateText(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) return { title: "Berita tidak ditemukan | Desa Sukarami" };

  return {
    title: `${article.headline} | Desa Sukarami`,
    description: article.summary || article.deck || `Berita resmi Pemerintah Desa Sukarami: ${article.headline}`,
    openGraph: {
      title: article.headline,
      description: article.summary || article.deck || "",
      images: article.coverImage ? [{ url: sanityImage(article.coverImage, 1200) }] : [],
    },
  };
}

const portableComponents: PortableTextComponents = {
  types: {
    imageWithCaption: ({ value }) => {
      const image = value as unknown as {
        image?: unknown;
        alt?: string;
        caption?: string;
        credit?: string;
      };
      return (
        <figure className="article-inline-figure">
          {Boolean(image.image) && <img src={sanityImage(image.image, 1100)} alt={image.alt || image.caption || "Foto berita"} />}
          {(image.caption || image.credit) && (
            <figcaption>{image.caption}{image.credit && <span>{image.credit}</span>}</figcaption>
          )}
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
      return (
        <a
          href={link.href}
          target={link.openInNewTab ? "_blank" : undefined}
          rel={link.openInNewTab ? "noreferrer noopener" : undefined}
        >
          {children}
        </a>
      );
    },
  },
};

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();

  const cover = article.coverImage ? sanityImage(article.coverImage, 1600) : "";

  return (
    <main className="article-page">
      <div className="container article-container">
        <Link href="/berita" className="article-back"><ArrowLeft size={16} /> Kembali ke berita</Link>
        <article className="article-layout">
          <header className="article-header">
            <div className="article-kicker"><Newspaper size={15} />{article.category || "BERITA DESA"}</div>
            <h1>{article.headline}</h1>
            {article.deck && <p className="article-deck">{article.deck}</p>}
            {article.summary && <p className="article-summary">{article.summary}</p>}
            <div className="article-meta">
              <span><CalendarDays size={15} />{dateText(article.publishedAt)}</span>
              {article.dateline && <span><MapPin size={15} />{article.dateline}</span>}
              <span>Oleh <strong>{article.authorName || "Redaksi Desa"}</strong>{article.authorRole ? ` · ${article.authorRole}` : ""}</span>
            </div>
          </header>

          {cover && (
            <figure className="article-cover">
              <img src={cover} alt={article.coverAlt || article.headline} />
              {(article.coverCaption || article.coverCredit) && (
                <figcaption>{article.coverCaption}{article.coverCredit && <span>Kredit foto: {article.coverCredit}</span>}</figcaption>
              )}
            </figure>
          )}

          <div className="article-content">
            {article.body?.length
              ? <PortableText value={article.body as never[]} components={portableComponents} />
              : <p>Naskah berita belum tersedia.</p>}
          </div>

          {article.gallery?.length ? (
            <section className="article-gallery">
              <h2>Dokumentasi kegiatan</h2>
              <div>
                {article.gallery.map((item, index) => (
                  <figure key={item._key || index}>
                    {Boolean(item.image) && <img src={sanityImage(item.image, 900)} alt={item.alt || item.caption || "Dokumentasi berita"} />}
                    {(item.caption || item.credit) && <figcaption>{item.caption}{item.credit && <span>{item.credit}</span>}</figcaption>}
                  </figure>
                ))}
              </div>
            </section>
          ) : null}

          {article.videoUrl && <p className="article-video"><a href={article.videoUrl} target="_blank" rel="noreferrer">Tonton video terkait ↗</a></p>}
          <footer className="article-endnote">
            {article.editorName && <span>Disunting oleh {article.editorName}</span>}
            {article.updatedAtEditorial && <span>Diperbarui {dateText(article.updatedAtEditorial)}</span>}
            <span>Website Resmi Pemerintah Desa Sukarami</span>
          </footer>
        </article>
      </div>
    </main>
  );
}
