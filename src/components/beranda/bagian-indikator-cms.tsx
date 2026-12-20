import { IkonDesa } from "../publik/ikon-desa";
import { ShieldCheck } from "lucide-react";
import type { HomepageContent } from "@/types/sanity";

export function BagianIndikatorCMS({
  data,
}: {
  data?: HomepageContent["statistics"];
}) {
  if (!data?.length) return null;
  return (
    <section className="homepage-cms-metrics" aria-label="Indikator statistik terverifikasi">
      <div className="container">
        <div className="homepage-cms-metrics__heading">
          <span><IkonDesa name="chart" size={30} /> INDIKATOR RESMI DESA</span>
          <small><ShieldCheck size={14} /> Telah diverifikasi</small>
        </div>
        <div className="homepage-cms-metrics__grid">
          {data.map((item) => (
            <article key={item._id}>
              <strong>{item.displayValue || (typeof item.value === "number" ? new Intl.NumberFormat("id-ID").format(item.value) + (item.unit ? " " + item.unit : "") : item.unit || "—")}</strong>
              <span>{item.label}</span>
              <small>{item.source}{item.asOfDate ? " · " + new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(item.asOfDate)) : ""}</small>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
