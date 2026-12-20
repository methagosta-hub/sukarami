"use client";

import { useRef, useState, type FormEvent } from "react";
import { BriefcaseBusiness, Cross, Diamond, FileText, GraduationCap, HeartHandshake, House, LoaderCircle, Plus, Save, Users } from "lucide-react";
import { StudioDialog } from "./studio-dialog";
import styles from "./service-studio.module.css";
import { useRouter } from "next/navigation";
import type { ServiceCategory } from "@/lib/perangkat/service-category";
import { saveServiceCategory } from "@/app/perangkat/(app)/pelayanan/actions";

export function CategoryPicker({ categories, value, onChange, legacy }: {
  categories: ServiceCategory[]; value: string; onChange: (id: string) => void; legacy?: string;
}) {
  const [search, setSearch] = useState("");
  const options = categories.filter(c => c.id === value || (c.aktif && (c.nama + " " + c.prefix).toLowerCase().includes(search.toLowerCase())));
  return <fieldset><legend>Kategori pelayanan</legend>
    <input aria-label="Cari kategori" placeholder="Cari nama atau prefix" value={search} onChange={e => setSearch(e.target.value)} />
    <select aria-label="Kategori pelayanan" required={!legacy} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{legacy ? legacy + " · Perlu verifikasi" : "Pilih kategori"}</option>
      {options.map(c => <option key={c.id} value={c.id}>{c.ikon} {c.nama} ({c.prefix}){c.aktif ? "" : " · Nonaktif"}</option>)}
    </select>
  </fieldset>;
}

const icons = [
  { value: "◆", label: "Umum", Icon: Diamond },
  { value: "▤", label: "Dokumen", Icon: FileText },
  { value: "♟", label: "Penduduk", Icon: Users },
  { value: "⌂", label: "Rumah", Icon: House },
  { value: "♡", label: "Sosial", Icon: HeartHandshake },
  { value: "✚", label: "Kesehatan", Icon: Cross },
  { value: "▣", label: "Usaha", Icon: BriefcaseBusiness },
  { value: "✦", label: "Pendidikan", Icon: GraduationCap },
];
const colors = ["#315f58", "#315785", "#5e4681", "#82501d", "#9b3947", "#405468"];
const empty = { nama: "", prefix: "", ikon: "◆", warna: colors[0], urutan: 0, aktif: true };
type Draft = typeof empty;

function editable(category?: ServiceCategory): Draft {
  if (!category) return empty;
  const { nama, prefix, ikon, warna, urutan, aktif } = category;
  return { nama, prefix, ikon, warna, urutan, aktif };
}

