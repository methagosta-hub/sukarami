"use client";

import { useEffect, useRef, useState } from "react";
import { NotificationCenter } from "./notification-center";
import { AiHelpdeskChat } from "./ai-helpdesk-chat";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive, Bell, BookOpen, Building2, ChartNoAxesCombined, Database, MapPin,
  ChevronDown, ChevronRight, ClipboardList, FilePlus2, FileText,
  HeartHandshake, Landmark, LayoutDashboard, LogOut, Menu, Search, Settings2, Sparkles,
  MessageSquareWarning, PanelLeftClose, PanelLeftOpen, ShieldCheck,
  Users, Wallet, X, UserRound, Newspaper, MapPinned, ClipboardCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PERANGKAT_SESSION_COOKIE, PERANGKAT_TAB_SESSION } from "@/lib/supabase/perangkat-session";
import type { PerangkatContext } from "@/lib/perangkat";
import { useInternalUiMode } from "@/lib/ui-preferences";

type Props = { context: PerangkatContext; children: React.ReactNode; canUseCommandCenter: boolean };
type NavItem = { label: string; href: string; icon: typeof LayoutDashboard };
type NavGroup = { label: string; icon: typeof LayoutDashboard; items: NavItem[] };

const groups: NavGroup[] = [
  { label: "DATA & STANDAR LAYANAN", icon: ClipboardList, items: [
    { label: "Standar Pelayanan & SPM", href: "/perangkat/pelayanan", icon: ClipboardList },
    { label: "Data Kependudukan", href: "/perangkat/kependudukan", icon: Users },
    { label: "Peta Kependudukan (Lama) · Rumah Tertaut", href: "/perangkat/peta-kependudukan", icon: MapPinned },
    { label: "Peta Google & Data Persil", href: "/perangkat/peta-google", icon: MapPinned },
    { label: "Administrasi Terpadu", href: "/perangkat/administrasi-terpadu", icon: ClipboardCheck },
  ]},
  { label: "DOKUMEN & ARSIP", icon: FileText, items: [
    { label: "Register Surat & Arsip", href: "/perangkat/surat-arsip", icon: Archive },
    { label: "Buat surat umum", href: "/perangkat/surat-arsip/buat", icon: FilePlus2 },
    { label: "Master Template Surat", href: "/perangkat/templat-surat", icon: FileText },
  ]},
  { label: "TATA KELOLA DESA", icon: Landmark, items: [
    { label: "Pemerintahan & perangkat", href: "/perangkat/pemerintahan", icon: Landmark },
    { label: "Administrasi umum", href: "/perangkat/administrasi", icon: Archive },
    { label: "Pembangunan", href: "/perangkat/pembangunan", icon: Building2 },
    { label: "Keuangan & aset", href: "/perangkat/keuangan-aset", icon: Wallet },
  ]},
  { label: "SOSIAL & INFORMASI", icon: HeartHandshake, items: [
    { label: "Sosial & masyarakat", href: "/perangkat/sosial", icon: HeartHandshake },
    { label: "Pengaduan & aspirasi", href: "/perangkat/pengaduan", icon: MessageSquareWarning },
    { label: "Informasi publik", href: "/perangkat/informasi-publik", icon: Newspaper },
  ]},
  { label: "MONITORING", icon: ChartNoAxesCombined, items: [
    { label: "Statistik Demografi", href: "/perangkat/statistik-demografi", icon: ChartNoAxesCombined },
    { label: "Laporan & akuntabilitas", href: "/perangkat/laporan", icon: ChartNoAxesCombined },
  ]},
  { label: "PENGATURAN SISTEM", icon: ShieldCheck, items: [
    { label: "Akun & hak akses", href: "/perangkat/hak-akses", icon: ShieldCheck },
    { label: "Tampilan & Layout", href: "/perangkat/sistem/tampilan", icon: Settings2 },
    { label: "Preferensi notifikasi", href: "/perangkat/notifikasi/pengaturan", icon: Bell },
  ]},
  { label: "BANTUAN & AKUN", icon: BookOpen, items: [

    { label: "Panduan kerja", href: "/perangkat/panduan", icon: BookOpen },
    { label: "Profil saya", href: "/perangkat/profil", icon: UserRound },
  ]},
];

