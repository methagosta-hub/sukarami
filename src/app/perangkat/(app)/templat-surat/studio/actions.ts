"use server";
import {findStudioFieldConflicts} from "@/lib/perangkat/document-studio-adapter";
import {officeAddressForVillage} from "@/lib/perangkat/office-address";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { prepareStudioPersistence } from "@/lib/perangkat/document-studio-persistence";
import { synchronizeStudioPartyFields, type StudioDocument } from "@/lib/perangkat/document-studio";

async function context() {
  const ctx = await requirePerangkatContext();
  if (!ctx.roles.some(r => ["administrator_platform","sekretaris_desa","kasi_pemerintahan"].includes(r.kode))) throw new Error("Akses ditolak.");
  // Explicit opt-in, including Preview: never enable against an unverified database.
  if (process.env.BUDES_HYBRID_DB_DRAFTS !== "true") throw new Error("Penyimpanan database belum diaktifkan.");
  return ctx;
}

export async function saveHybridDraft(input: unknown) {
  try {
    const ctx = await context();
    const payload = prepareStudioPersistence(input);
    const db = await createClient();
    const officeAddress = await officeAddressForVillage(ctx.desaId);
    Object.assign(payload.version.konfigurasi_tampilan,{officeAddress});
    const classification = await db.from("klasifikasi_surat").select("id").eq("kode",payload.master.kode_klasifikasi).eq("aktif",true).limit(1);
    if (classification.error || !classification.data?.length) throw new Error("Klasifikasi tidak tersedia.");
    const existing = await db.from("templat_surat").select("id,aktif,jenis_layanan_id,diarsipkan_pada,kode_klasifikasi,nama_templat").eq("desa_id",ctx.desaId).eq("kode_templat",payload.master.kode_templat).maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    let master = existing.data;
    if (!master) {
      const created = await db.from("templat_surat").insert({...payload.master,desa_id:ctx.desaId}).select("id,aktif,jenis_layanan_id,diarsipkan_pada,kode_klasifikasi,nama_templat").single();
      if (created.error || !created.data) throw new Error(created.error?.message ?? "Master gagal dibuat.");
      master = created.data;
    }
    if (master.diarsipkan_pada) throw new Error("Master telah diarsipkan.");
    if (master.kode_klasifikasi !== payload.master.kode_klasifikasi || master.nama_templat !== payload.master.nama_templat) throw new Error("Identitas master berbeda; gunakan kode baru.");
    const links = await db.from("layanan_template_surat").select("jenis_layanan_id").eq("desa_id",ctx.desaId).eq("templat_surat_id",master.id).eq("aktif",true);
    if (links.error || links.data?.length || master.jenis_layanan_id) throw new Error("Penyimpanan versi pada master tertaut menunggu verifikasi trigger existing.");
    const latest = await db.from("versi_templat_surat").select("nomor_versi,konfigurasi_tampilan,diterbitkan").eq("desa_id",ctx.desaId).eq("templat_surat_id",master.id).order("nomor_versi",{ascending:false}).limit(1).maybeSingle();
    if (latest.error) throw new Error(latest.error.message);
    if (latest.data && latest.data.konfigurasi_tampilan?.schemaVersion !== 2) throw new Error("Master Legacy harus dikonversi melalui alur konversi yang terverifikasi.");
    if (master.aktif && !latest.data) throw new Error("Master aktif tanpa versi Hybrid tidak dapat diedit.");
    const version = (latest.data?.nomor_versi ?? 0)+1;
    const saved = await db.from("versi_templat_surat").insert({...payload.version,desa_id:ctx.desaId,templat_surat_id:master.id,nomor_versi:version,dibuat_oleh:ctx.authUserId}).select("id").single();
    if (saved.error || !saved.data) throw new Error(saved.error?.message ?? "Versi gagal disimpan.");
    return {ok:true as const,id:String(saved.data.id),masterId:String(master.id),version};
  } catch(e) { return {ok:false as const,message:e instanceof Error?e.message:"Penyimpanan gagal."}; }
}

export async function loadHybridDraft(code:string) {
  try {
    const ctx=await context();
    const db=await createClient();
    const master=await db.from("templat_surat").select("id").eq("desa_id",ctx.desaId).eq("kode_templat",code.trim()).is("diarsipkan_pada",null).maybeSingle();
    if(master.error||!master.data) throw new Error("Master tidak ditemukan.");
    const version=await db.from("versi_templat_surat").select("konfigurasi_tampilan,nomor_versi").eq("desa_id",ctx.desaId).eq("templat_surat_id",master.data.id).order("nomor_versi",{ascending:false}).limit(1).maybeSingle();
    const doc=version.data?.konfigurasi_tampilan?.studio;
    if(version.error||!doc) throw new Error("Versi Hybrid tidak ditemukan.");
    prepareStudioPersistence(doc);
    return {ok:true as const,document:synchronizeStudioPartyFields(doc as StudioDocument),version:version.data?.nomor_versi};
  }catch(e){return {ok:false as const,message:e instanceof Error?e.message:"Pembacaan gagal."};}
}

