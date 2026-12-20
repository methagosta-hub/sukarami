import { SampulPopup } from "@/components/publik/sampul-popup";
import Image from "next/image";
import type { Metadata } from "next";
import { SiteFooter } from "@/components/tata-letak/site-footer";
import { WelcomeImagePopup } from "@/components/tata-letak/welcome-image-popup";
import { getInstallationBrand } from "@/components/branding/installation-brand";
import { getSiteSettings, getWelcomePopup, sanityImage } from "@/lib/sanity";
import { LogoDesa } from "@/components/branding/logo-desa";
import { PublicToolbar } from "@/components/publik/public-navigation";
import { PublicTheme } from "@/components/publik/public-theme";
import "./public-shell.css";
import "./public-content.css";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const favicon = settings?.favicon ? sanityImage(settings.favicon, 64) : undefined;

  return {
    title: { absolute: settings?.siteName || "Desa Sukarami | Kecamatan Sekayu, Musi Banyuasin" },
    description: settings?.tagline || "Website resmi Pemerintah Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, Sumatera Selatan.",
    ...(favicon ? { icons: { icon: favicon, shortcut: favicon } } : {}),
  };
}

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [settings, popup, branding] = await Promise.all([getSiteSettings(), getWelcomePopup(), getInstallationBrand()]);

  return (
    <PublicTheme>
      <a className="village-skip" href="#konten-utama">Lewati ke konten</a>
      <PublicToolbar identity={settings?.officialName || settings?.siteName || "Pemerintah Desa Sukarami"} tagline={settings?.tagline}>
        {!settings?.logo && !branding?.musiBanyuasin && (!branding || /^(desa\s+)?sukarami$/i.test(branding.name)) && <Image src="/logo/logo_warna.svg" alt="Lambang Kabupaten Musi Banyuasin" width={42} height={50} unoptimized />}
        <LogoDesa logo={settings?.logo} branding={branding} useVisibleLabel />
      </PublicToolbar>

      {popup?.image ? (
        <SampulPopup>
          <WelcomeImagePopup
            imageUrl={sanityImage(popup.image, 1100)}
            mobileImageUrl={popup.mobileImage ? sanityImage(popup.mobileImage, 1080) : undefined}
            desktopImageUrl={popup.desktopImage ? sanityImage(popup.desktopImage, 1600) : undefined}
            imageAlt={popup.altText}
            version={popup.updatedAt || popup.id}
          />
        </SampulPopup>
      ) : null}
      <div className="village-content" id="konten-utama" tabIndex={-1}>{children}</div>
      <SiteFooter settings={settings ?? undefined} branding={branding} useVisibleLogoLabel />
    </PublicTheme>
  );
}
