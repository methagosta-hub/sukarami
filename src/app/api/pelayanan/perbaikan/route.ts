import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Silakan masuk untuk mengirim tanggapan." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Format tanggapan tidak valid." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Isi permintaan bukan JSON yang valid." }, { status: 400 });
  }

  const requestId = typeof body.permohonan_id === "string" ? body.permohonan_id : "";
  const message = typeof body.pesan === "string" ? body.pesan.trim().slice(0, 2000) : "";
  if (!requestId || !message) {
    return NextResponse.json({ error: "Nomor permohonan dan tanggapan wajib diisi." }, { status: 400 });
  }

  const { error } = await supabase.rpc("portal_kirim_perbaikan", {
    p_permohonan_id: requestId,
    p_pesan: message,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ berhasil: true });
}
