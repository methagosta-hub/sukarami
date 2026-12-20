"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, CircleHelp,
  FileCheck2, FilePlus2, FileText, History, Info, Plus,
  Archive, Download, RotateCcw, Save, ShieldCheck, Sparkles, Trash2, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ClassificationPicker, type ClassificationFavorite, type ClassificationNode } from "@/components/perangkat/classification-picker";
import { Tab, TabList } from "@/components/ui/tabs";
import { LETTER_PRESETS, LETTER_PRESET_CATEGORIES, type LetterPreset } from "@/lib/perangkat/letter-presets";
import { printLetterDocument } from "@/lib/perangkat/letter-print";
import { applyLetterUniformTypography, applyLetterVerificationLayout, LETTER_PREVIEW_QR_MARKUP } from "@/lib/perangkat/letter-typography";
import { normalizeRecipientFields, normalizeStandardResidentFields, recipientFieldKeyFromLabel, sampleRecipientValue, RESERVED_RECIPIENT_KEYS, type RecipientField, type RecipientFieldType, type StandardResidentField } from "@/lib/perangkat/letter-recipient-fields";

type Row = Record<string, unknown>;
type TemplateRow = {
  id: string; desa_id: string; jenis_layanan_id: string | null; kode_templat: string;
  kode_klasifikasi: string; nama_templat: string; uraian: string | null; aktif: boolean; dibuat_pada?: string;
  diarsipkan_pada?: string | null; diarsipkan_oleh?: string | null;
  alasan_pengarsipan?: string | null; aktif_sebelum_diarsipkan?: boolean | null;
};
type VersionRow = {
  id: string; desa_id: string; templat_surat_id: string; nomor_versi: number;
  isi_templat: string; konfigurasi_tampilan: Row; berlaku_mulai: string;
  diterbitkan: boolean; dibuat_oleh: string | null; dibuat_pada: string;
};
type ServiceOption = { id: string; kode_layanan: string; nama_layanan: string };
type TemplateDraft = {
  kode_templat: string; kode_klasifikasi: string; nama_templat: string; uraian: string;
  jenis_layanan_id: string; aktif: boolean;
};
type LetterRecipientAddressType = "disdukcapil" | "kelurahan" | "desa" | "lainnya";
type LetterContent = {
  heading: string;
  perihal: string;
  sifat: string;
  lampiran: string;
  opening: string;
  openingParagraphs: string[];
  bodyText: string;
  bodyParagraphs: string[];
  purpose: string;
  closing: string;
  closingParagraphs: string[];
  partyIdentityBlocks?: { id: string; label: string; source: "pemohon" | "pihak_lain"; fields: string[]; connector: string }[];
  showResidentData: boolean;
  residentFields: string[];
  showRecipientAddress: boolean;
  recipientAddressType: LetterRecipientAddressType;
  recipientAddressName: string;
  recipientAddressLocation: string;
  showCopies: boolean;
  copyRecipients: string[];
};
type SignaturePartySource = "pejabat_desa" | "pemohon" | "pihak_lain";
type SignaturePartySlot = "pihak_kesatu" | "pihak_kedua" | "pihak_ketiga" | "pihak_keempat";
type SignatureBlock = {
  id: string;
  sumber: SignaturePartySource;
  label: string;
  jabatan: string;
  nameToken: string;
  titleToken: string;
  namaTetap?: string;
  slot: SignaturePartySlot | "";
  identityBlockId?: string;
};

type LetterLayout = {
  government: string;
  district: string;
  village: string;
  address: string;
  contact: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  paragraphSpacing: number;
  textAlign: "justify" | "left";
  fitOnePage: boolean;
  marginPreset: "normal" | "wide" | "compact";
  orientation: "portrait" | "landscape";
  signatureLocation: string;
  signerTitle: string;
  signerName: string;
  signerNip: string;
  showSignature: boolean;
  signatureBlocks: SignatureBlock[];
  requiresResident: boolean;
  /** Konfigurasi lama dibaca hanya untuk kompatibilitas; tidak lagi ditampilkan di UI. */
  allowNonNik: boolean;
  standardResidentFields: StandardResidentField[];
  customFields: RecipientField[];
  /** Alias legacy agar trigger sinkronisasi template lama tetap membaca field custom. */
  recipientFields: RecipientField[];
};

const LOGO_PATH = "/logo/logo_warna.svg";
const STORAGE_KEY_PREFIX = "bj-letter-wizard-v2:";

const DEFAULT_META: TemplateDraft = {
  kode_templat: "SK-" + new Date().toISOString().slice(0, 10).replaceAll("-", ""),
  kode_klasifikasi: "",
  nama_templat: "",
  uraian: "",
  jenis_layanan_id: "",
  aktif: true,
};
const DEFAULT_CONTENT: LetterContent = {
  heading: "SURAT KETERANGAN",
  perihal: "Keterangan Domisili",
  sifat: "Biasa",
  lampiran: "-",
  opening: "Yang bertanda tangan di bawah ini, Kepala Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, menerangkan bahwa:",
  openingParagraphs: ["Yang bertanda tangan di bawah ini, Kepala Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, menerangkan bahwa:"],
  bodyText: "Berdasarkan data administrasi Pemerintah Desa Sukarami, orang tersebut benar merupakan warga Desa Sukarami.",
  bodyParagraphs: ["Berdasarkan data administrasi Pemerintah Desa Sukarami, orang tersebut benar merupakan warga Desa Sukarami."],
  purpose: "Surat keterangan ini dibuat untuk keperluan yang bersangkutan.",
  closing: "Demikian surat keterangan ini dibuat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.",
  closingParagraphs: ["Demikian surat keterangan ini dibuat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya."],
  showResidentData: true,
  residentFields: ["nama_penduduk", "nik", "tempat_lahir_tanggal_lahir", "jenis_kelamin", "agama", "pekerjaan", "alamat_lengkap"],
  showRecipientAddress: false,
  recipientAddressType: "disdukcapil",
  recipientAddressName: "",
  recipientAddressLocation: "Tempat",
  showCopies: false,
  copyRecipients: [],
};
const DEFAULT_LAYOUT: LetterLayout = {
  government: "PEMERINTAH KABUPATEN MUSI BANYUASIN",
  district: "KECAMATAN SEKAYU",
  village: "DESA Sukarami",
  address: "Jl. Masjid Jami' Darussalam Dusun II Desa Sukarami, Kec. Sekayu, Kab. Musi Banyuasin 30719",
  contact: "",
  fontFamily: "Liberation Serif",
  fontSize: 12,
  lineHeight: 1.2,
  paragraphSpacing: 3,
  textAlign: "justify",
  fitOnePage: true,
  marginPreset: "normal",
  orientation: "portrait",
  signatureLocation: "Sukarami",
  signerTitle: "Kepala Desa Sukarami",
  signerName: "",
  signerNip: "",
  showSignature: true,
  signatureBlocks: [{
    id: "pejabat-utama",
    sumber: "pejabat_desa",
    label: "Kepala Desa Sukarami",
    jabatan: "Kepala Desa Sukarami",
    nameToken: "nama_kepala_desa",
    titleToken: "",
    slot: "",
  }],
  requiresResident: true,
  allowNonNik: false,
  standardResidentFields: normalizeStandardResidentFields(undefined),
  customFields: [],
  recipientFields: [],
};

const RESIDENT_FIELDS = [
  { key: "nama_penduduk", label: "Nama lengkap", token: "{{nama_penduduk}}" },
  { key: "nik", label: "NIK", token: "{{nik}}" },
  { key: "nomor_kk", label: "Nomor Kartu Keluarga", token: "{{nomor_kk}}" },
  { key: "tempat_lahir_tanggal_lahir", label: "Tempat dan tanggal lahir", token: "{{tempat_lahir}}, {{tanggal_lahir}}" },
  { key: "jenis_kelamin", label: "Jenis kelamin", token: "{{jenis_kelamin}}" },
  { key: "agama", label: "Agama", token: "{{agama}}" },
  { key: "status_perkawinan", label: "Status perkawinan", token: "{{status_perkawinan}}" },
  { key: "pekerjaan", label: "Pekerjaan", token: "{{pekerjaan}}" },
  { key: "alamat_lengkap", label: "Alamat lengkap", token: "{{alamat_lengkap}}" },
  { key: "kewarganegaraan", label: "Kewarganegaraan", token: "{{kewarganegaraan}}" },
  { key: "nama_ayah", label: "Nama ayah", token: "{{nama_ayah}}" },
  { key: "nama_ibu", label: "Nama ibu", token: "{{nama_ibu}}" },
  { key: "nama_pasangan", label: "Nama pasangan", token: "{{nama_pasangan}}" },
  { key: "jumlah_tanggungan", label: "Jumlah tanggungan keluarga", token: "{{jumlah_tanggungan}}" },
  { key: "nama_pelapor", label: "Nama pelapor", token: "{{nama_pelapor}}" },
] as const;

const STANDARD_ADDRESS_KEYS = new Set(["alamat_wilayah", "alamat", "rt", "rw", "dusun"]);

type DbResult<T> = { data: T | null; error: { message: string } | null };
type FilteredMutation = {
  eq: (column: string, value: string) => FilteredMutation;
  select: (columns: string) => { single: () => Promise<DbResult<Row>> };
};
type TemplateDbClient = {
  rpc: (functionName: string, args: Row) => Promise<{ data: unknown; error: { message: string } | null }>;
  from: (table: string) => {
    insert: (values: Row) => { select: (columns: string) => { single: () => Promise<DbResult<Row>> } };
    update: (values: Row) => FilteredMutation;
  };
};

