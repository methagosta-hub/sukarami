import { IkonDesa } from "../publik/ikon-desa";
import Link from "next/link";
import { ArrowUpRight, Users } from "lucide-react";
import { BaganPemerintahan } from "@/components/publik/bagan-pemerintahan";
import type { HomepageContent } from "@/types/sanity";

export function BagianPemerintahan({
  data,
}: {
  data?: HomepageContent["members"];
}) {
  const members = data ?? [];
  return (
    <section className="section homepage-government-section" id="pemerintahan">
      <div className="container">
        <div className="homepage-government-heading">
          <div>
            <span className="eyebrow">TATA KELOLA DESA</span>
            <h2>Mengenal unsur pemerintahan Sukarami.</h2>
            <p>Susunan perangkat dan unsur kelembagaan yang telah dipublikasikan melalui CMS Pemerintah Desa.</p>
          </div>
          <Link href="/pemerintahan">Lihat struktur lengkap <ArrowUpRight size={16} /></Link>
        </div>
        <div className="homepage-government-chart">
          {members.length ? <BaganPemerintahan members={members.slice(0, 6)} /> : (
            <div className="homepage-government-empty"><IkonDesa name="home" size={66} /><strong>Struktur pemerintahan sedang disiapkan.</strong><span>Informasi akan tampil setelah diperbarui melalui CMS.</span></div>
          )}
        </div>
        <div className="homepage-government-note"><Users size={15} /> Susunan lengkap Pemerintah Desa, BPD, dan unsur kelembagaan dapat dibaca pada halaman Pemerintahan.</div>
      </div>
    </section>
  );
}
