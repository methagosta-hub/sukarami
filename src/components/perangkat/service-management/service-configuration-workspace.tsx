"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, FileLock2, LoaderCircle, Pencil, Plus, Save } from "lucide-react";
import { saveManualServiceField, saveServiceRequirement } from "@/app/perangkat/(app)/pelayanan/actions";

export type ServiceField = {
  id: string; jenis_layanan_id: string; nama_kolom: string; label_kolom: string; tipe_input: string; aturan_validasi?:Record<string,unknown>;
  pilihan: string[]; wajib_diisi: boolean; sumber_template_surat: boolean; template_token: string | null;
  petunjuk: string | null; urutan: number; aktif: boolean;
};
export type ServiceRequirement = {
  id: string; jenis_layanan_id: string; nama_persyaratan: string; uraian: string | null; wajib: boolean;
  format_diizinkan: string[]; ukuran_maksimum_mb: number; urutan: number; aktif: boolean;
};
type EditorLink = { id: string; nama_templat: string; editor: "Hybrid Studio" | "Legacy Editor" };
type Props = {
  serviceId: string; fields: ServiceField[]; requirements: ServiceRequirement[]; editorLinks: EditorLink[];
  openRequestCount: number; canManage: boolean; loadingError?: string | null; activeTab: "Formulir" | "Persyaratan";
};

type FieldDraft = { id?: string; nama_kolom: string; label_kolom: string; tipe_input: string; pilihan: string; wajib_diisi: boolean; petunjuk: string; urutan: string; aktif: boolean };
type RequirementDraft = { id?: string; nama_persyaratan: string; uraian: string; wajib: boolean; format_diizinkan: string; ukuran_maksimum_mb: string; urutan: string; aktif: boolean };
const blankField: FieldDraft = { nama_kolom: "", label_kolom: "", tipe_input: "teks", pilihan: "", wajib_diisi: false, petunjuk: "", urutan: "10", aktif: true };
const blankRequirement: RequirementDraft = { nama_persyaratan: "", uraian: "", wajib: true, format_diizinkan: "pdf, jpg, jpeg, png", ukuran_maksimum_mb: "5", urutan: "10", aktif: true };
const inputTypeLabels: Record<string, string> = { teks: "Teks", area_teks: "Teks panjang", angka: "Angka", tanggal: "Tanggal", time: "Waktu (HH:mm)", pilihan: "Pilihan", centang: "Centang", alamat: "Alamat", unggah: "Unggah" };

