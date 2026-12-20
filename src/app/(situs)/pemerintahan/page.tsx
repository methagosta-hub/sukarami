import type { Metadata } from "next";
import { Users, Landmark, ShieldCheck } from "lucide-react";
import { BaganPemerintahan } from "@/components/publik/bagan-pemerintahan";
import { sanityClient, sanityImage } from "@/lib/sanity";
import type { OrganizationMember } from "@/types/sanity";

export const metadata: Metadata = {
  title: "Pemerintahan Desa",
  description: "Struktur Pemerintah Desa Sukarami, BPD, perangkat desa, dan unsur kelembagaan.",
};
export const revalidate = 60;

export default async function PemerintahanPage() {
  const members = await sanityClient.fetch<OrganizationMember[]>(
    `*[_type == "organizationMember" && isActive == true] | order(order asc,fullName asc){
      _id,fullName,position,organizationUnit,reportsToId,chartX,chartY,showInChart,
      photo{asset->{_ref,url}},photoAlt,shortBio,order,isActive
    }`,
  );

  const activeMembers = members ?? [];
  const units = Array.from(new Set(activeMembers.map((member) => member.organizationUnit || "Pemerintah Desa")));

  return (
    <main className="village-government-page">
      <div className="container village-government-page__container">
        <header className="village-government-hero">
          <span className="eyebrow">TATA KELOLA PEMERINTAHAN</span>
          <h1>Pemerintahan Desa Sukarami</h1>
          <p>Mengenal unsur Pemerintah Desa, Badan Permusyawaratan Desa, dan kelembagaan yang tercatat pada publikasi resmi desa.</p>
          <div className="village-government-hero__facts">
            <span><Landmark size={16} /> Kecamatan Sekayu</span>
            <span><Users size={16} /> {activeMembers.length} profil aktif dipublikasikan</span>
          </div>
        </header>

        <section className="village-government-section">
          <div className="village-government-section__heading">
            <div>
              <span className="eyebrow">BAGAN ORGANISASI</span>
              <h2>Struktur pemerintahan dan kelembagaan</h2>
              <p>Garis menghubungkan unsur sesuai relasi yang diatur oleh pengelola CMS. Posisi dan hubungan pada bagan dapat diperbarui melalui Dashboard CMS.</p>
            </div>
            <span className="village-government-section__verified"><ShieldCheck size={16} /> Data publikasi CMS</span>
          </div>
          <BaganPemerintahan members={activeMembers} />
        </section>

        <section className="village-government-section">
          <div className="village-government-section__heading">
            <div>
              <span className="eyebrow">UNSUR PEMERINTAHAN</span>
              <h2>Pejabat dan kelembagaan desa</h2>
              <p>Daftar nama dan jabatan yang dinyatakan aktif untuk ditampilkan kepada masyarakat.</p>
            </div>
          </div>
          {activeMembers.length ? (
            <div className="village-government-units">
              {units.map((unit) => (
                <section key={unit} className="village-government-unit">
                  <h3>{unit}</h3>
                  <div className="village-government-unit__grid">
                    {activeMembers.filter((member) => (member.organizationUnit || "Pemerintah Desa") === unit).map((member) => {
                      const photo = member.photo ? sanityImage(member.photo, 420) : "";
                      return (
                        <article key={member._id}>
                          <div className="village-government-person__photo">
                            {photo ? <img src={photo} alt={member.photoAlt || member.fullName} loading="lazy" /> : <Users size={25} />}
                          </div>
                          <div>
                            <span>{member.position}</span>
                            <h4>{member.fullName}</h4>
                            {member.shortBio && <p>{member.shortBio}</p>}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="village-government-empty">
              <Users size={28} />
              <h3>Data pemerintahan belum dipublikasikan</h3>
              <p>Nama, jabatan, dan susunan kelembagaan akan ditampilkan setelah diisi dan diaktifkan melalui CMS.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
