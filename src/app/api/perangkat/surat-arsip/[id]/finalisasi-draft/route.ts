import { bindDraftOfficeAddress } from "@/lib/perangkat/draft-office-address";
import {officeAddressForVillage} from "@/lib/perangkat/office-address";
import { createHash, randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { NextResponse, type NextRequest } from "next/server";
import { getPerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { renderLetterPdf } from "@/lib/perangkat/letter-pdf";
import { formatFullAddress } from "@/lib/perangkat/alamat-wilayah";
import { applyLetterUniformTypography, applyLetterVerificationLayout } from "@/lib/perangkat/letter-typography";
import { collapseLegacyAddressRows } from "@/lib/perangkat/letter-recipient-fields";
import { hasDuplicatedGenericPartyIdentity, isDeathService } from "@/lib/perangkat/party-identity-template";
import { stripEmptyStudioAttachmentRows, validateStudioFieldValues, validateStudioPartyValues, type StudioDocument } from "@/lib/perangkat/document-studio";

export const runtime = "nodejs";
export const maxDuration = 60;

const PRIVATE_BUCKET = process.env.SUPABASE_DOCUMENTS_BUCKET || "arsip-surat-private";
const QR_BUCKET = "surat-pdf-qr";
const MAX_HTML_LENGTH = 1_000_000;
const ALLOWED_ROLES = new Set([
  "administrator_platform",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
]);

type JsonRecord = Record<string, unknown>;
type DbError = { message: string } | null;
type DbQuery = {
  eq: (column: string, value: string) => DbQuery;
  order: (column: string, options: { ascending: boolean }) => DbQuery;
  limit: (value: number) => Promise<{ data: JsonRecord[] | null; error: DbError }>;
  maybeSingle: () => Promise<{ data: JsonRecord | null; error: DbError }>;
};
type LetterServerClient = {
  from: (table: string) => { select: (columns: string) => DbQuery };
  rpc: (name: string, args: JsonRecord) => Promise<{ data: unknown; error: DbError }>;
  storage: {
    from: (bucket: string) => {
      upload: (path: string, file: Buffer, options: { cacheControl: string; contentType: string; upsert: boolean }) => Promise<{ error: DbError }>;
      getPublicUrl: (path: string) => { data: { publicUrl: string } };
      remove: (paths: string[]) => Promise<{ error: DbError }>;
    };
  };
};

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function cleanString(value: unknown, max = 1000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function escapeHtmlText(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function applyStudioTypedValues(html: string, studio: StudioDocument, values: Record<string, unknown>) {
  let output = html;
  for (const field of studio.fields.filter(item => item.enabled && item.source === "custom" && (item.type === "date" || item.type === "time"))) {
    const raw = cleanString(values[field.key], 100);
    if (!raw) continue;
    let display = raw;
    if (field.type === "date") {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
      if (!match) continue;
      const [, year, month, day] = match;
      const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
      if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) continue;
      display = day + "/" + month + "/" + year;
    }
    const key = field.key;
    const spanPattern = new RegExp("(<span\\b(?=[^>]*data-field-key=[\\\"']" + key + "[\\\"'])[^>]*>)([\\s\\S]*?)(<\\/span>)", "gi");
    output = output.replace(spanPattern, (_match, open: string, _inner: string, close: string) => open + escapeHtmlText(display) + close);
    const rowPattern = new RegExp("(<tr\\b(?=[^>]*data-field-key=[\\\"']" + key + "[\\\"'])[^>]*>[\\s\\S]*?<td>:\\s*<\\/td>\\s*<td[^>]*>)([\\s\\S]*?)(<\\/td>[\\s\\S]*?<\\/tr>)", "gi");
    output = output.replace(rowPattern, (_match, open: string, _inner: string, close: string) => open + escapeHtmlText(display) + close);
  }
  return output;
}

function applyDelegatedSignatureMarkup(html: string, signerName: string, signerRole: string) {
  const safeName = escapeHtmlText(signerName);
  const safeRole = escapeHtmlText(signerRole);
  return html.replace(
    /(<section\b(?=[^>]*class=["'][^"']*\bsignature-official\b[^"']*["'])[^>]*>)([\s\S]*?)(<\/section>)/gi,
    (_match, open: string, source: string, close: string) => {
      let block = source.replace(
        /(<div\b[^>]*class=["'][^"']*\b(?:signature-party-label|signature-title)\b[^"']*["'][^>]*>)([\s\S]*?)(<\/div>)/i,
        (_labelMatch, prefix: string, label: string, suffix: string) => {
          const cleanLabel = label.replace(/<[^>]*>/g, "").trim();
          const withoutPrefix = cleanLabel.replace(/^a\.n\.\s*/i, "");
          return prefix + "a.n. " + escapeHtmlText(withoutPrefix || "Kepala Desa") + suffix;
        },
      );
      block = block.replace(
        /<strong\b[^>]*>[\s\S]*?<\/strong>/i,
        "<strong>" + safeName + "</strong>",
      );
      block = block.replace(
        /<\/strong>/i,
        '</strong><div class="signature-role">' + safeRole + "</div>",
      );
      return open + block + close;
    },
  );
}

function markLegacyOfficialSignature(html: string, layout: JsonRecord) {
  if (/class=["'][^"']*\bsignature-official\b[^"']*["']/i.test(html)) return html;
  const isLegacyHeadSigner = !Array.isArray(layout.signatureBlocks)
    && /kepala desa/i.test(cleanString(layout.signerTitle, 200));
  if (!isLegacyHeadSigner || layout.showSignature === false) return html;
  return html.replace(
    /<section\b(?=[^>]*class=["'][^"']*\bsignature\b[^"']*["'])[^>]*>/i,
    (opening) => opening.replace(
      /class=(["'])([^"']*)\1/i,
      (_match, quote: string, classes: string) => "class=" + quote + classes + " signature-official" + quote,
    ),
  );
}

// Recover the official slot in previously generated Hybrid drafts using the
// pinned template version, not the selected user's role or editable HTML label.
function markHybridOfficialSignature(html: string, config: unknown) {
  if (!isRecord(config) || config.schemaVersion !== 2 || !isRecord(config.studio)) return html;
  const studio = config.studio;
  const signers = Array.isArray(studio.signers) ? studio.signers : [];
  const blocks = Array.isArray(studio.blocks) ? studio.blocks : [];
  if (blocks.filter(b => isRecord(b) && b.enabled === true && b.type === "signature").length !== 1) return null;
  const officials = signers.map((s, i) => isRecord(s) && s.nameKey === "nama_kepala_desa" ? i : -1).filter(i => i >= 0);
  if (officials.length !== 1) return null;
  const groups = [...html.matchAll(/(<div\b[^>]*class=["']signers["'][^>]*>)([\s\S]*?)(<\/section>\s*<\/div>)/gi)];
  if (groups.length !== 1) return null;
  const group = groups[0];
  const source = group[0];
  const sections = [...source.matchAll(/<section\b[^>]*>[\s\S]*?<\/section>/gi)];
  if (sections.length !== signers.length) return null;
  const slot = sections[officials[0]];
  if (!slot || slot.index === undefined) return null;
  // Strip existing official markers from every slot before assigning the trusted slot.
  const normalized = source.replace(/\bsignature-official\b/g, "");
  let index = 0;
  const marked = normalized.replace(/<section\b[^>]*>[\s\S]*?<\/section>/gi, section => {
    if (index++ !== officials[0]) return section;
    return section.replace(/^<section\b[^>]*>/i, '<section class="signature signature-official">')
      .replace(/<div(?:\s+class=["']signature-party-label["'])?>/i, '<div class="signature-party-label">');
  });
  return html.slice(0, group.index) + marked + html.slice((group.index ?? 0) + source.length);
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

function sanitizeLetterHtml(source: string) {
  return source
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, "")
    .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, "")
    .replace(/<embed\b[^>]*\/?\s*>/gi, "")
    .replace(/<base\b[^>]*>/gi, "")
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(?:contenteditable|spellcheck|data-draft-editor-root|data-draft-editor-style)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[\s\S]*?\2/gi, '$1="#"');
}

function replacePerihal(html: string, perihal: string) {
  const safe = perihal.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  return html.replace(
    /(<div\b[^>]*class=["'][^"']*letter-document-row[^"']*["'][^>]*>\s*<span>\s*Perihal\s*<\/span>\s*<b>:\s*<\/b>\s*<strong>)[\s\S]*?(<\/strong>)/i,
    "$1" + safe + "$2",
  ).replace(
    /(<label>\s*Perihal\s*<\/label>\s*<strong>)[\s\S]*?(<\/strong>)/i,
    "$1" + safe + "$2",
  );
}

function renderBaseUrl(request: NextRequest) {
  const configured = process.env.PDF_RENDER_BASE_URL?.trim();
  if (configured) return new URL(configured).origin;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_URL) return "https://" + process.env.VERCEL_URL;
  const requestUrl = new URL(request.url);
  return "http://127.0.0.1:" + (requestUrl.port || "3000");
}

function getTemplateLayout(value: unknown) {
  const root = isRecord(value) ? value : {};
  const editor = isRecord(root.editor) ? root.editor : root;
  return isRecord(editor.layout) ? editor.layout : root;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getPerangkatContext();
  if (!context) return errorResponse("Sesi perangkat tidak ditemukan. Silakan masuk kembali.", 401);
  if (context.statusAkun !== "aktif" || !context.roles.some((role) => ALLOWED_ROLES.has(role.kode))) {
    return errorResponse("Akun tidak memiliki kewenangan mengelola draft surat.", 403);
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return errorResponse("Identitas draft tidak valid.", 400);

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_HTML_LENGTH + 20_000) return errorResponse("Isi dokumen melebihi batas ukuran.", 413);

  let body: JsonRecord;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_HTML_LENGTH + 20_000) {
      return errorResponse("Isi dokumen melebihi batas ukuran.", 413);
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return errorResponse("Format permintaan tidak valid.", 400);
    body = parsed;
  } catch {
    return errorResponse("Isi permintaan bukan JSON yang valid.", 400);
  }

  const action = cleanString(body.action, 20);
  if (action !== "save" && action !== "submit") {
    return errorResponse("Tindakan draft tidak dikenali.", 400);
  }

  const submittedHtml = typeof body.html === "string" ? body.html : "";
  if (Buffer.byteLength(submittedHtml, "utf8") > MAX_HTML_LENGTH) {
    return errorResponse("Isi surat melebihi batas 1 MB.", 413);
  }
  let html = sanitizeLetterHtml(submittedHtml);
  if (html.length < 20) return errorResponse("Naskah surat tidak boleh kosong.", 400);

  const signerId = cleanString(body.signerId, 80);
  const mandateId = cleanString(body.mandateId, 80);
  const note = cleanString(body.note, 1000);
  if (action === "submit" && !signerId) {
    return errorResponse("Pilih pejabat penandatangan sebelum meneruskan surat.", 400);
  }
  if (mandateId && !/^[0-9a-f-]{36}$/i.test(mandateId)) {
    return errorResponse("Identitas mandat penandatangan tidak valid.", 400);
  }

  const supabase = await createClient();
  const db = supabase as unknown as LetterServerClient;

  const { data: letter, error: letterError } = await db.from("surat_terbit")
    .select("id,desa_id,permohonan_id,templat_surat_id,versi_templat_id,nomor_surat,tanggal_surat,perihal,nama_penerima,isi_final,file_path,qr_file_path,hash_dokumen,status_tanda_tangan,data_penerima_snapshot")
    .eq("id", id)
    .eq("desa_id", context.desaId)
    .maybeSingle();

  if (letterError) return errorResponse("Draft surat gagal dibaca: " + letterError.message, 400);
  if (!letter) return errorResponse("Draft surat tidak ditemukan pada desa ini.", 404);
  if (letter.status_tanda_tangan !== "belum_ditandatangani") {
    return errorResponse("Surat sudah ditandatangani atau dibatalkan dan tidak dapat direvisi.", 409);
  }

  let delegatedSignerDetails: { name: string; role: string } | null = null;
  if (action === "submit" && mandateId) {
    if (!letter.templat_surat_id) {
      return errorResponse("Surat ini belum terhubung ke Master Template sehingga cakupan mandat tidak dapat diverifikasi.", 409);
    }
    const { data: mandateRows, error: mandateLookupError } = await db.rpc(
      "daftar_pejabat_pengganti_penandatangan",
      { p_desa_id: context.desaId, p_templat_surat_id: letter.templat_surat_id },
    );
    if (mandateLookupError) {
      return errorResponse("Mandat penandatangan gagal diverifikasi: " + mandateLookupError.message, 400);
    }
    const selectedMandate = Array.isArray(mandateRows)
      ? mandateRows.find((row) => isRecord(row)
        && String(row.mandat_id) === mandateId
        && String(row.pengguna_id) === signerId)
      : null;
    if (!isRecord(selectedMandate)) {
      return errorResponse("Mandat tidak aktif, tidak mencakup template ini, atau penerima mandat tidak sesuai.", 403);
    }
    delegatedSignerDetails = {
      name: cleanString(selectedMandate.nama_lengkap, 200),
      role: cleanString(selectedMandate.nama_peran, 200),
    };
    if (!delegatedSignerDetails.name || !delegatedSignerDetails.role) {
      return errorResponse("Nama dan jabatan perangkat penerima mandat belum lengkap pada data perangkat desa.", 409);
    }
  }

  const { data: registerRows, error: registerError } = await db.from("surat_keluar")
    .select("id,status,nomor_surat")
    .eq("desa_id", context.desaId)
    .eq("surat_terbit_id", id)
    .order("dibuat_pada", { ascending: false })
    .limit(1);

  if (registerError) return errorResponse("Register draft gagal diverifikasi: " + registerError.message, 400);
  const register = registerRows?.[0];
  if (!register || register.status !== "konsep") {
    return errorResponse("Surat sudah keluar dari antrean draft. Periksa statusnya di Surat Keluar atau Pusat Persetujuan.", 409);
  }

  const { data: flowRows, error: flowError } = await db.from("alur_penandatanganan_surat")
    .select("id,status,catatan_pemeriksaan")
    .eq("desa_id", context.desaId)
    .eq("surat_terbit_id", id)
    .order("dibuat_pada", { ascending: false })
    .limit(1);

  if (flowError) return errorResponse("Status pemeriksaan surat gagal diverifikasi: " + flowError.message, 400);
  const latestFlow = flowRows?.[0];
  if (latestFlow && latestFlow.status !== "perlu_perbaikan") {
    return errorResponse("Surat sedang diperiksa atau sudah masuk antrean penandatanganan. Naskah terkunci agar tidak berubah setelah diajukan.", 409);
  }

  html = bindDraftOfficeAddress(html, await officeAddressForVillage(context.desaId));
  const htmlChanged = body.hasChanges === true || html.trim() !== String(letter.isi_final ?? "").trim();
  const numberIsDraft = String(letter.nomor_surat ?? "").startsWith("DRAFT-");
  const existingPdfIsReady = Boolean(letter.file_path && letter.hash_dokumen && !numberIsDraft);
  // PDF arsip lama bisa memuat placeholder yang belum dirender. Dalam kasus ini,
  // Simpan Draft harus membuat ulang PDF walaupun petugas tidak mengubah teks.
  const needsAddressRepair = html.includes("{{alamat_lengkap}}");

  // Submission of an unchanged saved PDF still needs the pinned version's identity guards.
  if (!htmlChanged && existingPdfIsReady && action === "submit" && !needsAddressRepair) {
    const { data: pinnedVersion, error: pinnedVersionError } = await db.from("versi_templat_surat")
      .select("isi_templat,konfigurasi_tampilan")
      .eq("id", String(letter.versi_templat_id ?? ""))
      .eq("desa_id", context.desaId)
      .maybeSingle();
    if (pinnedVersionError || !pinnedVersion) return errorResponse("Versi template draft gagal diverifikasi sebelum pengajuan.", 400);
    const config = isRecord(pinnedVersion.konfigurasi_tampilan) ? pinnedVersion.konfigurasi_tampilan : {};
    const studio = isRecord(config.studio) ? config.studio as unknown as StudioDocument : null;
    const values: Record<string, unknown> = {};
    const snapshot = isRecord(letter.data_penerima_snapshot) ? letter.data_penerima_snapshot : {};
    Object.assign(values, isRecord(snapshot.identitas) ? snapshot.identitas : snapshot);
    if (letter.permohonan_id && studio) {
      const { data: answers, error: answersError } = await db.from("jawaban_formulir_permohonan")
        .select("nama_kolom,nilai_jawaban")
        .eq("desa_id", context.desaId)
        .eq("permohonan_id", String(letter.permohonan_id))
        .limit(500);
      if (answersError) return errorResponse("Jawaban formulir gagal diverifikasi sebelum pengajuan.", 400);
      for (const row of answers ?? []) {
        const key = cleanString(row.nama_kolom, 64);
        if (/^[a-z][a-z0-9_]{0,63}$/.test(key)) values[key] = row.nilai_jawaban;
      }
    }
    if (studio) {
      const issues = [...validateStudioPartyValues(studio, values), ...validateStudioFieldValues(studio, values)];
      if (issues.length) return errorResponse("Draft belum dapat diajukan karena konfigurasi identitas/tanggal/waktu tidak terpenuhi: " + issues.join(" "), 409);
    }
    if (letter.permohonan_id) {
      const { data: requestRow, error: requestError } = await db.from("permohonan_layanan")
        .select("jenis_layanan_id")
        .eq("id", String(letter.permohonan_id))
        .eq("desa_id", context.desaId)
        .maybeSingle();
      if (requestError) return errorResponse("Jenis layanan draft gagal diverifikasi.", 400);
      if (requestRow?.jenis_layanan_id) {
        const { data: serviceRow, error: serviceError } = await db.from("jenis_layanan")
          .select("kode_layanan,nama_layanan")
          .eq("id", String(requestRow.jenis_layanan_id))
          .eq("desa_id", context.desaId)
          .maybeSingle();
        if (serviceError) return errorResponse("Konfigurasi layanan draft gagal diverifikasi.", 400);
        const serviceLabel = [serviceRow?.kode_layanan, serviceRow?.nama_layanan].map(value => cleanString(value, 200)).join(" ");
        if (isDeathService(serviceLabel) && hasDuplicatedGenericPartyIdentity(String(pinnedVersion.isi_templat ?? ""))) {
          return errorResponse("Surat Keterangan Kematian belum dapat diajukan karena versi template masih memakai identitas pemohon untuk lebih dari satu pihak.", 409);
        }
      }
    }
  }

  // Draft tanpa perubahan dan sudah memiliki PDF final cukup diteruskan melalui
  // RPC penandatanganan, kecuali PDF lama masih menyimpan placeholder alamat.
  if (!htmlChanged && existingPdfIsReady && action === "save" && !needsAddressRepair) {
    return NextResponse.json({ ok: true, message: "Draft tidak berubah; naskah dan PDF terakhir tetap digunakan." });
  }

  if (!htmlChanged && existingPdfIsReady && action === "submit" && !mandateId && !needsAddressRepair) {
    const { data: flowId, error: signingError } = mandateId
      ? await db.rpc("ajukan_penandatanganan_surat_dengan_mandat", {
        p_surat_terbit_id: id,
        p_pejabat_penandatangan_id: signerId,
        p_mandat_id: mandateId,
        p_catatan: note,
      })
      : await db.rpc("ajukan_penandatanganan_surat", {
        p_surat_terbit_id: id,
        p_pejabat_penandatangan_id: signerId,
        p_catatan: note,
      });
    if (signingError || !flowId) {
      return errorResponse("Naskah tidak berubah dan tetap tersimpan, tetapi pengajuan pemeriksaan belum berhasil: " + (signingError?.message ?? "respons database kosong."), 409);
    }
    return NextResponse.json({
      ok: true,
      submitted: true,
      message: "Draft tanpa perubahan berhasil diteruskan ke antrean pemeriksaan.",
    });
  }

  let finalNumber = String(letter.nomor_surat ?? "");
  const dateValue = String(letter.tanggal_surat ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return errorResponse("Tanggal surat tidak valid.", 400);

  if (action === "submit" && numberIsDraft) {
    if (!letter.templat_surat_id) return errorResponse("Master Template tidak terhubung sehingga nomor surat resmi belum dapat dialokasikan.", 409);
    // Kandidat nomor dibaca tanpa mengubah counter. Trigger di surat_terbit
    // akan menaikkan counter hanya bila PDF berhasil diarsipkan dan perubahan
    // draft berhasil disimpan dalam transaksi database.
    const { data: numberValue, error: numberError } = await db.rpc("pratinjau_nomor_surat", {
      p_templat_id: letter.templat_surat_id,
      p_tanggal_surat: dateValue,
    });
    if (numberError || typeof numberValue !== "string" || !numberValue.trim()) {
      return errorResponse("Kandidat nomor surat resmi belum dapat dihitung: " + (numberError?.message ?? "respons database kosong."), 409);
    }
    finalNumber = numberValue;
  }

  if (!finalNumber) return errorResponse("Nomor draft tidak tersedia.", 400);

  const { data: version, error: versionError } = await db.from("versi_templat_surat")
    .select("konfigurasi_tampilan,isi_templat")
    .eq("id", String(letter.versi_templat_id ?? ""))
    .eq("desa_id", context.desaId)
    .maybeSingle();

  if (versionError) return errorResponse("Konfigurasi format surat gagal dibaca: " + versionError.message, 400);

  const versionConfig = isRecord(version?.konfigurasi_tampilan) ? version.konfigurasi_tampilan : {};
  const studioConfig = isRecord(versionConfig.studio) ? versionConfig.studio as unknown as StudioDocument : null;
  let studioValues: Record<string, unknown> = {};
  if (studioConfig) {
    const recipientSnapshot = isRecord(letter.data_penerima_snapshot) ? letter.data_penerima_snapshot : {};
    const snapshotIdentity = isRecord(recipientSnapshot.identitas) ? recipientSnapshot.identitas : recipientSnapshot;
    const partyValues: Record<string, unknown> = { ...snapshotIdentity };
    if (!partyValues.nama_lengkap && typeof snapshotIdentity.nama_penduduk === "string") partyValues.nama_lengkap = snapshotIdentity.nama_penduduk;
    if (letter.permohonan_id) {
      const { data: answerRows, error: answerError } = await db.from("jawaban_formulir_permohonan")
      .select("nama_kolom,nilai_jawaban")
      .eq("desa_id", context.desaId)
      .eq("permohonan_id", String(letter.permohonan_id))
      .limit(500);
      if (answerError) return errorResponse("Jawaban formulir untuk verifikasi identitas dan format tanggal/waktu gagal dibaca.", 400);
      for (const row of answerRows ?? []) {
        const key = cleanString(row.nama_kolom, 64);
        if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) continue;
        const value = row.nilai_jawaban;
        partyValues[key] = typeof value === "string" || typeof value === "number" ? String(value) : value;
      }
    }
    for (const party of studioConfig.parties?.filter(item => item.source === "penduduk_dipilih") ?? []) {
      const partyKey = (key: string) => "party_" + party.id + "_" + key;
      const nik = cleanString(partyValues[partyKey("nik")], 16);
      if (!/^\d{16}$/.test(nik)) return errorResponse("NIK pihak " + party.label + " belum lengkap sehingga draft tidak dapat diverifikasi.", 409);
      const { data: residents, error: residentError } = await db.from("penduduk").select("id,nik,nama_lengkap,nomor_kartu_keluarga,tempat_lahir,tanggal_lahir,jenis_kelamin,agama,status_perkawinan,pekerjaan,kewarganegaraan,alamat,alamat_wilayah,rt,rw,dusun")
        .eq("desa_id", context.desaId).eq("status_penduduk", "aktif").eq("nik", nik).limit(2);
      if (residentError || residents?.length !== 1) return errorResponse("Data penduduk terpilih untuk pihak " + party.label + " tidak dapat diverifikasi pada desa ini.", 409);
      const resident = residents[0];
      const address = formatFullAddress({ alamat: resident.alamat, alamat_wilayah: resident.alamat_wilayah, rt: resident.rt, rw: resident.rw, dusun: resident.dusun });
      const residentValues: Record<string, unknown> = {
        nama_lengkap: resident.nama_lengkap, nama_penduduk: resident.nama_lengkap, nik: resident.nik,
        nomor_kk: resident.nomor_kartu_keluarga, nomor_kartu_keluarga: resident.nomor_kartu_keluarga,
        tempat_lahir: resident.tempat_lahir, tanggal_lahir: resident.tanggal_lahir,
        jenis_kelamin: resident.jenis_kelamin, agama: resident.agama, status_perkawinan: resident.status_perkawinan,
        pekerjaan: resident.pekerjaan, kewarganegaraan: resident.kewarganegaraan, alamat: address, alamat_lengkap: address,
        alamat_wilayah: address, rt: resident.rt, rw: resident.rw, dusun: resident.dusun,
      };
      for (const field of party.fields) partyValues[partyKey(field)] = residentValues[field] ?? "";
    }
    const partyIssues = validateStudioPartyValues(studioConfig, partyValues);
    const fieldIssues = validateStudioFieldValues(studioConfig, partyValues);
    const issues = [...partyIssues, ...fieldIssues];
    if (issues.length) return errorResponse("PDF belum dapat difinalisasi karena identitas atau isian tanggal/waktu belum memenuhi konfigurasi template: " + issues.join(" "), 409);
    studioValues = partyValues;
  }

  // Surat kematian harus membedakan orang yang meninggal dari pihak pelapor.
  // Draft versi lama memakai token identitas umum berulang; token tersebut
  // dipetakan ke snapshot pemohon saat draft dibuat, sehingga PDF akan
  // menyatakan pemohon sebagai almarhum. Tolak pembuatan PDF sampai template
  // versi yang dipakai menyediakan identitas pihak yang terpisah.
  if (letter.permohonan_id && letter.versi_templat_id) {
    const { data: requestRow, error: requestError } = await db.from("permohonan_layanan")
      .select("jenis_layanan_id")
      .eq("id", String(letter.permohonan_id))
      .eq("desa_id", context.desaId)
      .maybeSingle();
    if (requestError) return errorResponse("Jenis layanan draft gagal diverifikasi.", 400);

    if (requestRow?.jenis_layanan_id) {
      const { data: serviceRow, error: serviceError } = await db.from("jenis_layanan")
        .select("kode_layanan,nama_layanan")
        .eq("id", String(requestRow.jenis_layanan_id))
        .eq("desa_id", context.desaId)
        .maybeSingle();
      if (serviceError) return errorResponse("Konfigurasi layanan draft gagal diverifikasi.", 400);

      const serviceLabel = [serviceRow?.kode_layanan, serviceRow?.nama_layanan]
        .map((value) => cleanString(value, 200).toLocaleLowerCase("id-ID"))
        .join(" ");
      const templateSource = cleanString(version?.isi_templat, MAX_HTML_LENGTH);
      if (isDeathService(serviceLabel) && hasDuplicatedGenericPartyIdentity(templateSource)) {
        return errorResponse(
          "PDF Surat Keterangan Kematian belum dapat dibuat. Versi Master Template ini memakai token nama/NIK pemohon pada lebih dari satu blok, sedangkan identitas almarhum belum dipisahkan dari pelapor. Perbaiki versi template dan lengkapi identitas almarhum melalui konfigurasi layanan, lalu buat permohonan/draft baru agar snapshot versi dan jawaban tersimpan sesuai.",
          409,
        );
      }
    }
  }

  const layout = getTemplateLayout(version?.konfigurasi_tampilan);
  const orientation = layout.orientation === "landscape" ? "landscape" : "portrait";
  const fitOnePage = layout.fitOnePage !== false;

  const perihal = cleanString(body.perihal, 500) || cleanString(letter.perihal, 500) || "Surat Desa";
  let renderedHtml = html;
  if (letter.nomor_surat && finalNumber !== letter.nomor_surat) {
    renderedHtml = renderedHtml.split(String(letter.nomor_surat)).join(finalNumber);
  }
  if (studioConfig) renderedHtml = applyStudioTypedValues(renderedHtml, studioConfig, studioValues);
  renderedHtml = replacePerihal(renderedHtml, perihal);
  renderedHtml = stripEmptyStudioAttachmentRows(renderedHtml);
  if (delegatedSignerDetails) {
    const config = version?.konfigurasi_tampilan;
    if (isRecord(config) && config.schemaVersion === 2) {
      const marked = markHybridOfficialSignature(renderedHtml, config);
      if (!marked) return errorResponse("Blok tanda tangan Hybrid tidak cocok dengan versi master. Pastikan tepat satu pihak Kepala Desa.", 409);
      renderedHtml = marked;
    } else {
      renderedHtml = markLegacyOfficialSignature(renderedHtml, layout);
    }
    if (!/class=["'][^"']*\bsignature-official\b[^"']*["']/i.test(renderedHtml)) {
      return errorResponse("Template ini belum memiliki blok tanda tangan Pejabat Desa. Tambahkan pihak Pemerintah Desa pada Master Template sebelum menggunakan mandat a.n. Kepala Desa.", 409);
    }
    renderedHtml = applyDelegatedSignatureMarkup(
      renderedHtml,
      delegatedSignerDetails.name,
      delegatedSignerDetails.role,
    );
  }

  const year = dateValue.slice(0, 4);
  const qrPath = context.desaId + "/" + year + "/" + randomUUID() + ".pdf";
  const archivePath = context.desaId + "/" + year + "/" + randomUUID() + ".pdf";
  const qrPublicUrl = db.storage.from(QR_BUCKET).getPublicUrl(qrPath).data.publicUrl;
  let qrDataUrl: string;
  try {
    qrDataUrl = await QRCode.toDataURL(qrPublicUrl, {
      width: 320, margin: 1, errorCorrectionLevel: "H", type: "image/png",
    });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "QR verifikasi gagal dibuat.", 500);
  }

  const qrMarkup = '<img data-letter-verification-qr="true" src="' + qrDataUrl + '" alt="QR verifikasi surat" />';
  renderedHtml = renderedHtml
    .replaceAll("[QR verifikasi dibuat saat naskah diajukan]", qrMarkup)
    .replaceAll("{{qr_verifikasi}}", qrMarkup)
    // Ketika PDF draft disimpan lalu diajukan, QR lama harus diganti agar
    // kode pada dokumen final menunjuk path verifikasi yang baru.
    .replace(
      /(<div\b[^>]*class=["'][^"']*letter-verification-slot[^"']*["'][^>]*>)[\s\S]*?(<\/div>)/i,
      "$1" + qrMarkup + "$2",
    )
    .replace(
      /<img\b(?=[^>]*alt=["']QR verifikasi surat["'])[^>]*>/gi,
      qrMarkup,
    );
  // Normalisasi legacy dapat membentuk ulang baris Alamat lengkap dengan token.
  // Isi kembali token SETELAH normalisasi menggunakan snapshot saat warga mengajukan.
  renderedHtml = collapseLegacyAddressRows(renderedHtml);
  const recipientSnapshot = isRecord(letter.data_penerima_snapshot) ? letter.data_penerima_snapshot : {};
  const snapshotIdentity = isRecord(recipientSnapshot.identitas) ? recipientSnapshot.identitas : recipientSnapshot;
  const addressFromSnapshot = cleanString(snapshotIdentity.alamat_lengkap, 2000)
    || formatFullAddress(snapshotIdentity);
  renderedHtml = renderedHtml.replaceAll(
    "{{alamat_lengkap}}",
    escapeHtmlText(addressFromSnapshot || "[Alamat belum tersedia pada snapshot permohonan]"),
  );
  renderedHtml = applyLetterUniformTypography(applyLetterVerificationLayout(renderedHtml, qrMarkup));

  let pdf: Buffer;
  try {
    pdf = await renderLetterPdf({
      html: renderedHtml,
      baseUrl: renderBaseUrl(request),
      orientation,
      fitOnePage,
    });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "PDF draft gagal dibuat.", 500);
  }

  const hash = createHash("sha256").update(pdf).digest("hex");
  const { error: qrUploadError } = await db.storage.from(QR_BUCKET).upload(qrPath, pdf, {
    cacheControl: "3600", contentType: "application/pdf", upsert: false,
  });
  if (qrUploadError) {
    return errorResponse("PDF QR gagal disimpan: " + qrUploadError.message, 503);
  }

  const { error: privateUploadError } = await db.storage.from(PRIVATE_BUCKET).upload(archivePath, pdf, {
    cacheControl: "3600", contentType: "application/pdf", upsert: false,
  });
  if (privateUploadError) {
    await db.storage.from(QR_BUCKET).remove([qrPath]);
    return errorResponse("PDF arsip privat gagal disimpan: " + privateUploadError.message, 503);
  }

  const { error: saveError } = await db.rpc("simpan_draft_otomatis_surat", {
    p_surat_terbit_id: id,
    p_file_path: archivePath,
    p_qr_file_path: qrPath,
    p_hash_dokumen: hash,
    p_isi_final: renderedHtml,
    p_hash_sebelumnya: letter.hash_dokumen ?? null,
    p_nomor_surat: finalNumber,
    p_tanggal_surat: dateValue,
    p_perihal: perihal,
    p_catatan: note || (htmlChanged ? "Petugas memperbarui redaksi draft surat." : "PDF final draft dibuat untuk pemeriksaan."),
  });

  if (saveError) {
    await db.storage.from(PRIVATE_BUCKET).remove([archivePath]);
    await db.storage.from(QR_BUCKET).remove([qrPath]);
    const numberingConflict = /nomor surat berubah|nomor urut bulanan/i.test(saveError.message);
    return errorResponse(
      numberingConflict
        ? "Nomor urut bulanan baru saja dipakai surat lain. PDF sementara dibersihkan dan nomor tidak dikonsumsi. Silakan ulangi proses agar nomor terbaru digunakan."
        : "Pencatatan PDF final ke arsip desa belum berhasil. Berkas sementara telah dicoba dibersihkan dan status surat belum diubah sehingga nomor urut tidak bertambah. Penyebab: " + saveError.message,
      409,
    );
  }

  if (action === "submit") {
    const { data: flowId, error: signingError } = mandateId
      ? await db.rpc("ajukan_penandatanganan_surat_dengan_mandat", {
        p_surat_terbit_id: id,
        p_pejabat_penandatangan_id: signerId,
        p_mandat_id: mandateId,
        p_catatan: note,
      })
      : await db.rpc("ajukan_penandatanganan_surat", {
        p_surat_terbit_id: id,
        p_pejabat_penandatangan_id: signerId,
        p_catatan: note,
      });
    if (signingError || !flowId) {
      return NextResponse.json({
        ok: true,
        submitted: false,
        warning: "Naskah dan PDF sudah tersimpan sebagai draft dengan nomor resmi " + finalNumber + ", tetapi pengajuan pemeriksaan gagal: " + (signingError?.message ?? "respons database kosong."),
      });
    }
  }

  return NextResponse.json({
    ok: true,
    submitted: action === "submit",
    record: { id, nomor_surat: finalNumber, file_path: archivePath, hash_dokumen: hash },
    message: action === "submit"
      ? "Draft berhasil disimpan dan diteruskan ke antrean pemeriksaan."
      : "Draft dan PDF berhasil disimpan. Versi sebelumnya tetap tercatat dalam riwayat revisi.",
  });
}
