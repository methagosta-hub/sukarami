import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PortableText } from "@portabletext/react";
import { ArrowLeft, CalendarDays, Megaphone, Paperclip } from "lucide-react";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const revalidate = 60;

type Announcement = {
  _id: string;
  title: string;
  summary?: string;
  body?: unknown[];
  coverImage?: unknown;
  announcementNumber?: string;
  issuer?: string;
  publishedAt?: string;
  validUntil?: string;
  priority?: string;
  attachmentTitle?: string;
  attachment?: { asset?: { url?: string; originalFilename?: string } };
};

async function getItem(slug: string) {
  return sanityClient.fetch<Announcement | null>(
    `*[_type == "announcement" && slug.current == $slug && status == "published" && publishedAt <= now()][0]{_id,title,slug,summary,body,coverImage,announcementNumber,issuer,publishedAt,validUntil,priority,attachmentTitle,attachment{asset->{url,originalFilename}}}`,
    { slug },
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = await getItem(slug);
  return {
    title: item ? `${item.title} | Pengumuman Desa Sukarami` : "Pengumuman tidak ditemukan",
    description: item?.summary || "Informasi resmi Pemerintah Desa Sukarami.",
  };
}

function dateLabel(value?: string) {
  if (!value) return "Tanggal tidak tersedia";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(date);
}

export default async function PengumumanPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await getItem(slug);
  if (!item) notFound();

  return (
    <main className="article-page">
      <div className="container article-container">
        <Link href="/pengumuman" className="article-back"><ArrowLeft size={16} /> Kembali ke pengumuman</Link>
        <article className="article-layout">
          <header className="article-header">
            <div className="article-kicker">
              <Megaphone size={15} /> PENGUMUMAN RESMI
              {item.priority === "urgent" ? " · MENDESAK" : item.priority === "important" ? " · PENTING" : ""}
            </div>
            <h1>{item.title}</h1>
            {item.summary && <p className="article-summary">{item.summary}</p>}
            <div className="article-meta">
              <span><CalendarDays size={15} />{dateLabel(item.publishedAt)}</span>
              {item.announcementNumber && <span>Nomor: {item.announcementNumber}</span>}
              {item.issuer && <span>Penerbit: {item.issuer}</span>}
            </div>
          </header>

          {Boolean(item.coverImage) && <figure className="article-cover"><img src={sanityImage(item.coverImage, 1400)} alt={item.title} /></figure>}
          <div className="article-content">
            {item.body?.length ? <PortableText value={item.body as never[]} /> : <p>Isi pengumuman belum tersedia.</p>}
          </div>

          {item.attachment?.asset?.url && (
            <a className="article-attachment" href={item.attachment.asset.url} target="_blank" rel="noreferrer">
              <Paperclip size={18} />
              <span>{item.attachmentTitle || item.attachment.asset.originalFilename || "Unduh lampiran"}</span>
              Unduh ↗
            </a>
          )}

          <footer className="article-endnote">
            <span>Website Resmi Pemerintah Desa Sukarami</span>
            {item.validUntil && <span>Berlaku sampai {dateLabel(item.validUntil)}</span>}
          </footer>
        </article>
      </div>
    </main>
  );
}
