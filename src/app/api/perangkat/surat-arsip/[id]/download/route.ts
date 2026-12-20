import { NextResponse, type NextRequest } from "next/server";
import { getPerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET_NAME = process.env.SUPABASE_DOCUMENTS_BUCKET || "arsip-surat-private";
const ALLOWED_ROLES = new Set([
  "administrator_platform",
  "kepala_desa",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
]);

function hasLetterAccess(context: Awaited<ReturnType<typeof getPerangkatContext>>) {
  return Boolean(
    context &&
    context.statusAkun === "aktif" &&
    context.roles.some((role) => ALLOWED_ROLES.has(role.kode)),
  );
}

function safeFilename(value: string) {
  const safe = value.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-").trim().slice(0, 100);
  return (safe || "surat-desa") + ".pdf";
}

export async function GET(
  _request: NextRequest,
  route: { params: Promise<{ id: string }> },
) {
  const context = await getPerangkatContext();
  if (!context) return NextResponse.json({ error: "Sesi perangkat tidak ditemukan." }, { status: 401 });
  if (!hasLetterAccess(context)) return NextResponse.json({ error: "Akun tidak memiliki akses arsip surat." }, { status: 403 });

  const { id } = await route.params;
  const supabase = await createClient();
  const { data: record, error: recordError } = await supabase
    .from("surat_terbit")
    .select("id,desa_id,nomor_surat,file_path")
    .eq("id", id)
    .eq("desa_id", context.desaId)
    .maybeSingle();

  if (recordError) return NextResponse.json({ error: "Arsip surat gagal dibaca." }, { status: 400 });
  if (!record) return NextResponse.json({ error: "Arsip surat tidak ditemukan." }, { status: 404 });

  const objectPath = typeof record.file_path === "string" ? record.file_path : "";
  if (!objectPath || !objectPath.startsWith(context.desaId + "/")) {
    return NextResponse.json({ error: "PDF belum tersedia untuk arsip ini." }, { status: 404 });
  }

  const { data: signedData, error: signedError } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(objectPath, 90, { download: safeFilename(String(record.nomor_surat || "surat-desa")) });

  if (signedError || !signedData?.signedUrl) {
    return NextResponse.json({
      error: "Tautan unduhan sementara gagal dibuat. Periksa bucket dan policy SELECT Storage.",
    }, { status: 503 });
  }

  return NextResponse.redirect(signedData.signedUrl, {
    status: 302,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
