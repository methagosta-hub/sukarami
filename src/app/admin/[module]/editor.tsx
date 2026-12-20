"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type CmsConfig = {
  slug: string;
  type: string;
  title: string;
  singular: string;
  fields: ReadonlyArray<readonly [string, string, string, boolean?, string[]?]>;
};

const DEFAULT_HOME_SECTIONS = [
  { sectionKey: "hero", visible: true },
  { sectionKey: "welcome", visible: true },
  { sectionKey: "statistics", visible: true },
  { sectionKey: "services", visible: true },
  { sectionKey: "profile", visible: true },
  { sectionKey: "government", visible: true },
  { sectionKey: "figures", visible: true },
  { sectionKey: "news", visible: true },
  { sectionKey: "gallery", visible: true },
  { sectionKey: "documents", visible: true },
  { sectionKey: "cta", visible: true },
];

function richTextToPlainText(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value.map((block) => {
    if (!block || typeof block !== "object") return "";
    const item = block as { _type?: string; children?: Array<{ text?: string }>; text?: string };
    if (item._type === "block" && Array.isArray(item.children)) {
      return item.children.map((child) => child?.text || "").join("");
    }
    return item.text || "";
  }).filter(Boolean).join("\n\n");
}

function jsonValue(name: string, value: unknown) {
  if (typeof value === "string") return value;
  if (value !== undefined && value !== null) return JSON.stringify(value, null, 2);
  if (name === "sections") return JSON.stringify(DEFAULT_HOME_SECTIONS, null, 2);
  return "[]";
}

const HOME_SECTION_LABELS: Record<string, string> = {
  hero: "Hero / banner utama",
  welcome: "Pengantar beranda",
  statistics: "Statistik desa",
  services: "Layanan desa",
  profile: "Profil singkat desa",
  government: "Struktur pemerintahan",
  figures: "Profil tokoh pilihan",
  news: "Berita, pengumuman, dan kegiatan",
  gallery: "Galeri foto dan video",
  documents: "Dokumen publik",
  cta: "Banner ajakan",
};

type HomeSectionRow = { sectionKey: string; visible?: boolean; label?: string };

function normalizeHomeSections(value: unknown): HomeSectionRow[] {
  const saved = Array.isArray(value)
    ? value.filter((item): item is HomeSectionRow =>
        Boolean(item && typeof item === "object" && typeof (item as HomeSectionRow).sectionKey === "string" &&
        Object.prototype.hasOwnProperty.call(HOME_SECTION_LABELS, (item as HomeSectionRow).sectionKey)),
      )
    : [];
  const seen = new Set(saved.map((item) => item.sectionKey));
  return [
    ...saved,
    ...DEFAULT_HOME_SECTIONS.filter((item) => !seen.has(item.sectionKey)),
  ];
}

