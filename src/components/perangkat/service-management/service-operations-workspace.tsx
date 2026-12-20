"use client";

import { serviceInitials, type ServiceCategory } from "@/lib/perangkat/service-category";
import { CategoryPicker } from "./service-categories";
import { StudioDialog } from "./studio-dialog";
import styles from "./service-studio.module.css";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, Check, Circle, Clock3, FileText, LoaderCircle, Save, ShieldCheck } from "lucide-react";
import { createServiceRecord, updateServiceRecord } from "@/app/perangkat/(app)/pelayanan/actions";
import type { ServiceField, ServiceRequirement } from "@/components/perangkat/service-management/service-configuration-workspace";
import { getServiceReadiness } from "@/lib/perangkat/service-readiness";

type Service = {
  id: string; kategori_id: string | null; judul_singkat: string | null; kode_layanan: string; nama_layanan: string; kelompok_layanan: string; deskripsi: string | null;
  estimasi_hari_kerja: number; perlu_verifikasi_rt_rw: boolean; dapat_diajukan_daring: boolean;
  tampil_di_masyarakat: boolean; aktif: boolean; urutan: number; gunakan_template_surat: boolean; templat_surat_id: string | null;
};
type Template = { id: string; kode_templat: string; nama_templat: string; nomor_versi: number; editor: "Hybrid Studio" | "Legacy Editor"; expectedTokens: string[] };
type Link = { id: string; jenis_layanan_id: string; templat_surat_id: string; urutan: number; wajib: boolean; aktif: boolean };

