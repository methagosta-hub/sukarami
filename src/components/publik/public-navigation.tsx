"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, ChevronDown, X } from "lucide-react";
import { IkonDesa } from "./ikon-desa";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PublicThemePicker } from "./public-theme";

const destinations = [
  { href: "/", label: "Beranda", icon: "home" },
  { href: "/profil-desa", label: "Profil desa", icon: "map" },
  { href: "/pemerintahan", label: "Pemerintahan", icon: "home" },
  { href: "/profil-tokoh", label: "Profil tokoh", icon: "people" },
  { href: "/berita", label: "Berita", icon: "book" },
  { href: "/pengumuman", label: "Pengumuman", icon: "letter" },
  { href: "/kegiatan", label: "Kegiatan", icon: "kite" },
  { href: "/informasi", label: "Informasi", icon: "folder" },
  { href: "/#kontak", label: "Kontak", icon: "map" },
] as const;

function pageMatches(path: string, href: string) {
  if (href.includes("#")) return false;
  return path === href || (href !== "/" && path.startsWith(href + "/"));
}

function NavigationStatus() {
  const { pending } = useLinkStatus();
  return (
    <>
      <span className="village-link-progress" data-pending={pending || undefined} aria-hidden="true" />
      <span className="sr-only" role="status">{pending ? "Memuat halaman…" : ""}</span>
    </>
  );
}

export function PublicToolbar({ children, identity, tagline }: { children: ReactNode; identity: string; tagline?: string }) {
  return (
    <header className="story-header">
      <div className="container">
        <div className="story-brand" title={tagline || identity}>{children}</div>
        <PublicDock />
        <PublicThemePicker />
        <Link className="story-service" href="/pelayanan" prefetch={false} aria-label="Akses layanan">
          <IkonDesa name="letter" size={25} /><span>Layanan</span><ArrowUpRight size={16} />
          <NavigationStatus />
        </Link>
      </div>
    </header>
  );
}

function PublicDock() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !nav.current?.contains(event.target)) setExpanded(false);
    };
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [expanded]);

  function link({href, label, icon}: (typeof destinations)[number]) {
    return <Link href={href} key={href} prefetch={false} aria-current={pageMatches(pathname, href) ? "page" : undefined} onClick={() => setExpanded(false)}>
      <IkonDesa name={icon} size={23} />{label}<NavigationStatus />
    </Link>;
  }
  const primary = destinations.filter(({ href }) => ["/","/profil-desa","/pemerintahan","/berita"].includes(href));
  const extra = destinations.filter(item => !primary.includes(item));
  return (
    <nav className="story-nav" aria-label="Jelajahi desa" ref={nav}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false); }}
      onKeyDown={event => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          more.current?.focus();
        }
      }}>
      {primary.map(link)}
      <button ref={more} type="button" aria-label={expanded ? "Tutup menu lainnya" : "Menu lainnya"}
        aria-expanded={expanded} aria-controls="desa-menu-lainnya" data-active={extra.some(item => pageMatches(pathname,item.href))}
        onClick={() => setExpanded(!expanded)}>
        <span>Lainnya <ChevronDown size={15} /></span>
        {expanded ? <X /> : <Menu />}
      </button>
      <div id="desa-menu-lainnya" hidden={!expanded}>
        {primary.map(link)}
        {extra.map(link)}
      </div>
    </nav>
  );
}