function todayLocal() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function mergeLayout(value: unknown): LetterLayout {
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_LAYOUT;
  const saved = value as Partial<LetterLayout>;
  const legacyFields = Array.isArray(saved.customFields) ? saved.customFields : saved.recipientFields;
  const savedSignatureBlocks = Array.isArray(saved.signatureBlocks)
    ? saved.signatureBlocks.filter((item): item is SignatureBlock => Boolean(item && typeof item === "object"))
    : null;
  const signatureBlocks: SignatureBlock[] = savedSignatureBlocks?.length
    ? savedSignatureBlocks
    : [{
      id: "pejabat-utama",
      sumber: "pejabat_desa",
      label: saved.signerTitle || DEFAULT_LAYOUT.signerTitle,
      jabatan: saved.signerTitle || DEFAULT_LAYOUT.signerTitle,
      nameToken: saved.signerName ? "" : "nama_kepala_desa",
      titleToken: "",
      namaTetap: saved.signerName || "",
      slot: "",
    }];
  // Pada versi lama, recipientFields berisi gabungan field bawaan Non-NIK dan
  // field custom. Hanya field custom yang dipindahkan ke builder pertanyaan.
  const customFields = normalizeRecipientFields(legacyFields)
    .filter((field) => field.id.startsWith("custom-"));
  return {
    ...DEFAULT_LAYOUT,
    ...saved,
    allowNonNik: false,
    standardResidentFields: normalizeStandardResidentFields(saved.standardResidentFields),
    customFields,
    recipientFields: customFields,
    signatureBlocks,
    fontFamily: "Liberation Serif",
    fontSize: 12,
    lineHeight: 1.2,
    paragraphSpacing: 3,
  };
}
function mergeContent(value: unknown): LetterContent {
  const saved = value && typeof value === "object" && !Array.isArray(value) ? value as Partial<LetterContent> : {};
  const openingParagraphs = Array.isArray(saved.openingParagraphs) ? saved.openingParagraphs : [saved.opening ?? DEFAULT_CONTENT.opening];
  const bodyParagraphs = Array.isArray(saved.bodyParagraphs) ? saved.bodyParagraphs : [saved.bodyText ?? DEFAULT_CONTENT.bodyText];
  const closingParagraphs = Array.isArray(saved.closingParagraphs) ? saved.closingParagraphs : [saved.closing ?? DEFAULT_CONTENT.closing];
  const recipientType = saved.recipientAddressType;
  const validRecipientTypes: LetterRecipientAddressType[] = ["disdukcapil", "kelurahan", "desa", "lainnya"];
  const rawResidentFields = Array.isArray(saved.residentFields)
    ? saved.residentFields.filter((item): item is string => typeof item === "string")
    : DEFAULT_CONTENT.residentFields;
  const addressKeys = new Set(["alamat", "alamat_wilayah", "alamat_lengkap", "rt_rw", "rt", "rw", "dusun"]);
  let addressAdded = false;
  const residentFields = rawResidentFields.flatMap((key) => {
    if (!addressKeys.has(key)) return [key];
    if (addressAdded) return [];
    addressAdded = true;
    return ["alamat_lengkap"];
  });
  return { ...DEFAULT_CONTENT, ...saved,
    residentFields,
    openingParagraphs: openingParagraphs.filter((item): item is string => typeof item === "string"),
    bodyParagraphs: bodyParagraphs.filter((item): item is string => typeof item === "string"),
    closingParagraphs: closingParagraphs.filter((item): item is string => typeof item === "string"),
    showRecipientAddress: saved.showRecipientAddress === true,
    recipientAddressType: validRecipientTypes.includes(recipientType as LetterRecipientAddressType)
      ? recipientType as LetterRecipientAddressType
      : DEFAULT_CONTENT.recipientAddressType,
    recipientAddressName: typeof saved.recipientAddressName === "string" ? saved.recipientAddressName : "",
    recipientAddressLocation: typeof saved.recipientAddressLocation === "string" ? saved.recipientAddressLocation : "Tempat",
    showCopies: saved.showCopies === true,
    copyRecipients: Array.isArray(saved.copyRecipients)
      ? saved.copyRecipients.filter((item): item is string => typeof item === "string")
      : [],
  };
}
function stripLegacyHtml(value: string) {
  return value
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function fontStackFor() {
  return "'Liberation Serif', Arial, Helvetica, sans-serif";
}

function legacyContentFromTemplate(value: string) {
  const mainBlock = value.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  let source = mainBlock?.[1] ?? value;
  source = source
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<header\b[\s\S]*?<\/header>/gi, " ")
    .replace(/<section\b[^>]*class=["'][^"']*(?:letter-number|letter-meta|signature)[^"']*["'][^>]*>[\s\S]*?<\/section>/gi, " ")
    .replace(/<table\b[^>]*class=["'][^"']*identity-table[^"']*["'][^>]*>[\s\S]*?<\/table>/gi, " ");
  const lines = stripLegacyHtml(source).split(/\n+/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const purpose = lines.find((line) => /^surat keterangan ini dibuat untuk keperluan\b/i.test(line)) ?? DEFAULT_CONTENT.purpose;
  const closing = lines.find((line) => /^demikian surat keterangan ini dibuat\b/i.test(line)) ?? DEFAULT_CONTENT.closing;
  const bodyLines = lines.filter((line) => {
    if (/^surat\s+(?:keterangan|pengantar|pernyataan)\b/i.test(line)) return false;
    if (/^(nomor|sifat|lampiran|perihal)\b/i.test(line)) return false;
    if (/^yang bertanda tangan di bawah ini\b/i.test(line)) return false;
    if (/^berikut identitas yang diterangkan\b/i.test(line)) return false;
    if (/^(nama lengkap|nama|nik|nomor kartu keluarga|nomor kk|tempat(?:,| dan| tanggal)|jenis kelamin|agama|status perkawinan|pekerjaan|alamat(?: lengkap)?)\s*:/i.test(line)) return false;
    if (/^surat keterangan ini dibuat untuk keperluan\b/i.test(line)) return false;
    if (/^demikian surat keterangan ini dibuat\b/i.test(line)) return false;
    return true;
  });
  return { bodyText: bodyLines.join("\n\n").trim() || DEFAULT_CONTENT.bodyText, purpose, closing };
}

function paragraphs(value: string) {
  return value.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
    .map((part) => {
      const isSignatureBlock = /^(?:PIHAK\s+(?:KESATU|KEDUA|PERTAMA)|PIMPINAN MUSYAWARAH|NOTULIS|PERWAKILAN BPD|KETUA TIM PEMERIKSA|ANGGOTA TIM PEMERIKSA|SAKSI(?:\s|[-:]|$)|MEDIATOR(?:\s|\/)|PELAPOR)/i.test(part);
      return "<p" + (isSignatureBlock ? ' class="letter-signature-block"' : "") + ">" +
        escapeHtml(part).replace(/\n/g, "<br/>") + "</p>";
    }).join("");
}
function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function displayLetterTitle(value: string) {
  const abbreviations = new Set([
    "KK", "KTP", "NIK", "NIP", "RT", "RW", "BPD", "PDF", "QR",
    "WNI", "WNA", "PBB", "PKK", "UMKM", "BPJS", "ASN", "PNS",
    "SD", "SMP", "SMA", "SMK", "PAUD", "TK",
  ]);
  return value.replace(/\p{L}[\p{L}\p{M}]*/gu, (word) => {
    const upper = word.toLocaleUpperCase("id-ID");
    if (abbreviations.has(upper)) return upper;
    const lower = word.toLocaleLowerCase("id-ID");
    return lower.replace(/^\p{L}/u, (first) => first.toLocaleUpperCase("id-ID"));
  });
}
function buildLetterHtml(meta: TemplateDraft, content: LetterContent, layout: LetterLayout) {
  const selectedResidentFields = new Set<string>(content.residentFields as string[]);
  const residentFieldRows = content.showResidentData
    ? RESIDENT_FIELDS.filter((field) => selectedResidentFields.has(field.key))
      .map((field) => "<tr><th scope=\"row\">" + escapeHtml(field.label) + "</th><td>:</td><td>" + field.token + "</td></tr>").join("")
    : "";
  // Field tambahan diisi pemohon dan ditempatkan melalui placeholder di paragraf.
  // Daftar identitas cetak tetap dikendalikan secara terpisah oleh residentFields.
  const partyBlocks = content.partyIdentityBlocks ?? [];
  const partyIdentityHtml = partyBlocks.map((block) => {
    const rows = RESIDENT_FIELDS.filter((field) => block.fields.includes(field.key)).map((field) => {
      const token = block.source === "pemohon" ? field.token : "{{" + block.id + "_" + field.key + "}}";
      return '<tr data-party-address="true"><th scope="row">' + escapeHtml(field.label) + '</th><td>:</td><td>' + token + '</td></tr>';
    }).join("");
    return '<p><strong>' + escapeHtml(block.label) + '</strong></p><table class="identity-table party-identity-table"><tbody>' + rows + '</tbody></table>' + paragraphs(block.connector);
  }).join("");
  const fieldRows = partyBlocks.length ? "" : residentFieldRows;
  const identityBlock = fieldRows
    ? "<table class=\"identity-table\" aria-label=\"Identitas penduduk\"><tbody>" + fieldRows + "</tbody></table>"
    : "";
  const pageWidth = layout.orientation === "landscape" ? "297mm" : "210mm";
  const pageHeight = layout.orientation === "landscape" ? "210mm" : "297mm";
  const fontStack = fontStackFor();
  const fontSize = 12;
  const headerSecondaryFontSize = Number((fontSize * 1.08).toFixed(1));
  const headerVillageFontSize = Number((fontSize * 1.18).toFixed(1));
  const legalDocument = /^(PERATURAN|KEPUTUSAN)/i.test(content.heading || "");
  const sifat = String(content.sifat ?? "").trim();
  const showSifat = ["penting", "rahasia", "segera"].includes(sifat.toLocaleLowerCase("id-ID"));
  const lampiran = String(content.lampiran ?? "").trim();
  const documentRows = [
    "<div class=\"letter-document-row\"><span>Nomor</span><b>:</b><strong>{{nomor_surat}}</strong></div>",
    "<div class=\"letter-document-row\"><span>Perihal</span><b>:</b><strong>" + escapeHtml(displayLetterTitle(content.perihal || content.heading)) + "</strong></div>",
    "<div class=\"letter-document-row\"><span>Lampiran</span><b>:</b><strong>" + escapeHtml(!lampiran || lampiran === "-" ? "--" : lampiran) + "</strong></div>",
    ...(showSifat ? ["<div class=\"letter-document-row\"><span>Sifat</span><b>:</b><strong>" + escapeHtml(displayLetterTitle(sifat)) + "</strong></div>"] : []),
    ...(legalDocument ? ["<div class=\"letter-document-row\"><span>Tahun penetapan</span><b>:</b><strong>{{tahun_peraturan}}</strong></div>"] : []),
  ].join("");
  const documentMeta = "<section class=\"letter-document-info\"><div class=\"letter-document-lines\">" + documentRows + "</div><aside class=\"letter-verification\"><div class=\"letter-verification-slot\">{{qr_verifikasi}}</div></aside></section>";
  const signatureSlots = layout.signatureBlocks.map((block) => {
    const linkedIdentity = partyBlocks.find((party) => party.id === block.identityBlockId);
    const nameToken = linkedIdentity ? (linkedIdentity.source === "pemohon" ? "nama_penduduk" : linkedIdentity.id + "_nama_penduduk") : block.sumber === "pemohon"
      ? "nama_penduduk"
      : block.sumber === "pihak_lain"
        ? block.nameToken
        : block.namaTetap?.trim() ? "" : block.nameToken || "nama_kepala_desa";
    const nameMarkup = nameToken
      ? "{{" + nameToken + "}}"
      : escapeHtml(block.namaTetap ?? "");
    const signatureClass = block.sumber === "pejabat_desa" ? "signature signature-official" : "signature";
    return "<section class=\"" + signatureClass + "\"><div class=\"signature-party-label\">" + escapeHtml(block.label) +
      "</div><div class=\"signature-space\"></div><strong>" + nameMarkup + "</strong></section>";
  }).join("");
  const signature = layout.showSignature && signatureSlots
    ? "<div class=\"signature-group\"><div class=\"signature-place\">" + escapeHtml(layout.signatureLocation) +
      ", {{tanggal_surat}}</div><div class=\"signature-grid\">" + signatureSlots + "</div></div>"
    : "";
  const recipientAddressName = String(content.recipientAddressName ?? "").trim();
  const recipientAddressTitle = content.recipientAddressType === "disdukcapil"
    ? "Kepala Dinas Kependudukan dan Pencatatan Sipil (Disdukcapil)"
    : content.recipientAddressType === "kelurahan"
      ? "Kepala Kelurahan " + recipientAddressName
      : content.recipientAddressType === "desa"
        ? "Kepala Desa " + recipientAddressName
        : recipientAddressName;
  const recipientAddress = content.showRecipientAddress && recipientAddressTitle
    ? "<section class=\"letter-addressee\"><p class=\"letter-addressee-label\">Kepada Yth.</p><p class=\"letter-addressee-title\">" + escapeHtml(recipientAddressTitle) + "</p><p class=\"letter-addressee-place\">di –<br/><strong>" + escapeHtml(content.recipientAddressLocation.trim() || "Tempat") + "</strong></p></section>"
    : "";
  const copyItems = content.copyRecipients.map((item) => item.trim()).filter(Boolean);
  const copies = content.showCopies && copyItems.length > 0
    ? "<section class=\"letter-copies\"><strong class=\"letter-copies-title\">Tembusan:</strong><ol>" + copyItems.map((item) => "<li>" + escapeHtml(item) + "</li>").join("") + "</ol></section>"
    : "";
  const css = [
    "@page{size:A4 " + layout.orientation + ";margin:14mm 16mm 17mm}",
    "*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "html,body{margin:0;padding:0;background:#fff;color:#111}",
    "body{width:100%;font-family:" + fontStack + ";font-size:" + fontSize + "pt;font-weight:400;line-height:1.2}",
    ".letter-page{width:100%;min-height:" + pageHeight + ";margin:0 auto;padding:0;background:#fff}",
    ".letter-sheet-content{width:100%;min-width:0;max-width:100%;font-family:" + fontStack + ";color:#111}",
    ".letterhead{display:grid;grid-template-columns:22mm minmax(0,1fr);align-items:center;gap:4mm;padding:0 0 2.2mm;border-bottom:1.2pt solid #111;position:relative;text-align:left}",
    ".letterhead:after{position:absolute;right:0;bottom:-1.6mm;left:0;height:.4pt;background:#777;content:''}",
    ".letterhead-logo{display:block;width:20mm;height:21mm;object-fit:contain;justify-self:start}",
    ".letterhead-copy{display:flex;flex-direction:column;align-items:flex-start;gap:.25mm;padding:0;text-align:left}",
    ".letterhead-copy strong{color:#111;font-size:" + fontSize + "pt;font-weight:600;letter-spacing:.025em;line-height:1.02}",
    ".letterhead-copy b{color:#111;font-size:" + headerSecondaryFontSize + "pt;font-weight:650;letter-spacing:.025em;line-height:1.02}",
    ".letterhead-copy span{color:#111;font-size:" + headerVillageFontSize + "pt;font-weight:750;letter-spacing:.035em;line-height:1.02}",
    ".letterhead-copy small{display:block;max-width:100%;margin-top:.4mm;color:#333;font-size:9pt;font-weight:400;line-height:1.05;white-space:nowrap;letter-spacing:-.1pt}",
    ".letter-heading{display:grid;grid-template-columns:minmax(0,1fr);gap:0;align-items:start;margin:3mm 0 1.5mm}",
    ".letter-heading-copy{min-width:0}",
    ".letter-eyebrow{display:block;margin-bottom:.6mm;color:#555;font-size:10pt;font-weight:500;letter-spacing:0;text-transform:none}",
    ".letter-heading h1{margin:0;color:#111;font-size:12pt;font-weight:650;line-height:1.15;letter-spacing:0;text-transform:none}",
    ".letter-heading-subtitle{margin:1mm 0 0;color:#444;font-size:" + fontSize + "pt;line-height:1.25}",
    ".letter-document-info{display:grid;grid-template-columns:minmax(0,1fr) 29mm;gap:3mm;align-items:center;margin:5mm 0 4mm;padding:0;border:0;border-radius:0;background:transparent}",
    ".letter-document-lines{display:grid;gap:.5mm;min-width:0}",
    ".letter-document-row{display:grid;grid-template-columns:18mm 3mm minmax(0,1fr);gap:1mm;align-items:baseline;min-height:4.1mm;font-size:" + fontSize + "pt;line-height:1.12}",
    ".letter-document-row span{color:#333;font-weight:400;text-transform:none}",
    ".letter-document-row b{font-weight:400;text-align:center}",
    ".letter-document-row strong{min-width:0;color:#111;font-weight:650;overflow-wrap:anywhere}",
    ".letter-addressee{max-width:115mm;margin:0 0 5mm;color:#111;font-size:" + fontSize + "pt;line-height:1.25;break-inside:avoid;page-break-inside:avoid}",
    ".letter-addressee p{margin:0 0 1mm;text-align:left;line-height:1.25}",
    ".letter-addressee-label{font-weight:400}",
    ".letter-addressee-title{font-weight:700;overflow-wrap:anywhere}",
    ".letter-addressee-place{margin-top:1.5mm!important}",
    ".letter-addressee-place strong{font-weight:400}",
    ".letter-verification{display:flex;min-height:26mm;align-items:center;justify-content:center;flex-direction:column;gap:0;border:0;padding:0;margin:0}",
    ".letter-verification-slot{display:flex;width:24mm;height:24mm;align-items:center;justify-content:center}",
    ".letter-verification-slot img{display:block;width:24mm;height:24mm;object-fit:contain;border:0;outline:0;box-shadow:none;padding:0}",
    ".letter-verification small{display:none}",
    ".signature-grid .signature-title{min-height:1.3em}",
    ".signature-grid .signature strong{display:inline-block;min-width:42mm;max-width:100%;overflow-wrap:anywhere;padding-bottom:1mm;border-bottom:.7pt solid #111;color:#111;font-size:" + fontSize + "pt;font-weight:700;line-height:1.35}",
    ".signature-grid .signature-nip{margin-top:1mm;font-size:" + fontSize + "pt;font-weight:400}",
    ".letter-verification-placeholder{display:flex;width:24mm;height:24mm;align-items:center;justify-content:center;padding:0;border:0;color:#666;font-size:6.5pt;line-height:1.15;text-align:center}",
    ".legal-document-meta{margin:0 0 4mm;padding:0 0 2mm;border-bottom:1px solid #aaa;text-align:center;color:#111}",
    ".legal-document-meta span{display:block;margin-bottom:1mm;color:#555;font-size:" + fontSize + "pt;font-weight:700;text-transform:none}",
    ".legal-document-meta strong{display:block;font-size:" + fontSize + "pt;font-weight:700}",
    ".letter-body{color:#111;font-size:" + fontSize + "pt;line-height:1.2}",
    ".letter-body p{margin:0 0 3pt;text-align:" + layout.textAlign + ";line-height:1.2;orphans:2;widows:2}",
    ".letter-body p.letter-signature-block{display:inline-block;width:47%;min-height:25mm;margin:3mm 1% 0!important;text-align:center!important;vertical-align:top;break-inside:avoid;page-break-inside:avoid}",
    ".identity-table{width:100%;margin:1.5mm 0 3mm;border-collapse:collapse;table-layout:fixed;font-size:" + fontSize + "pt;line-height:1.2}",
    ".identity-table tr{break-inside:avoid;page-break-inside:avoid}",
    ".identity-table th,.identity-table td{padding:.7mm 1mm;vertical-align:top;border-bottom:.45pt solid #d8d8d8;text-align:left;font-weight:400;line-height:1.2}",
    ".identity-table th{width:42mm;color:#111;font-weight:500}",
    ".identity-table td:nth-child(2){width:5mm;color:#333;text-align:center}",
    ".identity-table td:last-child{color:#111;font-weight:500;overflow-wrap:anywhere}",
    ".signature-group{margin:7mm 0 0;break-inside:avoid;page-break-inside:avoid}",
    ".signature-place{margin:0 0 2mm;text-align:right;font-size:" + fontSize + "pt;font-weight:400;line-height:1.35}",
    ".signature-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8mm 12mm;align-items:start}",
    ".signature{width:100%;max-width:100%;min-width:0;margin:0;color:#111;text-align:center;break-inside:avoid;page-break-inside:avoid}",
    ".signature-party-label{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;height:2.6em;min-height:2.6em;overflow:hidden;margin:0 0 .5mm;font-size:" + fontSize + "pt;font-weight:650;line-height:1.3;text-align:center;overflow-wrap:anywhere}",
    ".signature-grid:has(>.signature:only-child){grid-template-columns:minmax(0,1fr)}",
    ".signature-grid:has(>.signature:only-child) .signature{width:76mm;max-width:100%;margin-left:auto}",
    ".signature-grid:has(>.signature:nth-child(3):last-child) .signature:last-child{grid-column:1/-1;justify-self:center;width:76mm;max-width:100%}",
    ".signature-place{margin-bottom:1.5mm;font-size:" + fontSize + "pt;font-weight:400;line-height:1.35}",
    ".signature-title{font-size:" + fontSize + "pt;font-weight:500;line-height:1.35}",
    ".signature-space{height:16mm}",
    ".signature strong{display:inline-block;min-width:48mm;max-width:100%;overflow-wrap:anywhere;padding-bottom:1mm;border-bottom:.7pt solid #111;color:#111;font-size:" + fontSize + "pt;font-weight:700;line-height:1.35}",
    ".signature-nip{margin-top:1mm;font-size:" + fontSize + "pt;font-weight:400}",
    ".signature-role{margin-top:.7mm;color:#333;font-size:" + fontSize + "pt;font-weight:400;line-height:1.2}",
    ".letter-copies{max-width:125mm;margin:7mm 0 0;color:#111;font-size:" + fontSize + "pt;line-height:1.25;break-inside:avoid;page-break-inside:avoid}",
    ".letter-copies-title{display:block;margin-bottom:1mm;font-weight:650}",
    ".letter-copies ol{margin:0;padding-left:7mm}",
    ".letter-copies li{padding-left:1mm;margin:0 0 .6mm;line-height:1.25;overflow-wrap:anywhere}",
    ".letter-footer{display:flex;justify-content:space-between;align-items:center;gap:8mm;margin-top:5mm;padding-top:1.5mm;border-top:.55pt solid #aaa;color:#555;font-family:" + fontStack + ";font-size:7pt;font-weight:400;line-height:1.1}",
    ".letter-footer span{flex:1 1 0;min-width:0;overflow-wrap:anywhere}",
    ".letter-footer span:last-child{text-align:right}",
    "@media screen{body{min-height:100vh;padding:18px 12px;background:#eceeed}.letter-page{width:100%;max-width:" + pageWidth + ";min-height:" + pageHeight + ";padding:16mm 17mm;background:#fff;box-shadow:0 8px 32px rgba(0,0,0,.12)}}",
    "@media screen and (max-width:560px){body{padding:8px 0}.letter-page{min-height:0;padding:20px 15px}.letterhead{grid-template-columns:17mm minmax(0,1fr);gap:2.5mm;padding-bottom:2mm}.letterhead-logo{width:16mm;height:18mm}.letterhead-copy{gap:.2mm}.letterhead-copy strong,.letterhead-copy b,.letterhead-copy span,.letterhead-copy small{line-height:1.05}.letter-heading{margin:2.5mm 0 1mm}.letter-document-info{grid-template-columns:minmax(0,1fr) 25mm;gap:2mm;padding:0}.letter-document-row{grid-template-columns:16mm 3mm minmax(0,1fr);font-size:11pt}.letter-verification{padding:0;border:0}.letter-verification-slot,.letter-verification-slot img,.letter-verification-placeholder{width:21mm;height:21mm}.signature-grid{gap:7mm 5mm}.signature-grid:has(>.signature:only-child) .signature{width:68mm}.letter-footer{flex-direction:column;align-items:flex-start}}",
    "@media print{html,body{width:100%;margin:0;padding:0;background:#fff}.letter-page{width:100%;max-width:none;min-height:0;margin:0;padding:0;box-shadow:none}.letter-sheet-content{width:100%}.letter-footer{break-inside:avoid;page-break-inside:avoid}}"
  ].join("");
  const headingEyebrow = legalDocument ? "Produk hukum desa" : "Naskah dinas / pelayanan publik";
  return "<!doctype html><html lang=\"id\"><head><meta charset=\"utf-8\"/><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"/><title>" + escapeHtml(content.heading || meta.nama_templat || "Surat Desa") + "</title><style>" + css + "</style></head><body><div class=\"letter-page\"><article class=\"letter-sheet-content\">" +
    "<header class=\"letterhead\"><img class=\"letterhead-logo\" src=\"" + LOGO_PATH + "\" alt=\"Logo Desa Sukarami\"/><div class=\"letterhead-copy\"><strong>" + escapeHtml(layout.government) + "</strong><b>" + escapeHtml(layout.district) + "</b><span>" + escapeHtml(layout.village) + "</span><small>" + escapeHtml(layout.address) + (layout.contact ? "<br/>" + escapeHtml(layout.contact) : "") + "</small></div></header>" +
    "<section class=\"letter-heading\"><div class=\"letter-heading-copy\"><span class=\"letter-eyebrow\">" + headingEyebrow + "</span><h1>" + escapeHtml(displayLetterTitle(content.heading || meta.nama_templat || "Surat Keterangan")) + "</h1></div></section>" +
    documentMeta +
    recipientAddress +
    "<main class=\"letter-body\">" + paragraphs(content.openingParagraphs.join("\n\n")) + identityBlock + partyIdentityHtml + paragraphs(content.bodyParagraphs.join("\n\n")) + paragraphs(content.purpose) + paragraphs(content.closingParagraphs.join("\n\n")) + "</main>" +
    signature +
    copies +
    "<footer class=\"letter-footer\"><span>DOKUMEN RESMI - " + escapeHtml(layout.village) + "</span><span>PEMERINTAH DESA Sukarami</span></footer>" +
    "</article></div></body></html>";
}
function buildPreviewDocument(meta: TemplateDraft, content: LetterContent, layout: LetterLayout) {
  const sampleAddress = "Jalan Masjid Jami' Darussalam, RT 001 RW 002, Dusun II, Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, Provinsi Sumatera Selatan, Kode Pos 30711";
  const previewDate = new Date(todayLocal() + "T12:00:00");
  const previewYear = String(previewDate.getFullYear());
  const previewMonth = previewDate.getMonth() + 1;
  const monthRoman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][previewMonth - 1];
  const previewDateLabel = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(previewDate);
  // Nomor contoh mengikuti urutan resmi: klasifikasi/nomor urut/kode desa/bulan/tahun.
  // Angka 001 hanya contoh tampilan; nomor DB baru dikonsumsi setelah PDF final berhasil disimpan.
  const classificationCode = meta.kode_klasifikasi.trim().toUpperCase() || "PILIH-KLASIFIKASI";
  const previewNumber = classificationCode + "/001/01.2005/" + monthRoman + "/" + previewYear;
  const replacements: Record<string, string> = {
    nomor_surat: previewNumber, tanggal_surat: previewDateLabel, tahun_peraturan: previewYear,
    nama_penduduk: "Nama Contoh", nik: "Belum Memiliki NIK", nomor_kk: "XXXXXXXXXXXXXXXX",
    tempat_lahir: "Sekayu", tanggal_lahir: "12 Januari 1990", jenis_kelamin: "Laki-laki",
    agama: "Islam", status_perkawinan: "Belum Kawin", pekerjaan: "Wiraswasta",
    alamat: sampleAddress, alamat_wilayah: sampleAddress, alamat_lengkap: sampleAddress,
    nama_kepala_desa: layout.signerName || "Nama Kepala Desa",
    nama_pihak_kesatu: "Nama Pihak Kesatu",
    jabatan_pihak_kesatu: "Pihak Kesatu",
    nama_pihak_kedua: "Nama Pihak Kedua",
    jabatan_pihak_kedua: "Pihak Kedua",
    nama_pihak_ketiga: "Nama Pihak Ketiga",
    jabatan_pihak_ketiga: "Pihak Ketiga",
    nama_pihak_keempat: "Nama Pihak Keempat",
    jabatan_pihak_keempat: "Pihak Keempat",
    keperluan: "Keperluan administrasi", rt_rw: sampleAddress, rt: sampleAddress, rw: sampleAddress, dusun: sampleAddress,
    kewarganegaraan: "Indonesia", nama_ayah: "Nama Ayah Contoh", nama_ibu: "Nama Ibu Contoh",
    nama_pasangan: "Nama Pasangan Contoh", jumlah_tanggungan: "3 orang", nama_pelapor: "Nama Pelapor Contoh",
  };
  const residentSamples: Record<string, string> = {
    nama_lengkap: "Nama Contoh",
    nomor_kartu_keluarga: "1606010101010001",
    tempat_lahir: "Sekayu",
    alamat: sampleAddress,
    alamat_wilayah: sampleAddress,
    alamat_lengkap: sampleAddress,
    rt_rw: sampleAddress,
    rt: sampleAddress,
    rw: sampleAddress,
    dusun: sampleAddress,
    pendidikan_terakhir: "SLTA/Sederajat",
    kewarganegaraan: "WNI",
    nomor_telepon: "0812 0000 0000",
    email: "contoh@email.id",
    tanggal_pindah: "1 Januari 2024",
    tanggal_meninggal: "—",
  };
  for (const field of layout.standardResidentFields.filter((item) => item.enabled)) {
    replacements[field.key] = residentSamples[field.key] ?? sampleRecipientValue({
      id: "preview-" + field.key,
      key: field.key,
      label: field.label,
      category: field.category,
      type: field.type,
      required: field.required,
      enabled: field.enabled,
      order: field.order,
      options: field.options,
    });
  }
  for (const field of layout.customFields.filter((item) => item.enabled)) {
    replacements[field.key] = sampleRecipientValue(field);
  }
  let html = buildLetterHtml(meta, content, layout);
  for (const [key, value] of Object.entries(replacements)) {
    html = html.replaceAll("{{" + key + "}}", escapeHtml(value));
  }
  html = html.replace(/\{\{([^}]+)\}\}/g, (_match, key: string) => key === "qr_verifikasi" ? "{{qr_verifikasi}}" : "[" + key.replaceAll("_", " ") + "]");
  return applyLetterVerificationLayout(html, LETTER_PREVIEW_QR_MARKUP);
}
function editorFromVersion(version: VersionRow | null) {
  if (!version) return { content: DEFAULT_CONTENT, layout: DEFAULT_LAYOUT };
  const config = version.konfigurasi_tampilan ?? {};
  const editor = config.editor as { content?: Partial<LetterContent>; layout?: Partial<LetterLayout> } | undefined;
  if (editor?.content || editor?.layout) {
    return {
      content: mergeContent(editor.content ?? {}),
      layout: mergeLayout(editor.layout ?? {}),
    };
  }
  const legacy = legacyContentFromTemplate(version.isi_templat);
  return {
    content: {
      ...mergeContent({ bodyText: legacy.bodyText, purpose: legacy.purpose, closing: legacy.closing }),
    },
    layout: mergeLayout(config),
  };
}

function ParagraphEditor({ title, hint, items, disabled, onChange, onAdd, onRemove, insertableFields = [], onInsertField }: {
  title: string; hint?: string; items: string[]; disabled: boolean;
  onChange: (index: number, value: string) => void; onAdd: () => void; onRemove: (index: number) => void;
  insertableFields?: { key: string; label: string }[];
  onInsertField?: (index: number, key: string, cursor: number) => void;
}) {
  const textareas = useRef<Array<HTMLTextAreaElement | null>>([]);
  function insertToken(index: number, key: string) {
    if (!key || !onInsertField) return;
    const cursor = textareas.current[index]?.selectionStart ?? items[index].length;
    onInsertField(index, key, cursor);
    requestAnimationFrame(() => {
      const area = textareas.current[index];
      if (!area) return;
      area.focus();
      const next = cursor + key.length + 4;
      area.setSelectionRange(next, next);
    });
  }
  return <section className="bj-wizard-paragraph-editor">
    <header><div><strong>{title}</strong>{hint && <small>{hint}</small>}</div><span>{items.length} paragraf</span></header>
    <div className="bj-wizard-paragraph-list">
      {items.map((item, index) => <div className="bj-wizard-paragraph-row" key={index}>
        <span className="bj-wizard-paragraph-number">{String(index + 1).padStart(2, "0")}</span>
        <div className="bj-wizard-paragraph-input">
          <textarea ref={(element) => { textareas.current[index] = element; }} rows={Math.max(2, Math.ceil(item.length / 42) + item.split("\n").length - 1)} value={item} onChange={(e) => onChange(index, e.target.value)} placeholder={"Tulis paragraf " + (index + 1) + "..."} disabled={disabled} aria-label={title + " paragraf " + (index + 1)} />
          {insertableFields.length > 0 && <select aria-label={"Sisipkan field pada " + title + " paragraf " + (index + 1)} value="" disabled={disabled || !onInsertField} onChange={(event) => insertToken(index, event.target.value)}>
            <option value="">+ Sisipkan field pada posisi kursor…</option>
            {insertableFields.map((field) => <option key={field.key} value={field.key}>{field.label} · {"{{" + field.key + "}}"}</option>)}
          </select>}
        </div>
        <button type="button" onClick={() => onRemove(index)} disabled={disabled || items.length === 1} title="Hapus paragraf" aria-label="Hapus paragraf"><Trash2 size={16} /></button>
      </div>)}
    </div>
    <button className="bj-wizard-add-paragraph" type="button" onClick={onAdd} disabled={disabled}><Plus size={15} /> Tambah paragraf</button>
  </section>;
}
function Field({ label, hint, children, wide = false }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return <label className={"bj-wizard-field" + (wide ? " is-wide" : "")}>
    <span className="bj-wizard-field__label">{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>;
}

export function LetterTemplateManager({
  desaId, authUserId, penggunaId, classifications, initialFavorites,
  templates: initialTemplates, versions: initialVersions, services, canArchiveTemplates,
}: {
  desaId: string; authUserId: string; penggunaId: string;
  classifications: ClassificationNode[]; initialFavorites: ClassificationFavorite[];
  templates: TemplateRow[]; versions: VersionRow[];
  services: ServiceOption[]; canArchiveTemplates: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient() as unknown as TemplateDbClient, []);
  const firstTemplate = initialTemplates.find((item) => !item.diarsipkan_pada) ?? null;
  const firstVersion = firstTemplate
    ? initialVersions.filter((item) => item.templat_surat_id === firstTemplate.id).sort((a, b) => b.nomor_versi - a.nomor_versi)[0] ?? null
    : null;
  const initialEditor = editorFromVersion(firstVersion);

  const [templates, setTemplates] = useState(initialTemplates);
  const [versions, setVersions] = useState(initialVersions);
  const [templateId, setTemplateId] = useState<string | null>(firstTemplate?.id ?? null);
  const [isCreating, setIsCreating] = useState(false);
  const [meta, setMeta] = useState<TemplateDraft>({
    kode_templat: firstTemplate?.kode_templat ?? DEFAULT_META.kode_templat,
    kode_klasifikasi: firstTemplate?.kode_klasifikasi ?? DEFAULT_META.kode_klasifikasi,
    nama_templat: firstTemplate?.nama_templat ?? "",
    uraian: firstTemplate?.uraian ?? "",
    jenis_layanan_id: firstTemplate?.jenis_layanan_id ?? "",
    aktif: firstTemplate?.aktif ?? true,
  });
  const [content, setContent] = useState<LetterContent>(initialEditor.content);
  const [layout, setLayout] = useState<LetterLayout>(initialEditor.layout);
  const [versionId, setVersionId] = useState<string | null>(firstVersion?.id ?? null);
  const [newRevision, setNewRevision] = useState(false);
  const [effectiveDate, setEffectiveDate] = useState(firstVersion?.berlaku_mulai ?? todayLocal());
  const [step, setStep] = useState(0);
  const [draftReady, setDraftReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [libraryTab, setLibraryTab] = useState<"standard" | "saved" | "archived">("standard");
  const [libraryPage, setLibraryPage] = useState(1);
  const [libraryPageSize, setLibraryPageSize] = useState(25);
  const [presetCategory, setPresetCategory] = useState("Semua");
  const [activePreset, setActivePreset] = useState<LetterPreset | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [customFieldCategory, setCustomFieldCategory] = useState("Data Tambahan");
  const [customFieldLabel, setCustomFieldLabel] = useState("");
  const [customFieldKey, setCustomFieldKey] = useState("");
  const [customFieldType, setCustomFieldType] = useState<RecipientFieldType>("text");
  const [customFieldRequired, setCustomFieldRequired] = useState(false);
  const [customFieldOrder, setCustomFieldOrder] = useState("500");
  const [customFieldOptions, setCustomFieldOptions] = useState("");
  const [customFieldError, setCustomFieldError] = useState("");
  const previewRef = useRef<HTMLIFrameElement>(null);
  const initialTemplatesRef = useRef(initialTemplates);

  const storageKey = STORAGE_KEY_PREFIX + desaId + ":" + authUserId;
  const activeTemplates = templates.filter((item) => !item.diarsipkan_pada);
  const archivedTemplates = templates.filter((item) => Boolean(item.diarsipkan_pada));
  const libraryItems = libraryTab === "archived" ? archivedTemplates : activeTemplates;
  const libraryTotalPages = Math.max(1, Math.ceil(libraryItems.length / libraryPageSize));
  const libraryFirstRow = libraryItems.length ? (libraryPage - 1) * libraryPageSize + 1 : 0;
  const libraryLastRow = Math.min(libraryPage * libraryPageSize, libraryItems.length);
  const pagedSavedTemplates = activeTemplates.slice((libraryPage - 1) * libraryPageSize, libraryPage * libraryPageSize);
  const pagedArchivedTemplates = archivedTemplates.slice((libraryPage - 1) * libraryPageSize, libraryPage * libraryPageSize);
  const renderLibraryPagination = (position: "top" | "bottom") => (
    <div className={"bj-list-pagination bj-list-pagination--" + position}>
      <span>Menampilkan <strong>{libraryFirstRow.toLocaleString("id-ID")}–{libraryLastRow.toLocaleString("id-ID")}</strong> dari <strong>{libraryItems.length.toLocaleString("id-ID")}</strong> templat</span>
      <div className="bj-list-pagination__controls">
        <label><span>Baris</span>
          <select value={libraryPageSize} aria-label="Jumlah templat per halaman" onChange={(event) => { setLibraryPageSize(Number(event.target.value)); setLibraryPage(1); }}>
            <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option>
          </select>
        </label>
        <button type="button" onClick={() => setLibraryPage(1)} disabled={libraryPage <= 1}>Pertama</button>
        <button type="button" onClick={() => setLibraryPage((current) => Math.max(1, current - 1))} disabled={libraryPage <= 1}>Sebelumnya</button>
        <strong>Halaman {libraryPage.toLocaleString("id-ID")} dari {libraryTotalPages.toLocaleString("id-ID")}</strong>
        <button type="button" onClick={() => setLibraryPage((current) => Math.min(libraryTotalPages, current + 1))} disabled={libraryPage >= libraryTotalPages}>Berikutnya</button>
        <button type="button" onClick={() => setLibraryPage(libraryTotalPages)} disabled={libraryPage >= libraryTotalPages}>Terakhir</button>
      </div>
    </div>
  );
  const selectedTemplate = activeTemplates.find((item) => item.id === templateId) ?? null;
  const templateVersions = versions.filter((item) => item.templat_surat_id === templateId).sort((a, b) => b.nomor_versi - a.nomor_versi);
  const selectedVersion = templateVersions.find((item) => item.id === versionId) ?? null;
  const isPublished = Boolean(selectedVersion?.diterbitkan && !newRevision);
  const nextVersionNumber = (templateVersions[0]?.nomor_versi ?? 0) + 1;
  const isClassificationValid = classifications.some((node) =>
    node.kode === meta.kode_klasifikasi && node.aktif && !node.penanda_placeholder && node.tingkat >= 2
  );
  const previewDocument = useMemo(
    () => applyLetterUniformTypography(buildPreviewDocument(meta, content, layout)),
    [meta, content, layout],
  );

  useEffect(() => {
    let active = true;
    const frame = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw && active) {
          const saved = JSON.parse(raw) as {
            templateId?: string | null; isCreating?: boolean; meta?: Partial<TemplateDraft>;
            content?: Partial<LetterContent>; layout?: Partial<LetterLayout>;
            versionId?: string | null; newRevision?: boolean; effectiveDate?: string; step?: number;
          };
          setTemplateId(saved.templateId ?? null);
          setIsCreating(Boolean(saved.isCreating));
          const restoredTemplate = initialTemplatesRef.current.find((item) => item.id === saved.templateId);
          setMeta({
            ...DEFAULT_META,
            ...(saved.meta ?? {}),
            kode_klasifikasi: saved.meta?.kode_klasifikasi ?? restoredTemplate?.kode_klasifikasi ?? DEFAULT_META.kode_klasifikasi,
          });
          setContent(mergeContent(saved.content ?? {}));
          setLayout(mergeLayout(saved.layout ?? {}));
          setVersionId(saved.versionId ?? null);
          setNewRevision(Boolean(saved.newRevision));
          setEffectiveDate(saved.effectiveDate ?? todayLocal());
          setStep(Math.min(3, Math.max(0, saved.step ?? 0)));
          setMessage("Draft terakhir dipulihkan dari perangkat ini.");
        }
      } catch {
        // Penyimpanan lokal dapat dinonaktifkan browser; formulir tetap dapat digunakan.
      } finally {
        if (active) setDraftReady(true);
      }
    });
    return () => { active = false; window.cancelAnimationFrame(frame); };
  }, [storageKey]);

  useEffect(() => {
    if (!draftReady) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        templateId, isCreating, meta, content, layout, versionId, newRevision, effectiveDate, step,
        savedAt: new Date().toISOString(),
      }));
    } catch {
      // Tidak menghentikan proses mengetik apabila penyimpanan browser penuh/dinonaktifkan.
    }
  }, [draftReady, storageKey, templateId, isCreating, meta, content, layout, versionId, newRevision, effectiveDate, step]);

  function applyTemplate(item: TemplateRow) {
    const latest = versions.filter((version) => version.templat_surat_id === item.id).sort((a, b) => b.nomor_versi - a.nomor_versi)[0] ?? null;
    const editor = editorFromVersion(latest);
    setTemplateId(item.id); setIsCreating(false); setActivePreset(null);
    setMeta({
      kode_templat: item.kode_templat, kode_klasifikasi: item.kode_klasifikasi,
      nama_templat: item.nama_templat, uraian: item.uraian ?? "",
      jenis_layanan_id: item.jenis_layanan_id ?? "", aktif: item.aktif,
    });
    setContent(editor.content); setLayout(editor.layout);
    setVersionId(latest?.id ?? null); setNewRevision(false);
    setEffectiveDate(latest?.berlaku_mulai ?? todayLocal());
    setStep(0); setMessage(""); setError("");
  }
  function startNewTemplate() {
    setTemplateId(null); setIsCreating(true); setActivePreset(null);
    setMeta({ ...DEFAULT_META, kode_templat: "SK-" + todayLocal().replaceAll("-", "") + "-" + String(templates.length + 1).padStart(2, "0"), kode_klasifikasi: "", nama_templat: "" });
    setContent(DEFAULT_CONTENT); setLayout(DEFAULT_LAYOUT);
    setVersionId(null); setNewRevision(true); setEffectiveDate(todayLocal());
    setStep(0); setMessage(""); setError("");
  }

  function applyBuiltInPreset(preset: LetterPreset) {
    setTemplateId(null); setIsCreating(true); setActivePreset(preset);
    const dateCode = todayLocal().replaceAll("-", "");
    const sequence = templates.filter((item) => item.kode_templat.startsWith(preset.code + "-" + dateCode)).length + 1;
    setMeta({ ...DEFAULT_META, kode_templat: preset.code + "-" + dateCode + "-" + String(sequence).padStart(2, "0"), kode_klasifikasi: preset.classificationCode ?? "", nama_templat: preset.name, uraian: preset.description, jenis_layanan_id: "", aktif: true });
    setContent(mergeContent({ ...DEFAULT_CONTENT, heading: preset.heading, perihal: preset.subject,
      opening: preset.openingParagraphs[0] ?? "", openingParagraphs: preset.openingParagraphs,
      bodyText: preset.bodyParagraphs.join("\n\n"), bodyParagraphs: preset.bodyParagraphs,
      purpose: preset.purpose, closing: preset.closingParagraphs[0] ?? "", closingParagraphs: preset.closingParagraphs,
      showResidentData: preset.residentFields.length > 0, residentFields: preset.residentFields }));
    setLayout({
      ...DEFAULT_LAYOUT,
      fontFamily: "Liberation Serif",
      fontSize: 12,
      fitOnePage: preset.category !== "Produk Hukum Desa" && !preset.id.startsWith("ba-"),
      requiresResident: preset.requiresResident !== false,
      showSignature: preset.showSignature !== false,
    });
    setVersionId(null); setNewRevision(true); setEffectiveDate(todayLocal());
    setStep(0); setMessage("Format baku telah dimuat sebagai draft baru. Periksa isi dan sesuaikan dengan kasus/ketentuan sebelum disimpan."); setError("");
  }
  function startRevision() {
    setVersionId(null); setNewRevision(true); setEffectiveDate(todayLocal());
    setMessage("Draft revisi versi " + nextVersionNumber + " dibuat. Field dapat ditambah atau diubah kembali. Versi yang sudah terbit dan surat yang menggunakannya tetap disimpan.");
    setError("");
  }
  function chooseVersion(value: string) {
    const version = templateVersions.find((item) => item.id === value);
    if (!version) return;
    const editor = editorFromVersion(version);
    setVersionId(version.id); setNewRevision(false);
    setContent(editor.content); setLayout(editor.layout);
    setEffectiveDate(version.berlaku_mulai);
    setMessage(""); setError("");
  }
  function updateContent<K extends keyof LetterContent>(key: K, value: LetterContent[K]) {
    setContent((current) => ({ ...current, [key]: value }));
  }
  function updateParagraphList(key: "openingParagraphs" | "bodyParagraphs" | "closingParagraphs", index: number, value: string) {
    setContent((current) => { const items = [...current[key]]; items[index] = value; const next = { ...current, [key]: items };
      if (key === "openingParagraphs") next.opening = items.join("\n\n");
      if (key === "bodyParagraphs") next.bodyText = items.join("\n\n");
      if (key === "closingParagraphs") next.closing = items.join("\n\n"); return next; });
  }
  function addParagraph(key: "openingParagraphs" | "bodyParagraphs" | "closingParagraphs") { setContent((current) => ({ ...current, [key]: [...current[key], ""] })); }
  function removeParagraph(key: "openingParagraphs" | "bodyParagraphs" | "closingParagraphs", index: number) {
    setContent((current) => { const items = current[key].filter((_, itemIndex) => itemIndex !== index); const next = { ...current, [key]: items };
      if (key === "openingParagraphs") next.opening = items.join("\n\n");
      if (key === "bodyParagraphs") next.bodyText = items.join("\n\n");
      if (key === "closingParagraphs") next.closing = items.join("\n\n"); return next; });
  }
  function updateLayout<K extends keyof LetterLayout>(key: K, value: LetterLayout[K]) {
    setLayout((current) => ({ ...current, [key]: value }));
  }
  function addSignatureBlock(source: SignaturePartySource) {
    setError("");
    if (layout.signatureBlocks.length >= 6) {
      setError("Maksimal enam pihak penanda tangan pada satu template.");
      return;
    }
    const usedSlots = new Set(layout.signatureBlocks.map((block) => block.slot));
    const slot = source === "pihak_lain"
      ? (["pihak_kesatu", "pihak_kedua", "pihak_ketiga", "pihak_keempat"] as SignaturePartySlot[]).find((item) => !usedSlots.has(item))
      : undefined;
    if (source === "pihak_lain" && !slot) {
      setError("Maksimal empat pihak luar/pihak kesepakatan dapat dibuat sebagai isian formulir.");
      return;
    }
    const block: SignatureBlock = source === "pemohon"
      ? {
        id: "signature-" + crypto.randomUUID(),
        sumber: source,
        label: "Pemohon",
        jabatan: "Pemohon",
        nameToken: "nama_penduduk",
        titleToken: "",
        slot: "",
      }
      : source === "pejabat_desa"
        ? {
          id: "signature-" + crypto.randomUUID(),
          sumber: source,
          label: "Kepala Desa Sukarami",
          jabatan: "Kepala Desa Sukarami",
          nameToken: "nama_kepala_desa",
          titleToken: "",
          slot: "",
        }
        : {
          id: "signature-" + crypto.randomUUID(),
          sumber: source,
          label: slot === "pihak_kesatu" ? "Pihak Kesatu" : slot === "pihak_kedua" ? "Pihak Kedua" : slot === "pihak_ketiga" ? "Pihak Ketiga" : "Pihak Keempat",
          jabatan: "",
          nameToken: "nama_" + slot,
          titleToken: "jabatan_" + slot,
          slot: slot ?? "",
        };
    setLayout((current) => ({ ...current, signatureBlocks: [...current.signatureBlocks, block] }));
  }
  function updateSignatureBlock(id: string, patch: Partial<SignatureBlock>) {
    setLayout((current) => ({
      ...current,
      signatureBlocks: current.signatureBlocks.map((block) => block.id === id ? { ...block, ...patch } : block),
    }));
  }
  function removeSignatureBlock(id: string) {
    setLayout((current) => ({
      ...current,
      signatureBlocks: current.signatureBlocks.filter((block) => block.id !== id),
    }));
  }
  function updateStandardResidentField(key: string, patch: Partial<StandardResidentField>) {
    setLayout((current) => ({
      ...current,
      standardResidentFields: normalizeStandardResidentFields(
        current.standardResidentFields.map((field) => field.key === key ? { ...field, ...patch } : field),
      ),
    }));
  }
  function updateStandardAddressGroup(patch: { enabled?: boolean; required?: boolean; order?: number }) {
    setLayout((current) => ({
      ...current,
      standardResidentFields: normalizeStandardResidentFields(current.standardResidentFields.map((field) => {
        if (!STANDARD_ADDRESS_KEYS.has(field.key)) return field;
        return {
          ...field,
          enabled: patch.enabled ?? true,
          required: field.key === "alamat_wilayah" ? (patch.required ?? field.required) : false,
          order: patch.order ?? field.order,
        };
      })),
    }));
  }
  function updateCustomRecipientField(key: string, patch: Partial<RecipientField>) {
    setLayout((current) => {
      const customFields = current.customFields.map((field) => field.key === key ? { ...field, ...patch } : field);
      return { ...current, customFields, recipientFields: customFields };
    });
  }
  function removeCustomRecipientField(key: string) {
    setLayout((current) => {
      const customFields = current.customFields.filter((field) => field.key !== key);
      return { ...current, customFields, recipientFields: customFields };
    });
  }
  function addCustomRecipientField() {
    setCustomFieldError("");
    const label = customFieldLabel.trim();
    const key = customFieldKey.trim().toLowerCase();
    if (!label) { setCustomFieldError("Nama kategori dan label field wajib diisi."); return; }
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) { setCustomFieldError("Key harus snake_case, diawali huruf, maksimal 64 karakter."); return; }
    if (RESERVED_RECIPIENT_KEYS.has(key) || layout.customFields.some((field) => field.key === key)) {
      setCustomFieldError("Key sudah digunakan atau termasuk field kependudukan standar. Pilih nama field lain."); return;
    }
    const options = customFieldOptions.split("\n").map((item) => item.trim()).filter(Boolean).slice(0, 100);
    if (["scroll_select", "checkbox_group", "radio_check"].includes(customFieldType) && options.length === 0) {
      setCustomFieldError("Field pilihan membutuhkan minimal satu opsi."); return;
    }
    const nextField: RecipientField = {
      id: "custom-" + key + "-" + Date.now().toString(36),
      key, label, category: customFieldCategory.trim() || "Data Tambahan",
      type: customFieldType, required: customFieldRequired, enabled: true,
      order: Math.max(0, Math.min(9999, Number(customFieldOrder) || 500)), options,
    };
    const customFields = [...layout.customFields, nextField];
    setLayout((current) => ({ ...current, customFields, recipientFields: customFields }));
    setCustomFieldLabel(""); setCustomFieldKey(""); setCustomFieldRequired(false);
    setCustomFieldOptions(""); setCustomFieldType("text"); setCustomFieldOrder(String(nextField.order + 10));
    setCustomFieldError("");
  }
  function insertTokenIntoParagraph(
    group: "openingParagraphs" | "bodyParagraphs" | "closingParagraphs",
    index: number,
    key: string,
    cursor: number,
  ) {
    const token = "{{" + key + "}}";
    setContent((current) => {
      const paragraphs = [...current[group]];
      const previous = paragraphs[index] ?? "";
      const position = Math.max(0, Math.min(previous.length, cursor));
      paragraphs[index] = previous.slice(0, position) + token + previous.slice(position);
      if (group === "openingParagraphs") return { ...current, openingParagraphs: paragraphs, opening: paragraphs.join("\n\n") };
      if (group === "bodyParagraphs") return { ...current, bodyParagraphs: paragraphs, bodyText: paragraphs.join("\n\n") };
      return { ...current, closingParagraphs: paragraphs, closing: paragraphs.join("\n\n") };
    });
    setMessage("Placeholder " + token + " disisipkan pada posisi kursor.");
  }
  function updatePartyIdentityBlocks(blocks: NonNullable<LetterContent["partyIdentityBlocks"]>) {
    setContent((current) => ({ ...current, partyIdentityBlocks: blocks }));
    setLayout((current) => {
      const retained = current.customFields.filter((field) => !field.id.startsWith("custom-party-identity-"));
      const generated: RecipientField[] = blocks.flatMap((block, index) => block.source === "pemohon" ? [] :
        RESIDENT_FIELDS.filter((field) => block.fields.includes(field.key)).map((field, fieldIndex) => ({
          id: "custom-party-identity-" + block.id + "_" + field.key,
          key: block.id + "_" + field.key, label: block.label + " - " + field.label,
          category: block.label, type: "text", required: true, enabled: true,
          order: 600 + index * 100 + fieldIndex, options: [],
        })));
      const customFields = [...retained, ...generated];
      const signatureBlocks = current.signatureBlocks.flatMap(item => {
        if (!item.identityBlockId) return [item];
        const party = blocks.find(block => block.id === item.identityBlockId && block.fields.includes("nama_penduduk"));
        return party ? [{ ...item, label: party.label }] : [];
      });
      return { ...current, signatureBlocks, customFields, recipientFields: customFields };
    });
  }
  function toggleResidentField(key: string) {
    setContent((current) => ({
      ...current,
      residentFields: current.residentFields.includes(key)
        ? current.residentFields.filter((item) => item !== key)
        : [...current.residentFields, key],
    }));
  }
  function nextStep() {
    setError("");
    if (step === 0 && (!meta.kode_templat.trim() || !meta.nama_templat.trim())) {
      setError("Lengkapi kode dan nama templat terlebih dahulu.");
      return;
    }
    if (step === 0 && !isClassificationValid) {
      setError("Pilih kode klasifikasi dari master. Kode lama atau kode yang tidak terdaftar tidak dapat digunakan.");
      return;
    }
    if (step === 0 && content.showRecipientAddress
      && content.recipientAddressType !== "disdukcapil"
      && !content.recipientAddressName.trim()) {
      setError("Isi nama kelurahan, desa, atau instansi yang menjadi tujuan surat.");
      return;
    }
    if (step === 0 && content.showCopies
      && !content.copyRecipients.some((item) => item.trim())) {
      setError("Masukkan minimal satu tujuan tembusan atau nonaktifkan opsi Tembusan.");
      return;
    }
    if (step === 2 && layout.showSignature && layout.signatureBlocks.length === 0) {
      setError("Tambahkan minimal satu pihak penanda tangan atau nonaktifkan blok tanda tangan.");
      return;
    }
    if (step < 3) setStep((current) => Math.min(3, current + 1));
  }
  function previousStep() {
    setError("");
    setStep((current) => Math.max(0, current - 1));
  }

  async function saveTemplate() {
    setSaving(true); setError(""); setMessage("");
    try {
      if (!meta.kode_templat.trim() || !meta.nama_templat.trim()) throw new Error("Kode dan nama templat wajib diisi.");
      if (!isClassificationValid) throw new Error("Pilih kode klasifikasi aktif dari master sebelum menyimpan template.");
      if (!content.heading.trim() || !content.bodyText.trim()) throw new Error("Judul dan isi inti surat wajib diisi.");
      if (content.showRecipientAddress
        && content.recipientAddressType !== "disdukcapil"
        && !content.recipientAddressName.trim()) {
        throw new Error("Isi nama kelurahan, desa, atau instansi yang menjadi tujuan surat.");
      }
      if (content.showCopies && !content.copyRecipients.some((item) => item.trim())) {
        throw new Error("Masukkan minimal satu tujuan tembusan atau nonaktifkan opsi Tembusan.");
      }
      if (layout.showSignature && layout.signatureBlocks.length === 0) {
        throw new Error("Tambahkan minimal satu pihak penanda tangan atau nonaktifkan blok tanda tangan.");
      }
      const generatedHtml = applyLetterUniformTypography(applyLetterVerificationLayout(buildLetterHtml(meta, content, layout), "{{qr_verifikasi}}"));
      const persistedLayout: LetterLayout = {
        ...layout,
        allowNonNik: false,
        standardResidentFields: normalizeStandardResidentFields(layout.standardResidentFields),
        customFields: layout.customFields,
        recipientFields: layout.customFields,
      };
      const configPayload: Row = { ...persistedLayout, editor: { content, layout: persistedLayout } };
      const masterPayload: Row = {
        desa_id: desaId,
        kode_templat: meta.kode_templat.trim(),
        kode_klasifikasi: meta.kode_klasifikasi.trim().toUpperCase(),
        nama_templat: meta.nama_templat.trim(),
        uraian: meta.uraian.trim() || null, aktif: meta.aktif,
      };
      let currentId = templateId;
      let savedTemplate: TemplateRow | null = null;

      if (isCreating) {
        const result = await supabase.from("templat_surat").insert(masterPayload)
          .select("id,desa_id,jenis_layanan_id,kode_templat,kode_klasifikasi,nama_templat,uraian,aktif,dibuat_pada").single();
        if (result.error || !result.data) throw new Error(result.error?.message ?? "Templat tidak berhasil dibuat.");
        savedTemplate = result.data as unknown as TemplateRow;
        currentId = String(result.data.id);
      } else if (currentId) {
        const result = await supabase.from("templat_surat").update(masterPayload)
          .eq("id", currentId).eq("desa_id", desaId)
          .select("id,desa_id,jenis_layanan_id,kode_templat,kode_klasifikasi,nama_templat,uraian,aktif,dibuat_pada").single();
        if (result.error || !result.data) throw new Error(result.error?.message ?? "Identitas templat tidak berhasil diperbarui.");
        savedTemplate = result.data as unknown as TemplateRow;
      } else {
        throw new Error("Pilih templat atau buat templat baru terlebih dahulu.");
      }

      if (savedTemplate) {
        setTemplates((current) => current.some((item) => item.id === savedTemplate?.id)
          ? current.map((item) => item.id === savedTemplate?.id ? savedTemplate as TemplateRow : item)
          : [...current, savedTemplate as TemplateRow].sort((a, b) => a.nama_templat.localeCompare(b.nama_templat, "id")));
        setTemplateId(currentId);
        setIsCreating(false);
      }

      const versionPayload: Row = {
        desa_id: desaId, templat_surat_id: currentId, nomor_versi: nextVersionNumber,
        isi_templat: generatedHtml, konfigurasi_tampilan: configPayload,
        berlaku_mulai: effectiveDate || todayLocal(), dibuat_oleh: authUserId, diterbitkan: false,
      };
      let savedVersion: VersionRow;
      if (versionId && selectedVersion && !selectedVersion.diterbitkan && !newRevision) {
        const result = await supabase.from("versi_templat_surat").update({
          isi_templat: generatedHtml, konfigurasi_tampilan: configPayload,
          berlaku_mulai: effectiveDate || todayLocal(),
        }).eq("id", versionId).eq("desa_id", desaId)
          .select("id,desa_id,templat_surat_id,nomor_versi,isi_templat,konfigurasi_tampilan,berlaku_mulai,diterbitkan,dibuat_oleh,dibuat_pada").single();
        if (result.error || !result.data) throw new Error(result.error?.message ?? "Draft versi tidak berhasil diperbarui.");
        savedVersion = result.data as unknown as VersionRow;
      } else {
        const result = await supabase.from("versi_templat_surat").insert(versionPayload)
          .select("id,desa_id,templat_surat_id,nomor_versi,isi_templat,konfigurasi_tampilan,berlaku_mulai,diterbitkan,dibuat_oleh,dibuat_pada").single();
        if (result.error || !result.data) throw new Error("Identitas templat tersimpan, tetapi isi surat gagal disimpan: " + (result.error?.message ?? "respons database kosong."));
        savedVersion = result.data as unknown as VersionRow;
      }
      setVersions((current) => current.some((item) => item.id === savedVersion.id)
        ? current.map((item) => item.id === savedVersion.id ? savedVersion : item)
        : [...current, savedVersion]);
      setTemplateId(currentId); setVersionId(savedVersion.id);
      setIsCreating(false); setNewRevision(false);
      setMessage("Master template dan draft versi " + savedVersion.nomor_versi + " berhasil disimpan. Nama/kode template mengikuti identitas yang diedit; versi lama dan surat yang sudah terbit tetap utuh.");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Templat belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function publishVersion() {
    if (!versionId || !selectedVersion || selectedVersion.diterbitkan || !templateId) {
      setError("Simpan draft revisi terlebih dahulu sebelum menerbitkannya.");
      return;
    }
    if (!isClassificationValid) {
      setError("Pilih kode klasifikasi aktif dari master sebelum menerbitkan versi.");
      return;
    }
    setPublishing(true); setError(""); setMessage("");
    try {
      // Sinkronkan identitas yang sedang diedit ke master template sebelum
      // versi baru diterbitkan. Surat yang sudah terbit tetap menunjuk versi lama.
      const masterPayload: Row = {
        kode_templat: meta.kode_templat.trim(),
        kode_klasifikasi: meta.kode_klasifikasi.trim().toUpperCase(),
        nama_templat: meta.nama_templat.trim(),
        uraian: meta.uraian.trim() || null,
        aktif: meta.aktif,
      };
      if (!masterPayload.kode_templat || !masterPayload.nama_templat) {
        throw new Error("Kode dan nama master template wajib diisi.");
      }
      const masterResult = await supabase.from("templat_surat").update(masterPayload)
        .eq("id", templateId).eq("desa_id", desaId)
        .select("id,desa_id,jenis_layanan_id,kode_templat,kode_klasifikasi,nama_templat,uraian,aktif,dibuat_pada").single();
      if (masterResult.error || !masterResult.data) {
        throw new Error(masterResult.error?.message ?? "Identitas master template belum berhasil disinkronkan.");
      }
      const updatedTemplate = masterResult.data as unknown as TemplateRow;
      setTemplates((current) => current.map((item) => item.id === updatedTemplate.id ? updatedTemplate : item));

      // Terbitkan isi draft terkini, bukan hanya snapshot saat pertama kali disimpan.
      const generatedHtml = applyLetterUniformTypography(
        applyLetterVerificationLayout(buildLetterHtml(meta, content, layout), "{{qr_verifikasi}}"),
      );
      const persistedLayout: LetterLayout = {
        ...layout,
        allowNonNik: false,
        standardResidentFields: normalizeStandardResidentFields(layout.standardResidentFields),
        customFields: layout.customFields,
        recipientFields: layout.customFields,
      };
      const configPayload: Row = { ...persistedLayout, editor: { content, layout: persistedLayout } };
      const result = await supabase.from("versi_templat_surat").update({
        isi_templat: generatedHtml,
        konfigurasi_tampilan: configPayload,
        diterbitkan: true,
        berlaku_mulai: effectiveDate || todayLocal(),
      }).eq("id", versionId).eq("desa_id", desaId)
        .select("id,desa_id,templat_surat_id,nomor_versi,isi_templat,konfigurasi_tampilan,berlaku_mulai,diterbitkan,dibuat_oleh,dibuat_pada").single();
      if (result.error || !result.data) throw new Error(result.error?.message ?? "Versi belum berhasil diterbitkan.");
      const updated = result.data as unknown as VersionRow;
      setVersions((current) => current.map((item) => item.id === updated.id ? updated : item));
      setMessage("Master template “" + updatedTemplate.nama_templat + "” berhasil disinkronkan. Versi " + updated.nomor_versi + " berhasil diterbitkan; versi sebelumnya dan arsip surat tetap tersimpan.");
      router.refresh();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Versi belum dapat diterbitkan.");
    } finally {
      setPublishing(false);
    }
  }

  async function toggleActive() {
    if (!selectedTemplate) return;
    setSaving(true); setError("");
    try {
      const result = await supabase.from("templat_surat").update({ aktif: !selectedTemplate.aktif })
        .eq("id", selectedTemplate.id).eq("desa_id", desaId).select("id").single();
      if (result.error || !result.data) throw new Error(result.error?.message ?? "Status templat belum berubah.");
      setTemplates((current) => current.map((item) => item.id === selectedTemplate.id ? { ...item, aktif: !selectedTemplate.aktif } : item));
      setMeta((current) => ({ ...current, aktif: !selectedTemplate.aktif }));
      setMessage(selectedTemplate.aktif ? "Templat dinonaktifkan." : "Templat diaktifkan kembali.");
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Status templat belum dapat diubah.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveTemplate(item: TemplateRow) {
    if (!canArchiveTemplates) {
      setError("Hanya Administrator Sistem yang dapat mengarsipkan template.");
      return;
    }
    const reason = window.prompt(
      "Tuliskan alasan pengarsipan template:\n" + item.nama_templat + " (" + item.kode_templat + ")",
      "Template diganti dengan format yang lebih baru."
    );
    if (reason === null) return;
    if (!reason.trim()) {
      setError("Alasan pengarsipan wajib diisi.");
      return;
    }
    const versionCount = versions.filter((version) => version.templat_surat_id === item.id).length;
    const confirmed = window.confirm(
      "ARSIPKAN TEMPLATE?\n\n" +
      item.nama_templat + " (" + item.kode_templat + ")\n\n" +
      "Template akan dikeluarkan dari daftar yang dapat digunakan untuk membuat surat baru. " +
      versionCount + " versi, seluruh arsip surat, PDF, dan riwayat penandatanganan tetap disimpan. " +
      "Administrator Sistem dapat memulihkannya kembali dari tab Arsip.\n\n" +
      "Lanjutkan?"
    );
    if (!confirmed) return;

    setSaving(true); setError(""); setMessage("");
    try {
      const result = await supabase.rpc("arsipkan_templat_surat", {
        p_templat_id: item.id,
        p_alasan: reason.trim(),
      });
      if (result.error) throw new Error(result.error.message);

      setTemplates((current) => current.map((template) => template.id === item.id
        ? {
          ...template,
          aktif_sebelum_diarsipkan: template.aktif,
          aktif: false,
          diarsipkan_pada: new Date().toISOString(),
          alasan_pengarsipan: reason.trim(),
        }
        : template));

      if (templateId === item.id) {
        try { window.localStorage.removeItem(storageKey); } catch { /* local draft is optional */ }
        startNewTemplate();
      }
      setMessage("Template " + item.nama_templat + " berhasil diarsipkan. Versi dan arsip surat tetap utuh.");
      router.refresh();
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : "Template belum dapat diarsipkan.");
    } finally {
      setSaving(false);
    }
  }

  async function restoreTemplate(item: TemplateRow) {
    if (!canArchiveTemplates) {
      setError("Hanya Administrator Sistem yang dapat memulihkan template.");
      return;
    }
    const confirmed = window.confirm(
      "PULIHKAN TEMPLATE?\n\n" + item.nama_templat + " (" + item.kode_templat + ")\n\n" +
      "Template akan kembali ke daftar milik desa. Status aktif sebelumnya akan dipulihkan.\n\nLanjutkan?"
    );
    if (!confirmed) return;

    setSaving(true); setError(""); setMessage("");
    try {
      const result = await supabase.rpc("pulihkan_templat_surat", { p_templat_id: item.id });
      if (result.error) throw new Error(result.error.message);

      setTemplates((current) => current.map((template) => template.id === item.id
        ? {
          ...template,
          aktif: Boolean(template.aktif_sebelum_diarsipkan),
          aktif_sebelum_diarsipkan: null,
          diarsipkan_pada: null,
          diarsipkan_oleh: null,
          alasan_pengarsipan: null,
        }
        : template));
      setMessage("Template " + item.nama_templat + " berhasil dipulihkan.");
      setLibraryTab("saved");
      router.refresh();
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : "Template belum dapat dipulihkan.");
    } finally {
      setSaving(false);
    }
  }

  function clearLocalDraft() {
    const confirmed = window.confirm("Hapus cadangan formulir yang tersimpan di browser ini? Data yang sudah tersimpan di Supabase tidak akan dihapus.");
    if (!confirmed) return;
    try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ }
    setMessage("Cadangan formulir lokal dihapus. Data tersimpan di Supabase tetap aman.");
  }

  function exportPreviewPdf() {
    setExporting(true);
    setError("");
    try {
      printLetterDocument({
        html: previewDocument,
        title: meta.nama_templat || content.heading || "Surat Desa",
        fitOnePage: layout.fitOnePage,
        orientation: layout.orientation,
        onStarted: () => setExporting(false),
        onError: (printError) => {
          setError(printError.message);
          setExporting(false);
        },
      });
    } catch (printError) {
      setError(printError instanceof Error ? printError.message : "PDF belum dapat disiapkan.");
      setExporting(false);
    }
  }
  const steps = [
    { title: "Identitas surat", description: "Nama dan jenis surat" },
    { title: "Isi surat", description: "Kalimat dan data warga" },
    { title: "Kop & tanda tangan", description: "Identitas resmi desa" },
    { title: "Pratinjau", description: "Periksa dan simpan" },
  ];
  const selectedService = services.find((service) => service.id === meta.jenis_layanan_id);
  const residentFieldCategories = Array.from(new Set(layout.standardResidentFields.map((field) => field.category)));
  const customFieldCategories = Array.from(new Set(layout.customFields.map((field) => field.category)));
  const enabledAddressFields = layout.standardResidentFields.filter((field) => STANDARD_ADDRESS_KEYS.has(field.key) && field.enabled);
  const insertableFields = [
    ...layout.standardResidentFields.filter((field) => field.enabled && !STANDARD_ADDRESS_KEYS.has(field.key)).map((field) => ({ key: field.key, label: field.label, order: field.order })),
    ...(enabledAddressFields.length ? [{ key: "alamat_lengkap", label: "Alamat lengkap", order: Math.min(...enabledAddressFields.map((field) => field.order)) }] : []),
    ...layout.customFields.filter((field) => field.enabled).map((field) => ({ key: field.key, label: field.label, order: field.order })),
  ].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "id"));
  const pageIntro = isCreating ? "Pilih format baku atau susun surat baru dengan field yang terarah." : "Kelola format baku dan templat yang telah disesuaikan oleh desa.";

  return (
    <div className="bj-letter-wizard">
      <header className="bj-wizard-top">
        <div className="bj-wizard-title">
          <span className="bj-eyebrow"><i /> PENGELOLAAN DOKUMEN RESMI DESA</span>
          <h1>Templat Surat</h1>
          <p>{pageIntro}</p>
        </div>
        <div className="bj-wizard-top__actions">
          <button type="button" className="bj-wizard-button bj-wizard-button--light" onClick={clearLocalDraft}><Trash2 size={17} /> Hapus cadangan</button>
          <button type="button" className="bj-wizard-button bj-wizard-button--primary" onClick={startNewTemplate}><FilePlus2 size={18} /> Buat templat baru</button>
        </div>
      </header>

      <section className="bj-template-guide">
        <div><span className="bj-eyebrow">FUNGSI HALAMAN INI</span><strong>Kelola format baku surat, bukan membuat surat untuk satu warga.</strong><p>Hubungkan setiap template ke jenis pelayanan yang benar agar saat petugas membuat surat dari permohonan, sistem hanya menawarkan format yang sesuai.</p></div>
        <div className="bj-template-guide__steps">
          <span><b>1</b> Pilih atau buat template</span>
          <span><b>2</b> Hubungkan ke jenis pelayanan</span>
          <span><b>3</b> Susun dan simpan sebagai draf</span>
          <span><b>4</b> Periksa isi, lalu terbitkan versi</span>
        </div>
        <p className="bj-template-guide__foot">Template yang sudah diterbitkan tidak diedit langsung. Gunakan <strong>Buat revisi</strong> agar versi lama tetap tersimpan; setelah redaksi diperiksa dan disetujui, terbitkan versi baru. Untuk membuat surat warga, gunakan menu <Link href="/perangkat/surat-arsip/buat">Buat Surat</Link>.</p>
      </section>

      <div className="bj-wizard-layout">
        <aside className="bj-wizard-library">
          <div className="bj-wizard-library__heading"><div><strong>Perpustakaan surat</strong><small>Format baku dan milik desa</small></div><span>{LETTER_PRESETS.length + templates.length}</span></div>
          <TabList className="bj-wizard-library__tabs" label="Kategori perpustakaan surat">
            <Tab active={libraryTab === "standard"} badge={LETTER_PRESETS.length} onClick={() => { setLibraryTab("standard"); setLibraryPage(1); }}>Format baku</Tab>
            <Tab active={libraryTab === "saved"} badge={activeTemplates.length} onClick={() => { setLibraryTab("saved"); setLibraryPage(1); }}>Milik desa</Tab>
            {canArchiveTemplates && <Tab active={libraryTab === "archived"} badge={archivedTemplates.length} onClick={() => { setLibraryTab("archived"); setLibraryPage(1); }}>Arsip</Tab>}
          </TabList>
          {libraryTab === "standard" ? <>
            <div className="bj-wizard-library__filter">
              <select value={presetCategory} onChange={(e) => setPresetCategory(e.target.value)} aria-label="Filter kategori template baku">
                {LETTER_PRESET_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
              <small>Pilih format untuk menyalinnya menjadi draft yang dapat disesuaikan.</small>
            </div>
            <div className="bj-wizard-library__list bj-wizard-library__list--presets">
              {LETTER_PRESETS.filter((item) => presetCategory === "Semua" || item.category === presetCategory).map((item) => (
                <button type="button" key={item.id} className={"bj-wizard-template" + (activePreset?.id === item.id ? " is-selected" : "")} onClick={() => applyBuiltInPreset(item)}>
                  <span className="bj-wizard-template__icon"><FileText size={18} /></span>
                  <span className="bj-wizard-template__text"><strong>{item.name}</strong><small>{item.category} · {item.code}</small></span>
                  <i className={activePreset?.id === item.id ? "is-active" : ""} />
                </button>
              ))}
            </div>
          </> : libraryTab === "saved" ? <>
            {activeTemplates.length > 0 && renderLibraryPagination("top")}
            <div className="bj-wizard-library__list">
              {activeTemplates.length === 0 ? (
                <div className="bj-wizard-library__empty"><FileText size={25} /><strong>Belum ada templat milik desa</strong><span>Pilih format baku, sesuaikan, lalu simpan sebagai templat desa.</span></div>
              ) : pagedSavedTemplates.map((item) => (
                <div className="bj-wizard-saved-template" key={item.id}>
                  <button type="button" className={"bj-wizard-template" + (item.id === templateId && !isCreating ? " is-selected" : "")} onClick={() => applyTemplate(item)}>
                    <span className="bj-wizard-template__icon"><FileText size={18} /></span>
                    <span className="bj-wizard-template__text"><strong>{item.nama_templat}</strong><small>{item.kode_templat} · Klasifikasi: {item.kode_klasifikasi}</small><small>Hubungan layanan diatur melalui Multi Master Template</small><small>{versions.some((version) => version.templat_surat_id === item.id && version.diterbitkan) ? "Sudah memiliki versi terbit" : "Draf · perlu diperiksa dan diterbitkan"}</small></span>
                    <i className={item.aktif ? "is-active" : ""} />
                  </button>
                  {canArchiveTemplates && <button
                    type="button"
                    className="bj-wizard-template-delete"
                    title={"Arsipkan template " + item.nama_templat}
                    aria-label={"Arsipkan template " + item.nama_templat}
                    onClick={() => void archiveTemplate(item)}
                    disabled={saving || publishing || exporting}
                  >
                    <Archive size={15} /><span>Arsipkan</span>
                  </button>}
                </div>
              ))}
              {isCreating && <div className="bj-wizard-new-label"><Plus size={16} /> Templat baru</div>}
            </div>
            {activeTemplates.length > 0 && renderLibraryPagination("bottom")}
          </> : <>
            {archivedTemplates.length > 0 && renderLibraryPagination("top")}
            <div className="bj-wizard-library__list">
              {archivedTemplates.length === 0 ? (
                <div className="bj-wizard-library__empty"><Archive size={25} /><strong>Arsip template masih kosong</strong><span>Template yang diarsipkan akan muncul di sini dan dapat dipulihkan.</span></div>
              ) : pagedArchivedTemplates.map((item) => (
                <div className="bj-wizard-saved-template" key={item.id}>
                  <div className="bj-wizard-template">
                    <span className="bj-wizard-template__icon"><Archive size={18} /></span>
                    <span className="bj-wizard-template__text"><strong>{item.nama_templat}</strong><small>{item.kode_templat}</small><small>Diarsipkan {item.diarsipkan_pada ? new Date(item.diarsipkan_pada).toLocaleDateString("id-ID") : ""}</small><small>{item.alasan_pengarsipan || "Tidak ada catatan alasan."}</small><small>{versions.filter((version) => version.templat_surat_id === item.id).length} versi dipertahankan</small></span>
                  </div>
                  <button
                    type="button"
                    className="bj-wizard-template-delete"
                    title={"Pulihkan template " + item.nama_templat}
                    aria-label={"Pulihkan template " + item.nama_templat}
                    onClick={() => void restoreTemplate(item)}
                    disabled={saving || publishing || exporting}
                  >
                    <RotateCcw size={15} /><span>Pulihkan</span>
                  </button>
                </div>
              ))}
            </div>
          </>}
          <div className="bj-wizard-library__footer">
            <ShieldCheck size={17} />
            <span>{canArchiveTemplates ? "Hanya Administrator Sistem yang dapat mengarsipkan dan memulihkan template. Riwayat surat tetap disimpan." : "Pengelolaan template tersedia untuk peran yang berwenang; pengarsipan hanya dapat dilakukan Administrator Sistem."}</span>
          </div>
        </aside>

        <main className="bj-wizard-main">
          <nav className="bj-wizard-steps" aria-label="Langkah pembuatan templat">
            {steps.map((item, index) => (
              <button type="button" key={item.title} className={"bj-wizard-step" + (step === index ? " is-current" : "") + (step > index ? " is-done" : "")} onClick={() => { setError(""); setStep(index); }}>
                <span className="bj-wizard-step__number">{step > index ? <Check size={17} /> : index + 1}</span>
                <span className="bj-wizard-step__copy"><strong>{item.title}</strong><small>{item.description}</small></span>
              </button>
            ))}
          </nav>

          <section className="bj-wizard-card">
            {step === 0 && <>
              <div className="bj-wizard-section-heading"><span className="bj-wizard-section-icon"><FileText size={21} /></span><div><h2>Identitas format surat</h2><p>Tentukan nama dan jenis surat agar mudah ditemukan oleh petugas.</p></div></div>
              <div className="bj-wizard-form-grid">
                <Field label="Nama templat *" hint="Contoh: Surat Keterangan Domisili" wide>
                  <input value={meta.nama_templat} onChange={(e) => setMeta((v) => ({ ...v, nama_templat: e.target.value }))} placeholder="Tuliskan nama yang mudah dipahami" disabled={isPublished} />
                </Field>
                <Field label="Kode templat *" hint="Kode administrasi internal untuk membedakan format surat.">
                  <input value={meta.kode_templat} onChange={(e) => setMeta((v) => ({ ...v, kode_templat: e.target.value.toUpperCase() }))} placeholder="Contoh: BA-001" disabled={isPublished} />
                </Field>
                <div className="bj-classification-picker-wrap">
                  <ClassificationPicker
                    value={meta.kode_klasifikasi}
                    onChange={(kode) => setMeta((current) => ({ ...current, kode_klasifikasi: kode }))}
                    classifications={classifications}
                    initialFavorites={initialFavorites}
                    desaId={desaId}
                    penggunaId={penggunaId}
                    disabled={isPublished}
                  />
                </div>
                <Field label="Judul yang tampil pada surat" hint="Judul resmi yang dicetak di tengah surat.">
                  <input value={content.heading} onChange={(e) => updateContent("heading", e.target.value.toUpperCase())} placeholder="SURAT KETERANGAN" disabled={isPublished} />
                </Field>
                <Field label="Perihal surat" hint="Ringkasan tujuan surat, ditampilkan di bagian perihal."><input value={content.perihal} onChange={(e) => updateContent("perihal", e.target.value)} placeholder="Keterangan Domisili" disabled={isPublished} /></Field>
                <Field label="Sifat surat"><select value={content.sifat} onChange={(e) => updateContent("sifat", e.target.value)} disabled={isPublished}><option>Biasa</option><option>Penting</option><option>Segera</option><option>Rahasia</option></select></Field>
                <Field label="Lampiran"><input value={content.lampiran} onChange={(e) => updateContent("lampiran", e.target.value)} placeholder="- / 1 berkas" disabled={isPublished} /></Field>
                <div className="bj-wizard-field bj-wizard-field--wide">
                  <span className="bj-wizard-field__label">Penggunaan pada layanan</span>
                  <p className="bj-muted">Hubungkan Master Template ini ke satu atau beberapa jenis layanan melalui menu <strong>Pelayanan → Multi Master Template</strong>. Pengaturan hubungan tidak lagi dilakukan dari Master Template agar satu layanan dapat menggunakan banyak dokumen.</p>
                </div>
                <Field label="Keterangan penggunaan" hint="Petunjuk singkat bagi petugas, tidak dicetak pada surat." wide>
                  <textarea rows={3} value={meta.uraian} onChange={(e) => setMeta((v) => ({ ...v, uraian: e.target.value }))} placeholder="Contoh: Digunakan untuk warga yang membutuhkan surat keterangan domisili." disabled={isPublished} />
                </Field>
                <label className="bj-wizard-toggle"><input type="checkbox" checked={meta.aktif} onChange={(e) => setMeta((v) => ({ ...v, aktif: e.target.checked }))} disabled={isPublished} /><span><strong>Templat aktif</strong><small>Dapat dipilih saat memproses pelayanan warga.</small></span></label>
                <label className="bj-wizard-toggle"><input type="checkbox" checked={layout.requiresResident} onChange={(e) => updateLayout("requiresResident", e.target.checked)} disabled={isPublished} /><span><strong>Wajib memilih data penduduk</strong><small>Matikan untuk dokumen umum seperti berita acara rapat, aset, pemeriksaan, mediasi, atau kejadian.</small></span></label>
              </div>

              <section className="bj-wizard-extra-section">
                <div className="bj-wizard-extra-section__heading">
                  <strong>Alamat tujuan surat (opsional)</strong>
                  <small>Tambahkan blok “Kepada Yth.” setelah Nomor, Perihal, dan Lampiran pada dokumen.</small>
                </div>
                <label className="bj-wizard-toggle">
                  <input type="checkbox" checked={content.showRecipientAddress} onChange={(e) => updateContent("showRecipientAddress", e.target.checked)} disabled={isPublished} />
                  <span><strong>Cantumkan alamat tujuan / Kepada Yth.</strong><small>Blok ini tidak ditampilkan apabila opsi tidak dicentang.</small></span>
                </label>
                {content.showRecipientAddress && <div className="bj-wizard-extra-grid">
                  <Field label="Surat ditujukan kepada *" wide>
                    <select value={content.recipientAddressType} onChange={(e) => updateContent("recipientAddressType", e.target.value as LetterRecipientAddressType)} disabled={isPublished}>
                      <option value="disdukcapil">Kepala Dinas Kependudukan dan Pencatatan Sipil (Disdukcapil)</option>
                      <option value="kelurahan">Kepala Kelurahan</option>
                      <option value="desa">Kepala Desa</option>
                      <option value="lainnya">Pejabat / instansi lainnya</option>
                    </select>
                  </Field>
                  {content.recipientAddressType !== "disdukcapil" && <Field
                    label={content.recipientAddressType === "lainnya" ? "Nama jabatan / instansi tujuan *" : "Nama kelurahan / desa tujuan *"}
                    hint={content.recipientAddressType === "lainnya" ? "Contoh: Kepala Kantor Kecamatan Sekayu." : "Tuliskan nama wilayah tujuan setelah jabatan."}
                    wide
                  >
                    <input value={content.recipientAddressName} onChange={(e) => updateContent("recipientAddressName", e.target.value)} placeholder={content.recipientAddressType === "lainnya" ? "Nama jabatan atau instansi" : "Contoh: Sekayu"} disabled={isPublished} />
                  </Field>}
                  <Field label="Lokasi tujuan" hint="Teks setelah baris “di –”.">
                    <input value={content.recipientAddressLocation} onChange={(e) => updateContent("recipientAddressLocation", e.target.value)} placeholder="Tempat" disabled={isPublished} />
                  </Field>
                </div>}
              </section>

              <section className="bj-wizard-extra-section">
                <div className="bj-wizard-extra-section__heading">
                  <strong>Tembusan surat (opsional)</strong>
                  <small>Daftar tembusan dicetak di bagian bawah dokumen, setelah blok tanda tangan.</small>
                </div>
                <label className="bj-wizard-toggle">
                  <input type="checkbox" checked={content.showCopies} onChange={(e) => updateContent("showCopies", e.target.checked)} disabled={isPublished} />
                  <span><strong>Cantumkan tembusan surat</strong><small>Aktifkan lalu masukkan satu tujuan tembusan pada setiap baris.</small></span>
                </label>
                {content.showCopies && <Field label="Diteruskan sebagai tembusan kepada *" hint="Satu penerima per baris. Daftar akan dicetak dengan nomor urut." wide>
                  <textarea rows={4} value={content.copyRecipients.join("\n")} onChange={(e) => updateContent("copyRecipients", e.target.value.split(/\r?\n/))} placeholder={"Contoh:\nCamat Sekayu\nArsip"} disabled={isPublished} />
                </Field>}
              </section>

              {selectedService && <div className="bj-wizard-info"><Info size={17} /><span>Terhubung ke layanan <strong>{selectedService.nama_layanan}</strong>.</span></div>}
            </>}

            {step === 1 && <>
              <div className="bj-wizard-section-heading"><span className="bj-wizard-section-icon"><FileText size={21} /></span><div><h2>Susun isi surat</h2><p>Setiap paragraf memiliki kolom sendiri. Tambahkan paragraf seperlunya tanpa menulis seluruh surat dalam satu kotak panjang.</p></div></div>
              {activePreset?.legalNotice && <div className="bj-wizard-legal-note"><Info size={17} /><span><strong>Format produk hukum khusus.</strong> {activePreset.legalNotice}</span></div>}
              <div className="bj-wizard-style-panel">
                <div className="bj-wizard-style-panel__heading"><strong>Pengaturan tipografi dokumen</strong><small>Pilihan ini diterapkan pada seluruh isi surat.</small></div>
                <div className="bj-wizard-style-grid">
                  <Field label="Jenis huruf" hint="Ditetapkan seragam untuk seluruh template surat."><input value="Liberation Serif" readOnly aria-label="Jenis huruf Liberation Serif" /></Field>
                  <Field label="Ukuran huruf" hint="Dikunci seragam untuk seluruh isi utama surat."><input value="12 pt" readOnly aria-label="Ukuran huruf 12 pt" /></Field>
                  <Field label="Jarak baris" hint="Diterapkan sama pada template, pratinjau, dan cetak."><input value="Rapat · 1,20" readOnly aria-label="Jarak baris 1,20" /></Field>
                  <Field label="Jarak antarparagraf" hint="Jarak rapat dan seragam."><input value="3 pt" readOnly aria-label="Jarak antarparagraf 3 pt" /></Field>
                  <Field label="Perataan teks"><select value={layout.textAlign} onChange={(e) => updateLayout("textAlign", e.target.value as LetterLayout["textAlign"])} disabled={isPublished}><option value="justify">Rata kiri-kanan</option><option value="left">Rata kiri</option></select></Field>
                </div>
                <p className="bj-wizard-style-panel__note">Liberation Serif 12 pt dengan bobot huruf lebih ringan digunakan seragam mulai nomor surat, judul, metadata, identitas, isi, hingga tanda tangan. Jarak baris 1,20 dan antarparagraf 3 pt. Footer memakai Liberation Serif 7 pt. Aturan yang sama berlaku pada pratinjau template, pratinjau cetak, dan PDF.</p>
              </div>
              <div className="bj-wizard-writing-grid">
                <ParagraphEditor title="1. Kalimat pembuka" hint="Satu kotak untuk satu paragraf pembuka. Sisipkan field tepat pada posisi kursor bila diperlukan." items={content.openingParagraphs} disabled={isPublished} onChange={(index, value) => updateParagraphList("openingParagraphs", index, value)} onAdd={() => addParagraph("openingParagraphs")} onRemove={(index) => removeParagraph("openingParagraphs", index)} insertableFields={insertableFields} onInsertField={(index, key, cursor) => insertTokenIntoParagraph("openingParagraphs", index, key, cursor)} />
                <div className="bj-wizard-subsection">
                  <div><strong>2. Blok identitas pada surat</strong><small>Pilih data yang dicetak sebagai tabel identitas. Pengaturan ini terpisah dari urutan field formulir pelayanan pada bagian Data Kependudukan di bawah.</small></div>
                  <label className="bj-wizard-toggle bj-wizard-toggle--inline"><input type="checkbox" checked={content.showResidentData} onChange={(e) => updateContent("showResidentData", e.target.checked)} disabled={isPublished} /><span><strong>Tampilkan identitas penduduk</strong></span></label>
                  {content.showResidentData && <div className="bj-wizard-check-grid">{RESIDENT_FIELDS.map((field) => <label key={field.key} className="bj-wizard-check"><input type="checkbox" checked={content.residentFields.includes(field.key)} onChange={() => toggleResidentField(field.key)} disabled={isPublished} /><span>{field.label}</span></label>)}</div>}
                  <small className="bj-wizard-field-hint">Identitas asli akan diisi ketika surat diproses. Nilai contoh pada pratinjau bukan data warga sebenarnya.</small>
                  <div className="bj-wizard-extra-section">
                    <strong>Blok identitas multipihak (opsional)</strong>
                    <small>Susun identitas dan paragraf penghubung. Jika aktif, blok ini menggantikan tabel identitas tunggal di atas.</small>
                    {(content.partyIdentityBlocks ?? []).map((block, index, blocks) => {
                      const update = (patch: Partial<typeof block>) => updatePartyIdentityBlocks(blocks.map((item) => item.id === block.id ? { ...item, ...patch } : item));
                      return <article key={block.id} className="bj-wizard-extra-section">
                        <Field label="Label pihak"><input value={block.label} disabled={isPublished} onChange={(e) => update({ label: e.target.value })} /></Field>
                        <Field label="Sumber identitas"><select value={block.source} disabled={isPublished} onChange={(e) => update({ source: e.target.value as typeof block.source })}><option value="pemohon">Pemohon (otomatis)</option><option value="pihak_lain">Ditentukan saat pengajuan (pemohon / pihak lain)</option></select></Field>
                        <div className="bj-wizard-check-grid">{RESIDENT_FIELDS.map((field) => <label key={field.key} className="bj-wizard-check"><input type="checkbox" checked={block.fields.includes(field.key)} disabled={isPublished} onChange={() => update({ fields: block.fields.includes(field.key) ? block.fields.filter((key) => key !== field.key) : [...block.fields, field.key] })}/>{field.label}</label>)}</div>
                        <label className="bj-wizard-check"><input type="checkbox" disabled={isPublished || !block.fields.includes("nama_penduduk") || (!layout.signatureBlocks.some(item => item.identityBlockId === block.id) && layout.signatureBlocks.length >= 6)} checked={layout.signatureBlocks.some(item => item.identityBlockId === block.id)} onChange={event => {
                          const checked = event.target.checked;
                          setLayout(current => ({ ...current, showSignature: checked || current.showSignature, signatureBlocks: checked ? [...current.signatureBlocks, { id: crypto.randomUUID(), sumber: "pihak_lain", label: block.label, jabatan: "", nameToken: "", titleToken: "", slot: "", identityBlockId: block.id }] : current.signatureBlocks.filter(item => item.identityBlockId !== block.id) }));
                        }}/>Ikut menandatangani</label>
                        <Field label="Paragraf penghubung setelah identitas" wide><textarea rows={3} value={block.connector} disabled={isPublished} onChange={(e) => update({ connector: e.target.value })}/></Field>
                        <button type="button" disabled={isPublished || index === 0} onClick={() => { const next = [...blocks]; [next[index-1], next[index]] = [next[index], next[index-1]]; updatePartyIdentityBlocks(next); }}>Naik</button>
                        <button type="button" disabled={isPublished || index === blocks.length-1} onClick={() => { const next = [...blocks]; [next[index+1], next[index]] = [next[index], next[index+1]]; updatePartyIdentityBlocks(next); }}>Turun</button>
                        <button type="button" disabled={isPublished} onClick={() => updatePartyIdentityBlocks(blocks.filter((item) => item.id !== block.id))}>Hapus blok</button>
                      </article>;
                    })}
                    <button type="button" className="bj-wizard-button bj-wizard-button--light" disabled={isPublished || (content.partyIdentityBlocks?.length ?? 0) >= 6} onClick={() => {
                      const blocks = content.partyIdentityBlocks ?? [];
                      updatePartyIdentityBlocks([...blocks, { id: "party_" + crypto.randomUUID().replaceAll("-", "").slice(0, 12), label: "Pihak " + (blocks.length + 1), source: "pihak_lain", fields: ["nama_penduduk", "nik", "pekerjaan", "alamat_lengkap"], connector: "" }]);
                    }}>+ Tambah blok identitas pihak</button>
                  </div>
                </div>
                <section className="bj-recipient-field-builder">
                  <header><div><span className="bj-eyebrow">DATA KEPENDUDUKAN</span><strong>Field standar Disdukcapil</strong><small>Aktifkan data yang diperlukan pada formulir. Data wilayah dipilih melalui referensi alamat Indonesia; jalan, RT, RW, dan dusun diketik manual dalam satu kelompok alamat.</small></div><span>{layout.standardResidentFields.filter((field) => field.enabled && !STANDARD_ADDRESS_KEYS.has(field.key)).length + (layout.standardResidentFields.some((field) => STANDARD_ADDRESS_KEYS.has(field.key) && field.enabled) ? 1 : 0)} aktif</span></header>
                  {residentFieldCategories.map((category) => <div className="bj-recipient-field-category" key={category}>
                    <h4>{category}</h4>
                    <div className="bj-recipient-field-list">
                      {category === "Alamat" && <article key="alamat-lengkap">
                        <label className="bj-wizard-check"><input type="checkbox" checked={layout.standardResidentFields.some((field) => STANDARD_ADDRESS_KEYS.has(field.key) && field.enabled)} onChange={(event) => updateStandardAddressGroup({ enabled: event.target.checked, required: false })} disabled={isPublished} /><span><strong>Alamat lengkap</strong><small>{"{{alamat_lengkap}}"} · Wilayah API Indonesia + nama jalan, RT, RW, dan dusun manual</small></span></label>
                        <label className="bj-recipient-field-required"><input type="checkbox" checked={layout.standardResidentFields.find((field) => field.key === "alamat_wilayah")?.required === true} onChange={(event) => updateStandardAddressGroup({ required: event.target.checked })} disabled={isPublished || !layout.standardResidentFields.some((field) => STANDARD_ADDRESS_KEYS.has(field.key) && field.enabled)} /> Wajib</label>
                        <label className="bj-recipient-field-order">Urutan formulir <input type="number" min="0" max="9999" value={layout.standardResidentFields.find((field) => field.key === "alamat_wilayah")?.order ?? 120} onChange={(event) => updateStandardAddressGroup({ order: Number(event.target.value) || 0 })} disabled={isPublished} /></label>
                      </article>}
                      {layout.standardResidentFields.filter((field) => field.category === category && !STANDARD_ADDRESS_KEYS.has(field.key)).map((field) => <article key={field.key}>
                        <label className="bj-wizard-check"><input type="checkbox" checked={field.enabled} onChange={(event) => updateStandardResidentField(field.key, { enabled: event.target.checked, required: event.target.checked ? field.required : false })} disabled={isPublished} /><span><strong>{field.label}</strong><small>{"{{" + field.key + "}}"} · {field.type === "date" ? "Tanggal" : field.type === "scroll_select" ? "Pilihan standar" : "Teks"}</small></span></label>
                        <label className="bj-recipient-field-required"><input type="checkbox" checked={field.required} onChange={(event) => updateStandardResidentField(field.key, { required: event.target.checked, enabled: event.target.checked || field.enabled })} disabled={isPublished || !field.enabled} /> Wajib</label>
                        <label className="bj-recipient-field-order">Urutan formulir <input type="number" min="0" max="9999" value={field.order} onChange={(event) => updateStandardResidentField(field.key, { order: Number(event.target.value) || 0 })} disabled={isPublished} /></label>
                      </article>)}
                    </div>
                  </div>)}
                </section>

                <section className="bj-recipient-field-builder">
                  <header><div><span className="bj-eyebrow">FIELD TAMBAHAN PELAYANAN</span><strong>Tambah Kategori / Field Baru</strong><small>Buat pertanyaan khusus yang harus diisi pemohon, seperti {"{{berat_badan_bayi}}"} atau {"{{asal_instansi}}"}.</small></div><span>{layout.customFields.filter((field) => field.enabled).length} aktif</span></header>
                  {customFieldCategories.map((category) => <div className="bj-recipient-field-category" key={category}>
                    <h4>{category}</h4>
                    <div className="bj-recipient-field-list">
                      {layout.customFields.filter((field) => field.category === category).sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "id")).map((field) => <article key={field.id}>
                        <label className="bj-wizard-check"><input type="checkbox" checked={field.enabled} onChange={(event) => updateCustomRecipientField(field.key, { enabled: event.target.checked })} disabled={isPublished} /><span><strong>{field.label}</strong><small>{"{{" + field.key + "}}"} · {field.type}</small></span></label>
                        <label className="bj-recipient-field-required"><input type="checkbox" checked={field.required} onChange={(event) => updateCustomRecipientField(field.key, { required: event.target.checked, enabled: event.target.checked || field.enabled })} disabled={isPublished || !field.enabled} /> Wajib</label>
                        <label className="bj-recipient-field-order">Urutan formulir <input type="number" min="0" max="9999" value={field.order} onChange={(event) => updateCustomRecipientField(field.key, { order: Number(event.target.value) || 0 })} disabled={isPublished} /></label>
                        <button type="button" className="bj-recipient-field-remove" onClick={() => removeCustomRecipientField(field.key)} disabled={isPublished}>Hapus</button>
                      </article>)}
                    </div>
                  </div>)}
                  <div className="bj-recipient-field-create">
                    <div><strong>Definisikan pertanyaan baru</strong><small>Field ini akan muncul pada formulir pemohon. Urutan tampil di formulir dapat diatur terpisah dari posisinya di dalam surat.</small></div>
                    <div className="bj-wizard-form-grid">
                      <Field label="Nama kategori"><input value={customFieldCategory} onChange={(event) => setCustomFieldCategory(event.target.value)} disabled={isPublished} placeholder="Contoh: Data Kelahiran" /></Field>
                      <Field label="Nama field / label"><input value={customFieldLabel} onChange={(event) => { const value = event.target.value; setCustomFieldLabel(value); setCustomFieldKey(recipientFieldKeyFromLabel(value)); }} disabled={isPublished} placeholder="Contoh: Berat Badan Bayi" /></Field>
                      <Field label="Key variabel (bisa diedit)" hint="Huruf kecil, angka, garis bawah."><input value={customFieldKey} onChange={(event) => setCustomFieldKey(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} disabled={isPublished} placeholder="berat_badan_bayi" /></Field>
                      <Field label="Tipe input"><select value={customFieldType} onChange={(event) => setCustomFieldType(event.target.value as RecipientFieldType)} disabled={isPublished}>
                        <option value="text">Teks singkat</option><option value="textarea">Teks panjang</option><option value="address">Alamat wilayah Indonesia (bertingkat)</option><option value="number">Angka</option><option value="date">Tanggal</option><option value="scroll_select">Dropdown scroll + pencarian</option><option value="checkbox_group">Centang beberapa opsi</option><option value="radio_check">Pilih satu (radio/centang)</option>
                      </select></Field>
                      <Field label="Urutan formulir"><input type="number" min="0" max="9999" value={customFieldOrder} onChange={(event) => setCustomFieldOrder(event.target.value)} disabled={isPublished} /></Field>
                      <label className="bj-wizard-toggle"><input type="checkbox" checked={customFieldRequired} onChange={(event) => setCustomFieldRequired(event.target.checked)} disabled={isPublished} /><span><strong>Wajib diisi</strong><small>Pemohon harus mengisi sebelum mengirim permohonan.</small></span></label>
                      {["scroll_select", "checkbox_group", "radio_check"].includes(customFieldType) && <Field label="Daftar opsi (satu opsi per baris)" wide><textarea rows={4} value={customFieldOptions} onChange={(event) => setCustomFieldOptions(event.target.value)} disabled={isPublished} placeholder={"Contoh:\nOpsi pertama\nOpsi kedua"} /></Field>}
                    </div>
                    {customFieldError && <p className="bj-wizard-alert">{customFieldError}</p>}
                    <button type="button" className="bj-wizard-button bj-wizard-button--primary" onClick={addCustomRecipientField} disabled={isPublished}><Plus size={16} /> Tambahkan field</button>
                  </div>
                  <p className="bj-wizard-field-hint">Untuk menempatkan nilai field pada surat, pilih placeholder dari menu “Sisipkan field” di bawah paragraf pembuka, isi, atau penutup.</p>
                </section>
                <ParagraphEditor title="3. Isi / uraian utama" hint="Buat beberapa paragraf pendek sesuai kebutuhan surat. Placeholder dapat disisipkan di antara kalimat." items={content.bodyParagraphs} disabled={isPublished} onChange={(index, value) => updateParagraphList("bodyParagraphs", index, value)} onAdd={() => addParagraph("bodyParagraphs")} onRemove={(index) => removeParagraph("bodyParagraphs", index)} insertableFields={insertableFields} onInsertField={(index, key, cursor) => insertTokenIntoParagraph("bodyParagraphs", index, key, cursor)} />
                <Field label="Tujuan / keperluan surat" hint="Opsional. Dapat dikosongkan bila tujuan sudah dijelaskan dalam isi utama." wide><input value={content.purpose} onChange={(e) => updateContent("purpose", e.target.value)} placeholder="Surat ini dibuat untuk keperluan ..." disabled={isPublished} /></Field>
                <ParagraphEditor title="4. Kalimat penutup" hint="Satu kotak untuk satu paragraf penutup; bisa ditambah. Placeholder dapat disisipkan di sini juga." items={content.closingParagraphs} disabled={isPublished} onChange={(index, value) => updateParagraphList("closingParagraphs", index, value)} onAdd={() => addParagraph("closingParagraphs")} onRemove={(index) => removeParagraph("closingParagraphs", index)} insertableFields={insertableFields} onInsertField={(index, key, cursor) => insertTokenIntoParagraph("closingParagraphs", index, key, cursor)} />
              </div>
              <div className="bj-wizard-help"><CircleHelp size={18} /><span>Untuk format baku, sesuaikan redaksi dan lampiran dengan persyaratan instansi tujuan. Template mengatur kerangka surat, bukan menggantikan pemeriksaan atau persetujuan pejabat berwenang.</span></div>
            </>}
            {step === 2 && <>
              <div className="bj-wizard-section-heading"><span className="bj-wizard-section-icon"><ShieldCheck size={21} /></span><div><h2>Kop dan penandatangan</h2><p>Logo desa sudah dipasang otomatis di kiri atas kop surat.</p></div></div>
              <div className="bj-wizard-letterhead-preview">
                <Image src={LOGO_PATH} alt="Logo Desa Sukarami" width={96} height={116} priority />
                <div><strong>{layout.government}</strong><b>{layout.district}</b><span>{layout.village}</span><small>{layout.address}</small></div>
              </div>
              <div className="bj-wizard-form-grid">
                <Field label="Nama pemerintah kabupaten"><input value={layout.government} onChange={(e) => updateLayout("government", e.target.value.toUpperCase())} disabled={isPublished} /></Field>
                <Field label="Nama kecamatan"><input value={layout.district} onChange={(e) => updateLayout("district", e.target.value.toUpperCase())} disabled={isPublished} /></Field>
                <Field label="Nama desa"><input value={layout.village} onChange={(e) => updateLayout("village", e.target.value.toUpperCase())} disabled={isPublished} /></Field>
                <Field label="Telepon / email kantor (opsional)"><input value={layout.contact} onChange={(e) => updateLayout("contact", e.target.value)} placeholder="Nomor telepon atau email resmi" disabled={isPublished} /></Field>
                <Field label="Alamat kantor desa" wide><textarea rows={2} value={layout.address} onChange={(e) => updateLayout("address", e.target.value)} disabled={isPublished} /></Field>
              </div>
              <div className="bj-wizard-divider" />
              <div className="bj-wizard-form-grid">
                <Field label="Tempat penandatanganan"><input value={layout.signatureLocation} onChange={(e) => updateLayout("signatureLocation", e.target.value)} disabled={isPublished} /></Field>
                <label className="bj-wizard-toggle"><input type="checkbox" checked={layout.showSignature} onChange={(e) => updateLayout("showSignature", e.target.checked)} disabled={isPublished} /><span><strong>Tampilkan blok tanda tangan</strong><small>Aktifkan untuk mengatur satu atau lebih pihak yang membubuhkan tanda tangan pada dokumen.</small></span></label>
              </div>

              <section className="bj-signature-builder">
                <div className="bj-signature-builder__heading">
                  <div><strong>Pihak-pihak yang menandatangani</strong><small>Urutan di sini menjadi urutan blok tanda tangan di PDF final.</small></div>
                  <span>{layout.signatureBlocks.length} pihak</span>
                </div>
                {layout.signatureBlocks.map((block, index) => (
                  <article className="bj-signature-builder__item" key={block.id}>
                    <div className="bj-signature-builder__item-head">
                      <div><strong>{index + 1}. {block.label}</strong><small>{block.sumber === "pemohon" ? "Nama diambil dari identitas pemohon" : block.sumber === "pihak_lain" ? "Nama pihak diminta pada formulir /pelayanan" : "Pejabat Pemerintah Desa"}</small></div>
                      <button type="button" className="bj-signature-builder__remove" onClick={() => removeSignatureBlock(block.id)} disabled={isPublished}>Hapus</button>
                    </div>
                    <div className="bj-wizard-form-grid">
                      <Field label="Label pihak"><input value={block.label} onChange={(event) => updateSignatureBlock(block.id, { label: event.target.value })} disabled={isPublished} placeholder="Contoh: Pihak Kedua" /></Field>
                      {block.sumber === "pihak_lain" ? (
                        <div className="bj-signature-builder__generated-field">
                          <strong>Nama pihak diisi oleh warga</strong>
                          <small>Label yang Anda tulis di atas akan dicetak satu kali. Nama pihak akan diminta otomatis pada /pelayanan.</small>
                        </div>
                      ) : block.sumber === "pemohon" ? (
                        <div className="bj-signature-builder__generated-field">
                          <strong>Identitas pemohon</strong>
                          <small>Nama penanda tangan akan diambil dari profil pemohon / data pemohon yang dikirim.</small>
                        </div>
                      ) : (
                        <Field label="Nama tercetak (opsional)"><input value={block.namaTetap ?? ""} onChange={(event) => updateSignatureBlock(block.id, { namaTetap: event.target.value, nameToken: event.target.value.trim() ? "" : "nama_kepala_desa" })} disabled={isPublished} placeholder="Kosongkan jika akan diisi oleh data pejabat" /></Field>
                      )}
                    </div>
                  </article>
                ))}
                {layout.showSignature && layout.signatureBlocks.length === 0 && <p className="bj-signature-builder__empty">Belum ada pihak penanda tangan. Tambahkan minimal satu pihak atau nonaktifkan blok tanda tangan.</p>}
                <div className="bj-signature-builder__actions">
                  <button type="button" onClick={() => addSignatureBlock("pejabat_desa")} disabled={isPublished || layout.signatureBlocks.length >= 6}>+ Pejabat Desa</button>
                  <button type="button" onClick={() => addSignatureBlock("pemohon")} disabled={isPublished || layout.signatureBlocks.length >= 6}>+ Pemohon</button>
                  <button type="button" onClick={() => addSignatureBlock("pihak_lain")} disabled={isPublished || layout.signatureBlocks.length >= 6 || layout.signatureBlocks.filter((block) => block.sumber === "pihak_lain").length >= 4}>+ Pihak Lain / Pihak Kesepakatan</button>
                </div>
                <p className="bj-signature-builder__hint">Contoh Berita Acara: Pejabat Desa + Pihak Kesatu + Pihak Kedua. Nama dan jabatan Pihak Kesatu/Kedua otomatis menjadi isian wajib pada formulir pelayanan.</p>
              </section>

              <div className="bj-wizard-form-grid">
                <Field label="Jarak tepi kertas">
                  <select value={layout.marginPreset} onChange={(e) => updateLayout("marginPreset", e.target.value as LetterLayout["marginPreset"])} disabled={isPublished}><option value="normal">Normal (rekomendasi)</option><option value="wide">Lebih lebar</option><option value="compact">Lebih rapat</option></select>
                </Field>
                <Field label="Orientasi kertas">
                  <select value={layout.orientation} onChange={(e) => updateLayout("orientation", e.target.value as LetterLayout["orientation"])} disabled={isPublished}><option value="portrait">Potret</option><option value="landscape">Lanskap</option></select>
                </Field>

                <label className="bj-wizard-toggle bj-wizard-toggle--fit"><input type="checkbox" checked={layout.fitOnePage} onChange={(e) => updateLayout("fitOnePage", e.target.checked)} disabled={isPublished} /><span><strong>Optimalkan agar satu halaman A4</strong><small>Ukuran isi akan diperkecil secara proporsional bila naskah melewati satu lembar.</small></span></label>
              </div>
            </>}

            {step === 3 && <>
              <div className="bj-wizard-section-heading"><span className="bj-wizard-section-icon"><FileCheck2 size={21} /></span><div><h2>Periksa hasil surat</h2><p>Ini contoh tampilan dokumen. Data warga pada contoh bukan data sebenarnya.</p></div></div>
              <div className="bj-wizard-preview-toolbar">
                <div><span className="bj-wizard-preview-dot" /> Pratinjau kertas {layout.orientation === "portrait" ? "A4 potret" : "A4 lanskap"}</div>
                <button type="button" className="bj-wizard-button bj-wizard-button--light" onClick={() => void exportPreviewPdf()} disabled={exporting}><Download size={17} /> {exporting ? "Menyiapkan PDF..." : "Export PDF"}</button>
              </div>
              <div className="bj-wizard-preview-stage"><iframe ref={previewRef} title="Pratinjau surat resmi" sandbox="allow-modals allow-same-origin" srcDoc={previewDocument} /></div>
              <div className="bj-wizard-info"><Sparkles size={17} /><span>Format surat dibentuk otomatis dari kolom yang Anda isi. Tidak ada kode HTML yang perlu diedit.</span></div>
            </>}

            {error && <div className="bj-wizard-alert"><X size={17} /><span>{error}</span></div>}
            {message && <div className="bj-wizard-message"><CheckCircle2 size={17} /><span>{message}</span></div>}

            <footer className="bj-wizard-footer">
              <div className="bj-wizard-footer__status"><ShieldCheck size={17} /><span>{draftReady ? "Draft otomatis tersimpan di browser" : "Memulihkan draft..."}</span></div>
              <div className="bj-wizard-footer__buttons">
                {step > 0 && <button type="button" className="bj-wizard-button bj-wizard-button--light" onClick={previousStep}><ArrowLeft size={17} /> Kembali</button>}
                {step < 3 ? (
                  <button type="button" className="bj-wizard-button bj-wizard-button--primary" onClick={nextStep}>Lanjut <ArrowRight size={17} /></button>
                ) : <>
                  <button
                    type="button"
                    className="bj-wizard-button bj-wizard-button--light"
                    onClick={() => {
                      if (isPublished) {
                        startRevision();
                        setStep(0);
                      } else {
                        setStep(0);
                      }
                    }}
                    disabled={saving || publishing}
                  >
                    {isPublished ? <><Plus size={17} /> Buat revisi versi baru</> : <><History size={17} /> Periksa lagi</>}
                  </button>
                  <button type="button" className="bj-wizard-button bj-wizard-button--primary" onClick={() => void saveTemplate()} disabled={saving || publishing || isPublished}><Save size={17} /> {saving ? "Menyimpan..." : selectedVersion && !newRevision ? "Simpan perubahan" : "Simpan sebagai draft"}</button>
                  {selectedVersion && !selectedVersion.diterbitkan && !newRevision && <button type="button" className="bj-wizard-button bj-wizard-button--publish" onClick={() => void publishVersion()} disabled={saving || publishing}><CheckCircle2 size={17} /> {publishing ? "Menerbitkan..." : "Terbitkan versi"}</button>}
                </>}
              </div>
            </footer>
          </section>

          <div className="bj-wizard-bottomline">
            <div className="bj-wizard-version">
              <History size={17} />
              {templateVersions.length > 0 ? <>
                <span>Riwayat versi</span>
                <select value={versionId ?? ""} onChange={(e) => chooseVersion(e.target.value)}>
                  <option value="">Versi {nextVersionNumber} (draft baru)</option>
                  {templateVersions.map((version) => <option key={version.id} value={version.id}>Versi {version.nomor_versi} · {version.diterbitkan ? "Diterbitkan" : "Draft"}</option>)}
                </select>
              </> : <span>Belum ada versi tersimpan</span>}
              {selectedVersion?.diterbitkan && !newRevision && <span className="bj-wizard-published"><ShieldCheck size={14} /> Versi terkunci</span>}
            </div>
            {selectedTemplate && <button type="button" className="bj-wizard-text-action" onClick={() => void toggleActive()} disabled={saving || isPublished}>{selectedTemplate.aktif ? "Nonaktifkan templat" : "Aktifkan templat"}</button>}
            {selectedTemplate && <button type="button" className="bj-wizard-text-action" onClick={startRevision} disabled={newRevision}><Plus size={15} /> Buat revisi</button>}
          </div>
          <div className="bj-wizard-security"><ShieldCheck size={16} /><span>Templat dan versi disimpan di Supabase. Administrator Sistem dapat mengarsipkan dan memulihkan template; arsip surat, PDF, versi, serta riwayat penandatanganan tetap tersimpan. Sekretaris Desa dan Kasi Pemerintahan mengelola template aktif tanpa hak pengarsipan. Draft lokal hanya cadangan isian pada browser.</span></div>
        </main>
      </div>
    </div>
  );
}