export function ServiceCreateDialog({ categories, onClose, onCreated }: {
  categories: ServiceCategory[]; onClose: () => void; onCreated: (id: string) => void;
}) {
  const router = useRouter();
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({ kategori_id: "", nama_layanan: "", judul_singkat: "", deskripsi: "" });
  const [custom, setCustom] = useState(false);
  const category = categories.find(c => c.id === draft.kategori_id);
  const nextNumber = category ? String(BigInt(category.nomor_terakhir) + BigInt(1)).padStart(3, "0") : "";
  const preview = category && draft.judul_singkat ? [category.prefix, draft.judul_singkat, nextNumber].join("-") : "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await createServiceRecord({ ...draft, estimasi_hari_kerja: 1, urutan: 0 });
      router.refresh();
      onCreated(result.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pelayanan gagal dibuat.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <StudioDialog title="Tambah Pelayanan" dirty={Object.values(draft).some(Boolean)} saving={saving} onClose={onClose}
    footer={close => <>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button type="button" className="bj-button" disabled={saving} onClick={close}>Batal</button>
      <button form="service-create-form" type="submit" className="bj-button bj-button--primary" disabled={saving}>
        {saving ? <LoaderCircle size={16} className="bj-spin" /> : <Save size={16} />}
        {saving ? "Menyimpan…" : "Buat pelayanan"}
      </button>
    </>}>
    <form id="service-create-form" className={styles.createBody} onSubmit={submit}>
      <fieldset disabled={saving} className={styles.fields}>
        <p>Pelayanan baru disimpan sebagai nonaktif.</p>
        <label>Nama pelayanan<input required maxLength={160} value={draft.nama_layanan} onChange={event => setDraft({
          ...draft, nama_layanan: event.target.value, judul_singkat: custom ? draft.judul_singkat : serviceInitials(event.target.value),
        })} /></label>
        <CategoryPicker categories={categories} value={draft.kategori_id} onChange={kategori_id => setDraft({ ...draft, kategori_id })} />
        <div className={styles.grid}>
          <label>Judul singkat<input required pattern="[A-Z0-9]{1,24}" maxLength={24} value={draft.judul_singkat} onChange={event => {
            setCustom(Boolean(event.target.value));
            setDraft({ ...draft, judul_singkat: event.target.value.toUpperCase() });
          }} /></label>
          <label>Preview kode pelayanan<input className={styles.code} readOnly value={preview} /></label>
        </div>
        <small>Nomor urut final ditetapkan saat pelayanan disimpan.</small>
        <label>Deskripsi pelayanan<textarea rows={3} maxLength={3000} value={draft.deskripsi} onChange={event => setDraft({ ...draft, deskripsi: event.target.value })} /></label>
      </fieldset>
    </form>
  </StudioDialog>;
}

export function ServiceEditorDrawer({ categories, service, canManage, onClose }: { categories: ServiceCategory[]; service: Service; canManage: boolean; onClose: () => void }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState({ kategori_id: service.kategori_id ?? "", nama_layanan: service.nama_layanan, kelompok_layanan: service.kelompok_layanan, deskripsi: service.deskripsi ?? "", estimasi_hari_kerja: String(service.estimasi_hari_kerja), urutan: String(service.urutan), perlu_verifikasi_rt_rw: service.perlu_verifikasi_rt_rw, dapat_diajukan_daring: service.dapat_diajukan_daring, tampil_di_masyarakat: service.tampil_di_masyarakat, aktif: service.aktif });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await updateServiceRecord({ ...draft, id: service.id, estimasi_hari_kerja: Number(draft.estimasi_hari_kerja), urutan: Number(draft.urutan) });
      setMessage("Pelayanan berhasil diperbarui.");
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Perubahan pelayanan gagal disimpan."); }
    finally { setSaving(false); }
  }

  return <div className="bj-service-config__backdrop bj-service-editor__backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
    <aside className="bj-service-editor" role="dialog" aria-modal="true" aria-labelledby="bj-service-editor-title">
      <header><div><span className="bj-eyebrow">KONFIGURASI · {service.kode_layanan}</span><h2 id="bj-service-editor-title">Edit Pelayanan</h2></div><button type="button" onClick={onClose} aria-label="Tutup" disabled={saving}>×</button></header>
      <form onSubmit={(event) => void submit(event)}>
        {message && <div className="bj-service-config__feedback is-success" role="status">{message}</div>}
        <div className="bj-service-editor__section-title">Identitas pelayanan</div>
        <label>Nama pelayanan<input required maxLength={160} value={draft.nama_layanan} onChange={(event) => setDraft({ ...draft, nama_layanan: event.target.value })} /></label>
        <CategoryPicker categories={categories} legacy={!service.kategori_id ? service.kelompok_layanan : undefined} value={draft.kategori_id} onChange={kategori_id => setDraft({...draft,kategori_id})} />
        <label>Judul singkat<input readOnly value={service.judul_singkat ?? "Kode lama"} /></label>
        <label>Kode pelayanan<input readOnly value={service.kode_layanan} /></label>
        <label>Deskripsi pelayanan<textarea rows={3} maxLength={3000} value={draft.deskripsi} onChange={(event) => setDraft({ ...draft, deskripsi: event.target.value })} /></label>
        <label className="bj-service-editor__check"><input type="checkbox" checked={draft.aktif} onChange={(event) => setDraft({ ...draft, aktif: event.target.checked })} /> Pelayanan aktif</label>
        <div className="bj-service-config__form-grid"><label>Estimasi (hari kerja)<input required type="number" min="1" max="365" value={draft.estimasi_hari_kerja} onChange={(event) => setDraft({ ...draft, estimasi_hari_kerja: event.target.value })} /></label><label>Urutan tampilan<input required type="number" min="0" max="9999" value={draft.urutan} onChange={(event) => setDraft({ ...draft, urutan: event.target.value })} /></label></div>
        <div className="bj-service-editor__section-title">Kanal dan publikasi</div>
        <label className="bj-service-editor__check"><input type="checkbox" checked={draft.perlu_verifikasi_rt_rw} onChange={(event) => setDraft({ ...draft, perlu_verifikasi_rt_rw: event.target.checked })} /> Memerlukan verifikasi RT/RW</label>
        <label className="bj-service-editor__check"><input type="checkbox" checked={draft.dapat_diajukan_daring} onChange={(event) => setDraft({ ...draft, dapat_diajukan_daring: event.target.checked })} /> Dapat diajukan daring</label>
        <label className="bj-service-editor__check"><input type="checkbox" checked={draft.tampil_di_masyarakat} onChange={(event) => setDraft({ ...draft, tampil_di_masyarakat: event.target.checked })} /> Tampilkan pada portal masyarakat</label>

        {error && <p className="bj-service-config__form-error" role="alert">{error}</p>}
        <footer><button type="button" className="bj-button" onClick={onClose} disabled={saving}>{message ? "Selesai" : "Batal"}</button><button type="submit" className="bj-button bj-button--primary" disabled={!canManage || saving}>{saving ? <LoaderCircle size={15} className="bj-spin" /> : <Save size={15} />} Simpan perubahan</button></footer>
      </form>
    </aside>
  </div>;
}

