"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Palette, X } from "lucide-react";
import { IkonDesa } from "./ikon-desa";

const motifs = { sunshine:"flower", cotton:"butterfly", forest:"tree", rainbow:"kite", lavender:"flower", midnight:"moon" } as const;

const themes = [
  { id: "sunshine", nama: "Sunshine Storybook", deskripsi: "Pagi cerah di sawah", warna: ["#fff0b3","#c9e7fa","#b7d3a8"] },
  { id: "cotton", nama: "Cotton Candy Village", deskripsi: "Kupu-kupu dan awan merah muda", warna: ["#f8c8dc","#dccdf5","#c9e7fa"] },
  { id: "forest", nama: "Little Forest Adventure", deskripsi: "Rimbun kebun desa", warna: ["#cdeedb","#b7d3a8","#d99576"] },
  { id: "rainbow", nama: "Rainbow Playground", deskripsi: "Layang-layang warna-warni", warna: ["#ffd875","#ef9fbd","#96d6e5","#b6dfab"] },
  { id: "lavender", nama: "Lavender Dreamland", deskripsi: "Bunga di langit senja", warna: ["#dccdf5","#ffd5bd","#9681b6"] },
  { id: "midnight", nama: "Moonlight Story", deskripsi: "Malam bertabur bintang", warna: ["#202d50","#877fac","#ffe597"] },
] as const;

const legacy: Record<string, string> = { digital:"sunshine", sand:"sunshine", royal:"lavender", ocean:"rainbow", teal:"forest", terracotta:"cotton" };
type Theme = (typeof themes)[number]["id"];
const storageKey = "muara-teladan-public-theme";
const PublicThemeContext = createContext<{ theme: Theme; selectTheme: (theme: Theme) => void } | null>(null);

export function PublicTheme({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("sunshine");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      const restored = themes.find(({ id }) => id === (stored && (legacy[stored] ?? stored)));
      // Restore the browser preference after the server's default has hydrated.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (restored) setTheme(restored.id);
    } catch {
      // The default palette remains available with restricted storage.
    }
  }, []);

  function selectTheme(selected: Theme) {
    setTheme(selected);
    try {
      window.localStorage.setItem(storageKey, selected);
    } catch {
      // The selection still applies for this visit.
    }
  }

  return (
    <PublicThemeContext.Provider value={{ theme, selectTheme }}>
      <div className="village-os theme-sukarami" data-village-theme={theme}>{children}</div>
    </PublicThemeContext.Provider>
  );
}

export function SkyMotif() {
  const prefs = useContext(PublicThemeContext);
  return <span className="sky-motif"><IkonDesa name={motifs[prefs?.theme ?? "sunshine"]} size={42} /></span>;
}

export function PublicThemePicker() {
  const preferences = useContext(PublicThemeContext);
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  if (!preferences) return null;

  function close() {
    setExpanded(false);
    trigger.current?.focus();
  }

  return (
    <div className="theme-selector" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false); }} onKeyDown={(event) => {
      if (event.key === "Escape" && expanded) close();
    }}>
      <button
        className="theme-selector__trigger"
        type="button"
        ref={trigger}
        aria-label="Tema"
        aria-expanded={expanded}
        aria-controls="tema-situs-publik"
        onClick={() => setExpanded((open) => !open)}
      >
        <Palette size={17} aria-hidden="true" />
        <span>Tema</span>
      </button>
      <div id="tema-situs-publik" className="theme-selector__panel" hidden={!expanded}>
        <div className="theme-selector__heading">
          <strong>Personalisasi tampilan</strong>
          <button type="button" aria-label="Tutup pilihan tema" onClick={close}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="theme-selector__list">
          {themes.map(({ id, nama, deskripsi, warna }) => (
            <button
              type="button"
              key={id}
              className={`theme-option ${preferences.theme === id ? "theme-option--active" : ""}`}
              aria-pressed={preferences.theme === id}
              onClick={() => preferences.selectTheme(id)}
            >
              <IkonDesa name={motifs[id]} size={26} />
              <span className="theme-option__swatches" aria-hidden="true">
                {warna.map((color) => <i key={color} style={{ backgroundColor: color }} />)}
              </span>
              <span className="theme-option__copy"><strong>{nama}</strong><small>{deskripsi}</small></span>
              {preferences.theme === id && <Check aria-hidden="true" size={17} />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
