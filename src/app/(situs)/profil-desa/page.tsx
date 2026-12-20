import type { Metadata } from "next";
import Link from "next/link";
import { PortableText } from "@portabletext/react";
import { ArrowLeft, Landmark, MapPinned, Users } from "lucide-react";
import { sanityClient, sanityImage } from "@/lib/sanity";

export const metadata: Metadata = {
  title: "Profil Desa Sukarami",
  description: "Gambaran umum, sejarah, visi misi, kondisi geografis, potensi, dan pemerintahan Desa Sukarami.",
};
export const revalidate = 60;

type Profile = {
  title?: string;
  shortDescription?: string;
  coverImage?: unknown;
  coverAlt?: string;
  historyTitle?: string;
  history?: unknown[];
  vision?: string;
  missions?: string[];
  geographicalDescription?: unknown[];
  areaSize?: string;
  borderNorth?: string;
  borderSouth?: string;
  borderEast?: string;
  borderWest?: string;
  potentials?: Array<{ name?: string; description?: string; image?: unknown }>;
};

type Member = {
  _id: string;
  fullName: string;
  position: string;
  photo?: unknown;
  photoAlt?: string;
  shortBio?: string;
};

const portableComponents = {
  types: {
    imageWithCaption: ({ value }: { value: {
      image?: unknown; alt?: string; caption?: string; credit?: string;
    } }) => (
      <figure className="article-inline-figure">
        {Boolean(value.image) && <img src={sanityImage(value.image, 1100)} alt={value.alt || value.caption || "Foto profil desa"} />}
        {(value.caption || value.credit) && (
          <figcaption>{value.caption}{value.credit && <span>{value.credit}</span>}</figcaption>
        )}
      </figure>
    ),
  },
  block: {
    h2: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
    h3: ({ children }: { children: React.ReactNode }) => <h3>{children}</h3>,
    blockquote: ({ children }: { children: React.ReactNode }) => <blockquote>{children}</blockquote>,
  },
  marks: {
    link: ({ children, value }: { children: React.ReactNode; value?: { href?: string; openInNewTab?: boolean } }) => (
      <a href={value?.href} target={value?.openInNewTab ? "_blank" : undefined} rel={value?.openInNewTab ? "noreferrer noopener" : undefined}>
        {children}
      </a>
    ),
  },
};

