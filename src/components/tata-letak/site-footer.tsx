import Link from "next/link";
import { ArrowUpRight, MapPin, ExternalLink, Phone, Mail } from "lucide-react";
import { LogoDesa } from "@/components/branding/logo-desa";
import type { InstallationBrand } from "@/components/branding/installation-brand";
import type { HomepageContent } from "@/types/sanity";

const tautanFooter = [
  { label: "Profil Desa", href: "/profil-desa" },
  { label: "Pemerintahan", href: "/pemerintahan" },
  { label: "Profil Tokoh", href: "/profil-tokoh" },
  { label: "Berita Desa", href: "/berita" },
  { label: "Kegiatan Desa", href: "/kegiatan" },
  { label: "Informasi Pelayanan", href: "/informasi" },
  { label: "Pengumuman", href: "/pengumuman" },
  { label: "Produk Hukum", href: "/#dokumen" },
  { label: "Pelayanan Warga", href: "/pelayanan" },
];

const tautanPortal = [
  { label: "Admin Website (CMS)", href: "/admin" },
  { label: "Dashboard Perangkat Desa", href: "/perangkat/login" },
  { label: "Portal Pelayanan Masyarakat", href: "/pelayanan" },
];

export function SiteFooter({ settings, branding, useVisibleLogoLabel }: {
  settings: HomepageContent["settings"];
  branding?: InstallationBrand;
  useVisibleLogoLabel?: boolean;
}) {
  const alamat = settings?.address || "Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, Sumatera Selatan";
  const whatsappNumber = settings?.whatsapp?.replace(/\D/g, "");
  const socials = [
    ["Instagram", settings?.instagram],
    ["Facebook", settings?.facebook],
    ["YouTube", settings?.youtube],
    ["TikTok", settings?.tiktok],
  ].filter((item): item is [string, string] => Boolean(item[1]));

  return (
    <footer className="site-footer" id="kontak">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand">
            <LogoDesa variant="light" logo={settings?.logo} branding={branding} useVisibleLabel={useVisibleLogoLabel} />
            <p>{settings?.footerDescription || "Ruang informasi dan pelayanan digital Pemerintah Desa Sukarami. Menghadirkan informasi yang mudah dijangkau dan pelayanan yang semakin dekat dengan masyarakat."}</p>
            <div className="footer-location"><MapPin size={17} strokeWidth={1.8} /><span>{alamat}</span></div>
            {(settings?.phone || settings?.email || whatsappNumber || settings?.mapEmbedUrl) && (
              <div className="footer-contact">
                {settings?.phone && <a href={`tel:${settings.phone}`}><Phone size={14} />{settings.phone}</a>}
                {settings?.email && <a href={`mailto:${settings.email}`}><Mail size={14} />{settings.email}</a>}
                {whatsappNumber && <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">WhatsApp layanan</a>}
                {settings?.mapEmbedUrl && <a href={settings.mapEmbedUrl} target="_blank" rel="noreferrer">Lihat lokasi kantor</a>}
              </div>
            )}
            {socials.length > 0 && (
              <div className="footer-socials">
                {socials.map(([label, url]) => <a key={label} href={url} target="_blank" rel="noreferrer">{label}<ExternalLink size={12} /></a>)}
              </div>
            )}
          </div>

          <div className="footer-column">
            <h3>Jelajahi</h3>
            {tautanFooter.map((item) => <Link href={item.href} key={item.href}>{item.label}</Link>)}
          </div>

          <div className="footer-column footer-column--portal">
            <h3>Portal Digital</h3>
            {tautanPortal.map((item) => <Link href={item.href} key={item.href}>{item.label}<ArrowUpRight size={14} /></Link>)}
            <p className="footer-portal-note">Gunakan kanal resmi sesuai kebutuhan informasi, pengajuan layanan, atau pekerjaan pemerintahan desa.</p>
          </div>

          <div className="footer-column footer-column--service">
            <h3>Pelayanan</h3>
            <p>{settings?.officeHours || "Informasi persyaratan, prosedur, dan kanal pengajuan layanan masyarakat."}</p>
            <Link href="/pelayanan" className="footer-inline-link">Buka portal pelayanan <ArrowUpRight size={15} /></Link>
          </div>
        </div>

        <div className="footer-bottom">
          <p>{settings?.copyrightText || `© ${new Date().getFullYear()} Pemerintah Desa Sukarami.`}</p>
          <p>Informasi resmi · Pelayanan publik · Keterbukaan desa</p>
        </div>
      </div>
    </footer>
  );
}