export async function publishHybridMaster(input: unknown) {
  try {
    const ctx = await context();
    if (process.env.BUDES_HYBRID_PUBLICATION !== "true") throw new Error("Publikasi belum diaktifkan pada lingkungan ini.");
    const saved = await saveHybridDraft(input);
    if (!saved.ok) return saved;
    const db = await createClient();
    const result = await db.rpc("publish_hybrid_master", {p_desa_id:ctx.desaId,p_master_id:saved.masterId,p_version_id:saved.id});
    if (result.error) throw new Error("Draf tersimpan, publikasi gagal: "+result.error.message);
    return {ok:true as const,version:saved.version};
  } catch(e) { return {ok:false as const,message:e instanceof Error?e.message:"Publikasi gagal."}; }
}

/** Archive a master through the existing guarded RPC; issued versions remain intact. */
export async function archiveMasterTemplate(masterId: string, reason: string) {
  try {
    const ctx = await requirePerangkatContext();
    if (!ctx.roles.some(role => role.kode === "administrator_platform")) throw new Error("Hanya Administrator Platform yang dapat mengarsipkan master template.");
    const id = masterId.trim();
    const note = reason.trim();
    if (!id || id.length > 80 || !note || note.length > 500) throw new Error("Master dan alasan pengarsipan wajib diisi.");
    const db = await createClient();
    const master = await db.from("templat_surat").select("id,jenis_layanan_id,nama_templat").eq("id", id).eq("desa_id", ctx.desaId).is("diarsipkan_pada", null).maybeSingle();
    if (master.error || !master.data) throw new Error("Master template tidak ditemukan pada desa aktif.");
    const links = await db.from("layanan_template_surat").select("jenis_layanan_id").eq("templat_surat_id", id).eq("desa_id", ctx.desaId).eq("aktif", true);
    if (links.error) throw new Error("Keterkaitan layanan template gagal diverifikasi.");
    const serviceIds = [...new Set([...(master.data.jenis_layanan_id ? [String(master.data.jenis_layanan_id)] : []), ...(links.data ?? []).map(row => String(row.jenis_layanan_id))])];
    let warningServices: string[] = [];
    if (serviceIds.length) {
      const services = await db.from("jenis_layanan").select("id,kode_layanan,nama_layanan").eq("desa_id", ctx.desaId).in("id", serviceIds);
      if (services.error) throw new Error("Layanan yang menggunakan template gagal diverifikasi; pengarsipan dibatalkan.");
      warningServices = (services.data ?? []).map(service => `${service.kode_layanan} · ${service.nama_layanan}`);
    }
    const result = await db.rpc("arsipkan_templat_surat", { p_templat_id: id, p_alasan: note });
    if (result.error) throw new Error(result.error.message);
    return { ok: true as const, warningServices, templateName: String(master.data.nama_templat) };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Master template belum dapat diarsipkan." };
  }
}

/** Import portable JSON as unpublished, unlinked Hybrid drafts in the current village. */
export async function importPortableHybridTemplates(input: unknown) {
  try {
    const ctx = await requirePerangkatContext();
    if (!ctx.roles.some(role => ["administrator_platform", "sekretaris_desa", "kasi_pemerintahan"].includes(role.kode))) throw new Error("Akses pengelolaan template ditolak.");
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Paket JSON tidak valid.");
    const bundle = input as { format?: unknown; templates?: unknown };
    if (bundle.format !== "bandar-jaya-hybrid-template/v1" || !Array.isArray(bundle.templates) || !bundle.templates.length || bundle.templates.length > 25) throw new Error("Format paket tidak didukung atau jumlah template tidak valid (maksimal 25).");
    const db = await createClient();
    const prepared: ReturnType<typeof prepareStudioPersistence>[] = [];
    const packageCodes = new Set<string>();
    for (const item of bundle.templates) {
      if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Data template pada paket tidak valid.");
      const entry = item as { document?: unknown };
      const payload = prepareStudioPersistence(entry.document);
      if (packageCodes.has(payload.master.kode_templat)) throw new Error(`Kode ${payload.master.kode_templat} muncul lebih dari sekali dalam paket.`);
      packageCodes.add(payload.master.kode_templat);
      const classification = await db.from("klasifikasi_surat").select("id").eq("kode",payload.master.kode_klasifikasi).eq("aktif",true).limit(1);
      if (classification.error || !classification.data?.length) throw new Error(`Klasifikasi ${payload.master.kode_klasifikasi} tidak tersedia pada desa tujuan.`);
      const duplicate = await db.from("templat_surat").select("id").eq("desa_id",ctx.desaId).eq("kode_templat",payload.master.kode_templat).maybeSingle();
      if (duplicate.error) throw new Error("Keunikan kode template tujuan gagal diperiksa.");
      if (duplicate.data) throw new Error(`Kode ${payload.master.kode_templat} sudah digunakan. Ubah kode pada JSON lalu impor kembali.`);
      prepared.push(payload);
    }
    const imported: string[] = [];
    for (const payload of prepared) {
      const master = await db.from("templat_surat").insert({...payload.master,desa_id:ctx.desaId,aktif:false,jenis_layanan_id:null}).select("id").single();
      if (master.error || !master.data) throw new Error(master.error?.message ?? "Master hasil impor gagal dibuat.");
      const version = await db.from("versi_templat_surat").insert({...payload.version,desa_id:ctx.desaId,templat_surat_id:master.data.id,nomor_versi:1,dibuat_oleh:ctx.authUserId,diterbitkan:false});
      if (version.error) throw new Error(`Draf ${payload.master.nama_templat} gagal disimpan: ${version.error.message}`);
      imported.push(payload.master.nama_templat);
    }
    return { ok: true as const, imported };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Paket template belum dapat diimpor." };
  }
}
