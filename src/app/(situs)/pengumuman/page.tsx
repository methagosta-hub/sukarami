import type { Metadata } from "next";
import { HalamanDaftarKonten } from "@/components/publik/halaman-daftar-konten";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const metadata: Metadata = {
  title: "Pengumuman Resmi",
  description: "Pengumuman dan informasi resmi Pemerintah Desa Sukarami.",
};
export const revalidate = 60;

type Announcement = {
  title: string;
  slug?: { current?: string };
  summary?: string;
  priority?: string;
  publishedAt?: string;
  coverImage?: unknown;
};

export default async function PengumumanArchivePage() {
  const announcements = await sanityClient.fetch<Announcement[]>(
    `*[_type == "announcement" && status == "published" && publishedAt <= now()] | order(isPinned desc, publishedAt desc)[0...100]{title,slug,summary,priority,publishedAt,coverImage}`,
  );

  const items = (announcements ?? []).flatMap((announcement) => {
    const slug = announcement.slug?.current;
    if (!slug) return [];
    return [{
      href: `/pengumuman/${slug}`,
      title: announcement.title,
      summary: announcement.summary,
      category: announcement.priority === "urgent"
        ? "Mendesak"
        : announcement.priority === "important" ? "Penting" : "Pengumuman",
      date: announcement.publishedAt,
      image: announcement.coverImage ? sanityImage(announcement.coverImage, 900) : undefined,
      imageAlt: announcement.title,
    }];
  });

  return (
    <HalamanDaftarKonten
      eyebrow="INFORMASI RESMI"
      title="Pengumuman Desa"
      description="Informasi resmi, pemberitahuan, dan pengumuman dari Pemerintah Desa Sukarami."
      items={items}
      emptyMessage="Pengumuman resmi yang telah diterbitkan akan ditampilkan di halaman ini."
    />
  );
}
