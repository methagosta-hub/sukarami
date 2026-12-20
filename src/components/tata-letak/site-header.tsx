"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { navigasiUtama } from "@/data/navigasi";
import { LogoDesa } from "@/components/branding/logo-desa";
import type { InstallationBrand } from "@/components/branding/installation-brand";
import { ThemeSelector } from "@/components/tata-letak/theme-selector";
import type { HomepageContent } from "@/types/sanity";

export function SiteHeader({ settings, branding }: { settings: HomepageContent["settings"]; branding?: InstallationBrand }) {
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const [profilTerbuka, setProfilTerbuka] = useState(false);

  function tutupMenu() {
    setMenuTerbuka(false);
    setProfilTerbuka(false);
  }

  return (
    <>
      <div className="topline">
        <div className="container topline__inner">
          <p className="topline__identity">
            {settings?.officialName || settings?.siteName || "Pemerintah Desa Sukarami"}
            {settings?.tagline ? <span className="topline__tagline"> · {settings.tagline}</span> : null}
          </p>
          <p className="topline__location">Kecamatan Sekayu · Kabupaten Musi Banyuasin</p>
        </div>
      </div>

      <header className="site-header">
        <div className="container site-header__inner">
          <LogoDesa logo={settings?.logo} branding={branding} />

          <button
            type="button"
            className="mobile-menu-button"
            aria-label={menuTerbuka ? "Tutup navigasi" : "Buka navigasi"}
            aria-expanded={menuTerbuka}
            aria-controls="navigasi-utama"
            onClick={() => setMenuTerbuka((terbuka) => !terbuka)}
          >
            {menuTerbuka ? <X size={22} strokeWidth={1.8} /> : <Menu size={22} strokeWidth={1.8} />}
          </button>

          <nav
            id="navigasi-utama"
            className={`main-nav ${menuTerbuka ? "main-nav--open" : ""}`}
            aria-label="Navigasi utama"
          >
            <div className="main-nav__links">
              {navigasiUtama.map((item) => (
                "children" in item ? (
                  <div
                    className={`main-nav__dropdown ${profilTerbuka ? "is-open" : ""}`}
                    key={item.href}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setProfilTerbuka(false);
                    }}
                  >
                    <button
                      type="button"
                      className="main-nav__link main-nav__dropdown-trigger"
                      aria-haspopup="true"
                      aria-expanded={profilTerbuka}
                      onClick={() => setProfilTerbuka((open) => !open)}
                    >
                      {item.label}
                      <ChevronDown size={14} aria-hidden="true" />
                    </button>
                    <div className="main-nav__submenu">
                      {item.children.map((child) => (
                        <Link key={child.href} href={child.href} onClick={tutupMenu}>
                          {child.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="main-nav__link"
                    onClick={tutupMenu}
                  >
                    {item.label}
                  </Link>
                )
              ))}
            </div>
            <ThemeSelector />
            <Link href="/pelayanan" className="button button--nav" onClick={tutupMenu}>
              Akses Layanan
              <ArrowUpRight size={16} strokeWidth={1.9} />
            </Link>
          </nav>
        </div>
      </header>
    </>
  );
}
