import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getPerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { renderLetterPdf } from "@/lib/perangkat/letter-pdf";

export const runtime = "nodejs";
export const maxDuration = 60;
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const date = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;

export async function POST(request: NextRequest) {
  const actor = await getPerangkatContext();
  if (!actor || actor.statusAkun !== "aktif" || !actor.roles.some(r => r.kode === "kepala_desa")) return fail("Hanya Kepala Desa aktif dapat memberikan mandat.", 403);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.recipientId !== "string" || !date(body.start) || (body.end && (!date(body.end) || body.end < body.start)) || typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 500 || body.confirmed !== true || typeof body.all !== "boolean" || !Array.isArray(body.templates) || body.templates.length > 500 || body.templates.some((v: unknown) => typeof v !== "string" || !/^[0-9a-f-]{36}$/i.test(v)) || (!body.all && !body.templates.length)) return fail("Lengkapi penerima, periode, alasan, cakupan, dan konfirmasi mandat.");
  const db = await createClient();
  const recipients = await db.rpc("daftar_penerima_mandat_penandatangan", { p_desa_id: actor.desaId });
  const recipient = recipients.data?.find((r: { pengguna_id: string; nama_lengkap: string; nama_jabatan: string }) => r.pengguna_id === body.recipientId);
  if (recipients.error || !recipient) return fail("Penerima mandat tidak tersedia.", 403);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year:"numeric", month:"2-digit", day:"2-digit" }).format(new Date());
  const id = randomUUID();
  const number = "LOG-MANDAT/" + today + "/" + id;
  const path = actor.desaId + "/" + today.slice(0,4) + "/mandat-" + id + ".pdf";
  let scope = "Seluruh Master Template yang dapat dimandatkan";
  if (!body.all) {
    const templates = await db.from("templat_surat").select("id,nama_templat").eq("desa_id", actor.desaId).in("id", body.templates);
    if (templates.error || templates.data?.length !== new Set(body.templates).size) return fail("Cakupan template tidak valid.");
    scope = templates.data.map(t => t.nama_templat).join(", ");
  }
  const rows = [["Referensi log",number],["Pemberi",actor.nama + " - Kepala Desa"],["Penerima",recipient.nama_lengkap + " - " + recipient.nama_jabatan],["Waktu pencatatan",new Date().toISOString()],["Periode",body.start + " sampai " + (body.end || "dicabut")],["Cakupan",scope],["Alasan",body.reason.trim()]];
  const html = '<html><head><meta charset="utf-8"></head><body style="padding:20mm;font:14px Arial"><h1>Log pemberian mandat penandatanganan</h1><p>Pemerintah Desa Sukarami</p><table style="border-collapse:collapse;width:100%">' + rows.map(([k,v]) => '<tr><td style="padding:10px;border:1px solid #ccc;width:32%">'+escape(k)+'</td><td style="padding:10px;border:1px solid #ccc;overflow-wrap:anywhere">'+escape(v)+'</td></tr>').join("") + '</table><p>Dicatat melalui akun Kepala Desa aktif. Penerima menggunakan identitas dan tanda tangannya sendiri dengan format atas nama Kepala Desa, sesuai cakupan kewenangan. Log ini adalah catatan sistem, bukan tanda tangan elektronik tersertifikasi.</p></body></html>';
  const bucket = db.storage.from("arsip-surat-private");
  try {
    const pdf = await renderLetterPdf({ html, baseUrl: request.nextUrl.origin, orientation:"portrait", fitOnePage:false });
    const upload = await bucket.upload(path,pdf,{contentType:"application/pdf",upsert:false});
    if (upload.error) return fail(upload.error.message);
    const result = await db.rpc("simpan_mandat_penandatangan_surat",{p_penerima_pengguna_id:body.recipientId,p_nomor_dasar:number,p_tanggal_dasar:today,p_bukti_path:path,p_berlaku_mulai:body.start,p_berlaku_sampai:body.end || null,p_seluruh_template:body.all,p_templat_surat_ids:body.all ? [] : body.templates,p_catatan:body.reason.trim()});
    if (result.error) { await bucket.remove([path]); return fail(result.error.message); }
    return NextResponse.json({ok:true,id:result.data,number});
  } catch (error) { return fail(error instanceof Error ? error.message : "Gagal membuat log mandat.",500); }
}
