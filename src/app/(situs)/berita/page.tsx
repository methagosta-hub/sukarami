import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { CalendarDays, ChevronRight, Newspaper } from "lucide-react";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const metadata: Metadata = {
  title: "Berita Desa Sukarami",
  description: "Headline, kabar terbaru, dan informasi resmi Pemerintah Desa Sukarami.",
};
export const revalidate = 60;

type Article = {
  _id: string;
  headline: string;
  slug?: { current?: string };
  summary?: string;
  category?: string;
  authorName?: string;
  publishedAt?: string;
  coverImage?: unknown;
  coverAlt?: string;
  isFeatured?: boolean;
  isPinned?: boolean;
};

function formatDate(value?: string) {
  if (!value) return "Tanggal tidak tersedia";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function ArticleImage({ article, large = false }: { article: Article; large?: boolean }) {
  const image = article.coverImage ? sanityImage(article.coverImage, large ? 1500 : 760) : "";
  return image ? (
    <Image src={image} alt={article.coverAlt || article.headline} width={1500} height={900} unoptimized />
  ) : (
    <div className="newsroom-image-placeholder"><Newspaper size={28} /><span>BERITA DESA</span></div>
  );
}

export default async function BeritaArchivePage() {
  const articles = await sanityClient.fetch<Article[]>(
    `*[_type == "newsArticle" && status == "published" && publishedAt <= now()] | order(isFeatured desc, isPinned desc, publishedAt desc)[0...40]{
      _id,headline,slug,summary,category,authorName,publishedAt,coverImage,coverAlt,isFeatured,isPinned
    }`,
  );
  const validArticles = (articles ?? []).filter((article) => article.slug?.current);
  const lead = validArticles[0];
  const sideArticles = validArticles.slice(1, 3);
  const lowerArticles = validArticles.slice(3);

  return (
    <main className="newsroom-page">
      <div className="container newsroom-container">
        <header className="newsroom-heading">
          <div>
            <span className="newsroom-eyebrow"><Newspaper size={14} /> KABAR Sukarami</span>
            <h1>Berita Desa</h1>
            <p>Informasi, kegiatan, dan perkembangan terbaru dari Desa Sukarami.</p>
          </div>
          <span className="newsroom-count">{validArticles.length} BERITA TERBIT</span>
        </header>

        {lead ? (
          <>
            <section className="newsroom-top" aria-label="Headline berita">
              <article className="newsroom-lead">
                <Link href={`/berita/${lead.slug?.current}`} className="newsroom-lead__image">
                  <ArticleImage article={lead} large />
                  <span className="newsroom-image-shade" />
                  <span className="newsroom-lead__label">HEADLINE UTAMA</span>
                </Link>
                <div className="newsroom-lead__body">
                  <span className="newsroom-category">{lead.category || "Berita Desa"}</span>
                  <h2><Link href={`/berita/${lead.slug?.current}`}>{lead.headline}</Link></h2>
                  {lead.summary && <p>{lead.summary}</p>}
                  <div className="newsroom-meta">
                    <span><CalendarDays size={14} /> {formatDate(lead.publishedAt)}</span>
                    <span>{lead.authorName || "Redaksi Desa"}</span>
                  </div>
                  <Link className="newsroom-read-more" href={`/berita/${lead.slug?.current}`}>Baca berita lengkap <ChevronRight size={15} /></Link>
                </div>
              </article>

              <aside className="newsroom-sidebar" aria-label="Berita pilihan lainnya">
                <div className="newsroom-sidebar__heading">
                  <span>BERITA PILIHAN</span>
                  <i />
                </div>
                {sideArticles.length ? sideArticles.map((article) => (
                  <article className="newsroom-side-card" key={article._id}>
                    <Link href={`/berita/${article.slug?.current}`} className="newsroom-side-card__image">
                      <ArticleImage article={article} />
                    </Link>
                    <div>
                      <span>{article.category || "Berita Desa"} · {formatDate(article.publishedAt)}</span>
                      <h3><Link href={`/berita/${article.slug?.current}`}>{article.headline}</Link></h3>
                      {article.summary && <p>{article.summary}</p>}
                    </div>
                  </article>
                )) : (
                  <p className="newsroom-sidebar__empty">Berita lainnya akan ditampilkan di bagian ini setelah diterbitkan.</p>
                )}
                <Link className="newsroom-sidebar__archive" href="#berita-terbaru">Lihat berita terbaru <ChevronRight size={15} /></Link>
              </aside>
            </section>

            {lowerArticles.length > 0 && (
              <section className="newsroom-latest" id="berita-terbaru">
                <div className="newsroom-section-heading">
                  <div><span>UPDATE TERKINI</span><h2>Berita Terbaru</h2></div>
                  <span>DISUSUN BERDASARKAN TANGGAL TERBIT</span>
                </div>
                <div className="newsroom-grid">
                  {lowerArticles.map((article) => (
                    <article className="newsroom-card" key={article._id}>
                      <Link href={`/berita/${article.slug?.current}`} className="newsroom-card__image">
                        <ArticleImage article={article} />
                      </Link>
                      <div className="newsroom-card__body">
                        <span>{article.category || "Berita Desa"} · {formatDate(article.publishedAt)}</span>
                        <h3><Link href={`/berita/${article.slug?.current}`}>{article.headline}</Link></h3>
                        {article.summary && <p>{article.summary}</p>}
                        <Link href={`/berita/${article.slug?.current}`} className="newsroom-card__link">Selengkapnya <ChevronRight size={14} /></Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <section className="newsroom-empty">
            <Newspaper size={34} />
            <h2>Belum ada berita yang diterbitkan</h2>
            <p>Berita terbaru Desa Sukarami akan muncul di halaman ini setelah diterbitkan melalui Dashboard CMS.</p>
          </section>
        )}
      </div>
    </main>
  );
}
