import { createHash, randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getPerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET_NAME = process.env.SUPABASE_DOCUMENTS_BUCKET || "arsip-surat-private";
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const ALLOWED_ROLES = new Set([
  "administrator_platform",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
]);

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  request: NextRequest,
  route: { params: Promise<{ id: string }> },
) {
  const context = await getPerangkatContext();
  if (!context) return errorResponse("Sesi perangkat tidak ditemukan. Silakan masuk kembali.", 401);
  if (context.statusAkun !== "aktif" || !context.roles.some((role) => ALLOWED_ROLES.has(role.kode))) {
    return errorResponse("Akun tidak memiliki kewenangan untuk mengunggah revisi surat.", 403);
  }

  const { id } = await route.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return errorResponse("Identitas surat tidak valid.", 400);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Formulir unggah revisi tidak dapat dibaca.", 400);
  }

  const file = form.get("file");
  const noteValue = form.get("note");
  const note = typeof noteValue === "string" ? noteValue.trim().slice(0, 1000) : "";
  if (!(file instanceof File)) return errorResponse("Pilih PDF revisi terlebih dahulu.", 400);
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    return errorResponse("Ukuran PDF revisi harus lebih dari 0 dan maksimal 15 MB.", 413);
  }
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return errorResponse("Berkas revisi harus berformat PDF.", 415);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return errorResponse("Isi berkas tidak dikenali sebagai dokumen PDF yang valid.", 415);
  }

  const supabase = await createClient();
  const { data: letter, error: letterError } = await supabase
    .from("surat_terbit")
    .select("id,desa_id,nomor_surat,status_tanda_tangan,file_path,hash_dokumen")
    .eq("id", id)
    .eq("desa_id", context.desaId)
    .maybeSingle();

  if (letterError) return errorResponse("Arsip surat gagal diverifikasi.", 400);
  if (!letter) return errorResponse("Surat tidak ditemukan pada desa ini.", 404);
  if (letter.status_tanda_tangan !== "belum_ditandatangani") {
    return errorResponse("Surat yang sudah ditandatangani atau dibatalkan tidak dapat direvisi melalui alur ini.", 409);
  }
  if (!letter.file_path || !letter.hash_dokumen) {
    return errorResponse("Naskah asli belum mempunyai lokasi dan hash PDF.", 409);
  }

  const { data: previousFlow, error: flowError } = await supabase
    .from("alur_penandatanganan_surat")
    .select("id,status,naskah_path,naskah_hash")
    .eq("desa_id", context.desaId)
    .eq("surat_terbit_id", id)
    .order("dibuat_pada", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (flowError) return errorResponse("Riwayat penandatanganan gagal dibaca.", 400);
  if (!previousFlow || previousFlow.status !== "perlu_perbaikan") {
    return errorResponse("Revisi hanya dapat diunggah setelah pejabat mengembalikan surat untuk perbaikan.", 409);
  }
  if (letter.file_path !== previousFlow.naskah_path ||
      String(letter.hash_dokumen).toLowerCase() !== String(previousFlow.naskah_hash).toLowerCase()) {
    return errorResponse("Naskah untuk pengajuan ini sudah pernah direvisi. Muat ulang halaman sebelum mengunggah revisi berikutnya.", 409);
  }

  const hash = createHash("sha256").update(bytes).digest("hex");
  const year = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).format(new Date());
  const objectPath = context.desaId + "/" + year + "/" + randomUUID() + ".pdf";

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(objectPath, bytes, {
      cacheControl: "3600",
      contentType: "application/pdf",
      upsert: false,
    });

  if (uploadError) {
    return errorResponse("PDF revisi gagal disimpan ke arsip privat: " + uploadError.message, 503);
  }

  // Perubahan pointer PDF, register surat keluar, dan riwayat audit dilakukan
  // dalam satu transaksi melalui RPC. Upload Storage sudah selesai di atas;
  // jika RPC gagal, berkas baru tetap orphan dan tidak menjadi naskah aktif.
  const { data: revisionId, error: revisionError } = await supabase.rpc(
    "catat_revisi_naskah_surat",
    {
      p_surat_terbit_id: id,
      p_file_path: objectPath,
      p_hash_dokumen: hash,
      p_ukuran_byte: bytes.byteLength,
      p_catatan: note,
    },
  );

  if (revisionError || !revisionId) {
    console.error("[letter-revision] Transaksi revisi gagal:", {
      code: revisionError?.code,
      message: revisionError?.message,
      suratId: id,
      uploadedPath: objectPath,
    });
    return errorResponse(
      "PDF revisi sudah diunggah, tetapi transaksi arsip dan audit belum berhasil. Naskah aktif tetap dipertahankan. Muat ulang halaman atau hubungi administrator.",
      409,
    );
  }

  const { data: outgoingRows, error: outgoingCheckError } = await supabase
    .from("surat_keluar")
    .select("id")
    .eq("desa_id", context.desaId)
    .eq("surat_terbit_id", id)
    .limit(1);

  const outgoingWarning = outgoingCheckError?.message
    || (!outgoingRows?.length ? "Register Surat Keluar untuk surat ini belum ditemukan." : null);

  return NextResponse.json({
    ok: true,
    suratId: id,
    filePath: objectPath,
    hash,
    previousFilePath: letter.file_path,
    previousHash: String(letter.hash_dokumen).toLowerCase(),
    outgoingWarning,
  });
}
