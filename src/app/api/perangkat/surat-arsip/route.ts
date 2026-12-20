import {officeAddressForVillage} from "@/lib/perangkat/office-address";
import { createHash, randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { NextResponse, type NextRequest } from "next/server";
import { getPerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { formatFullAddress } from "@/lib/perangkat/alamat-wilayah";
import { renderLetterPdf } from "@/lib/perangkat/letter-pdf";
import { hasDuplicatedGenericPartyIdentity, isDeathService } from "@/lib/perangkat/party-identity-template";
import { stripEmptyStudioAttachmentRows, validateStudioPartyValues, type StudioDocument } from "@/lib/perangkat/document-studio";
import { applyLetterUniformTypography, applyLetterVerificationLayout } from "@/lib/perangkat/letter-typography";
import { collapseLegacyAddressRows, normalizeRecipientFields, stripInternalRecipientMetadataRows, validateNonNikRecipientValues } from "@/lib/perangkat/letter-recipient-fields";

export const runtime = "nodejs";
export const maxDuration = 60;

const BUCKET_NAME = process.env.SUPABASE_DOCUMENTS_BUCKET || "arsip-surat-private";
const QR_BUCKET_NAME = "surat-pdf-qr";
const MAX_HTML_LENGTH = 1_000_000;
const ALLOWED_ROLES = new Set([
  "administrator_platform",
  "kepala_desa",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
]);

type JsonRecord = Record<string, unknown>;
type ResidentRecord = {
  id: string;
  nik: string | null;
  nama_lengkap: string;
  nomor_kartu_keluarga: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: string | null;
  agama: string | null;
  status_perkawinan: string | null;
  pekerjaan: string | null;
  kewarganegaraan: string | null;
  alamat: string | null;
  alamat_wilayah?: unknown;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
};

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function cleanString(value: unknown, maxLength = 500) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function humanize(value: unknown) {
  if (value === null || value === undefined || value === "") return "";
  return String(value).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string | null | undefined, long = false) {
  if (!value) return "";
  const date = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", long
      ? { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }
      : { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(date);
}

function formatConfiguredFieldValue(type: string, value: string) {
  if (type === "date") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    const [, year, month, day] = match;
    const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (parsed.getUTCFullYear() !== Number(year) || parsed.getUTCMonth() !== Number(month) - 1 || parsed.getUTCDate() !== Number(day)) return null;
    return day + "/" + month + "/" + year;
  }
  if (type === "time") return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
  return value;
}

function getTemplateConfig(value: unknown) {
  const root = isRecord(value) ? value : {};
  const editor = isRecord(root.editor) ? root.editor : root;
  return {
    content: isRecord(editor.content) ? editor.content : {},
    layout: isRecord(editor.layout) ? editor.layout : root,
  };
}

function getResidentTokens(resident: ResidentRecord): Record<string, string> {
  const fullAddress = formatFullAddress({
    alamat: resident.alamat,
    alamat_wilayah: resident.alamat_wilayah,
    rt: resident.rt,
    rw: resident.rw,
    dusun: resident.dusun,
  });
  return {
    nama_lengkap: resident.nama_lengkap ?? "",
    nama_penduduk: resident.nama_lengkap ?? "",
    nik: resident.nik ?? "",
    nomor_kk: resident.nomor_kartu_keluarga ?? "",
    tempat_lahir: resident.tempat_lahir ?? "",
    tanggal_lahir: formatDate(resident.tanggal_lahir, true),
    jenis_kelamin: humanize(resident.jenis_kelamin),
    agama: humanize(resident.agama),
    status_perkawinan: humanize(resident.status_perkawinan),
    pekerjaan: resident.pekerjaan ?? "",
    // Placeholder alamat lama diarahkan ke susunan lengkap yang sama.
    alamat: fullAddress,
    alamat_lengkap: fullAddress,
    alamat_wilayah: fullAddress,
    rt_rw: fullAddress,
    rt: fullAddress,
    rw: fullAddress,
    dusun: fullAddress,
    desa_kelurahan: fullAddress,
    kecamatan: fullAddress,
    kabupaten_kota: fullAddress,
    provinsi: fullAddress,
    kewarganegaraan: resident.kewarganegaraan ?? "",
  };
}

function renderPublishedTemplate(
  source: string,
  values: Record<string, string>,
  perihal: string,
  optionalTokens: Set<string> = new Set(),
) {
  let html = collapseLegacyAddressRows(stripInternalRecipientMetadataRows(source)).replace(
    /(<div\b[^>]*class=["'][^"']*letter-document-row[^"']*["'][^>]*>\s*<span>\s*Perihal\s*<\/span>\s*<b>:\s*<\/b>\s*<strong>)[\s\S]*?(<\/strong>)/i,
    "$1" + escapeHtml(perihal) + "$2",
  );
  html = html.replace(
    /(<label>\s*Perihal\s*<\/label>\s*<strong>)[\s\S]*?(<\/strong>)/i,
    "$1" + escapeHtml(perihal) + "$2",
  );

  html = html.replace(/\{\{([a-z0-9_]+)\}\}/gi, (_match, token: string) => {
    const value = values[token];
    if (token === "qr_verifikasi" && value?.trim()) return value;
    if (value?.trim()) return escapeHtml(value.trim());
    if (optionalTokens.has(token)) return "";
    return escapeHtml("[BELUM DIISI: " + token.replaceAll("_", " ").toUpperCase() + "]");
  });

  return html;
}

function getRenderBaseUrl(request: NextRequest) {
  const configured = process.env.PDF_RENDER_BASE_URL?.trim();
  if (configured) return new URL(configured).origin;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL;
  }
  if (process.env.VERCEL_URL) return "https://" + process.env.VERCEL_URL;
  if (process.env.NODE_ENV !== "production") {
    // PDF dibuat oleh proses Node di komputer server yang sama.
    // Jangan gunakan hostname LAN dari browser klien: alamat seperti 192.168.x.x
    // dapat diakses laptop lain, tetapi belum tentu dapat diakses kembali oleh host itu sendiri.
    const requestUrl = new URL(request.url);
    const port = requestUrl.port || "3000";
    return "http://127.0.0.1:" + port;
  }
  throw new Error("Atur PDF_RENDER_BASE_URL pada environment production agar aset PDF hanya dimuat dari origin tepercaya.");
}

function hasLetterAccess(context: Awaited<ReturnType<typeof getPerangkatContext>>) {
  return Boolean(
    context &&
    context.statusAkun === "aktif" &&
    context.roles.some((role) => ALLOWED_ROLES.has(role.kode)),
  );
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  const context = await getPerangkatContext();
  if (!context) return errorResponse("Sesi perangkat tidak ditemukan. Silakan masuk kembali.", 401);
  if (!hasLetterAccess(context)) return errorResponse("Akun tidak memiliki peran untuk membuat atau mengarsipkan surat.", 403);

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_HTML_LENGTH) return errorResponse("Data surat terlalu besar untuk diproses.", 413);

  let payload: JsonRecord;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_HTML_LENGTH) {
      return errorResponse("Data surat terlalu besar untuk diproses.", 413);
    }
    const body: unknown = JSON.parse(rawBody);
    if (!isRecord(body)) return errorResponse("Format permintaan tidak valid.", 400);
    payload = body;
  } catch {
    return errorResponse("Isi permintaan bukan JSON yang valid.", 400);
  }

  const templateId = cleanString(payload.templateId, 80);
  const versionId = cleanString(payload.versionId, 80);
  const residentId = cleanString(payload.residentId, 80);
  const linkedRequestId = cleanString(payload.linkedRequestId, 80);
  const requestedRecipientMode = cleanString(payload.recipientMode, 20);
  const saveAsTemporaryDraftRequested = payload.saveAsTemporaryDraft === true;
  const tanggalSurat = cleanString(payload.tanggalSurat, 10);
  const requestedPerihal = cleanString(payload.perihal, 500);
  const extraValuesInput = isRecord(payload.extraValues) ? payload.extraValues : {};

  if (!templateId || !versionId || !tanggalSurat) {
    return errorResponse("Template, versi, dan tanggal surat wajib dipilih.", 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalSurat)) {
    return errorResponse("Format tanggal surat tidak valid.", 400);
  }

  const extraValues: Record<string, string> = {};
  for (const [key, value] of Object.entries(extraValuesInput)) {
    if (/^[a-z0-9_]{1,64}$/i.test(key) && typeof value === "string") {
      extraValues[key] = value.trim().slice(0, 2000);
    }
  }

  const supabase = await createClient();

  const { data: template, error: templateError } = await supabase
    .from("templat_surat")
    .select("id,nama_templat,aktif,jenis_layanan_id,kode_klasifikasi,diarsipkan_pada")
    .eq("id", templateId)
    .eq("desa_id", context.desaId)
    .eq("aktif", true)
    .is("diarsipkan_pada", null)
    .maybeSingle();

  if (templateError) return errorResponse("Template surat gagal diverifikasi: " + templateError.message, 400);
  if (!template) return errorResponse("Template tidak aktif atau bukan milik desa ini.", 404);

  const { data: version, error: versionError } = await supabase
    .from("versi_templat_surat")
    .select("id,templat_surat_id,isi_templat,konfigurasi_tampilan,diterbitkan")
    .eq("id", versionId)
    .eq("desa_id", context.desaId)
    .eq("templat_surat_id", templateId)
    .eq("diterbitkan", true)
    .maybeSingle();

  if (versionError) return errorResponse("Versi template gagal diverifikasi: " + versionError.message, 400);
  if (!version || typeof version.isi_templat !== "string") {
    return errorResponse("Versi template tidak ditemukan atau belum diterbitkan.", 404);
  }

  const { content, layout } = getTemplateConfig(version.konfigurasi_tampilan);
  const requiresResident = layout.requiresResident !== false;
  const allowNonNik = layout.allowNonNik === true;
  const recipientFields = allowNonNik ? normalizeRecipientFields(layout.recipientFields) : [];
  const configuredFields = normalizeRecipientFields(layout.customFields ?? layout.recipientFields);
  if (requestedRecipientMode !== "non_nik") {
    for (const field of configuredFields.filter(item => item.enabled && (item.type === "date" || item.type === "time"))) {
      const raw = extraValues[field.key] ?? "";
      if (!raw && field.required) return errorResponse("Field wajib belum diisi: " + field.label + ".", 400);
      if (raw && !formatConfiguredFieldValue(field.type, raw)) {
        return errorResponse(field.type === "date"
          ? "Tanggal pada field " + field.label + " harus berupa tanggal kalender YYYY-MM-DD yang valid."
          : "Waktu pada field " + field.label + " harus memakai format HH:mm (00:00–23:59).", 400);
      }
    }
  }
  if (requestedRecipientMode && !["registered", "non_nik", "none"].includes(requestedRecipientMode)) {
    return errorResponse("Mode identitas penerima tidak dikenali.", 400);
  }
  let recipientMode = requestedRecipientMode || (residentId ? "registered" : "none");
  if (recipientMode === "registered" && !residentId && !requiresResident) {
    // Template dengan penduduk opsional tetap dapat dipakai tanpa memilih baris penduduk.
    recipientMode = "none";
  }
  if (recipientMode === "non_nik" && (!allowNonNik || linkedRequestId)) {
    return errorResponse("Template ini tidak mengizinkan mode Non-NIK, atau surat terikat pada permohonan penduduk terdaftar.", 400);
  }
  if (recipientMode === "non_nik" && residentId) {
    return errorResponse("Mode Non-NIK tidak boleh sekaligus mengirim ID penduduk terdaftar.", 400);
  }
  if (recipientMode === "none" && (requiresResident || linkedRequestId)) {
    return errorResponse("Template ini mewajibkan identitas penduduk. Pilih penduduk terdaftar atau aktifkan mode Non-NIK pada master template.", 400);
  }
  if (recipientMode === "registered" && requiresResident && !residentId) {
    return errorResponse("Template ini mewajibkan pemilihan data penduduk.", 400);
  }
  if (linkedRequestId && (!residentId || recipientMode !== "registered")) {
    return errorResponse("Surat yang terkait dengan permohonan wajib menggunakan penduduk pemohon yang terdaftar.", 400);
  }

  let nonNikValidation: ReturnType<typeof validateNonNikRecipientValues> | null = null;
  if (recipientMode === "non_nik") {
    nonNikValidation = validateNonNikRecipientValues(payload.nonNikValues, recipientFields);
    if (!nonNikValidation.ok) return errorResponse(nonNikValidation.error, 400);
  } else if (saveAsTemporaryDraftRequested) {
    return errorResponse("Penyimpanan data penduduk sementara hanya tersedia pada mode Non-NIK.", 400);
  }

  let resident: ResidentRecord | null = null;
  if (residentId) {
    const { data: residentData, error: residentError } = await supabase
      .from("penduduk")
      .select("id,nik,nama_lengkap,nomor_kartu_keluarga,tempat_lahir,tanggal_lahir,jenis_kelamin,agama,status_perkawinan,pekerjaan,kewarganegaraan,alamat,alamat_wilayah,rt,rw,dusun")
      .eq("id", residentId)
      .eq("desa_id", context.desaId)
      .eq("status_penduduk", "aktif")
      .maybeSingle();

    if (residentError) return errorResponse("Data penduduk gagal diverifikasi: " + residentError.message, 400);
    if (!residentData) return errorResponse("Penduduk tidak ditemukan, tidak aktif, atau bukan bagian dari desa ini.", 404);
    resident = residentData as ResidentRecord;
  }

  if (linkedRequestId) {
    const { data: linkedRequest, error: linkedRequestError } = await supabase
      .from("permohonan_layanan")
      .select("id,pemohon_penduduk_id,jenis_layanan_id,status_permohonan")
      .eq("id", linkedRequestId)
      .eq("desa_id", context.desaId)
      .maybeSingle();

    if (linkedRequestError) return errorResponse("Permohonan terkait gagal diverifikasi: " + linkedRequestError.message, 400);
    if (!linkedRequest) return errorResponse("Permohonan terkait tidak ditemukan di desa ini.", 404);
    if (!["disetujui", "pembuatan_dokumen"].includes(String(linkedRequest.status_permohonan ?? ""))) {
      return errorResponse("Surat belum dapat dibuat karena permohonan belum memperoleh persetujuan desa.", 409);
    }
    if (String(linkedRequest.pemohon_penduduk_id ?? "") !== residentId) {
      return errorResponse("Penduduk yang dipilih tidak sama dengan pemohon pada permohonan terkait.", 409);
    }
    if (!linkedRequest.jenis_layanan_id) {
      return errorResponse("Permohonan ini belum memiliki jenis layanan yang valid.", 409);
    }

    const serviceId = String(linkedRequest.jenis_layanan_id);
    const { data: linkedService, error: linkedServiceError } = await supabase
      .from("jenis_layanan")
      .select("kode_layanan,nama_layanan")
      .eq("id", serviceId)
      .eq("desa_id", context.desaId)
      .maybeSingle();
    if (linkedServiceError || !linkedService) {
      return errorResponse("Jenis layanan permohonan gagal diverifikasi.", 400);
    }
    const linkedServiceLabel = [linkedService.kode_layanan, linkedService.nama_layanan]
      .map((value) => typeof value === "string" ? value.trim() : "")
      .join(" ");
    if (isDeathService(linkedServiceLabel) && hasDuplicatedGenericPartyIdentity(version.isi_templat)) {
      return errorResponse(
        "Surat Keterangan Kematian belum dapat dibuat. Master Template yang dipilih memakai token nama/NIK pemohon untuk lebih dari satu pihak. Pisahkan token dan sumber identitas almarhum dari pelapor sebelum membuat PDF.",
        409,
      );
    }

    const { data: serviceTemplateLink, error: serviceTemplateLinkError } = await supabase
      .from("layanan_template_surat")
      .select("id")
      .eq("desa_id", context.desaId)
      .eq("jenis_layanan_id", serviceId)
      .eq("templat_surat_id", templateId)
      .eq("aktif", true)
      .maybeSingle();
    const legacyTemplateMatch = String(template.jenis_layanan_id ?? "") === serviceId;
    if (serviceTemplateLinkError && !legacyTemplateMatch) {
      return errorResponse("Relasi Multi Master Template belum dapat diverifikasi. Pastikan migrasi multi-template sudah diterapkan: " + serviceTemplateLinkError.message, 409);
    }
    if (!serviceTemplateLink && !legacyTemplateMatch) {
      return errorResponse("Template ini belum dipilih pada konfigurasi Multi Master Template untuk layanan permohonan tersebut.", 409);
    }

    const { data: documentPlan, error: documentPlanError } = await supabase
      .from("permohonan_template_surat")
      .select("id,versi_templat_id,surat_terbit_id")
      .eq("desa_id", context.desaId)
      .eq("permohonan_id", linkedRequestId)
      .eq("templat_surat_id", templateId)
      .maybeSingle();
    const planTableMissing = Boolean(documentPlanError && /does not exist|could not find the table|schema cache/i.test(documentPlanError.message));
    if (documentPlanError && !planTableMissing) {
      return errorResponse("Snapshot dokumen permohonan gagal diverifikasi: " + documentPlanError.message, 400);
    }
    if (documentPlan) {
      if (documentPlan.surat_terbit_id) {
        return errorResponse("Dokumen dari template ini sudah dibuat untuk permohonan tersebut. Buka draft/arsip yang sudah tercatat agar tidak menghasilkan surat ganda.", 409);
      }
      if (String(documentPlan.versi_templat_id) !== versionId) {
        return errorResponse("Versi template harus mengikuti snapshot versi yang berlaku saat permohonan diajukan.", 409);
      }
    }
  }

  const actualPerihal = requestedPerihal || cleanString(content.perihal, 500) || String(template.nama_templat);
  const nonNikResult = nonNikValidation?.ok ? nonNikValidation : null;
  const nonNikTokens = nonNikResult?.tokens ?? {};
  const valuesBeforeNumber: Record<string, string> = {
    ...extraValues,
    ...(resident ? getResidentTokens(resident) : {}),
    ...nonNikTokens,
    tanggal_surat: formatDate(tanggalSurat, true),
    tahun_peraturan: tanggalSurat.slice(0, 4),
    perihal: actualPerihal,
    lampiran: cleanString(extraValues.lampiran, 500),
    alamat_kantor_desa: await officeAddressForVillage(context.desaId),
    nama_kepala_desa: cleanString(layout.signerName, 200) || extraValues.nama_kepala_desa || "",
  };
  const studioConfig = isRecord(version.konfigurasi_tampilan) && isRecord(version.konfigurasi_tampilan.studio)
    ? version.konfigurasi_tampilan.studio as unknown as StudioDocument
    : null;
  if (studioConfig?.parties?.length) {
    for (const party of studioConfig.parties.filter(item => item.source === "penduduk_dipilih")) {
      const partyKey = (key: string) => "party_" + party.id + "_" + key;
      const nik = String(valuesBeforeNumber[partyKey("nik")] ?? "").replace(/\s/g, "");
      if (!/^\d{16}$/.test(nik)) return errorResponse("Pihak " + party.label + " harus dipilih menggunakan NIK 16 digit yang valid.", 400);
      const { data: selectedResidents, error: selectedResidentError } = await supabase.from("penduduk")
        .select("id,nik,nama_lengkap,nomor_kartu_keluarga,tempat_lahir,tanggal_lahir,jenis_kelamin,agama,status_perkawinan,pekerjaan,kewarganegaraan,alamat,alamat_wilayah,rt,rw,dusun")
        .eq("desa_id", context.desaId)
        .eq("status_penduduk", "aktif")
        .eq("nik", nik)
        .limit(2);
      if (selectedResidentError || selectedResidents?.length !== 1) return errorResponse("Penduduk untuk pihak " + party.label + " tidak ditemukan atau tidak dapat diverifikasi pada desa ini.", 409);
      const selectedTokens = getResidentTokens(selectedResidents[0] as ResidentRecord);
      for (const field of party.fields) valuesBeforeNumber[partyKey(field)] = selectedTokens[field] ?? "";
    }
    const partyIssues = validateStudioPartyValues(studioConfig, valuesBeforeNumber);
    if (partyIssues.length) return errorResponse("Identitas pihak belum memenuhi konfigurasi surat: " + partyIssues.join(" "), 409);
  }
  for (const field of configuredFields) {
    if (!field.enabled || (field.type !== "date" && field.type !== "time")) continue;
    const raw = valuesBeforeNumber[field.key];
    if (raw) valuesBeforeNumber[field.key] = formatConfiguredFieldValue(field.type, raw) ?? "";
  }
  const tokens = Array.from(new Set(
    Array.from(version.isi_templat.matchAll(/\{\{([a-z0-9_]+)\}\}/gi), (match) => match[1]),
  ));
  const optionalNonNikKeys = new Set(
    recipientFields.filter((field) => field.enabled && !field.required).map((field) => field.key),
  );
  const missingBeforeNumber = tokens.filter((token) =>
    !["nomor_surat", "qr_verifikasi"].includes(token)
    && !valuesBeforeNumber[token]?.trim()
    && !(nonNikResult && optionalNonNikKeys.has(token))
  );
  if (missingBeforeNumber.length > 0) {
    return errorResponse(
      "Lengkapi isian surat: " + missingBeforeNumber.map((token) => token.replaceAll("_", " ")).join(", "),
      400,
    );
  }

  const numberingClient = supabase as unknown as {
    rpc: (functionName: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  // Ambil kandidat nomor tanpa menaikkan penghitung. Trigger database akan
  // mengunci dan mengonsumsi nomor hanya ketika arsip PDF berhasil di-insert.
  const { data: previewNumber, error: numberingError } = await numberingClient.rpc("pratinjau_nomor_surat", {
    p_templat_id: templateId,
    p_tanggal_surat: tanggalSurat,
  });
  if (numberingError) return errorResponse("Pratinjau nomor surat otomatis gagal: " + numberingError.message, 409);
  if (typeof previewNumber !== "string" || !previewNumber.trim()) {
    return errorResponse("Database tidak mengembalikan kandidat nomor surat yang valid.", 500);
  }
  const nomorSurat = previewNumber;
  const issuedId = randomUUID();
  const year = tanggalSurat.slice(0, 4);
  const qrObjectPath = context.desaId + "/" + year + "/" + issuedId + ".pdf";
  const qrPublicUrl = supabase.storage.from(QR_BUCKET_NAME).getPublicUrl(qrObjectPath).data.publicUrl;
  let qrDataUrl: string;
  try {
    qrDataUrl = await QRCode.toDataURL(qrPublicUrl, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: "H",
      type: "image/png",
    });
  } catch (qrError) {
    return errorResponse(qrError instanceof Error ? "QR tautan PDF gagal dibuat: " + qrError.message : "QR tautan PDF gagal dibuat.", 500);
  }
  const values: Record<string, string> = {
    ...valuesBeforeNumber,
    nomor_surat: nomorSurat,
    qr_verifikasi: '<img src="' + qrDataUrl + '" alt="QR verifikasi surat" />',
  };
  const archiveRecipient = resident?.nama_lengkap
    || nonNikResult?.recipientName
    || cleanString(extraValues.nama_pihak_kesatu, 200)
    || cleanString(extraValues.nama_pihak_pertama, 200)
    || cleanString(extraValues.nama_pelapor, 200)
    || cleanString(extraValues.nama_pimpinan_musyawarah, 200)
    || actualPerihal;

  const rendered = stripEmptyStudioAttachmentRows(
    renderPublishedTemplate(version.isi_templat, values, actualPerihal, optionalNonNikKeys),
    values.lampiran,
  );
  const html = applyLetterUniformTypography(applyLetterVerificationLayout(rendered, values.qr_verifikasi));
  const orientation = layout.orientation === "landscape" ? "landscape" : "portrait";
  const fitOnePage = layout.fitOnePage !== false;

  let pdf: Buffer;
  try {
    pdf = await renderLetterPdf({
      html,
      baseUrl: getRenderBaseUrl(request),
      orientation,
      fitOnePage,
    });
  } catch (pdfError) {
    const message = pdfError instanceof Error ? pdfError.message : "PDF gagal dibuat.";
    return errorResponse(message, 500);
  }

  const hash = createHash("sha256").update(pdf).digest("hex");
  const objectPath = context.desaId + "/" + year + "/" + randomUUID() + ".pdf";

  // Salinan QR di bucket publik terpisah. Arsip utama tetap berada di bucket privat.
  const { error: qrUploadError } = await supabase.storage
    .from(QR_BUCKET_NAME)
    .upload(qrObjectPath, pdf, {
      cacheControl: "3600",
      contentType: "application/pdf",
      upsert: false,
    });

  if (qrUploadError) {
    const message = /bucket not found/i.test(qrUploadError.message)
      ? "Bucket publik khusus QR surat belum tersedia. Terapkan migrasi direct_pdf_qr_access terlebih dahulu."
      : "PDF untuk tautan QR gagal disimpan. Periksa policy INSERT bucket surat-pdf-qr: " + qrUploadError.message;
    return errorResponse(message, 503);
  }

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(objectPath, pdf, {
      cacheControl: "3600",
      contentType: "application/pdf",
      upsert: false,
    });

  if (uploadError) {
    await supabase.storage.from(QR_BUCKET_NAME).remove([qrObjectPath]);
    const message = /bucket not found/i.test(uploadError.message)
      ? "Bucket arsip-surat-private belum dibuat. Buat bucket privat sesuai panduan penyimpanan dokumen."
      : "Arsip privat gagal disimpan. Salinan PDF QR sementara sudah dicoba dibersihkan. Periksa bucket privat dan policy INSERT pada storage.objects: " + uploadError.message;
    return errorResponse(message, 503);
  }

  const kategoriPenerima = nonNikResult?.categoryCode ?? (resident ? "penduduk_terdaftar" : null);
  const dataPenerimaSnapshot: JsonRecord = nonNikResult
    ? {
      versi: 1,
      mode: "non_nik",
      sumber: "input_petugas",
      kategori: nonNikResult.categoryCode,
      label_kategori: nonNikResult.categoryLabel,
      identitas: nonNikResult.values,
      captured_at: new Date().toISOString(),
    }
    : resident
      ? {
        versi: 1,
        mode: "registered",
        sumber: "master_penduduk",
        penduduk_id: resident.id,
        identitas: {
          nama_penduduk: resident.nama_lengkap,
          nik: resident.nik,
          nomor_kk: resident.nomor_kartu_keluarga,
          tempat_lahir: resident.tempat_lahir,
          tanggal_lahir: resident.tanggal_lahir,
          jenis_kelamin: resident.jenis_kelamin,
          agama: resident.agama,
          status_perkawinan: resident.status_perkawinan,
          pekerjaan: resident.pekerjaan,
          kewarganegaraan: resident.kewarganegaraan,
          alamat_lengkap: formatFullAddress(resident),
          alamat: resident.alamat,
          rt: resident.rt,
          rw: resident.rw,
          dusun: resident.dusun,
        },
        captured_at: new Date().toISOString(),
      }
      : {
        versi: 1,
        mode: "none",
        sumber: "tanpa_identitas_penerima",
        identitas: {},
        captured_at: new Date().toISOString(),
      };

  const { data: issued, error: issuedError } = await supabase
    .from("surat_terbit")
    .insert({
      id: issuedId,
      desa_id: context.desaId,
      permohonan_id: linkedRequestId || null,
      templat_surat_id: templateId,
      versi_templat_id: versionId,
      nomor_surat: nomorSurat,
      tanggal_surat: tanggalSurat,
      perihal: actualPerihal,
      nama_penerima: archiveRecipient,
      is_unregistered: Boolean(nonNikResult),
      kategori_penerima: kategoriPenerima,
      data_penerima_snapshot: dataPenerimaSnapshot,
      isi_final: html,
      file_path: objectPath,
      qr_file_path: qrObjectPath,
      hash_dokumen: hash,
      status_tanda_tangan: "belum_ditandatangani",
      diterbitkan_oleh: context.penggunaId,
    })
    .select("id")
    .single();

  if (issuedError || !issued) {
    await Promise.all([
      supabase.storage.from(BUCKET_NAME).remove([objectPath]),
      supabase.storage.from(QR_BUCKET_NAME).remove([qrObjectPath]),
    ]);
    console.error("[letter-pdf] Metadata arsip gagal dibuat; berkas PDF sementara sudah dicoba dibersihkan:", {
      error: issuedError?.message,
      objectPath,
      qrObjectPath,
    });
    const numberingConflict = /nomor surat berubah|nomor urut bulanan/i.test(issuedError?.message ?? "");
    return errorResponse(
      numberingConflict
        ? "Nomor urut bulanan baru saja dipakai surat lain. Berkas sementara dibersihkan; silakan ulangi ekspor agar nomor terbaru digunakan."
        : "PDF gagal dicatat pada Arsip Surat. Berkas sementara sudah dicoba dibersihkan dan nomor urut tidak akan bertambah. Penyebab: " + (issuedError?.message ?? "respons database kosong."),
      numberingConflict ? 409 : 500,
    );
  }

  let temporaryDraftWarning: string | null = null;
  let temporaryDraftSaved = false;
  if (saveAsTemporaryDraftRequested && nonNikResult) {
    const { error: temporaryDraftError } = await supabase
      .from("penduduk_sementara")
      .insert({
        desa_id: context.desaId,
        surat_terbit_id: String(issued.id),
        kategori_penerima: nonNikResult.categoryCode,
        nama_lengkap: nonNikResult.recipientName,
        nomor_identitas: nonNikResult.identifier || null,
        data_identitas: nonNikResult.values,
        status: "draft",
        dibuat_oleh: context.penggunaId,
      });
    if (temporaryDraftError) {
      // Arsip surat tetap sah tersimpan; kegagalan salinan sementara diberi tahu ke petugas.
      temporaryDraftWarning = "Arsip surat berhasil disimpan, tetapi data penduduk sementara gagal dibuat: " + temporaryDraftError.message;
      console.error("[letter-pdf] Gagal menyimpan data penerima sementara:", temporaryDraftError.message);
    } else {
      temporaryDraftSaved = true;
    }
  }

  const { error: outgoingError } = await supabase
    .from("surat_keluar")
    .insert({
      desa_id: context.desaId,
      nomor_surat: nomorSurat,
      tanggal_surat: tanggalSurat,
      tujuan: archiveRecipient,
      perihal: actualPerihal,
      ringkasan: html.replace(/<style\b[\s\S]*?<\/style>/gi, " ")
        .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2000),
      file_path: objectPath,
      surat_terbit_id: String(issued.id),
      status: "konsep",
      dibuat_oleh: context.penggunaId,
    });

  return NextResponse.json({
    record: {
      id: String(issued.id),
      nama_templat: String(template.nama_templat),
      templat_surat_id: templateId,
      versi_templat_id: versionId,
      nomor_surat: nomorSurat,
      tanggal_surat: tanggalSurat,
      perihal: actualPerihal,
      nama_penerima: archiveRecipient,
      is_unregistered: Boolean(nonNikResult),
      kategori_penerima: kategoriPenerima,
      data_penerima_snapshot: dataPenerimaSnapshot,
      isi_final: html,
      file_path: objectPath,
      qr_file_path: qrObjectPath,
      hash_dokumen: hash,
      status_tanda_tangan: "belum_ditandatangani",
      diterbitkan_oleh: context.penggunaId,
      dibuat_pada: new Date().toISOString(),
    },
    outgoingWarning: outgoingError?.message || null,
    temporaryDraftWarning,
    temporaryDraftSaved,
  });
}