export function CategoryManager({ categories, counts, onClose }: {
  categories: ServiceCategory[]; counts: Record<string, number>; onClose: () => void;
}) {
  const [id, setId] = useState(categories[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState<Record<string, ServiceCategory>>({});
  const [draft, setDraft] = useState(() => editable(categories[0]));
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const router = useRouter();
  const entries = Array.from(new Map([...categories, ...Object.values(saved)].map(category => [category.id, category])).values())
    .sort((a,b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama, "id"));
  const current = entries.find(category => category.id === id);
  const dirty = JSON.stringify(draft) !== JSON.stringify(editable(current));
  const filtered = entries.filter(c => (c.nama + " " + c.prefix).toLowerCase().includes(search.trim().toLowerCase()));

  function select(category?: ServiceCategory) {
    if (pending.current || (dirty && !window.confirm("Buang perubahan yang belum disimpan?"))) return;
    setId(category?.id ?? "");
    setDraft(editable(category));
    setNotice(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setNotice(undefined);
    try {
      const data = new FormData(event.currentTarget);
      data.set("ikon", draft.ikon);
      data.set("warna", draft.warna);
      const result = await saveServiceCategory(id, data);
      if (result.error) {
        setNotice({ message: result.error, error: true });
        return;
      }
      const values = { ...draft, nama: draft.nama.trim(), id: result.id, nomor_terakhir: current?.nomor_terakhir ?? 0 };
      setSaved(previous => ({ ...previous, [values.id]: values }));
      setId(values.id);
      setDraft(editable(values));
      setNotice({ message: "Kategori berhasil disimpan." });
      router.refresh();
    } catch {
      setNotice({ message: "Kategori gagal disimpan. Periksa koneksi dan coba lagi.", error: true });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <StudioDialog title="Kelola Kategori Pelayanan" wide dirty={dirty} saving={saving} onClose={onClose}
    footer={close => <>
      {notice && <p className={notice.error ? styles.error : styles.success} role={notice.error ? "alert" : "status"}>{notice.message}</p>}
      <button type="button" className="bj-button" onClick={close} disabled={saving}>Tutup</button>
      <button form="service-category-form" type="submit" className="bj-button bj-button--primary" disabled={saving}>
        {saving ? <LoaderCircle size={16} className="bj-spin" /> : <Save size={16} />}
        {saving ? "Menyimpan…" : "Simpan Kategori"}
      </button>
    </>}>
    <div className={styles.categoryBody}>
      <aside className={styles.categoryList} aria-label="Daftar kategori">
        <button type="button" className="bj-button" disabled={saving} onClick={() => select()}><Plus size={16} /> Kategori Baru</button>
        <input aria-label="Cari kategori" placeholder="Cari nama atau prefix" value={search} onChange={event => setSearch(event.target.value)} />
        <div className={styles.rows}>
          {filtered.map(category => {
            const Icon = icons.find(icon => icon.value === category.ikon)?.Icon;
            return <button type="button" className={styles.row} key={category.id} aria-pressed={id === category.id} disabled={saving} onClick={() => select(category)}>
              <span className={styles.rowIcon} style={{ color: category.warna }}>{Icon ? <Icon size={17} /> : category.ikon}</span>
              <span><strong>{category.nama}</strong><small>{category.prefix} · {counts[category.id] ?? 0} pelayanan</small></span>
              <small className={category.aktif ? styles.success : undefined}>{category.aktif ? "Aktif" : "Nonaktif"}</small>
            </button>;
          })}
          {!filtered.length && <p>Kategori tidak ditemukan.</p>}
        </div>
      </aside>
      <form id="service-category-form" className={styles.categoryEditor} onSubmit={submit}>
        <h3>{current ? "Edit kategori" : "Kategori baru"}</h3>
        <fieldset disabled={saving} className={styles.fields}>
          <label>Nama kategori<input name="nama" required maxLength={80} value={draft.nama} onChange={event => setDraft({ ...draft, nama: event.target.value })} /></label>
          <div className={styles.grid}>
            <label>Prefix<input name="prefix" required pattern="[A-Z]{1,12}" maxLength={12} value={draft.prefix} onChange={event => setDraft({ ...draft, prefix: event.target.value.toUpperCase() })} /></label>
            <label>Urutan tampilan<input name="urutan" type="number" required min={0} max={2147483647} value={draft.urutan} onChange={event => setDraft({ ...draft, urutan: Number(event.target.value) })} /></label>
          </div>
          <fieldset><legend>Ikon</legend><div className={styles.choices}>
            {icons.map(({ value, label, Icon }) => <button key={value} type="button" title={label} aria-label={label} aria-pressed={draft.ikon === value} onClick={() => setDraft({ ...draft, ikon: value })}><Icon size={18} /></button>)}
            {!icons.some(icon => icon.value === draft.ikon) && <span title="Ikon tersimpan">{draft.ikon}</span>}
          </div></fieldset>
          <fieldset><legend>Warna</legend><div className={styles.choices}>
            {colors.map(color => <button key={color} type="button" className={styles.swatch} style={{ backgroundColor: color }} aria-label={color} aria-pressed={draft.warna === color} onClick={() => setDraft({ ...draft, warna: color })} />)}
            <input type="color" aria-label="Warna kustom" value={draft.warna} onChange={event => setDraft({ ...draft, warna: event.target.value })} />
          </div></fieldset>
          <label className={styles.switch}><input name="aktif" role="switch" type="checkbox" checked={draft.aktif} onChange={event => setDraft({ ...draft, aktif: event.target.checked })} /> Kategori aktif</label>
          <label>Preview kode pelayanan<input className={styles.code} readOnly value={(draft.prefix || "PREFIX") + "-SKTM-001"} /></label>
        </fieldset>
      </form>
    </div>
  </StudioDialog>;
}
