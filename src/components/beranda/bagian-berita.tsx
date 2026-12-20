import { IkonDesa } from "../publik/ikon-desa";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Megaphone } from "lucide-react";
import { JudulBagian } from "@/components/ui/judul-bagian";
import { SliderBerita } from "@/components/beranda/slider-berita";
import type { HomepageContent } from "@/types/sanity";

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });

function formatDate(value?: string) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? dateFormat.format(date) : "Tanggal belum tersedia";
}

export function BagianBerita({ data, announcements, activities }: {
  data?: HomepageContent["news"];
  announcements?: HomepageContent["announcements"];
  activities?: HomepageContent["activities"];
}) {
  const lists = [
    {
      title: "Pengumuman terbaru",
      Icon: Megaphone,
      path: "/pengumuman",
      linkLabel: "Semua pengumuman",
      items: announcements?.map((item) => ({ ...item, date: item.publishedAt })),
      empty: "Belum ada pengumuman yang diterbitkan.",
    },
    {
      title: "Kegiatan desa",
      Icon: CalendarDays,
      path: "/kegiatan",
      linkLabel: "Semua kegiatan",
      items: activities?.map((item) => ({ ...item, date: item.startAt })),
      empty: "Belum ada agenda yang diterbitkan.",
    },
  ];

  return (
    <section className="section information-section" id="informasi">
      <div className="container">
        <JudulBagian
          label="KABAR DAN INFORMASI"
          judul="Tetap terhubung dengan desa."
          deskripsi="Satu tempat untuk mengikuti berita, pengumuman, dan agenda resmi Pemerintah Desa Sukarami."
        />
        <div className="village-updates">
          <div className="village-updates__lead">
            {data?.length ? <SliderBerita items={data} /> : (
              <article className="information-card">
                <span className="information-card__icon"><IkonDesa name="book" size={56} /></span>
                <div><h3>Kabar dan perkembangan Sukarami</h3><p>Berita akan tampil setelah diterbitkan melalui dashboard redaksi.</p></div>
              </article>
            )}
            <Link className="village-updates__archive" href="/berita">Semua berita <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
          {lists.map(({ title, Icon, path, linkLabel, items, empty }) => (
            <article key={path} className="village-updates__list">
              <span className="information-card__icon"><Icon size={20} aria-hidden="true" /></span>
              <h3>{title}</h3>
              {items?.length ? (
                <ul>{items.map((item) => (
                  <li key={item._id}>
                    <Link href={item.slug?.current ? `${path}/${item.slug.current}` : "#informasi"}>
                      <span>{item.title}</span><small>{formatDate(item.date)}</small>
                    </Link>
                  </li>
                ))}</ul>
              ) : <p>{empty}</p>}
              <Link className="village-updates__archive" href={path}>{linkLabel} <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