export function ServiceProcedureWorkspace({ service, onEdit }: { service: Service; onEdit?: () => void }) {
  const steps = [
    { title: "Pengajuan diterima", status: "diajukan", note: "Permohonan masuk ke antrean layanan." },
    ...(service.perlu_verifikasi_rt_rw ? [{ title: "Verifikasi RT/RW", status: "verifikasi_rt_rw", note: "Tahap ini aktif sesuai pengaturan pelayanan." }] : []),
    { title: "Verifikasi desa", status: "verifikasi_desa", note: "Petugas memeriksa berkas dan data permohonan." },
    { title: "Perbaikan pemohon", status: "perlu_perbaikan", note: "Tahap kondisional; permohonan dapat dikembalikan untuk dilengkapi." },
    { title: "Persetujuan", status: "menunggu_persetujuan", note: "Kondisional: verifikasi desa dapat menuju persetujuan atau persetujuan langsung." },
    { title: "Disetujui", status: "disetujui", note: "Persetujuan hanya dapat dilakukan jika ada persyaratan wajib aktif." },
    { title: "Pembuatan dokumen", status: "pembuatan_dokumen", note: "Pembuatan keluaran berjalan pada tahapan permohonan existing." },
    { title: "Penandatanganan", status: "ditandatangani", note: "Mengikuti mekanisme penandatanganan surat yang sudah berlaku." },
    { title: "Dokumen diterbitkan", status: "diterbitkan", note: "Surat terbit ditautkan pada permohonan." },
    { title: "Selesai", status: "selesai", note: "Permohonan ditutup setelah dokumen diterbitkan." },
  ];
  return <div className="bj-service-ops">
    <div className="bj-service-config__toolbar"><div><h3>Prosedur pelayanan</h3><small>Transisi mengikuti proses permohonan yang berjalan</small></div><button type="button" className="bj-button" disabled={!onEdit} onClick={onEdit}>Edit pelayanan</button></div>
    <div className="bj-service-ops__facts"><div><Clock3 size={15} /><span>Estimasi<strong>{service.estimasi_hari_kerja} hari kerja</strong></span></div><div><ShieldCheck size={15} /><span>Verifikasi<strong>{service.perlu_verifikasi_rt_rw ? "RT/RW diperlukan" : "Langsung verifikasi desa"}</strong></span></div><div><Circle size={15} /><span>Kanal<strong>{service.dapat_diajukan_daring ? "Pengajuan daring tersedia" : "Pengajuan daring nonaktif"}</strong></span></div><div><FileText size={15} /><span>Kelompok<strong>{service.kelompok_layanan.replaceAll("_", " ")}</strong></span></div></div>
    {service.deskripsi && <p className="bj-service-ops__description">{service.deskripsi}</p>}
    <ol className="bj-service-stepper">{steps.map((step, index) => <li key={step.status} className={step.status === "perlu_perbaikan" || step.status === "menunggu_persetujuan" ? "is-conditional" : ""}><span className="bj-service-stepper__marker">{index + 1}</span><div><strong>{step.title}</strong><small><code>{step.status}</code> · {step.note}</small></div></li>)}</ol>
    <div className="bj-service-ops__branches"><strong>Jalur akhir</strong><span><ArrowDown size={13} /> Ditolak</span><span><ArrowUp size={13} /> Dibatalkan</span></div>
    <p className="bj-service-config__footnote">Visual ini merangkum transisi status existing. Master Alur Persetujuan tidak digunakan untuk mengubah proses.</p>
  </div>;
}

