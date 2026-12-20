import type { ServiceCategory } from "@/lib/perangkat/service-category";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { ServiceManagementStudio, type ServiceRecord } from "@/components/perangkat/service-management/service-management-studio";

type Row = Record<string, unknown>;
type Result = { data: Row[] | null; error: { code?: string; message: string } | null };
type ServiceQuery = {
  eq: (column: string, value: string | boolean) => ServiceQuery;
  not: (column: string, operator: string, value: string) => ServiceQuery;
  order: (column: string, options: { ascending: boolean }) => Promise<Result>;
};
type ServiceDb = { from: (table: string) => { select: (columns: string) => ServiceQuery } };

const read = (db: ServiceDb, table: string, columns: string, desaId: string) =>
  db.from(table).select(columns).eq("desa_id", desaId).order("id", { ascending: true });

export default async function ServiceManagementPage() {
  const context = await requirePerangkatContext();
  const supabase = await createClient();
  const db = supabase as unknown as ServiceDb;
  const serviceColumns = "id,kode_layanan,nama_layanan,kelompok_layanan,deskripsi,estimasi_hari_kerja,perlu_verifikasi_rt_rw,dapat_diajukan_daring,tampil_di_masyarakat,aktif,urutan,gunakan_template_surat,templat_surat_id";
  const readServices = (columns: string) => db.from("jenis_layanan").select(columns).eq("desa_id", context.desaId).order("urutan", { ascending: true });
  const [categorizedServices, templateResult, versionResult, linkResult, fieldResult, requirementResult, requestResult, categoryResult] = await Promise.all([
    readServices(serviceColumns + ",kategori_id,judul_singkat"),
    read(db, "templat_surat", "id,kode_templat,nama_templat,aktif,diarsipkan_pada", context.desaId),
    read(db, "versi_templat_surat", "id,templat_surat_id,nomor_versi,berlaku_mulai,diterbitkan,konfigurasi_tampilan,isi_templat", context.desaId),
    read(db, "layanan_template_surat", "id,jenis_layanan_id,templat_surat_id,urutan,wajib,aktif", context.desaId),
    read(db, "kolom_formulir_layanan", "id,jenis_layanan_id,nama_kolom,label_kolom,tipe_input,aturan_validasi,pilihan,wajib_diisi,sumber_template_surat,template_token,petunjuk,urutan,aktif", context.desaId),
    read(db, "persyaratan_layanan", "id,jenis_layanan_id,nama_persyaratan,uraian,wajib,format_diizinkan,ukuran_maksimum_mb,urutan,aktif", context.desaId),
    db.from("permohonan_layanan").select("id,jenis_layanan_id,status_permohonan").eq("desa_id", context.desaId).not("status_permohonan", "in", "(selesai,ditolak,dibatalkan)").order("id", { ascending: true }),
    db.from("kategori_pelayanan").select("id,nama,prefix,urutan,aktif,ikon,warna,nomor_terakhir").eq("desa_id", context.desaId).order("urutan", { ascending: true }),
  ]);

  const missingCategoryTable = categoryResult.error?.code === "PGRST205";
  const missingServiceColumns = categorizedServices.error?.code === "42703"
    && /kategori_id|judul_singkat/.test(categorizedServices.error.message);
  const fallback = missingCategoryTable || missingServiceColumns;
  const serviceResult = fallback ? await readServices(serviceColumns) : categorizedServices;
  const categoryError = fallback
    ? "Pengelolaan kategori dan identitas pelayanan belum tersedia. Skema kategori belum tersedia pada database yang terhubung."
    : categoryResult.error ? "Pengelolaan kategori belum dapat dimuat. " + categoryResult.error.message : null;

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const published = (versionResult.data ?? []).filter((row) => row.diterbitkan === true && String(row.berlaku_mulai ?? "") <= today).sort((a, b) => Number(b.nomor_versi ?? 0) - Number(a.nomor_versi ?? 0));
  const latestVersions = new Map<string, Row>();
  for (const row of published) {
    const id = String(row.templat_surat_id ?? "");
    if (id && !latestVersions.has(id)) latestVersions.set(id, row);
  }
  const templates = (templateResult.data ?? []).filter((row) => row.aktif === true && !row.diarsipkan_pada && latestVersions.has(String(row.id))).map((row) => {
    const version = latestVersions.get(String(row.id))!;
    const config = version.konfigurasi_tampilan as { schemaVersion?: number; studio?: { fields?: { key?: string; enabled?: boolean }[] } } | null;
    const rawTemplate = String(version.isi_templat ?? "");
    const sourceTokens = config?.schemaVersion === 2
      ? (config.studio?.fields ?? []).filter((field) => field.enabled !== false).map((field) => String(field.key ?? "")).filter(Boolean)
      : Array.from(rawTemplate.matchAll(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/gi), (match) => match[1]);
    return { id: String(row.id), kode_templat: String(row.kode_templat ?? ""), nama_templat: String(row.nama_templat ?? "Master Template"), nomor_versi: Number(version.nomor_versi ?? 0), editor: config?.schemaVersion === 2 ? "Hybrid Studio" as const : "Legacy Editor" as const, expectedTokens: [...new Set(sourceTokens)] };
  });
  const links = (linkResult.data ?? []).map((row) => ({ id: String(row.id), jenis_layanan_id: String(row.jenis_layanan_id), templat_surat_id: String(row.templat_surat_id), urutan: Number(row.urutan ?? 0), wajib: row.wajib !== false, aktif: row.aktif !== false }));
  const archivedTemplateWarnings = (templateResult.data ?? []).filter((template) => Boolean(template.diarsipkan_pada)).flatMap((template) => {
    const relatedServiceIds = new Set(links.filter((link) => link.templat_surat_id === String(template.id) && link.aktif).map((link) => link.jenis_layanan_id));
    if (template.jenis_layanan_id) relatedServiceIds.add(String(template.jenis_layanan_id));
    return [...relatedServiceIds].map(serviceId => ({ serviceId, templateName: String(template.nama_templat ?? "Master Template") }));
  });
  const loadError = serviceResult.error?.message ?? templateResult.error?.message ?? versionResult.error?.message ?? linkResult.error?.message ?? fieldResult.error?.message ?? requirementResult.error?.message ?? requestResult.error?.message ?? null;
  const services = (serviceResult.data ?? []).map(row => ({ kategori_id: null, judul_singkat: null, ...row })) as unknown as ServiceRecord[];
  const openRequestCounts = (requestResult.data ?? []).reduce<Record<string, number>>((result, row) => {
    const id = String(row.jenis_layanan_id ?? "");
    if (id) result[id] = (result[id] ?? 0) + 1;
    return result;
  }, {});
  const fields = (fieldResult.data ?? []).map((row) => ({ ...row, id: String(row.id), jenis_layanan_id: String(row.jenis_layanan_id), nama_kolom: String(row.nama_kolom ?? ""), label_kolom: String(row.label_kolom ?? ""), tipe_input: String(row.tipe_input ?? "teks"), pilihan: Array.isArray(row.pilihan) ? row.pilihan.map(String) : [], wajib_diisi: row.wajib_diisi === true, sumber_template_surat: row.sumber_template_surat === true, template_token: row.template_token ? String(row.template_token) : null, petunjuk: row.petunjuk ? String(row.petunjuk) : null, urutan: Number(row.urutan ?? 0), aktif: row.aktif !== false }));
  const requirements = (requirementResult.data ?? []).map((row) => ({ ...row, id: String(row.id), jenis_layanan_id: String(row.jenis_layanan_id), nama_persyaratan: String(row.nama_persyaratan ?? ""), uraian: row.uraian ? String(row.uraian) : null, wajib: row.wajib !== false, format_diizinkan: Array.isArray(row.format_diizinkan) ? row.format_diizinkan.map(String) : [], ukuran_maksimum_mb: Number(row.ukuran_maksimum_mb ?? 5), urutan: Number(row.urutan ?? 0), aktif: row.aktif !== false }));
  const canManageConfig = context.roles.some((role) => ["administrator_platform", "sekretaris_desa", "kasi_pemerintahan"].includes(role.kode));
  const editorLinksByService = services.reduce<Record<string, { id: string; nama_templat: string; editor: "Hybrid Studio" | "Legacy Editor" }[]>>((result, service) => {
    result[service.id] = links.filter((link) => link.jenis_layanan_id === service.id && link.aktif).flatMap((link) => {
      const master = templates.find((item) => item.id === link.templat_surat_id);
      return master ? [{ id: master.id, nama_templat: master.nama_templat, editor: master.editor }] : [];
    });
    return result;
  }, {});

  return (
    <main className="bj-page bj-page--service-studio">
      <ServiceManagementStudio categoryError={categoryError} categories={(categoryResult.data ?? []) as unknown as ServiceCategory[]} isAdmin={context.roles.some(role => role.kode === "administrator_platform")} services={services} loadError={loadError} templates={templates} links={links} fields={fields} requirements={requirements} openRequestCounts={openRequestCounts} canManageConfig={canManageConfig} editorLinksByService={editorLinksByService} archivedTemplateWarnings={archivedTemplateWarnings} />
    </main>
  );
}
