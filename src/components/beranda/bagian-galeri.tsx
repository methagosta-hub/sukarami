import { IkonDesa } from "../publik/ikon-desa";
import { sanityImage } from "@/lib/sanity";
import { JudulBagian } from "@/components/ui/judul-bagian";
import type { HomepageContent } from "@/types/sanity";

export function BagianGaleri({ data }: { data?: HomepageContent["gallery"] }) {
  return (
    <section className="section gallery-section" id="galeri">
      <div className="container">
        <JudulBagian label="DOKUMENTASI DESA" judul="Galeri Foto & Video" deskripsi="Dokumentasi kegiatan dan perkembangan Desa Sukarami." />
        {data?.length ? (
          <div className="gallery-grid">
            {data.map((item) => {
              const image = item.image ? sanityImage(item.image, 640) : "";
              return (
                <article className="gallery-card" key={item._id}>
                  {image ? (
                    // Sanity menyediakan sumber gambar yang sudah dioptimalkan.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image} alt={item.alt || item.title} loading="lazy" decoding="async" />
                  ) : item.videoUrl ? (
                    <a href={item.videoUrl} target="_blank" rel="noreferrer" className="gallery-card__video">Tonton dokumentasi video ↗</a>
                  ) : null}
                  <div>
                    <span>{item.category || "Dokumentasi"}</span>
                    <h3>{item.title}</h3>
                    {item.description && <p>{item.description}</p>}
                    {item.credit && <small>{item.credit}</small>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="public-archive__empty">
            <span><IkonDesa name="camera" size={54} /></span>
            <h3>Belum ada dokumentasi</h3>
            <p>Foto dan video akan muncul setelah diterbitkan.</p>
          </div>
        )}
      </div>
    </section>
  );
}