const routeLabels: Record<string, string> = {
  dashboard: "Pusat Komando",
  persetujuan: "Pusat Komando",
  notifikasi: "Pusat Notifikasi",
  pengaturan: "Pengaturan Notifikasi",
  panduan: "Panduan Kerja",
  helpdesk: "Pusat Bantuan AI",
  profil: "Profil Saya",
  pelayanan: "Standar Pelayanan & SPM",
  "pelayanan-kependudukan": "Pusat Komando",
  kependudukan: "Data Kependudukan",
  "peta-kependudukan": "Peta Kependudukan & Rumah Tertaut",
  "peta-google": "Peta Google & Data Persil",
  "administrasi-terpadu": "Administrasi Terpadu",
  "surat-arsip": "Register Surat & Arsip",
  buat: "Buat Surat",
  penandatanganan: "Pusat Komando",
  "templat-surat": "Master Template Surat",
  administrasi: "Administrasi Umum",
  pemerintahan: "Pemerintahan & Perangkat",
  pembangunan: "Pembangunan",
  "keuangan-aset": "Keuangan & Aset",
  sosial: "Sosial & Masyarakat",
  pengaduan: "Pengaduan & Aspirasi",
  "informasi-publik": "Informasi Publik",
  laporan: "Laporan & Akuntabilitas",
  "statistik-demografi": "Statistik Demografi",
  "hak-akses": "Pengguna & Hak Akses",
  tampilan: "Tampilan & Layout",
};

