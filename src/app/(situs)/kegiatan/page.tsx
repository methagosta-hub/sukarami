import type { Metadata } from "next";
import { HalamanDaftarKonten } from "@/components/publik/halaman-daftar-konten";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const metadata: Metadata = {
  title: "Kegiatan Desa",
  description: "Agenda dan dokumentasi kegiatan Desa Sukarami.",
};
export const revalidate = 60;

type Activity = {
  title: string;
  slug?: { current?: string };
  category?: string;
  description?: unknown[];
  startAt?: string;
  location?: string;
  coverImage?: unknown;
};

export default async function KegiatanArchivePage() {
  const activities = await sanityClient.fetch<Activity[]>(
    `*[_type == "villageActivity" && status in ["upcoming","ongoing","completed"]] | order(startAt desc)[0...100]{title,slug,category,startAt,location,coverImage}`,
  );

  const items = (activities ?? []).flatMap((activity) => {
    const slug = activity.slug?.current;
    if (!slug) return [];
    return [{
      href: `/kegiatan/${slug}`,
      title: activity.title,
      summary: activity.location ? `Lokasi: ${activity.location}` : "Agenda dan dokumentasi kegiatan desa.",
      category: activity.category,
      date: activity.startAt,
      image: activity.coverImage ? sanityImage(activity.coverImage, 900) : undefined,
      imageAlt: activity.title,
    }];
  });

  return (
    <HalamanDaftarKonten
      eyebrow="AGENDA DAN DOKUMENTASI"
      title="Kegiatan Desa Sukarami"
      description="Lihat agenda, program, dan dokumentasi kegiatan Pemerintah Desa Sukarami bersama masyarakat."
      items={items}
      emptyMessage="Agenda dan dokumentasi kegiatan yang telah dipublikasikan akan muncul di sini."
    />
  );
}
