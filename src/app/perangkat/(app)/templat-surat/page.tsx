import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { LetterTemplateManager } from "@/components/perangkat/letter-template-manager";
import { TemplateLibrary } from "@/components/perangkat/template-library";
import type { ClassificationFavorite, ClassificationNode } from "@/components/perangkat/classification-picker";

type Row = Record<string, unknown>;
type LoadResult = { data: Row[] | null; error: { message: string } | null };
type LoadQuery = {
  eq: (column: string, value: string | boolean) => LoadQuery;
  is: (column: string, value: null | boolean) => LoadQuery;
  order: (column: string, options: { ascending: boolean }) => LoadQuery;
  limit: (value: number) => Promise<LoadResult>;
  range: (from: number, to: number) => Promise<LoadResult>;
};
type DynamicClient = { from: (table: string) => { select: (columns: string) => LoadQuery } };

const TEMPLATE_EDITOR_ROLES = new Set([
  "administrator_platform",
  "sekretaris_desa",
  "kasi_pemerintahan",
]);

export default async function TemplatSuratPage({searchParams}:{searchParams:Promise<{editor?:string;q?:string;status?:string}>}) {
  const params=await searchParams;
  const context = await requirePerangkatContext();
  if (!context.roles.some((role) => TEMPLATE_EDITOR_ROLES.has(role.kode))) notFound();

  const canArchiveTemplates = context.roles.some((role) => role.kode === "administrator_platform");
  const supabase = await createClient();
  const db = supabase as unknown as DynamicClient;
  const readAll = async (createQuery: () => LoadQuery): Promise<LoadResult> => {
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

  const [
    templateResult,
    versionResult,
    serviceResult,
    classificationResult,
    favoriteResult,
  ] = await Promise.all([
    readAll(() => {
      let query = db.from("templat_surat")
        .select("id,desa_id,jenis_layanan_id,kode_templat,kode_klasifikasi,nama_templat,uraian,aktif,dibuat_pada,diarsipkan_pada,diarsipkan_oleh,alasan_pengarsipan,aktif_sebelum_diarsipkan")
        .eq("desa_id", context.desaId);
      if (!canArchiveTemplates) query = query.is("diarsipkan_pada", null);
      return query.order("nama_templat", { ascending: true });
    }),
    readAll(() => db.from("versi_templat_surat")
      .select("id,desa_id,templat_surat_id,nomor_versi,isi_templat,konfigurasi_tampilan,berlaku_mulai,diterbitkan,dibuat_oleh,dibuat_pada")
      .eq("desa_id", context.desaId)
      .order("nomor_versi", { ascending: false })),
    readAll(() => db.from("jenis_layanan")
      .select("id,kode_layanan,nama_layanan")
      .eq("desa_id", context.desaId)
      .order("nama_layanan", { ascending: true })),
    readAll(() => db.from("klasifikasi_surat")
      .select("id,kode,nama,induk_id,tingkat,urutan,aktif,penanda_placeholder")
      .eq("aktif", true)
      .order("urutan", { ascending: true })
      .order("kode", { ascending: true })),
    readAll(() => db.from("favorit_klasifikasi_surat")
      .select("id,klasifikasi_id")
      .eq("desa_id", context.desaId)
      .eq("pengguna_id", context.penggunaId)
      .order("dibuat_pada", { ascending: false })),
  ]);

  const loadError = templateResult.error ?? versionResult.error ?? serviceResult.error ?? classificationResult.error;
  if (loadError) {
    return (
      <div className="bj-page">
        <section className="bj-module-error">
          <strong>Data templat atau klasifikasi surat belum dapat dimuat.</strong>
          <p>{loadError.message}</p>
          <p>Periksa policy baca pada master klasifikasi dan hak akses modul template surat.</p>
        </section>
      </div>
    );
  }

  const classifications = (classificationResult.data ?? []) as unknown as ClassificationNode[];
  const initialFavorites = favoriteResult.error
    ? []
    : (favoriteResult.data ?? []) as unknown as ClassificationFavorite[];

  const templates=templateResult.data??[];
  const versions=versionResult.data??[];
  if(params.editor!=="legacy")return <div className="bj-page"><TemplateLibrary templates={templates} versions={versions} services={(serviceResult.data??[]) as Row[]} canArchive={canArchiveTemplates} initialQuery={params.q??""} initialStatus={params.status??"all"}/></div>;
  const hybridIds=new Set(versions.filter(v=>(v.konfigurasi_tampilan as {schemaVersion?:number}|null)?.schemaVersion===2).map(v=>v.templat_surat_id));
  return (
    <>
      <div className="bj-page" style={{ paddingBottom: 0 }}>
        <Link href="/perangkat/templat-surat" className="bj-button">Kembali ke Library</Link>
        <Link href="/perangkat/templat-surat/studio" className="bj-button bj-button--primary">Buka Document Studio (Pengembangan)</Link>
      </div>
      <LetterTemplateManager
        desaId={context.desaId}
        authUserId={context.authUserId}
        penggunaId={context.penggunaId}
        classifications={classifications}
        initialFavorites={initialFavorites}
        templates={templates.filter(t=>!hybridIds.has(t.id)) as unknown as Parameters<typeof LetterTemplateManager>[0]["templates"]}
        versions={versions.filter(v=>!hybridIds.has(v.templat_surat_id)) as unknown as Parameters<typeof LetterTemplateManager>[0]["versions"]}
        services={(serviceResult.data ?? []) as unknown as Parameters<typeof LetterTemplateManager>[0]["services"]}
        canArchiveTemplates={canArchiveTemplates}
      />
    </>
  );
}
