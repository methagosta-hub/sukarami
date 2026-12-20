"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, CalendarDays, ContactRound, Ellipsis, HandHeart, House, Info, Landmark, MapPin, Megaphone, Newspaper, UsersRound } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { PublicThemePicker } from "./public-theme";

const destinations = [
  { href: "/", label: "Beranda", Icon: House, tone: "iris", mobile: true },
  { href: "/profil-desa", label: "Profil desa", Icon: ContactRound, tone: "sky", mobile: true },
  { href: "/pemerintahan", label: "Pemerintahan", Icon: Landmark, tone: "violet" },
  { href: "/profil-tokoh", label: "Profil tokoh", Icon: UsersRound, tone: "rose" },
  { href: "/berita", label: "Berita", Icon: Newspaper, tone: "azure", mobile: true },
  { href: "/pengumuman", label: "Pengumuman", Icon: Megaphone, tone: "peach" },
  { href: "/kegiatan", label: "Kegiatan", Icon: CalendarDays, tone: "rose" },
  { href: "/informasi", label: "Informasi", Icon: Info, tone: "aqua", mobile: true },
  { href: "/#kontak", label: "Kontak", Icon: MapPin, tone: "mint" },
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
  const toolbar = useRef<HTMLElement>(null);

  useEffect(() => {
    const update = () => toolbar.current?.toggleAttribute("data-compact", window.scrollY > 36);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header className="village-toolbar" ref={toolbar}>
      {children}
      <div className="village-toolbar__identity">
        <MapPin size={15} aria-hidden="true" />
        <span>{identity}<small>{tagline || "Kecamatan Sekayu · Musi Banyuasin"}</small></span>
      </div>
      <div className="village-toolbar__actions">
        <PublicThemePicker />
        <Link className="village-toolbar__service" href="/pelayanan" prefetch={false} aria-label="Akses layanan">
          <HandHeart size={17} aria-hidden="true" />
          <span>Layanan</span>
          <ArrowUpRight size={15} aria-hidden="true" />
          <NavigationStatus />
        </Link>
      </div>
    </header>
  );
}

const spring = { reach: 122, magnification: 0.56, stiffness: 0.16, damping: 0.69 };
type IconSpring = { element: HTMLElement; scale: number; velocity: number; target: number };

export function PublicDock() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const icons = useRef<IconSpring[]>([]);
  const frame = useRef<number | null>(null);

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const outside = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !nav.current?.contains(event.target)) setExpanded(false);
    };
    const desktop = window.matchMedia("(min-width: 761px) and (pointer: fine)");
    const onResize = () => { if (desktop.matches) setExpanded(false); };
    window.addEventListener("pointerdown", outside);
    desktop.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("pointerdown", outside);
      desktop.removeEventListener("change", onResize);
    };
  }, [expanded]);

  function animate() {
    if (frame.current !== null) return;
    function tick() {
      let moving = false;
      for (const icon of icons.current) {
        const delta = icon.target - icon.scale;
        icon.velocity = (icon.velocity + delta * spring.stiffness) * spring.damping;
        if (Math.abs(delta) < 0.001 && Math.abs(icon.velocity) < 0.001) {
          icon.scale = icon.target;
          icon.velocity = 0;
        } else {
          icon.scale += icon.velocity;
          moving = true;
        }
        icon.element.style.setProperty("--dock-scale", icon.scale.toFixed(4));
      }
      frame.current = moving ? requestAnimationFrame(tick) : null;
    }
    frame.current = requestAnimationFrame(tick);
  }

  function trackPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || !window.matchMedia("(min-width: 761px) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    if (!icons.current.length) {
      icons.current = Array.from(track.current?.querySelectorAll<HTMLElement>(".village-dock__tile[data-tone]") ?? [], (element) =>
        ({ element, scale: 1, velocity: 0, target: 1 }));
    }
    for (const icon of icons.current) {
      const { left, width } = icon.element.parentElement!.getBoundingClientRect();
      const proximity = Math.max(0, 1 - Math.abs(event.clientX - left - width / 2) / spring.reach);
      icon.target = 1 + spring.magnification * proximity ** 2;
    }
    animate();
  }

  function resetPointer() {
    for (const icon of icons.current) icon.target = 1;
    if (icons.current.length) animate();
  }

  const extraDestinations = destinations.filter((item) => !("mobile" in item));
  const extraActive = extraDestinations.some(({ href }) => pageMatches(pathname, href));

  return (
    <nav
      className="village-dock"
      aria-label="Jelajahi desa"
      ref={nav}
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          more.current?.focus();
        }
      }}
    >
      <div className="village-dock__track" ref={track} onPointerMove={trackPointer} onPointerLeave={resetPointer} onPointerCancel={resetPointer}>
        {destinations.map(({ href, label, Icon, tone, ...item }) => (
          <Link
            href={href}
            key={href}
            prefetch={false}
            aria-label={label}
            aria-current={pageMatches(pathname, href) ? "page" : undefined}
            className="village-dock__link"
            data-secondary={!("mobile" in item) || undefined}
            onClick={() => setExpanded(false)}
          >
            <span className="village-dock__tile" data-tone={tone}><Icon aria-hidden="true" /></span>
            <span className="village-dock__tooltip" aria-hidden="true">{label}</span>
            <NavigationStatus />
          </Link>
        ))}
        <button
          className="village-dock__link village-dock__more"
          type="button"
          ref={more}
          aria-label={expanded ? "Tutup menu lainnya" : "Menu lainnya"}
          aria-expanded={expanded}
          aria-controls="desa-menu-lainnya"
          data-active={extraActive || undefined}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="village-dock__tile"><Ellipsis aria-hidden="true" /></span>
        </button>
      </div>
      <ul className="village-dock__extras" id="desa-menu-lainnya" hidden={!expanded}>
        {extraDestinations.map(({ href, label, Icon, tone }) => (
          <li key={href}>
            <Link
              href={href}
              prefetch={false}
              aria-current={pageMatches(pathname, href) ? "page" : undefined}
              onClick={(event) => {
                if (event.currentTarget.matches(":focus-visible")) more.current?.focus();
                setExpanded(false);
              }}
            >
              <span className="village-dock__tile" data-tone={tone}><Icon aria-hidden="true" /></span>
              {label}
              <NavigationStatus />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
