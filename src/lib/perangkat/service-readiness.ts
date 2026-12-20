export type ReadinessState = "COMPLETE" | "WARNING" | "BLOCKED" | "NOT VERIFIED";
type ReadinessInput = {
  service: { id: string; kode_layanan: string; nama_layanan: string; kelompok_layanan: string; deskripsi: string | null; estimasi_hari_kerja: number; gunakan_template_surat: boolean; templat_surat_id: string | null };
  fields: { jenis_layanan_id: string; aktif: boolean; sumber_template_surat: boolean; template_token: string | null }[];
  requirements: { jenis_layanan_id: string; aktif: boolean; wajib: boolean }[];
  links: { jenis_layanan_id: string; templat_surat_id: string; aktif: boolean }[];
  templates: { id: string; expectedTokens: string[] }[];
  notVerified?: boolean;
};
export type ReadinessCheck = { label: string; state: ReadinessState; detail: string };
export function getServiceReadiness({ service, fields, requirements, links, templates, notVerified = false }: ReadinessInput): ReadinessCheck[] {
  if (notVerified) return ["Identitas pelayanan", "Master Template", "Sinkronisasi field formulir", "Persyaratan pengunggahan", "Standar pelayanan", "Kompatibilitas workflow"].map(label => ({ label, state: "NOT VERIFIED", detail: "Data konfigurasi gagal dimuat; periksa kembali sebelum publikasi." }));
  const linked = links.filter(x => x.jenis_layanan_id === service.id && x.aktif);
  const ids = new Set(linked.map(x => x.templat_surat_id));
  if (service.templat_surat_id) ids.add(service.templat_surat_id);
  const activeTemplates = templates.filter(x => ids.has(x.id));
  const needsTemplate = service.gunakan_template_surat || linked.length > 0;
  const serviceFields = fields.filter(x => x.jenis_layanan_id === service.id && x.aktif);
  const tokens = new Set(serviceFields.filter(x => x.sumber_template_surat).map(x => x.template_token).filter((x): x is string => Boolean(x)));
  const missing = [...new Set(activeTemplates.flatMap(x => x.expectedTokens))].filter(x => !tokens.has(x));
  const req = requirements.filter(x => x.jenis_layanan_id === service.id && x.aktif);
  const required = req.filter(x => x.wajib).length;
  const identity = Boolean(service.kode_layanan.trim() && service.nama_layanan.trim() && service.kelompok_layanan.trim());
  const docsOk = !needsTemplate || activeTemplates.length > 0 && (!linked.length || linked.every(x => activeTemplates.some(t => t.id === x.templat_surat_id)));
  const formsOk = docsOk && (!needsTemplate || missing.length === 0);
  return [
    { label: "Identitas pelayanan", state: identity ? "COMPLETE" : "BLOCKED", detail: identity ? `${service.kode_layanan} · ${service.nama_layanan}${service.deskripsi?.trim() ? " · deskripsi tersedia" : " · deskripsi belum diisi"}` : "Kode, nama, atau kelompok belum lengkap." },
    { label: "Master Template", state: docsOk ? "COMPLETE" : "BLOCKED", detail: !needsTemplate ? "Master Template tidak diwajibkan." : docsOk ? `${activeTemplates.length} master terhubung.` : "Master aktif dan terbit belum tersedia untuk pelayanan ini." },
    { label: "Sinkronisasi field formulir", state: !formsOk ? "BLOCKED" : serviceFields.length ? "COMPLETE" : "WARNING", detail: missing.length ? `Token belum tersinkron: ${missing.join(", ")}.` : `${serviceFields.length} field aktif.` },
    { label: "Persyaratan", state: req.length ? "COMPLETE" : "WARNING", detail: req.length ? `${req.length} aktif, ${required} wajib.` : "Belum ada persyaratan aktif." },
    { label: "Standar pelayanan", state: service.estimasi_hari_kerja > 0 ? "COMPLETE" : "BLOCKED", detail: service.estimasi_hari_kerja > 0 ? `${service.estimasi_hari_kerja} hari kerja.` : "Estimasi belum ditentukan." },
    { label: "Kompatibilitas workflow", state: required ? "COMPLETE" : "BLOCKED", detail: required ? `${required} persyaratan wajib aktif mendukung transisi persetujuan.` : "Workflow persetujuan existing memerlukan persyaratan wajib aktif." },
  ];
}