export function ServicePublicationWorkspace({ service, fields, requirements, links, templates, onEdit, onPreview }: { service: Service; fields: ServiceField[]; requirements: ServiceRequirement[]; links: Link[]; templates: Template[]; onEdit?: () => void; onPreview: () => void }) {
  const readiness = getServiceReadiness({ service, fields, requirements, links, templates });
  const overallReady = readiness.every((item) => item.state === "COMPLETE");
  const statusLine = (label: string, value: boolean, yes: string, no: string) => <div className="bj-service-publish__status" key={label}><span>{label}</span><strong className={value ? "is-on" : "is-off"}>{value ? yes : no}</strong></div>;
  return <div className="bj-service-ops">
    <div className="bj-service-config__toolbar"><div><h3>Visibilitas dan akses</h3><small>Ketiga status ini berdiri sendiri dan dibaca dari katalog layanan.</small></div><div className="bj-service-publish__actions"><button type="button" className="bj-button" disabled={!onEdit} onClick={onEdit}>Edit layanan</button><button type="button" className="bj-button bj-button--primary" onClick={onPreview}>Preview Portal</button></div></div>
    <div className="bj-service-publish__statuses">{statusLine("Status aktif layanan", service.aktif, "Aktif", "Nonaktif")}{statusLine("Pengajuan daring", service.dapat_diajukan_daring, "Diizinkan", "Tidak diizinkan")}{statusLine("Visibilitas portal masyarakat", service.tampil_di_masyarakat, "Ditampilkan", "Disembunyikan")}</div>
    <div className="bj-service-config__toolbar bj-service-publish__readiness-head"><div><h3>Pemeriksaan kesiapan</h3><small>Hasil pemeriksaan berdasarkan konfigurasi dan metadata yang terbaca saat ini.</small></div><span className={`bj-service-publish__overall${overallReady ? " is-ready" : " is-blocked"}`}>{overallReady ? "Lolos pemeriksaan" : "Perlu ditindaklanjuti"}</span></div>
    <div className="bj-service-publish__checks">{readiness.map((item) => <div key={item.label} className="bj-service-publish__check"><span className={`bj-service-publish__check-icon is-${item.state.toLowerCase().replaceAll(" ", "-")}`}>{item.state === "COMPLETE" ? <Check size={14} /> : <AlertTriangle size={14} />}</span><div><strong>{item.label} · {item.state}</strong><small>{item.detail}</small></div></div>)}</div>
    <p className="bj-service-config__footnote">Pemeriksaan kesiapan tidak mengubah status aktif atau visibilitas dan bukan pengganti penetapan standar pelayanan desa.</p>
  </div>;
}