export default async function ProfilDesaPage() {
  const [profile, members] = await Promise.all([
    sanityClient.fetch<Profile | null>(
      `*[_type == "villageProfile"] | order(_updatedAt desc)[0]{title,shortDescription,coverImage,coverAlt,historyTitle,history,vision,missions,geographicalDescription,areaSize,borderNorth,borderSouth,borderEast,borderWest,potentials[]{name,description,image}}`,
    ),
    sanityClient.fetch<Member[]>(
      `*[_type == "organizationMember" && isActive == true] | order(order asc,fullName asc){_id,fullName,position,photo,photoAlt,shortBio}`,
    ),
  ]);

  const cover = profile?.coverImage ? sanityImage(profile.coverImage, 1800) : "";

  return (
    <main className="village-profile-page">
      <div className="container village-profile-page__container">
        <Link href="/#profil" className="public-archive__back">
          <ArrowLeft size={15} /> Kembali ke beranda
        </Link>

        <header className="village-profile-hero">
          {cover && <div className="village-profile-hero__image" style={{ backgroundImage: `linear-gradient(90deg,rgba(15,43,34,.88),rgba(15,43,34,.36)),url("${cover}")` }} />}
          <div className="village-profile-hero__content">
            <span className="eyebrow">MENGENAL DESA KAMI</span>
            <h1>{profile?.title || "Profil Desa Sukarami"}</h1>
            <p>{profile?.shortDescription || "Informasi resmi mengenai sejarah, visi misi, wilayah, potensi, dan pemerintahan Desa Sukarami akan ditampilkan pada halaman ini."}</p>
            <span className="village-profile-hero__location"><MapPinned size={16} /> Kecamatan Sekayu · Kabupaten Musi Banyuasin</span>
          </div>
        </header>

        {profile?.history?.length ? (
          <section className="village-profile-section">
            <div className="village-profile-section__heading">
              <span className="eyebrow">LATAR BELAKANG</span>
              <h2>{profile.historyTitle || "Sejarah Desa"}</h2>
            </div>
            <div className="article-content village-profile-richtext">
              <PortableText value={profile.history as never[]} components={portableComponents as never} />
            </div>
          </section>
        ) : null}

        {(profile?.vision || profile?.missions?.length) ? (
          <section className="village-profile-vision">
            <div className="village-profile-section__heading">
              <span className="eyebrow">ARAH PEMBANGUNAN</span>
              <h2>Visi dan Misi Desa</h2>
            </div>
            {profile.vision && <div className="village-profile-vision__statement"><span>VISI</span><p>{profile.vision}</p></div>}
            {profile.missions?.length ? (
              <div className="village-profile-vision__missions">
                <h3>Misi</h3>
                <ol>{profile.missions.map((mission, index) => <li key={index}>{mission}</li>)}</ol>
              </div>
            ) : null}
          </section>
        ) : null}

        {(profile?.geographicalDescription?.length || profile?.areaSize || profile?.borderNorth || profile?.borderSouth || profile?.borderEast || profile?.borderWest) ? (
          <section className="village-profile-section">
            <div className="village-profile-section__heading">
              <span className="eyebrow">WILAYAH DESA</span>
              <h2>Kondisi Geografis</h2>
            </div>
            {profile.geographicalDescription?.length ? (
              <div className="article-content village-profile-richtext">
                <PortableText value={profile.geographicalDescription as never[]} components={portableComponents as never} />
              </div>
            ) : null}
            <div className="village-profile-geography">
              {profile.areaSize && <div><span>Luas wilayah</span><strong>{profile.areaSize}</strong></div>}
              {profile.borderNorth && <div><span>Batas utara</span><strong>{profile.borderNorth}</strong></div>}
              {profile.borderSouth && <div><span>Batas selatan</span><strong>{profile.borderSouth}</strong></div>}
              {profile.borderEast && <div><span>Batas timur</span><strong>{profile.borderEast}</strong></div>}
              {profile.borderWest && <div><span>Batas barat</span><strong>{profile.borderWest}</strong></div>}
            </div>
          </section>
        ) : null}

        {profile?.potentials?.length ? (
          <section className="village-profile-section">
            <div className="village-profile-section__heading">
              <span className="eyebrow">KEUNGGULAN WILAYAH</span>
              <h2>Potensi Desa</h2>
            </div>
            <div className="village-profile-potential-grid">
              {profile.potentials.map((potential, index) => (
                <article key={potential.name || index}>
                  {Boolean(potential.image) && <img src={sanityImage(potential.image, 800)} alt={potential.name || "Potensi Desa Sukarami"} loading="lazy" />}
                  <div><h3>{potential.name || "Potensi desa"}</h3>{potential.description && <p>{potential.description}</p>}</div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {members?.length ? (
          <section className="village-profile-section">
            <div className="village-profile-section__heading">
              <span className="eyebrow">PEMERINTAHAN DESA</span>
              <h2>Perangkat Desa</h2>
              <p>Susunan perangkat yang dipublikasikan melalui pengelolaan konten resmi desa.</p>
            </div>
            <div className="village-profile-members">
              {members.map((member) => (
                <article key={member._id}>
                  <div className="village-profile-members__photo">
                    {member.photo
                      ? <img src={sanityImage(member.photo, 500)} alt={member.photoAlt || member.fullName} loading="lazy" />
                      : <Users size={28} />}
                  </div>
                  <div><span>{member.position}</span><h3>{member.fullName}</h3>{member.shortBio && <p>{member.shortBio}</p>}</div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {!profile && !members?.length ? (
          <section className="village-profile-empty">
            <Landmark size={25} />
            <h2>Konten profil belum tersedia</h2>
            <p>Informasi profil desa akan ditampilkan setelah diterbitkan melalui pengelolaan konten website.</p>
          </section>
        ) : null}
      </div>
    </main>
  );
}
