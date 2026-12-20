import { IkonDesa } from "../publik/ikon-desa";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CalendarDays } from "lucide-react";

export type PublicArchiveItem = {
  href: string;
  title: string;
  summary?: string;
  category?: string;
  date?: string;
  image?: string;
  imageAlt?: string;
};

type Props = {
  eyebrow: string;
  title: string;
  description: string;
  items: PublicArchiveItem[];
  emptyMessage: string;
};

function dateLabel(value?: string) {
  if (!value) return "Tanggal belum tersedia";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tanggal belum tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function HalamanDaftarKonten({
  eyebrow,
  title,
  description,
  items,
  emptyMessage,
}: Props) {
  return (
    <main className="public-archive">
      <div className="container public-archive__container">
        <Link href="/" className="public-archive__back">
          <ArrowLeft size={15} /> Kembali ke beranda
        </Link>

        <header className="public-archive__header">
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
          <span className="public-archive__count">{items.length} publikasi</span>
        </header>

        {items.length ? (
          <div className="public-archive__grid">
            {items.map((item) => (
              <article className="public-archive-card" key={item.href}>
                <Link href={item.href} className="public-archive-card__media" aria-label={item.title}>
                  {item.image ? (
                    <img src={item.image} alt={item.imageAlt || item.title} loading="lazy" />
                  ) : (
                    <span className="public-archive-card__placeholder">
                      <IkonDesa name="book" size={58} />
                    </span>
                  )}
                </Link>
                <div className="public-archive-card__body">
                  <div className="public-archive-card__meta">
                    <span>{item.category || eyebrow}</span>
                    <time><CalendarDays size={13} /> {dateLabel(item.date)}</time>
                  </div>
                  <h2><Link href={item.href}>{item.title}</Link></h2>
                  <p>{item.summary || "Baca informasi lengkap dari Pemerintah Desa Sukarami."}</p>
                  <Link href={item.href} className="public-archive-card__link">
                    Baca selengkapnya <ArrowUpRight size={15} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="public-archive__empty">
            <span><IkonDesa name="book" size={58} /></span>
            <h2>Belum ada publikasi</h2>
            <p>{emptyMessage}</p>
          </div>
        )}
      </div>
    </main>
  );
}