export function PortalPreviewModal({ service, fields, requirements, documents, onClose }: { service: Service; fields: ServiceField[]; requirements: ServiceRequirement[]; documents: { id: string; nama_templat: string; urutan: number }[]; onClose: () => void }) {
  const [mode, setMode] = useState<"NIK" | "Non-NIK">("NIK");
  const [step, setStep] = useState(0);
  const activeFields = fields.filter((field) => field.jenis_layanan_id === service.id && field.aktif).sort((a, b) => a.urutan - b.urutan);
  const activeRequirements = requirements.filter((item) => item.jenis_layanan_id === service.id && item.aktif).sort((a, b) => a.urutan - b.urutan);
  const questionSteps = activeFields.length;
  const totalSteps = questionSteps + 2;
  return <div className="bj-service-config__backdrop bj-service-preview__backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="bj-service-preview" role="dialog" aria-modal="true" aria-labelledby="bj-service-preview-title"><header><div><span className="bj-eyebrow">SIMULASI · TIDAK MENGIRIM PERMOHONAN</span><h2 id="bj-service-preview-title">Preview Portal Masyarakat</h2></div><button type="button" onClick={onClose} aria-label="Tutup preview">×</button></header><div className="bj-service-preview__body"><div className="bj-service-preview__banner"><span>LAYANAN DESA</span><h3>{service.nama_layanan}</h3><p>{service.deskripsi || "Informasi layanan belum tersedia."}</p><small>Estimasi penyelesaian: {service.estimasi_hari_kerja} hari kerja</small></div><section className="bj-service-preview__mode"><h4>Mode pemohon</h4><div><button type="button" className={mode === "NIK" ? "is-selected" : ""} onClick={() => setMode("NIK")}>Pemohon dengan NIK</button><button type="button" className={mode === "Non-NIK" ? "is-selected" : ""} onClick={() => setMode("Non-NIK")}>Pemohon Non-NIK</button></div><small>Simulasi tampilan. Dukungan identitas mengikuti konfigurasi portal yang berlaku.</small></section><section><div className="bj-service-preview__wizard-head"><h4>{step === totalSteps - 1 ? "Ringkasan pengajuan" : step === 0 ? "Informasi pelayanan" : `Pertanyaan ${step} dari ${activeFields.length}`}</h4><small>Langkah {step + 1} dari {totalSteps}</small></div>{step === 0 ? <p>{service.nama_layanan} · {service.estimasi_hari_kerja} hari kerja. Mode pemohon: {mode}.</p> : step <= activeFields.length && activeFields.length ? (() => { const field = activeFields[step - 1]; return <label className="bj-service-preview__field"><span>{field.label_kolom}{field.wajib_diisi ? " *" : ""}</span>{field.tipe_input === "pilihan" ? <select disabled><option>Pilih {field.label_kolom.toLowerCase()}…</option>{field.pilihan.map((option) => <option key={option}>{option}</option>)}</select> : field.tipe_input === "area_teks" ? <textarea disabled rows={2} placeholder={field.petunjuk || "Diisi oleh pemohon"} /> : field.tipe_input === "centang" ? <input type="checkbox" disabled /> : field.tipe_input === "unggah" ? <span className="bj-service-preview__upload">Simulasi lampiran · unggah dinonaktifkan</span> : <input disabled type={field.tipe_input === "angka" ? "number" : field.tipe_input === "tanggal" ? "date" : "text"} placeholder={field.petunjuk || "Diisi oleh pemohon"} />}{field.petunjuk && <small>{field.petunjuk}</small>}</label>; })() : <><p>{activeFields.length} pertanyaan ditampilkan, {activeRequirements.length} persyaratan aktif, {documents.length} dokumen keluaran.</p><ul>{activeRequirements.map(item => <li key={item.id}>{item.nama_persyaratan} · {item.wajib ? "Wajib" : "Opsional"}</li>)}</ul>{documents.map(doc => <p key={doc.id}>{doc.nama_templat}</p>)}</>}</section><div className="bj-service-preview__wizard-actions"><button type="button" className="bj-button" disabled={step === 0} onClick={() => setStep(x => x - 1)}>Sebelumnya</button><button type="button" className="bj-button bj-button--primary" disabled={step === totalSteps - 1} onClick={() => setStep(x => x + 1)}>Berikutnya</button></div><p className="bj-service-preview__safe"><ShieldCheck size={14} /> Preview hanya membaca konfigurasi. Tidak ada unggahan, permohonan, draft surat, nomor surat, atau notifikasi yang dibuat.</p></div></section></div>;
}
