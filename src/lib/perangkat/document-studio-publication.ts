import { prepareStudioPersistence } from "./document-studio-persistence";

export type PublicationTarget = "master" | "new-service" | "existing-service";
export type PublicationOptions = { target: PublicationTarget; effectiveDate: string; serviceCode?: string; serviceName?: string; serviceId?: string };

export function prepareHybridPublication(input: unknown, options: PublicationOptions) {
  const draft = prepareStudioPersistence(input);
  if (!["master","new-service","existing-service"].includes(options.target)) throw new Error("Target publikasi tidak valid.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(options.effectiveDate)) throw new Error("Tanggal berlaku tidak valid.");
  const date = new Date(options.effectiveDate+"T00:00:00Z");
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0,10)!==options.effectiveDate) throw new Error("Tanggal berlaku tidak valid.");
  const code=options.serviceCode?.trim()??"", name=options.serviceName?.trim()??"";
  if(options.target==="new-service" && (!code || !name || code.length>64 || name.length>200)) throw new Error("Kode dan nama pelayanan wajib diisi.");
  if(options.target==="existing-service" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(options.serviceId??"")) throw new Error("Pilih pelayanan yang valid.");
  return {
    master: {...draft.master, aktif:true},
    version: {...draft.version, berlaku_mulai:options.effectiveDate, diterbitkan:true},
    service: options.target==="new-service"?{kode_layanan:code,nama_layanan:name,aktif:false,tampil_di_masyarakat:false,gunakan_template_surat:false}:null,
    serviceVersion: options.target==="new-service"?{nomor_versi:1,berlaku_mulai:options.effectiveDate,diterbitkan:false}:null,
    target:options.target,
    serviceId:options.target==="existing-service"?options.serviceId:null,
    // Planning only: no publication until transactional RPC and renderer are verified.
    mayPublish:false as const,
    blockers:["Penyimpanan draf belum terverifikasi runtime.","Transaksi publikasi dan sinkronisasi versi terbaru belum tersedia.","Renderer PDF dan alur tanda tangan belum terverifikasi."],
  };
}
