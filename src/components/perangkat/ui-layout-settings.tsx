"use client";

import { useState } from "react";
import { ArrowLeftRight, BadgeCheck, Check, CircleHelp, Plus, RotateCcw, ShieldCheck, Sparkles, X } from "lucide-react";
import { resetUiLayoutPreferences, setInternalUiMode, useInternalUiMode } from "@/lib/ui-preferences";
import { Button, IconButton } from "@/components/ui/button";

export function UiLayoutSettings() {
  const mode = useInternalUiMode();
  const [reset, setReset] = useState(false);

  return <div className="bj-ui-settings">
    <section className="bj-ui-settings__hero">
      <span><Sparkles size={18} /> PREFERENSI WORKSPACE</span>
      <h2>Tampilan & Layout</h2>
      <p>Pilihan ini tersimpan di browser dan hanya mengatur cara kerja antarmuka. Data, akun, surat, mandat, dan konfigurasi database tetap sama.</p>
    </section>
    <section className="bj-ui-settings__modes" aria-label="Pilih mode antarmuka">
      <button type="button" className={mode === "classic" ? "is-selected" : ""} aria-pressed={mode === "classic"} onClick={() => setInternalUiMode("classic")}>
        <span className="bj-ui-settings__mode-icon"><ShieldCheck size={20} /></span><span><strong>Classic Mode</strong><small>Tata letak navigasi sidebar yang akrab, dengan semua modul dan alur kerja tetap aktif.</small></span>{mode === "classic" && <Check size={17} />}
      </button>
      <button type="button" className={mode === "workflow-os" ? "is-selected" : ""} aria-pressed={mode === "workflow-os"} onClick={() => setInternalUiMode("workflow-os")}>
        <span className="bj-ui-settings__mode-icon"><Sparkles size={20} /></span><span><strong>Workflow OS 2.0</strong><small>Workspace kompak untuk Workflow Studio, data, peta, analitik, dan pusat kendali.</small></span>{mode === "workflow-os" && <Check size={17} />}
      </button>
    </section>
    <section className="bj-ui-settings__reset">
      <div><strong>Reset tampilan ke default</strong><p>Mengembalikan mode dan preferensi layout lokal seperti panel, navigasi, tabel, filter, serta workspace. Sesi login, draft, dan seluruh data tetap tersimpan.</p></div>
      <Button variant="secondary" onClick={() => { resetUiLayoutPreferences(); setReset(true); window.setTimeout(() => setReset(false), 3000); }}><RotateCcw size={15} /> {reset ? "Tampilan dipulihkan" : "Reset tampilan ke default"}</Button>
    </section>
    <p className="bj-ui-settings__note"><ShieldCheck size={15} /> Preferensi layout tidak mengubah role, hak akses, atau data Supabase.</p>

    <details className="bj-ui-settings__showcase">
      <summary>Referensi komponen UI</summary>
      <div className="bj-ui-settings__showcase-grid">
        <section>
          <h3>Tombol</h3>
          <div className="bj-ui-settings__showcase-buttons">
            <Button variant="primary"><Plus /> Tambah</Button>
            <Button variant="secondary"><CircleHelp /> Bantuan</Button>
            <Button variant="success"><BadgeCheck /> Setujui</Button>
            <Button variant="warning">Kembalikan</Button>
            <Button variant="danger"><X /> Cabut akses</Button>
            <Button variant="ghost">Tutup</Button>
            <Button size="small" variant="secondary">Ringkas</Button>
            <IconButton label="Ganti mode" icon={<ArrowLeftRight />} />
          </div>
        </section>
        <section>
          <h3>Tipografi</h3>
          <div className="bj-ui-settings__type-sample"><strong>Judul halaman · 17 px</strong><b>Judul section · 14 px</b><span>Panel · 13 px · Teks tabel · 12 px</span><small>Metadata dan badge · 11 px</small></div>
        </section>
        <section>
          <h3>Form controls</h3>
          <div className="bj-ui-settings__control-sample"><input aria-label="Contoh pencarian" placeholder="Cari data..." /><select aria-label="Contoh filter"><option>Semua status</option></select><label><input type="checkbox" /> Pilih baris</label></div>
        </section>
        <section>
          <h3>Tabel dan workspace</h3>
          <table className="bj-ui-settings__table-sample"><thead><tr><th>Data</th><th>Status</th></tr></thead><tbody><tr><td>Contoh record</td><td>Aktif</td></tr></tbody></table>
          <div className="bj-ui-settings__workspace-sample"><span>Daftar</span><span>Area kerja</span><span>Inspector</span></div>
        </section>
      </div>
      <p className="bj-ui-settings__showcase-note">Pratinjau visual komponen bersama; tindakan pada contoh ini tidak menjalankan operasi data.</p>
    </details>
  </div>;
}
