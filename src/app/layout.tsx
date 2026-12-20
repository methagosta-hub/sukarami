import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import "@/components/perangkat/workflow-os.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Desa Sukarami | Kecamatan Sekayu, Musi Banyuasin",
    template: "%s | Desa Sukarami",
  },
  description:
    "Website resmi Pemerintah Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, Sumatera Selatan. Temukan profil desa, informasi publik, dan layanan masyarakat.",
  applicationName: "Sukarami",
  icons: {
    icon: "/logo/favicon.svg",
    shortcut: "/logo/favicon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#173f35",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className={`${plusJakartaSans.variable} ${spaceGrotesk.variable}`}>{children}</body>
    </html>
  );
}
