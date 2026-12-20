import type { Metadata } from "next";
import { SiteHeader } from "@/components/tata-letak/site-header";
import { SiteFooter } from "@/components/tata-letak/site-footer";
import { ThemeProvider } from "@/components/tata-letak/theme-provider";
import { WelcomeImagePopup } from "@/components/tata-letak/welcome-image-popup";
import { getInstallationBrand } from "@/components/branding/installation-brand";
import { getSiteSettings, getWelcomePopup, sanityImage } from "@/lib/sanity";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const favicon = settings?.favicon ? sanityImage(settings.favicon, 64) : undefined;

  return {
    title: settings?.siteName || undefined,
    description: settings?.tagline || undefined,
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
    <ThemeProvider>
      <SiteHeader settings={settings ?? undefined} branding={branding} />
      {popup?.image ? (
        <WelcomeImagePopup
          imageUrl={sanityImage(popup.image, 1100)}
          mobileImageUrl={popup.mobileImage ? sanityImage(popup.mobileImage, 1080) : undefined}
          desktopImageUrl={popup.desktopImage ? sanityImage(popup.desktopImage, 1600) : undefined}
          imageAlt={popup.altText}
          version={popup.updatedAt || popup.id}
        />
      ) : null}
      {children}
      <SiteFooter settings={settings ?? undefined} branding={branding} />
    </ThemeProvider>
  );
}
