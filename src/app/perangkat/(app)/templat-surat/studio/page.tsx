import {officeAddressForVillage} from "@/lib/perangkat/office-address";
import { type StudioDocument } from "@/lib/perangkat/document-studio";
import { notFound } from "next/navigation";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { DocumentStudio } from "@/components/perangkat/document-studio";
import type { ClassificationFavorite, ClassificationNode } from "@/components/perangkat/classification-picker";

const EDITOR_ROLES = new Set(["administrator_platform", "sekretaris_desa", "kasi_pemerintahan"]);

type LoadResult = { data: Record<string, unknown>[] | null; error: { message: string } | null };
type LoadQuery = {
  eq: (column: string, value: string | boolean) => LoadQuery;
  order: (column: string, options: { ascending: boolean }) => LoadQuery;
  range: (from: number, to: number) => Promise<LoadResult>;
};
type DynamicClient = { from: (table: string) => { select: (columns: string) => LoadQuery } };

async function readAll(createQuery: () => LoadQuery): Promise<LoadResult> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const result = await createQuery().order("id", { ascending: true }).range(from, from + 999);
    if (result.error) return { data: null, error: result.error };
    const batch = result.data ?? [];
    rows.push(...batch);
    if (batch.length < 1000) return { data: rows, error: null };
  }
}

export default async function DocumentStudioPage({searchParams}:{searchParams:Promise<{convert?:string;master?:string}>}) {
  const {convert,master:masterId}=await searchParams;
  const context = await requirePerangkatContext();
  if (!context.roles.some(role => EDITOR_ROLES.has(role.kode))) notFound();

  const db = await createClient() as unknown as DynamicClient;
  const officeAddress = await officeAddressForVillage(context.desaId);
  const [classificationResult, favoriteResult] = await Promise.all([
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

  let initialMaster: {document:StudioDocument;version:number;published:boolean}|undefined;
  if(masterId){
    if(convert||! /^[0-9a-f-]{36}$/i.test(masterId))notFound();
    const masters=await readAll(()=>db.from("templat_surat").select("id,diarsipkan_pada").eq("desa_id",context.desaId).eq("id",masterId));
    if(masters.error||!masters.data?.[0]||masters.data[0].diarsipkan_pada)notFound();
    const versions=await readAll(()=>db.from("versi_templat_surat").select("nomor_versi,konfigurasi_tampilan,diterbitkan").eq("desa_id",context.desaId).eq("templat_surat_id",masterId));
    const latest=versions.data?.sort((a,b)=>Number(b.nomor_versi)-Number(a.nomor_versi))[0];
    const config=latest?.konfigurasi_tampilan as {schemaVersion?:number;studio?:StudioDocument}|undefined;
    if(versions.error||!latest||config?.schemaVersion!==2||!config.studio)notFound();
    initialMaster={document:config.studio,version:Number(latest.nomor_versi),published:Boolean(latest.diterbitkan)};
  }
  let conversion: {config:unknown;name:string;code:string;classification:string;version:string}|undefined;
  if(convert){
    if(!/^[0-9a-f-]{36}$/i.test(convert))notFound();
    const result=await readAll(()=>db.from("versi_templat_surat").select("id,templat_surat_id,nomor_versi,konfigurasi_tampilan").eq("desa_id",context.desaId).eq("id",convert));
    const version=result.data?.[0];if(result.error||!version)notFound();
    const master=await readAll(()=>db.from("templat_surat").select("id,nama_templat,kode_templat,kode_klasifikasi,diarsipkan_pada").eq("desa_id",context.desaId).eq("id",String(version.templat_surat_id)));
    const template=master.data?.[0];if(master.error||!template||template.diarsipkan_pada)notFound();
    const config=version.konfigurasi_tampilan as {schemaVersion?:number}|null;
    if(!config||config.schemaVersion===2)notFound();
    conversion={config,name:String(template.nama_templat??""),code:String(template.kode_templat??""),classification:String(template.kode_klasifikasi??""),version:String(version.nomor_versi)};
  }
  return (
    <div className="bj-page">
      <DocumentStudio
        key={masterId??convert??"new"}
        initialMaster={initialMaster}
        conversion={conversion}
        officeAddress={officeAddress}
        storageKey={`budes-studio-v2:${context.desaId}:${context.penggunaId}${masterId?":"+masterId:""}`}
        classificationContext={{
          desaId: context.desaId,
          penggunaId: context.penggunaId,
          classifications: (classificationResult.data ?? []) as unknown as ClassificationNode[],
          initialFavorites: (favoriteResult.data ?? []) as unknown as ClassificationFavorite[],
          loadFailed: Boolean(classificationResult.error),
          favoritesLoadFailed: Boolean(favoriteResult.error),
        }}
      />
    </div>
  );
}
