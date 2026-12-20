import { IkonDesa } from "../publik/ikon-desa";
import type { HomepageContent } from "@/types/sanity";

export function BagianPengantarBeranda({
  data,
  primaryHeading,
}: {
  data?: HomepageContent["homePage"];
  primaryHeading: boolean;
}) {
  if (!data?.pageTitle && !data?.introText) return null;
  const Heading = primaryHeading ? "h1" : "h2";
  return (
    <section className="homepage-welcome-section">
      <div className="container">
        <IkonDesa name="home" size={114} />
        <div><span className="eyebrow">SELAMAT DATANG DI WEBSITE RESMI DESA Sukarami</span>
        {data.pageTitle && <Heading>{data.pageTitle}</Heading>}
        {data.introText && <p>{data.introText}</p>}</div>
      </div>
    </section>
  );
}