export function ServiceConfigurationWorkspace({ serviceId, fields, requirements, editorLinks, openRequestCount, canManage, loadingError, activeTab }: Props) {
  const router = useRouter();
  const [fieldDraft, setFieldDraft] = useState<FieldDraft | null>(null);
  const [requirementDraft, setRequirementDraft] = useState<RequirementDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const currentFields = fields.filter((field) => field.jenis_layanan_id === serviceId).sort((a, b) => a.urutan - b.urutan || a.label_kolom.localeCompare(b.label_kolom));
  const currentRequirements = requirements.filter((item) => item.jenis_layanan_id === serviceId).sort((a, b) => a.urutan - b.urutan || a.nama_persyaratan.localeCompare(b.nama_persyaratan));
  const requiredCount = currentRequirements.filter((item) => item.wajib).length;
  const optionalCount = currentRequirements.length - requiredCount;

  async function submitField(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fieldDraft || saving) return;
    setSaving(true); setError(""); setFeedback("");
    try {
      await saveManualServiceField({ ...fieldDraft, serviceId, pilihan: fieldDraft.pilihan.split(","), urutan: Number(fieldDraft.urutan) });
      setFieldDraft(null); setFeedback("Field formulir berhasil disimpan."); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Field formulir gagal disimpan."); }
    finally { setSaving(false); }
  }

  async function submitRequirement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requirementDraft || saving || openRequestCount > 0) return;
    setSaving(true); setError(""); setFeedback("");
    try {
      await saveServiceRequirement({ ...requirementDraft, serviceId, format_diizinkan: requirementDraft.format_diizinkan.split(","), ukuran_maksimum_mb: Number(requirementDraft.ukuran_maksimum_mb), urutan: Number(requirementDraft.urutan) });
      setRequirementDraft(null); setFeedback("Persyaratan berhasil disimpan."); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Persyaratan gagal disimpan."); }
    finally { setSaving(false); }
  }

  return <div className="bj-service-config">
    {loadingError && <div className="bj-service-studio__notice" role="alert">Data konfigurasi tidak lengkap. Perubahan dinonaktifkan sampai data dapat dimuat ulang. {loadingError}</div>}
    {(error || feedback) && <div className={`bj-service-config__feedback${error ? " is-error" : " is-success"}`} role={error ? "alert" : "status"}>{error || feedback}</div>}
    {activeTab === "Formulir" && <section aria-labelledby="bj-form-fields-title">
      <div className="bj-service-config__toolbar"><div><h3 id="bj-form-fields-title">Field formulir</h3><small>{currentFields.length} field · urutan sama dengan portal warga</small></div>{canManage && <button className="bj-button bj-button--primary" type="button" onClick={() => { setError(""); setFieldDraft({ ...blankField, urutan: String((currentFields.at(-1)?.urutan ?? 0) + 10) }); }} disabled={Boolean(loadingError)}><Plus size={15} /> Tambah field</button>}</div>
      <div className="bj-service-config__table-wrap"><table className="bj-service-config__table"><thead><tr><th>Urutan</th><th>Pertanyaan</th><th>Field / token</th><th>Jenis input</th><th>Kewajiban</th><th>Sumber</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
        {currentFields.map((field) => <tr key={field.id}><td>{field.urutan}</td><td><strong>{field.label_kolom}</strong>{field.petunjuk && <small className="bj-service-config__subtext">{field.petunjuk}</small>}</td><td><code>{field.template_token || field.nama_kolom}</code></td><td>{({time:"Waktu (HH:mm)",date:"Tanggal",checkbox_group:"Centang jamak",radio_check:"Pilihan tunggal",scroll_select:"Dropdown"} as Record<string,string>)[String(field.aturan_validasi?.template_type)] ?? inputTypeLabels[field.tipe_input] ?? field.tipe_input}</td><td>{field.wajib_diisi ? "Wajib" : "Opsional"}</td><td>{field.sumber_template_surat ? <span className="bj-service-config__locked"><FileLock2 size={13} /> Master Template{editorLinks.length > 0 && <small className="bj-service-config__subtext">{editorLinks.map((item) => item.nama_templat).join(", ")}</small>}</span> : "Field tambahan"}</td><td><span className={`bj-service-config__state${field.aktif ? " is-active" : ""}`}>{field.aktif ? "Aktif" : "Nonaktif"}</span></td><td>{field.sumber_template_surat ? <span className="bj-service-config__locked" title="Dikelola dari Master Template"><FileLock2 size={13} /> Terkunci</span> : canManage ? <button type="button" className="bj-service-config__icon-button" aria-label={`Ubah ${field.label_kolom}`} onClick={() => { setError(""); setFieldDraft({ id: field.id, nama_kolom: field.nama_kolom, label_kolom: field.label_kolom, tipe_input: field.aturan_validasi?.template_type==="time"?"time":field.tipe_input, pilihan: field.pilihan.join(", "), wajib_diisi: field.wajib_diisi, petunjuk: field.petunjuk ?? "", urutan: String(field.urutan), aktif: field.aktif }); }}><Pencil size={14} /></button> : "—"}</td></tr>)}
        {!currentFields.length && <tr><td colSpan={8} className="bj-service-config__empty">{loadingError ? "Field formulir gagal dimuat." : "Belum ada field formulir untuk pelayanan ini."}</td></tr>}
      </tbody></table></div>
      {currentFields.some((field) => field.sumber_template_surat) && <div className="bj-service-config__template-links"><FileLock2 size={14} /> Field Master Template terkunci untuk menjaga sinkronisasi token. {editorLinks.map((item) => <Link key={item.id} href={item.editor === "Hybrid Studio" ? `/perangkat/templat-surat/studio?master=${encodeURIComponent(item.id)}` : "/perangkat/templat-surat?editor=legacy"}>{item.nama_templat} · {item.editor} <ExternalLink size={12} /></Link>)}</div>}
    </section>}

    {activeTab === "Persyaratan" && <section aria-labelledby="bj-requirements-title">
      <div className="bj-service-config__toolbar"><div><h3 id="bj-requirements-title">Persyaratan pelayanan</h3><small>{currentRequirements.length} total · {requiredCount} wajib · {optionalCount} opsional</small></div>{canManage && <button className="bj-button bj-button--primary" type="button" onClick={() => { setError(""); setRequirementDraft({ ...blankRequirement, urutan: String((currentRequirements.at(-1)?.urutan ?? 0) + 10) }); }} disabled={Boolean(loadingError) || openRequestCount > 0}><Plus size={15} /> Tambah persyaratan</button>}</div>
      {openRequestCount > 0 && <div className="bj-service-config__warning" role="note">Ada {openRequestCount} permohonan berjalan. Pengelolaan persyaratan dikunci agar tidak mengubah berkas yang diminta saat proses berlangsung.</div>}
      <div className="bj-service-config__table-wrap"><table className="bj-service-config__table"><thead><tr><th>Urutan</th><th>Persyaratan</th><th>Kewajiban</th><th>Format</th><th>Maksimum</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
        {currentRequirements.map((item) => <tr key={item.id}><td>{item.urutan}</td><td><strong>{item.nama_persyaratan}</strong>{item.uraian && <small className="bj-service-config__subtext">{item.uraian}</small>}</td><td>{item.wajib ? "Wajib" : "Opsional"}</td><td>{item.format_diizinkan.join(", ").toUpperCase()}</td><td>{item.ukuran_maksimum_mb} MB</td><td><span className={`bj-service-config__state${item.aktif ? " is-active" : ""}`}>{item.aktif ? "Aktif" : "Nonaktif"}</span></td><td>{canManage ? <button type="button" className="bj-service-config__icon-button" aria-label={`Ubah ${item.nama_persyaratan}`} disabled={openRequestCount > 0 || Boolean(loadingError)} onClick={() => { setError(""); setRequirementDraft({ id: item.id, nama_persyaratan: item.nama_persyaratan, uraian: item.uraian ?? "", wajib: item.wajib, format_diizinkan: item.format_diizinkan.join(", "), ukuran_maksimum_mb: String(item.ukuran_maksimum_mb), urutan: String(item.urutan), aktif: item.aktif }); }}><Pencil size={14} /></button> : "—"}</td></tr>)}
        {!currentRequirements.length && <tr><td colSpan={7} className="bj-service-config__empty">{loadingError ? "Persyaratan gagal dimuat." : "Belum ada persyaratan untuk pelayanan ini."}</td></tr>}
      </tbody></table></div>
      <p className="bj-service-config__footnote">Format yang didukung portal: PDF, JPG, JPEG, PNG. Batas maksimum sesuai validasi unggahan portal: 10 MB.</p>
    </section>}

    {fieldDraft && <div className="bj-service-config__backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setFieldDraft(null); }}><section className="bj-service-config__dialog" role="dialog" aria-modal="true" aria-labelledby="bj-field-dialog-title"><header><div><span className="bj-eyebrow">FIELD TAMBAHAN · PORTAL WARGA</span><h3 id="bj-field-dialog-title">{fieldDraft.id ? "Ubah field formulir" : "Tambah field formulir"}</h3></div><button type="button" onClick={() => setFieldDraft(null)} aria-label="Tutup" disabled={saving}>×</button></header><form onSubmit={(event) => void submitField(event)}><label>Nama field / token<input required maxLength={64} pattern="[a-z][a-z0-9_]*" value={fieldDraft.nama_kolom} onChange={(event) => setFieldDraft({ ...fieldDraft, nama_kolom: event.target.value })} /></label><label>Label pertanyaan<input required maxLength={120} value={fieldDraft.label_kolom} onChange={(event) => setFieldDraft({ ...fieldDraft, label_kolom: event.target.value })} /></label><label>Jenis input<select value={fieldDraft.tipe_input} onChange={(event) => setFieldDraft({ ...fieldDraft, tipe_input: event.target.value })}>{Object.entries(inputTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>{fieldDraft.tipe_input === "pilihan" && <label>Opsi pilihan (pisahkan koma)<input required value={fieldDraft.pilihan} onChange={(event) => setFieldDraft({ ...fieldDraft, pilihan: event.target.value })} /></label>}<label>Petunjuk pengisian<textarea rows={2} value={fieldDraft.petunjuk} onChange={(event) => setFieldDraft({ ...fieldDraft, petunjuk: event.target.value })} /></label><div className="bj-service-config__form-grid"><label>Urutan<input type="number" min="0" max="9999" required value={fieldDraft.urutan} onChange={(event) => setFieldDraft({ ...fieldDraft, urutan: event.target.value })} /></label><label className="bj-service-config__check"><input type="checkbox" checked={fieldDraft.wajib_diisi} onChange={(event) => setFieldDraft({ ...fieldDraft, wajib_diisi: event.target.checked })} /> Wajib diisi</label><label className="bj-service-config__check"><input type="checkbox" checked={fieldDraft.aktif} onChange={(event) => setFieldDraft({ ...fieldDraft, aktif: event.target.checked })} /> Aktif</label></div>{error && <p className="bj-service-config__form-error" role="alert">{error}</p>}<footer><button type="button" className="bj-button" onClick={() => setFieldDraft(null)} disabled={saving}>Batal</button><button type="submit" className="bj-button bj-button--primary" disabled={saving}>{saving ? <LoaderCircle size={15} className="bj-spin" /> : <Save size={15} />} Simpan field</button></footer></form></section></div>}

    {requirementDraft && <div className="bj-service-config__backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setRequirementDraft(null); }}><section className="bj-service-config__dialog" role="dialog" aria-modal="true" aria-labelledby="bj-requirement-dialog-title"><header><div><span className="bj-eyebrow">PERSYARATAN PELAYANAN</span><h3 id="bj-requirement-dialog-title">{requirementDraft.id ? "Ubah persyaratan" : "Tambah persyaratan"}</h3></div><button type="button" onClick={() => setRequirementDraft(null)} aria-label="Tutup" disabled={saving}>×</button></header>{openRequestCount > 0 && <div className="bj-service-config__warning">Permohonan sedang berjalan. Perubahan persyaratan dinonaktifkan.</div>}<form onSubmit={(event) => void submitRequirement(event)}><label>Nama persyaratan<input required maxLength={160} value={requirementDraft.nama_persyaratan} onChange={(event) => setRequirementDraft({ ...requirementDraft, nama_persyaratan: event.target.value })} /></label><label>Deskripsi / petunjuk unggah<textarea rows={3} value={requirementDraft.uraian} onChange={(event) => setRequirementDraft({ ...requirementDraft, uraian: event.target.value })} /></label><label>Format diizinkan<input required value={requirementDraft.format_diizinkan} onChange={(event) => setRequirementDraft({ ...requirementDraft, format_diizinkan: event.target.value })} /><small>PDF, JPG, JPEG, PNG · pisahkan dengan koma</small></label><div className="bj-service-config__form-grid"><label>Ukuran maksimum (MB)<input type="number" min="1" max="10" required value={requirementDraft.ukuran_maksimum_mb} onChange={(event) => setRequirementDraft({ ...requirementDraft, ukuran_maksimum_mb: event.target.value })} /></label><label>Urutan tampilan<input type="number" min="0" max="9999" required value={requirementDraft.urutan} onChange={(event) => setRequirementDraft({ ...requirementDraft, urutan: event.target.value })} /></label><label className="bj-service-config__check"><input type="checkbox" checked={requirementDraft.wajib} onChange={(event) => setRequirementDraft({ ...requirementDraft, wajib: event.target.checked })} /> Wajib</label><label className="bj-service-config__check"><input type="checkbox" checked={requirementDraft.aktif} onChange={(event) => setRequirementDraft({ ...requirementDraft, aktif: event.target.checked })} /> Aktif</label></div>{error && <p className="bj-service-config__form-error" role="alert">{error}</p>}<footer><button type="button" className="bj-button" onClick={() => setRequirementDraft(null)} disabled={saving}>Batal</button><button type="submit" className="bj-button bj-button--primary" disabled={saving || openRequestCount > 0}>{saving ? <LoaderCircle size={15} className="bj-spin" /> : <Save size={15} />} Simpan persyaratan</button></footer></form></section></div>}
  </div>;
}
