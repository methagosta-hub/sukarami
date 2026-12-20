import {validateAnswers} from "@/lib/service-contract";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Silakan masuk untuk melihat permohonan." }, { status: 401 });
  }
  const { data, error } = await supabase.rpc("portal_daftar_permohonan_saya");
  if (error) {
    console.error("[portal-permohonan-get]", error.message);
    return NextResponse.json({ error: "Daftar permohonan belum dapat dimuat." }, { status: 503 });
  }
  return NextResponse.json({ permohonan: Array.isArray(data) ? data : [] });
}

export async function POST(request: NextRequest) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 100_000) return NextResponse.json({ error: "Data pengajuan terlalu besar." }, { status: 413 });

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Sesi masuk diperlukan untuk mengirim permohonan." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Format pengajuan tidak valid." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Isi permintaan bukan JSON yang valid." }, { status: 400 });
  }

  const serviceId = typeof body.jenis_layanan_id === "string" ? body.jenis_layanan_id : "";
  const category = typeof body.kategori_penduduk === "string" ? body.kategori_penduduk : "";
  const applicant = body.data_pemohon && typeof body.data_pemohon === "object" && !Array.isArray(body.data_pemohon) ? body.data_pemohon : {};
  const answers = body.jawaban && typeof body.jawaban === "object" && !Array.isArray(body.jawaban) ? body.jawaban : {};
  const note = typeof body.catatan_pemohon === "string" ? body.catatan_pemohon.slice(0, 1000) : null;

  if (!serviceId || !category) {
    return NextResponse.json({ error: "Pilih layanan dan kategori kependudukan." }, { status: 400 });
  }

  const catalog = await supabase.rpc("portal_katalog_layanan");
  const published = Array.isArray(catalog.data) && catalog.data.find((item:{id:string})=>item.id===serviceId);
  if (!published) return NextResponse.json({error:"Layanan belum tersedia."},{status:catalog.error?503:400});
  const issue = validateAnswers(published.kolom_formulir ?? [], answers as Record<string,unknown>);
  if(issue) return NextResponse.json({error:issue},{status:400});

  const { data, error } = await supabase.rpc("portal_kirim_permohonan", {
    p_jenis_layanan_id: serviceId,
    p_kategori_penduduk: category,
    p_data_pemohon: applicant,
    p_jawaban: answers,
    p_catatan_pemohon: note,
  });
  if (error) {
    const message = error.message || "Permohonan gagal dikirim.";
    const status = /belum terhubung|wajib|belum diisi|tidak dikenali|tidak valid|tidak tersedia|silakan masuk|kategori/i.test(message) ? 400 : 503;
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ permohonan: data }, { status: 201 });
}
