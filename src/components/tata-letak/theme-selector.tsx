"use client";

import { useState } from "react";
import { Check, Palette, X } from "lucide-react";
import { temaSitus, useTema } from "./theme-provider";

export function ThemeSelector() {
  const [terbuka, setTerbuka] = useState(false);
  const { tema, setTema } = useTema();

  return (
    <div className="theme-selector">
      <button
        type="button"
        className="theme-selector__trigger"
        aria-expanded={terbuka}
        aria-controls="pilihan-tema"
        onClick={() => setTerbuka((value) => !value)}
      >
        <Palette size={17} />
        <span>Tema</span>
        <span className="theme-selector__active-dot" />
      </button>
      {terbuka && (
        <div className="theme-selector__panel" id="pilihan-tema">
          <div className="theme-selector__heading">
            <div>
              <strong>Personalisasi tampilan</strong>
              <p>Pilih warna untuk seluruh website</p>
            </div>
            <button type="button" aria-label="Tutup pilihan tema" onClick={() => setTerbuka(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="theme-selector__list">
            {temaSitus.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`theme-option ${tema === item.id ? "theme-option--active" : ""}`}
                onClick={() => setTema(item.id)}
                aria-pressed={tema === item.id}
              >
                <span className="theme-option__swatches">
                  {item.warna.map((warna) => <i key={warna} style={{ backgroundColor: warna }} />)}
                </span>
                <span className="theme-option__copy">
                  <strong>{item.nama}</strong>
                  <small>{item.deskripsi}</small>
                </span>
                {tema === item.id && <Check size={18} className="theme-option__check" />}
              </button>
            ))}
          </div>
          <p className="theme-selector__note">Pilihan tema tersimpan otomatis di perangkat ini.</p>
        </div>
      )}
    </div>
  );
}
