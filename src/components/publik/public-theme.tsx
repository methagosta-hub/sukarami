"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Palette, X } from "lucide-react";
import { temaSitus } from "@/components/tata-letak/theme-provider";

const themes = [
  { id: "digital", nama: "Digital Village", deskripsi: "Indigo dan biru lembut", warna: ["#161632", "#cbc0ff", "#f4f5fb"] },
  ...temaSitus,
] as const;
type Theme = (typeof themes)[number]["id"];
const storageKey = "muara-teladan-public-theme";
const PublicThemeContext = createContext<{ theme: Theme; selectTheme: (theme: Theme) => void } | null>(null);

export function PublicTheme({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("digital");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      const restored = themes.find(({ id }) => id === stored);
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
      <div className="village-os" data-village-theme={theme}>{children}</div>
    </PublicThemeContext.Provider>
  );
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
    <div className="theme-selector" onKeyDown={(event) => {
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
