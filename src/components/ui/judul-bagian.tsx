import type { ReactNode } from "react";

type JudulBagianProps = {
  label: string;
  judul: string;
  deskripsi?: string;
  sisiKanan?: ReactNode;
  rataTengah?: boolean;
};

export function JudulBagian({
  label,
  judul,
  deskripsi,
  sisiKanan,
  rataTengah = false,
}: JudulBagianProps) {
  return (
    <div className={`section-heading ${rataTengah ? "section-heading--center" : ""}`}>
      <div className="section-heading__copy">
        <span className="eyebrow">{label}</span>
        <h2>{judul}</h2>
        {deskripsi ? <p>{deskripsi}</p> : null}
      </div>
      {sisiKanan ? <div className="section-heading__aside">{sisiKanan}</div> : null}
    </div>
  );
}
