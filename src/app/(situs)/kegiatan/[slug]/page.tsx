import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PortableText } from "@portabletext/react";
import { ArrowLeft, CalendarDays, MapPin, Users } from "lucide-react";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const revalidate = 60;

type ActivityGalleryItem = {
  _key?: string;
  alt?: string;
  caption?: string;
  credit?: string;
  image?: unknown;
};

type Activity = {
  _id: string;
  title: string;
  slug?: { current?: string };
  category?: string;
  description?: unknown[];
  startAt?: string;
  endAt?: string;
  location?: string;
  organizer?: string;
  coverImage?: unknown;
  gallery?: ActivityGalleryItem[];
  registrationUrl?: string;
  status?: string;
};

async function getItem(slug: string) {
  return sanityClient.fetch<Activity | null>(
    `*[_type == "villageActivity" && slug.current == $slug && status in ["upcoming","ongoing","completed"]][0]{_id,title,slug,category,description,startAt,endAt,location,organizer,coverImage,gallery[]{_key,alt,caption,credit,image},registrationUrl,status}`,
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
    title: item ? `${item.title} | Kegiatan Desa Sukarami` : "Kegiatan tidak ditemukan",
    description: `Agenda dan dokumentasi kegiatan Desa Sukarami${item?.title ? `: ${item.title}` : "."}`,
  };
}

function dateLabel(value?: string) {
  if (!value) return "Waktu belum ditentukan";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Waktu belum ditentukan";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short" }).format(date);
}

export default async function KegiatanPage({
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
        <Link href="/kegiatan" className="article-back"><ArrowLeft size={16} /> Kembali ke kegiatan</Link>
        <article className="article-layout">
          <header className="article-header">
            <div className="article-kicker"><CalendarDays size={15} /> KEGIATAN DESA · {item.category || "AGENDA"}</div>
            <h1>{item.title}</h1>
            <div className="article-meta">
              <span><CalendarDays size={15} />{dateLabel(item.startAt)}</span>
              {item.location && <span><MapPin size={15} />{item.location}</span>}
              {item.organizer && <span><Users size={15} />{item.organizer}</span>}
            </div>
          </header>

          {Boolean(item.coverImage) && <figure className="article-cover"><img src={sanityImage(item.coverImage, 1500)} alt={item.title} /></figure>}
          <div className="article-content">
            {item.description?.length ? <PortableText value={item.description as never[]} /> : <p>Deskripsi kegiatan belum tersedia.</p>}
          </div>

          {item.gallery?.length ? (
            <section className="article-gallery">
              <h2>Dokumentasi kegiatan</h2>
              <div>
                {item.gallery.map((photo, index) => (
                  <figure key={photo._key || index}>
                    {Boolean(photo.image) && <img src={sanityImage(photo.image, 900)} alt={photo.alt || photo.caption || item.title} />}
                    {(photo.caption || photo.credit) && <figcaption>{photo.caption}{photo.credit && <span>{photo.credit}</span>}</figcaption>}
                  </figure>
                ))}
              </div>
            </section>
          ) : null}

          {item.registrationUrl && <p className="article-video"><a href={item.registrationUrl} target="_blank" rel="noreferrer">Informasi / pendaftaran kegiatan ↗</a></p>}
          <footer className="article-endnote">
            <span>Website Resmi Pemerintah Desa Sukarami</span>
            {item.endAt && <span>Selesai: {dateLabel(item.endAt)}</span>}
          </footer>
        </article>
      </div>
    </main>
  );
}