export function DashboardShell({ context, children, canUseCommandCenter }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const isCommandCenter = [
    "/perangkat/dashboard",
    "/perangkat/persetujuan",
    "/perangkat/pelayanan-kependudukan",
    "/perangkat/penandatanganan",
  ].some((route) => pathname === route || pathname.startsWith(route + "/"));
  const activeGroupLabel = isCommandCenter
    ? null
    : pathname.startsWith("/perangkat/verifikasi-surat/")
      ? "DOKUMEN & ARSIP"
      : groups.find((group) => group.items.some((item) =>
          pathname === item.href || pathname.startsWith(item.href + "/"),
        ))?.label ?? "BANTUAN & AKUN";
  const [expandedGroup, setExpandedGroup] = useState<string | null | undefined>(undefined);
  const currentExpandedGroup = expandedGroup === undefined ? activeGroupLabel : expandedGroup;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [moduleMenuOpen, setModuleMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const uiMode = useInternalUiMode();
  const searchRef = useRef<HTMLInputElement>(null);

  const initials = context.nama.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const currentSegment = pathname.split("/").filter(Boolean).pop() ?? "dashboard";
  const currentPageLabel = isCommandCenter
    ? "Pusat Komando"
    : pathname.startsWith("/perangkat/surat-arsip/draft/")
      ? "Tinjau Draft Surat"
      : pathname.startsWith("/perangkat/verifikasi-surat/")
        ? "Pemeriksaan Surat"
        : routeLabels[currentSegment] ?? "Dashboard";
  const canManageTemplates = context.roles.some((role) =>
    ["administrator_platform", "sekretaris_desa", "kasi_pemerintahan"].includes(role.kode),
  );
  const canManageAccess = context.roles.some((role) => role.kode === "administrator_platform");
  const canViewPopulationMap = context.roles.some((role) => [
    "administrator_platform", "kepala_desa", "sekretaris_desa", "kasi_pemerintahan", "operator_desa", "petugas_pelayanan",
  ].includes(role.kode));
  const canViewAdministration = canViewPopulationMap;
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.href === "/perangkat/hak-akses" || item.href === "/perangkat/notifikasi/pengaturan") return canManageAccess;
        if (item.href === "/perangkat/sistem/tampilan") return canManageAccess;
        if (item.href === "/perangkat/templat-surat") return canManageTemplates;
        if (item.href === "/perangkat/peta-kependudukan" || item.href === "/perangkat/statistik-demografi") return canViewPopulationMap;
        if (item.href === "/perangkat/administrasi-terpadu") return canViewAdministration;
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);
  const searchItems = visibleGroups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label })))
    .filter((item) => !globalSearch.trim() || (item.label + " " + item.group).toLowerCase().includes(globalSearch.trim().toLowerCase()))
    .slice(0, 8);

  useEffect(() => {
    function handleCommandShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape") setGlobalSearch("");
    }
    window.addEventListener("keydown", handleCommandShortcut);
    return () => window.removeEventListener("keydown", handleCommandShortcut);
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();
    sessionStorage.removeItem(PERANGKAT_TAB_SESSION);
    if (!error) document.cookie = `${PERANGKAT_SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    router.replace("/perangkat/login");
    router.refresh();
  }

  return (
    <div className={`bj-app ${uiMode === "workflow-os" ? "bj-app--workflow-os" : "bj-app--classic"} ${collapsed ? "bj-app--collapsed" : ""} ${mobileOpen ? "bj-app--mobile-open" : ""}`} data-ui-mode={uiMode}>
      <button className="bj-mobile-backdrop" type="button" aria-label="Tutup navigasi" onClick={() => setMobileOpen(false)} />

      <aside className="bj-sidebar">
        <div className="bj-sidebar__brand">
          <Link href="/perangkat/dashboard" className="bj-sidebar__logo" aria-label="Sukarami — Pusat Komando">
            <Image src="/logo/bandar-jaya-horizontal.svg" alt="Sukarami" width={13200} height={4100} priority />
          </Link>
          <button type="button" className="bj-sidebar__collapse" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button type="button" className="bj-sidebar__close" onClick={() => setMobileOpen(false)} aria-label="Tutup menu"><X size={19} /></button>
        </div>

        <div className="bj-sidebar__workspace">
          <span className="bj-sidebar__workspace-mark"><Landmark size={17} /></span>
          <span className="bj-sidebar__workspace-copy"><strong>Pemerintah Desa</strong><small>Sukarami · Ruang perangkat</small></span>
          <ChevronDown size={15} className="bj-sidebar__workspace-arrow" />
        </div>

        <nav className="bj-sidebar__nav" aria-label="Navigasi dashboard">
          {canUseCommandCenter && (
            <Link
              href="/perangkat/dashboard"
              className={"bj-nav-command" + (isCommandCenter ? " is-active" : "")}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? "Pusat Komando" : undefined}
            >
              <span className="bj-nav-command__icon"><LayoutDashboard size={18} strokeWidth={1.9} /></span>
              <span className="bj-nav-command__copy"><strong>Pusat Komando</strong><small>Semua tugas & alur kerja</small></span>
              <ChevronRight size={15} />
            </Link>
          )}

          {visibleGroups.map((group) => {
            const groupId = "bj-nav-" + group.label.toLowerCase().replaceAll(" ", "-");
            const GroupIcon = group.icon;
            const groupOpen = !collapsed && currentExpandedGroup === group.label;
            return (
              <div className={"bj-nav-group" + (groupOpen ? " is-open" : "")} key={group.label}>
                <button
                  type="button"
                  className="bj-nav-group__toggle"
                  aria-expanded={groupOpen}
                  aria-controls={groupId}
                  title={collapsed ? group.label : undefined}
                  onClick={() => {
                    if (collapsed) {
                      setCollapsed(false);
                      setExpandedGroup(group.label);
                      return;
                    }
                    setExpandedGroup(currentExpandedGroup === group.label ? null : group.label);
                  }}
                >
                  <span className="bj-nav-group__icon"><GroupIcon size={17} strokeWidth={1.9} /></span>
                  <span className="bj-nav-group__label">{group.label}</span>
                  <ChevronDown className={groupOpen ? "is-open" : ""} size={14} />
                </button>
                {groupOpen && <div className="bj-nav-group__items" id={groupId}>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || pathname.startsWith(item.href + "/");
                    const content = <><span className="bj-nav-item__icon"><Icon size={18} strokeWidth={1.8} /></span><span className="bj-nav-item__label">{item.label}</span></>;
                    return (
                      <Link className={`bj-nav-item ${active ? "is-active" : ""}`} href={item.href} key={item.label} onClick={() => { setMobileOpen(false); setExpandedGroup(group.label); }} title={collapsed ? item.label : undefined}>
                        {content}
                      </Link>
                    );
                  })}
                </div>}
              </div>
            );
          })}
        </nav>

        <div className="bj-sidebar__bottom">
          <div className="bj-sidebar__bottom-links">
            <Link href="/perangkat/notifikasi" className="bj-sidebar__notification" onClick={() => setMobileOpen(false)}>
              <span><Bell size={16} /></span>
              <div><strong>Riwayat notifikasi</strong><small>Pemberitahuan akun ini</small></div>
              <ChevronRight size={14} />
            </Link>
          </div>
          <div className="bj-sidebar__version">Sukarami <span>·</span> RUANG OPERASIONAL</div>
        </div>
      </aside>

      <div className="bj-main">
        <header className="bj-topbar bj-workflow-topbar">
          <div className="bj-workflow-brand">
            <Link href="/perangkat/dashboard" aria-label="Sukarami Workflow Studio"><Image src="/logo/bandar-jaya-horizontal.svg" alt="Sukarami" width={13200} height={4100} priority /></Link>
            <span className="bj-workflow-brand__divider" />
          </div>
          <nav className="bj-workspace-nav" aria-label="Workspace utama">
            <Link href="/perangkat/dashboard" className={isCommandCenter ? "is-active" : ""}><ClipboardList size={16} /> Workflow</Link>
            <Link href="/perangkat/kependudukan" className={pathname.startsWith("/perangkat/kependudukan") || pathname.includes("administrasi-terpadu") ? "is-active" : ""}><Database size={16} /> Data</Link>
            <Link href="/perangkat/peta-kependudukan" className={pathname.includes("peta") ? "is-active" : ""}><MapPin size={16} /> Peta</Link>
            <Link href="/perangkat/statistik-demografi" className={pathname.includes("statistik") || pathname.includes("laporan") ? "is-active" : ""}><ChartNoAxesCombined size={16} /> Analitik</Link>
            <Link href="/perangkat/sistem/tampilan" className={pathname.includes("sistem") || pathname.includes("hak-akses") || pathname.includes("templat") ? "is-active" : ""}><Settings2 size={16} /> Pengaturan</Link>
          </nav>
          <div className="bj-module-menu-wrap">
            <button type="button" className="bj-module-menu-trigger" aria-expanded={moduleMenuOpen} onClick={() => setModuleMenuOpen((value) => !value)}><Menu size={16} /> Semua modul <ChevronDown size={13} /></button>
            {moduleMenuOpen && <div className="bj-module-menu" role="dialog" aria-label="Semua modul">
              {visibleGroups.map((group) => <section key={group.label}><strong>{group.label}</strong>{group.items.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} onClick={() => setModuleMenuOpen(false)}><Icon size={15} />{item.label}</Link>; })}</section>)}
            </div>}
          </div>
          <div className="bj-workspace-context"><span>{currentPageLabel}</span></div>
          <div className="bj-topbar__right">
            <div className="bj-global-search-wrap"><label className="bj-global-search"><Search size={15} /><input ref={searchRef} value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && searchItems[0]) { router.push(searchItems[0].href); setGlobalSearch(""); } }} onBlur={() => window.setTimeout(() => setGlobalSearch(""), 180)} aria-label="Cari workflow atau modul" placeholder="Cari workflow..." /><kbd>Ctrl K</kbd></label>
              {globalSearch && <div className="bj-global-search-results">{searchItems.length ? searchItems.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} onMouseDown={(event) => event.preventDefault()} onClick={() => setGlobalSearch("")}><Icon size={14} /><span>{item.label}</span><small>{item.group}</small></Link>; }) : <p>Tidak ada workspace atau modul yang cocok.</p>}</div>}
            </div>
            <NotificationCenter context={context} />
            <button type="button" className="bj-ai-shortcut" onClick={() => window.dispatchEvent(new Event("bj-open-helpdesk"))}><Sparkles size={15} /> AI</button>
            <div className="bj-user-menu">
              <button className="bj-user-menu__trigger" type="button" onClick={() => setUserMenuOpen((value) => !value)}>
                <span className="bj-avatar">{initials || "BJ"}</span>
                <span className="bj-user-menu__copy"><strong>{context.nama}</strong><small>{context.roles[0]?.nama ?? "Pengguna"}</small></span>
                <ChevronDown size={15} />
              </button>
              {userMenuOpen && <div className="bj-user-menu__panel">
                <Link href="/perangkat/profil" onClick={() => setUserMenuOpen(false)}><UserRound size={16} /> Profil saya</Link>
                <button type="button" onClick={handleSignOut} disabled={signingOut}><LogOut size={16} /> {signingOut ? "Keluar..." : "Keluar akun"}</button>
              </div>}
            </div>
          </div>
        </header>

        <main className="bj-content">{children}</main>
        <footer className="bj-footer"><span>© {new Date().getFullYear()} Pemerintah Desa Sukarami</span><span>Ruang kerja digital pemerintahan desa</span></footer>
      </div>
      <AiHelpdeskChat userName={context.nama} uiMode={uiMode} />
    </div>
  );
}
