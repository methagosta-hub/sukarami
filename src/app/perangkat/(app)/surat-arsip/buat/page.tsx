import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { LetterTransactionManager } from "@/components/perangkat/letter-transaction-manager";

type Row = Record<string, unknown>;
type ListResult = { data: Row[] | null; error: { message: string } | null; count?: number | null };
type Query = {
  eq: (column: string, value: string | boolean) => Query;
  is: (column: string, value: null | boolean) => Query;
  in: (column: string, values: string[]) => Query;
  order: (column: string, options: { ascending: boolean }) => Query;
  range: (from: number, to: number) => Promise<ListResult>;
};
type DynamicClient = {
  from: (table: string) => { select: (columns: string, options?: { count?: "exact" }) => Query };
};

export default async function BuatSuratPage() {
  const context = await requirePerangkatContext();
  const supabase = await createClient();
  const db = supabase as unknown as DynamicClient;
  const readAll = async (createQuery: () => Query): Promise<ListResult> => {
    const rows: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const result = await createQuery().order("id", { ascending: true }).range(from, from + 999);
      if (result.error) return { data: null, error: result.error };
      const batch = result.data ?? [];
      rows.push(...batch);
      if (batch.length < 1000) break;
    }
    return { data: rows, error: null };
  };

  const [templateResult, versionResult, issuedResult, serviceTemplateResult] = await Promise.all([
    readAll(() => db.from("templat_surat")
      .select("id,desa_id,jenis_layanan_id,kode_templat,kode_klasifikasi,nama_templat,uraian,aktif,diarsipkan_pada")
      .eq("desa_id", context.desaId)
      .eq("aktif", true)
      .is("diarsipkan_pada", null)
      .order("nama_templat", { ascending: true })),
    readAll(() => db.from("versi_templat_surat")
      .select("id,desa_id,templat_surat_id,nomor_versi,isi_templat,konfigurasi_tampilan,berlaku_mulai,diterbitkan")
      .eq("desa_id", context.desaId)
      .eq("diterbitkan", true)
      .order("berlaku_mulai", { ascending: false })),
    db.from("surat_terbit")
      .select("id,permohonan_id,templat_surat_id,versi_templat_id,nomor_surat,tanggal_surat,perihal,nama_penerima,isi_final,file_path,hash_dokumen,status_tanda_tangan,diterbitkan_oleh,ditandatangani_pada,dibuat_pada", { count: "exact" })
      .eq("desa_id", context.desaId)
      .order("dibuat_pada", { ascending: false })
      .order("id", { ascending: true })
      .range(0, 49),
    readAll(() => db.from("layanan_template_surat")
      .select("jenis_layanan_id,templat_surat_id,aktif")
      .eq("desa_id", context.desaId)
      .eq("aktif", true)),
  ]);

  const initialIssuedIds = (issuedResult.data ?? []).map((row) => String(row.id ?? "")).filter(Boolean);
  const outgoingResult: ListResult = initialIssuedIds.length
    ? await db.from("surat_keluar")
        .select("id,surat_terbit_id,nomor_surat,status")
        .eq("desa_id", context.desaId)
        .in("surat_terbit_id", initialIssuedIds)
        .order("dibuat_pada", { ascending: false })
        .range(0, 999)
    : { data: [], error: null };

  const loadError = templateResult.error ?? versionResult.error ?? issuedResult.error ?? outgoingResult.error ?? serviceTemplateResult.error;
  if (loadError) {
    return (
      <div className="bj-page">
        <section className="bj-module-error">
          <strong>Modul pembuatan surat belum dapat dimuat.</strong>
          <p>{loadError.message}</p>
          <p>Periksa izin baca pada tabel templat_surat, versi_templat_surat, surat_terbit, dan surat_keluar.</p>
        </section>
      </div>
    );
  }

  const versions = (versionResult.data ?? []) as Array<Row & { templat_surat_id: string; berlaku_mulai: string; nomor_versi: number }>;
  const activeTemplates = (templateResult.data ?? []) as Array<Row & { id: string; nama_templat: string }>;
  const serviceIdsByTemplate = new Map<string, string[]>();
  for (const link of serviceTemplateResult.data ?? []) {
    const templateId = String(link.templat_surat_id ?? "");
    const serviceId = String(link.jenis_layanan_id ?? "");
    if (!templateId || !serviceId || link.aktif === false) continue;
    const current = serviceIdsByTemplate.get(templateId) ?? [];
    if (!current.includes(serviceId)) current.push(serviceId);
    serviceIdsByTemplate.set(templateId, current);
  }

  const templates = activeTemplates.map((template) => {
    const publishedVersion = versions
      .filter((version) => version.templat_surat_id === template.id)
      .sort((a, b) => b.berlaku_mulai.localeCompare(a.berlaku_mulai) || b.nomor_versi - a.nomor_versi)[0] ?? null;
    const serviceIds = serviceIdsByTemplate.get(template.id) ?? [];
    const legacyServiceId = String(template.jenis_layanan_id ?? "");
    if (legacyServiceId && !serviceIds.includes(legacyServiceId)) serviceIds.push(legacyServiceId);
    return { ...template, jenis_layanan_ids: serviceIds, publishedVersion };
  }).filter((template) => template.publishedVersion !== null);

  const templateNames = new Map(activeTemplates.map((template) => [template.id, String(template.nama_templat)]));
  const issuedLetters = (issuedResult.data ?? []).map((row) => ({
    ...row,
    nama_templat: templateNames.get(String(row.templat_surat_id ?? "")) ?? "Template tidak tersedia",
  }));
  const outgoingRecords = outgoingResult.data ?? [];

  return (
    <LetterTransactionManager
      desaId={context.desaId}
      templates={templates as unknown as Parameters<typeof LetterTransactionManager>[0]["templates"]}
      activeTemplateCount={activeTemplates.length}
      issuedLetters={issuedLetters as unknown as Parameters<typeof LetterTransactionManager>[0]["issuedLetters"]}
      issuedTotalCount={issuedResult.count ?? issuedLetters.length}
      outgoingRecords={outgoingRecords as unknown as Parameters<typeof LetterTransactionManager>[0]["outgoingRecords"]}
    />
  );
}
