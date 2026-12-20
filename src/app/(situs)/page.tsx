import type { ReactNode } from "react";
import { Fragment } from "react";
import { BagianAjakan } from "@/components/beranda/bagian-ajakan";
import { BagianBerita } from "@/components/beranda/bagian-berita";
import { BagianDokumen } from "@/components/beranda/bagian-dokumen";
import { BagianHero } from "@/components/beranda/bagian-hero";
import { BagianGaleri } from "@/components/beranda/bagian-galeri";
import { BagianIndikatorCMS } from "@/components/beranda/bagian-indikator-cms";
import { BagianLayanan } from "@/components/beranda/bagian-layanan";
import { BagianPemerintahan } from "@/components/beranda/bagian-pemerintahan";
import { BagianPengantarBeranda } from "@/components/beranda/bagian-pengantar";
import { BagianProfil } from "@/components/beranda/bagian-profil";
import { BagianStatistik } from "@/components/beranda/bagian-statistik";
import { BagianTokoh } from "@/components/beranda/bagian-tokoh";
import { getHomepageContent, sanityImage } from "@/lib/sanity";
import { getStatistikDemografiDesa } from "@/lib/statistik-desa";

export const dynamic = "force-dynamic";

const DEFAULT_SECTION_ORDER = [
  "hero",
  "welcome",
  "statistics",
  "services",
  "profile",
  "government",
  "figures",
  "news",
  "gallery",
  "documents",
  "cta",
] as const;

type SectionKey = (typeof DEFAULT_SECTION_ORDER)[number];

export default async function HalamanUtama() {
  const [content, statistikDemografi] = await Promise.all([
    getHomepageContent(),
    getStatistikDemografiDesa(),
  ]);

  const configured = (content?.homePage?.sections ?? [])
    .filter((section) => DEFAULT_SECTION_ORDER.includes(section.sectionKey as SectionKey));
  const configuredKeys = configured.map((section) => section.sectionKey as SectionKey);
  const orderedKeys = [
    ...configuredKeys.filter((key, index) => configuredKeys.indexOf(key) === index),
    ...DEFAULT_SECTION_ORDER.filter((key) => !configuredKeys.includes(key)),
  ];
  const visibility = new Map(configured.map((section) => [section.sectionKey, section.visible !== false]));

  const panorama = content?.hero?.backgroundImage ?? content?.profile?.coverImage;
  const sections: Record<SectionKey, ReactNode> = {
    hero: <BagianHero data={content?.hero} shortcuts={{
      statistics: visibility.get("statistics") !== false,
      gallery: visibility.get("gallery") !== false,
    }} />,
    welcome: <BagianPengantarBeranda data={content?.homePage} primaryHeading={visibility.get("hero") === false} />,
    statistics: (
      <>
        <BagianStatistik demographic={statistikDemografi} backgroundUrl={panorama ? sanityImage(panorama, 1600) : undefined} />
        <BagianIndikatorCMS data={content?.statistics} />
      </>
    ),
    services: <BagianLayanan data={content?.services} />,
    profile: <BagianProfil data={content?.profile} />,
    government: <BagianPemerintahan data={content?.members} />,
    figures: <BagianTokoh data={content?.figures} />,
    news: <BagianBerita data={content?.news} announcements={content?.announcements} activities={content?.activities} />,
    gallery: <BagianGaleri data={content?.gallery} />,
    documents: <BagianDokumen data={content?.documents} />,
    cta: <BagianAjakan data={content?.cta} />,
  };

  return (
    <main className="village-home">
      {visibility.get("hero") === false && (visibility.get("welcome") === false || !content?.homePage?.pageTitle) && <h1 className="sr-only">Desa Sukarami</h1>}
      {orderedKeys.map((key) => visibility.get(key) === false ? null : (
        <Fragment key={key}>{sections[key]}</Fragment>
      ))}
    </main>
  );
}