function HomeSectionManager({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (rows: HomeSectionRow[]) => void;
}) {
  const rows = normalizeHomeSections(value);

  function move(index: number, direction: -1 | 1) {
    const destination = index + direction;
    if (destination < 0 || destination >= rows.length) return;
    const next = [...rows];
    const [selected] = next.splice(index, 1);
    next.splice(destination, 0, selected);
    onChange(next);
  }

  return (
    <div className="cms-home-section-manager">
      <div className="cms-home-section-manager__intro">
        <GripVertical size={17} />
        <span>Susunan dari atas ke bawah mengikuti urutan bagian pada halaman utama. Gunakan panah untuk memindahkan dan ikon mata untuk menampilkan atau menyembunyikan bagian.</span>
      </div>
      <ol>
        {rows.map((row, index) => (
          <li key={row.sectionKey} className={row.visible === false ? "is-hidden" : ""}>
            <span className="cms-home-section-manager__number">{String(index + 1).padStart(2, "0")}</span>
            <strong>{HOME_SECTION_LABELS[row.sectionKey] || row.label || row.sectionKey}</strong>
            <div className="cms-home-section-manager__actions">
              <button type="button" aria-label="Pindahkan ke atas" title="Pindahkan ke atas" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
              <button type="button" aria-label="Pindahkan ke bawah" title="Pindahkan ke bawah" disabled={index === rows.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
              <button
                type="button"
                aria-label={row.visible === false ? "Tampilkan bagian" : "Sembunyikan bagian"}
                title={row.visible === false ? "Tampilkan bagian" : "Sembunyikan bagian"}
                onClick={() => onChange(rows.map((item, itemIndex) => itemIndex === index ? { ...item, visible: item.visible === false } : item))}
              >
                {row.visible === false ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </li>
        ))}
      </ol>
      <small>Perubahan urutan dan visibilitas diterapkan setelah tombol Simpan ditekan.</small>
    </div>
  );
}

export function CmsEditor({
  config,
  initial,
  documentId,
}: {
  config: CmsConfig;
  initial: Record<string, unknown> | null;
  documentId: string | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>(initial || {});
  const [changedFields, setChangedFields] = useState<Set<string>>(new Set());
  const [files, setFiles] = useState<Record<string, File>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const set = (name: string, value: unknown) => {
    setValues((current) => ({ ...current, [name]: value }));
    setChangedFields((current) => new Set(current).add(name));
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    const data: Record<string, unknown> = {};
    try {
      for (const [name, , fieldType] of config.fields) {
        if (!changedFields.has(name)) continue;
        if (fieldType === "json") {
          const fieldValue = values[name];
          if (typeof fieldValue === "string") {
            const raw = fieldValue.trim();
            data[name] = raw ? JSON.parse(raw) : [];
          } else {
            data[name] = fieldValue ?? [];
          }
        } else {
          data[name] = values[name];
        }
      }
    } catch {
      setMessage("Format JSON belum valid. Periksa tanda kurung, koma, dan tanda kutip.");
      setSaving(false);
      return;
    }

    for (const name of ["slug", "coverAlt", "backgroundAlt", "photoAlt", "alt"]) {
      delete data[name];
    }

    const form = new FormData();
    form.set("type", config.type);
    if (documentId) form.set("id", documentId);
    form.set("data", JSON.stringify(data));
    for (const [key, file] of Object.entries(files)) form.set("file:" + key, file);

    try {
      const response = await fetch("/api/cms", {
        method: "POST",
        body: form,

      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan.");
      setMessage("Berhasil disimpan ke Sanity.");
      router.push("/admin/" + config.slug);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!documentId || !window.confirm("Hapus konten ini secara permanen?")) return;
    setSaving(true);
    try {
      const response = await fetch("/api/cms?id=" + encodeURIComponent(documentId), {
        method: "DELETE",

      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menghapus.");
      router.push("/admin/" + config.slug);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal menghapus.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="cms-editor" onSubmit={submit}>
      <div className="cms-editor__top">
        <div>
          <span className="cms-dashboard__eyebrow">{documentId ? "EDIT KONTEN" : "INPUT KONTEN BARU"}</span>
          <h2>{documentId ? "Ubah" : "Tambah"} {config.singular}</h2>
          <p>Isi kolom yang diperlukan. Data disimpan langsung ke Sanity.</p>
        </div>
        <Link href={"/admin/" + config.slug}>Kembali ke daftar</Link>
      </div>

      <div className="cms-editor__grid">
        {config.fields
          .filter(([name]) => !["slug", "coverAlt", "backgroundAlt", "photoAlt", "alt"].includes(name))
          .map((field) => {
            const [name, label, type, required, options] = field;
            const value = values[name];
            const fieldType = type as string;
            let control;

            if (fieldType === "boolean") {
              control = (
                <span className="cms-field__check">
                  <input
                    type="checkbox"
                    checked={value === undefined && name === "isVisible" ? true : Boolean(value)}
                    onChange={(event) => set(name, event.target.checked)}
                  />
                  Aktif
                </span>
              );
            } else if (fieldType === "list") {
              control = (
                <select
                  required={Boolean(required)}
                  value={String(value ?? (name === "backgroundPosition" ? "center 20%" : ""))}
                  onChange={(event) => set(name, event.target.value)}
                >
                  <option value="">Pilih {label.toLowerCase()}</option>
                  {(options || []).map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              );
            } else if (fieldType === "image" || fieldType === "file") {
              control = (
                <>
                  <input
                    type="file"
                    accept={fieldType === "image" ? "image/*" : ".pdf,.doc,.docx,.xls,.xlsx"}
                    required={Boolean(required) && !value}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) setFiles((current) => ({ ...current, [name]: file }));
                    }}
                  />
                  <small>{files[name]?.name || (value ? "File sudah tersimpan. Pilih file baru untuk mengganti." : "Unggah " + (fieldType === "image" ? "gambar" : "dokumen"))}</small>
                </>
              );
            } else if (fieldType === "long" || fieldType === "rich") {
              control = (
                <>
                  <textarea
                    rows={fieldType === "rich" ? 10 : 4}
                    required={Boolean(required)}
                    value={fieldType === "rich"
                      ? richTextToPlainText(value)
                      : typeof value === "string"
                        ? value
                        : Array.isArray(value)
                          ? value.map((item) => typeof item === "string" ? item : "").join("\n")
                          : ""}
                    placeholder={fieldType === "rich" ? "Tulis paragraf. Pisahkan paragraf dengan satu baris kosong." : "Isi " + label.toLowerCase()}
                    onChange={(event) => set(name, event.target.value)}
                  />
                  {fieldType === "rich" && Array.isArray(value) && !changedFields.has(name) && (
                    <small>Naskah lama dimuat. Format lama akan tetap dipertahankan jika kolom ini tidak diedit.</small>
                  )}
                </>
              );
            } else if (fieldType === "json" && name === "sections") {
              control = <HomeSectionManager value={value} onChange={(rows) => set(name, rows)} />;
            } else if (fieldType === "json") {
              control = (
                <>
                  <textarea
                    rows={14}
                    spellCheck={false}
                    className="cms-field__json"
                    value={jsonValue(name, value)}
                    onChange={(event) => set(name, event.target.value)}
                    placeholder="Masukkan JSON yang valid."
                  />
                  <small>Gunakan format JSON yang valid untuk data terstruktur.</small>
                </>
              );
            } else {
              control = (
                <input
                  type={fieldType === "number" ? "number" : fieldType === "date" ? "date" : fieldType === "datetime" ? "datetime-local" : "text"}
                  required={Boolean(required)}
                  value={String(name === "slug" && value && typeof value === "object"
                    ? (value as { current?: string }).current || ""
                    : value ?? "")}
                  onChange={(event) => set(name, fieldType === "number"
                    ? event.target.value === "" ? "" : Number(event.target.value)
                    : event.target.value)}
                  placeholder={"Isi " + label.toLowerCase()}
                />
              );
            }

            return (
              <label className={"cms-field " + (["long", "rich", "json"].includes(fieldType) ? "cms-field--wide" : "")} key={name}>
                <span>{label}{required && <b> *</b>}</span>
                {control}
              </label>
            );
          })}
      </div>

      <div className="cms-editor__actions">
        <button className="cms-dashboard__primary" type="submit" disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan ke Sanity"}
        </button>
        {documentId && <button className="cms-editor__delete" type="button" onClick={remove} disabled={saving}>Hapus</button>}
        <Link className="cms-dashboard__secondary cms-editor__cancel" href={"/admin/" + config.slug}>Batal</Link>
      </div>
      {message && <p className="cms-editor__message" role="status">{message}</p>}
    </form>
  );
}
