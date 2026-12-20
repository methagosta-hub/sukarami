import Link from "next/link";
import Image from "next/image";
import { sanityImage } from "@/lib/sanity";
import type { SanityImage } from "@/types/sanity";
import type { InstallationBrand } from "./installation-brand";
import styles from "./logo-desa.module.css";

type LogoDesaProps = {
  compact?: boolean;
  className?: string;
  variant?: "default" | "light";
  logo?: SanityImage;
  branding?: InstallationBrand;
  useVisibleLabel?: boolean;
};

export function LogoDesa({
  compact = false,
  className = "",
  variant = "default",
  logo,
  branding,
  useVisibleLabel = false,
}: LogoDesaProps) {
  const logoUrl = logo ? sanityImage(logo, 700) : "";
  const name = branding?.name || "Sukarami";

  return (
    <Link
      href="/"
      className={`brand-lockup ${compact ? "brand-lockup--compact" : ""} ${variant === "light" ? "brand-lockup--light" : ""} ${className}`}
      aria-label={useVisibleLabel ? undefined : branding ? `Beranda ${branding.name}` : "Beranda Desa Sukarami"}
    >
      {logoUrl && !branding?.musiBanyuasin ? (
        <img className="brand-lockup__image" src={logoUrl} alt={`Logo ${name}`} />
      ) : (
        <>
          {branding?.musiBanyuasin && (
            <Image className={`brand-lockup__emblem ${styles.regionalEmblem}`}
              src="/branding/musi-banyuasin-putih-transparan.svg"
              alt="Lambang Kabupaten Musi Banyuasin"
              width={48}
              height={58}
              unoptimized
            />
          )}
          <span className="brand-lockup__wordmark">
            <span className="brand-lockup__name">{name}</span>
            <span className="brand-lockup__caption">PEMERINTAH DESA</span>
          </span>
        </>
      )}
    </Link>
  );
}
