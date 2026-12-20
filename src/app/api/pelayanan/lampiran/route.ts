import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Silakan masuk untuk menyimpan lampiran." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Format lampiran tidak valid." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Isi permintaan bukan JSON yang valid." }, { status: 400 });
  }

  const requestId = typeof body.permohonan_id === "string" ? body.permohonan_id : "";
  const fileName = typeof body.nama_file === "string" ? body.nama_file : "";
  const filePath = typeof body.file_path === "string" ? body.file_path : "";
  const mime = typeof body.tipe_mime === "string" ? body.tipe_mime : "";
  const size = Number(body.ukuran_byte || 0);
  const requirementId = typeof body.persyaratan_id === "string" ? body.persyaratan_id : null;

  if (!requestId || !fileName || !filePath || !Number.isFinite(size)) {
    return NextResponse.json({ error: "Informasi lampiran belum lengkap." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("portal_catat_lampiran", {
    p_permohonan_id: requestId,
    p_persyaratan_id: requirementId,
    p_nama_file: fileName,
    p_file_path: filePath,
    p_tipe_mime: mime,
    p_ukuran_byte: size,
  });
  if (error) {
    console.error("[portal-lampiran]", error.message);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ lampiran_id: data }, { status: 201 });
}
