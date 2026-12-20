"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Download, FileCheck2,
  FilePlus2, FileText, Printer, Search, ShieldCheck, UserRound, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AddressIndonesiaField } from "@/components/ui/alamat-indonesia-field";
import { AlamatLengkapField } from "@/components/ui/alamat-lengkap-field";
import { Tab, TabList } from "@/components/ui/tabs";
import { formatFullAddress, isCompleteRegionAddress, parseRegionAddress } from "@/lib/perangkat/alamat-wilayah";
import { printLetterDocument, type LetterPrintOrientation } from "@/lib/perangkat/letter-print";
import { applyLetterUniformTypography, applyLetterVerificationLayout, LETTER_PREVIEW_QR_MARKUP } from "@/lib/perangkat/letter-typography";
import { calculateAge, collapseLegacyAddressRows, normalizeRecipientFields, nonNikValuesToTokens, stripInternalRecipientMetadataRows, type NonNikRecipientValue } from "@/lib/perangkat/letter-recipient-fields";

type Row = Record<string, unknown>;
type Version = {
  id: string; desa_id: string; templat_surat_id: string; nomor_versi: number;
  isi_templat: string; konfigurasi_tampilan: Row; berlaku_mulai: string; diterbitkan: boolean;
};
type Template = {
  id: string; desa_id: string; jenis_layanan_id: string | null; jenis_layanan_ids?: string[];
  kode_templat: string; kode_klasifikasi: string; nama_templat: string;
  uraian: string | null; aktif: boolean; publishedVersion: Version;
};
type Issued = Row & { nama_templat: string };
type Resident = {
  id: string; nik: string | null; nama_lengkap: string; nomor_kartu_keluarga: string | null;
  tempat_lahir: string | null; tanggal_lahir: string | null; jenis_kelamin: string | null;
  agama: string | null; status_perkawinan: string | null; pekerjaan: string | null;
  kewarganegaraan: string | null; alamat: string | null; alamat_wilayah?: unknown; rt: string | null; rw: string | null;
  dusun: string | null;
};
type Props = {
  desaId: string; templates: Template[]; activeTemplateCount: number;
  issuedLetters: Issued[]; issuedTotalCount: number; outgoingRecords: Row[];
};
type DbResult<T> = { data: T | null; error: { message: string } | null };
type ListResult = { data: Row[] | null; error: { message: string } | null; count?: number | null };
type SelectQuery = {
  eq: (column: string, value: string | boolean) => SelectQuery;
  ilike: (column: string, value: string) => SelectQuery;
  in: (column: string, values: string[]) => SelectQuery;
  or: (filters: string) => SelectQuery;
  order: (column: string, options: { ascending: boolean }) => SelectQuery;
  limit: (value: number) => Promise<ListResult>;
  range: (from: number, to: number) => Promise<ListResult>;
};
type SingleQuery = { single: () => Promise<DbResult<Row>> };
type InsertQuery = { select: (columns: string) => SingleQuery };
type UpdateQuery = { eq: (column: string, value: string) => UpdateQuery; select: (columns: string) => SingleQuery };
type DbClient = {
  rpc: (functionName: string, args: Row) => Promise<DbResult<unknown>>;
  from: (table: string) => {
    select: (columns: string, options?: { count?: "exact" }) => SelectQuery;
    insert: (values: Row) => InsertQuery;
    update: (values: Row) => UpdateQuery;
  };
};

const RESIDENT_SELECT = "id,nik,nama_lengkap,nomor_kartu_keluarga,tempat_lahir,tanggal_lahir,jenis_kelamin,agama,status_perkawinan,pekerjaan,kewarganegaraan,alamat,alamat_wilayah,rt,rw,dusun";
const RESIDENT_TOKENS: Record<string, string> = {
  nama_penduduk: "Nama lengkap", nik: "NIK", nomor_kk: "Nomor Kartu Keluarga",
  tempat_lahir: "Tempat lahir", tanggal_lahir: "Tanggal lahir", jenis_kelamin: "Jenis kelamin",
  agama: "Agama", status_perkawinan: "Status perkawinan", pekerjaan: "Pekerjaan",
  alamat: "Alamat lengkap", alamat_lengkap: "Alamat lengkap", alamat_wilayah: "Alamat lengkap",
  rt_rw: "Alamat lengkap", rt: "Alamat lengkap", rw: "Alamat lengkap", dusun: "Alamat lengkap",
  desa_kelurahan: "Alamat lengkap", kecamatan: "Alamat lengkap", kabupaten_kota: "Alamat lengkap", provinsi: "Alamat lengkap",
  kewarganegaraan: "Kewarganegaraan",
};
const NON_NIK_ADDRESS_KEYS = new Set([
  "alamat", "alamat_wilayah", "rt", "rw", "dusun",
  "desa_kelurahan", "kecamatan", "kabupaten_kota", "provinsi",
]);
const TOKEN_LABELS: Record<string, string> = {
  keperluan: "Keperluan surat", nama_ayah: "Nama ayah", nama_ibu: "Nama ibu",
  nama_pasangan: "Nama pasangan", jumlah_tanggungan: "Jumlah tanggungan",
  nama_pelapor: "Nama pelapor", nama_usaha: "Nama usaha", alamat_usaha: "Alamat usaha",
  jenis_usaha: "Jenis usaha", mulai_usaha: "Mulai usaha", nama_kepala_desa: "Nama Kepala Desa",
  hari_tanggal: "Hari dan tanggal", waktu_mulai: "Waktu mulai", waktu_selesai: "Waktu selesai",
  tempat_musyawarah: "Tempat musyawarah", jenis_musyawarah: "Jenis musyawarah", dasar_musyawarah: "Dasar pelaksanaan musyawarah",
  nama_pimpinan_musyawarah: "Nama pimpinan musyawarah", jabatan_pimpinan_musyawarah: "Jabatan pimpinan musyawarah",
  nama_notulis: "Nama notulis", jumlah_peserta: "Jumlah peserta hadir", unsur_peserta: "Unsur peserta yang hadir",
  agenda_musyawarah: "Agenda musyawarah", ringkasan_pembahasan: "Ringkasan pembahasan", hasil_kesepakatan: "Hasil kesepakatan",
  tindak_lanjut_musyawarah: "Tindak lanjut musyawarah", lampiran_musyawarah: "Lampiran musyawarah",
  nama_perwakilan_bpd: "Nama perwakilan BPD", jabatan_perwakilan_bpd: "Jabatan perwakilan BPD",
  waktu_serah_terima: "Waktu serah terima", tempat_serah_terima: "Tempat serah terima", jenis_objek_serah_terima: "Jenis objek serah terima",
  dasar_serah_terima: "Dasar serah terima", nama_pihak_kesatu: "Nama Pihak Kesatu", jabatan_pihak_kesatu: "Jabatan / instansi Pihak Kesatu",
  alamat_pihak_kesatu: "Alamat Pihak Kesatu", nama_pihak_kedua: "Nama Pihak Kedua", jabatan_pihak_kedua: "Jabatan / instansi Pihak Kedua",
  alamat_pihak_kedua: "Alamat Pihak Kedua", uraian_objek_serah_terima: "Uraian objek yang diserahterimakan",
  rincian_volume_spesifikasi: "Rincian jumlah, volume, dan spesifikasi", kondisi_objek_serah_terima: "Kondisi objek saat diserahkan",
  nilai_objek_serah_terima: "Nilai barang / pekerjaan", lokasi_objek_serah_terima: "Lokasi objek", lampiran_serah_terima: "Lampiran serah terima",
  jumlah_rangkap: "Jumlah rangkap", nama_saksi_pertama: "Nama saksi pertama", nama_saksi_kedua: "Nama saksi kedua",
  waktu_pemeriksaan: "Waktu pemeriksaan", lokasi_pemeriksaan: "Lokasi pemeriksaan", objek_pemeriksaan: "Objek pemeriksaan",
  dasar_pemeriksaan: "Dasar pemeriksaan", nama_ketua_tim: "Nama ketua tim pemeriksa", jabatan_ketua_tim: "Jabatan ketua tim",
  nama_anggota_tim: "Nama anggota tim pemeriksa", ruang_lingkup_metode_pemeriksaan: "Ruang lingkup dan metode pemeriksaan",
  kondisi_objek_diperiksa: "Kondisi objek yang diperiksa", hasil_pengukuran_capaian: "Hasil pengukuran / persentase capaian",
  temuan_pemeriksaan: "Temuan pemeriksaan", kesimpulan_pemeriksaan: "Kesimpulan pemeriksaan",
  rekomendasi_tindak_lanjut: "Rekomendasi dan tindak lanjut", lampiran_pemeriksaan: "Lampiran pemeriksaan",
  waktu_mediasi: "Waktu mediasi", tempat_mediasi: "Tempat mediasi", pokok_perselisihan: "Pokok perselisihan",
  nama_pihak_pertama: "Nama Pihak Pertama", alamat_pihak_pertama: "Alamat Pihak Pertama",
  nama_mediator: "Nama mediator / fasilitator", jabatan_mediator: "Jabatan mediator / fasilitator",
  kronologi_perselisihan: "Kronologi perselisihan", pernyataan_pihak_pertama: "Pernyataan Pihak Pertama",
  pernyataan_pihak_kedua: "Pernyataan Pihak Kedua", butir_kesepakatan: "Butir kesepakatan",
  pelaksanaan_kesepakatan: "Pelaksanaan kesepakatan dan tenggat waktu", nama_para_saksi: "Nama para saksi",
  waktu_peristiwa: "Waktu kejadian / peristiwa", lokasi_peristiwa: "Lokasi kejadian / peristiwa", jenis_peristiwa: "Jenis peristiwa",
  jabatan_pelapor: "Jabatan / kapasitas pelapor", kronologi_peristiwa: "Kronologi peristiwa", objek_terdampak: "Objek / wilayah terdampak",
  kondisi_dan_dampak: "Kondisi dan dampak", taksiran_kerugian: "Taksiran kerugian",
  langkah_penanganan: "Langkah penanganan / metode pemusnahan", tindak_lanjut_peristiwa: "Rencana tindak lanjut",
  lampiran_peristiwa: "Lampiran bukti peristiwa", nama_saksi_utama: "Nama saksi utama",
};
const MULTILINE_TOKENS = new Set([
  "unsur_peserta", "agenda_musyawarah", "ringkasan_pembahasan", "hasil_kesepakatan",
  "tindak_lanjut_musyawarah", "lampiran_musyawarah", "uraian_objek_serah_terima",
  "rincian_volume_spesifikasi", "kondisi_objek_serah_terima", "lampiran_serah_terima",
  "ruang_lingkup_metode_pemeriksaan", "kondisi_objek_diperiksa", "hasil_pengukuran_capaian",
  "temuan_pemeriksaan", "kesimpulan_pemeriksaan", "rekomendasi_tindak_lanjut", "lampiran_pemeriksaan",
  "kronologi_perselisihan", "pernyataan_pihak_pertama", "pernyataan_pihak_kedua",
  "butir_kesepakatan", "pelaksanaan_kesepakatan", "nama_para_saksi", "kronologi_peristiwa",
  "objek_terdampak", "kondisi_dan_dampak", "taksiran_kerugian", "langkah_penanganan",
  "tindak_lanjut_peristiwa", "lampiran_peristiwa",
]);
const SYSTEM_TOKENS = new Set(["nomor_surat", "tanggal_surat", "tahun_peraturan", "qr_verifikasi"]);

function todayLocal() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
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
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("id-ID", long
    ? { day: "numeric", month: "long", year: "numeric" }
    : { day: "2-digit", month: "long", year: "numeric" }).format(date);
}
function getTemplateConfig(version: Version) {
  const config = version.konfigurasi_tampilan ?? {};
  const editor = config.editor && typeof config.editor === "object" ? config.editor as Row : config;
  return {
    content: editor.content && typeof editor.content === "object" ? editor.content as Row : {},
    layout: editor.layout && typeof editor.layout === "object" ? editor.layout as Row : config,
  };
}
function residentTokenValues(resident: Resident | null): Record<string, string> {
  if (!resident) return {};
  const fullAddress = formatFullAddress({
    alamat: resident.alamat,
    alamat_wilayah: resident.alamat_wilayah,
    rt: resident.rt,
    rw: resident.rw,
    dusun: resident.dusun,
  });
  return {
    nama_penduduk: resident.nama_lengkap ?? "", nik: resident.nik ?? "",
    nomor_kk: resident.nomor_kartu_keluarga ?? "", tempat_lahir: resident.tempat_lahir ?? "",
    tanggal_lahir: formatDate(resident.tanggal_lahir, true), jenis_kelamin: humanize(resident.jenis_kelamin),
    agama: humanize(resident.agama), status_perkawinan: humanize(resident.status_perkawinan),
    pekerjaan: resident.pekerjaan ?? "",
    // Seluruh placeholder alamat lama diarahkan ke satu teks alamat lengkap.
    alamat: fullAddress, alamat_lengkap: fullAddress, alamat_wilayah: fullAddress,
    rt_rw: fullAddress, rt: fullAddress, rw: fullAddress, dusun: fullAddress,
    desa_kelurahan: fullAddress, kecamatan: fullAddress, kabupaten_kota: fullAddress, provinsi: fullAddress,
    kewarganegaraan: resident.kewarganegaraan ?? "",
  };
}
function renderTemplate(template: Template | null, values: Record<string, string>, perihal: string) {
  if (!template) return "";
  let html = collapseLegacyAddressRows(stripInternalRecipientMetadataRows(template.publishedVersion.isi_templat));
  html = html.replace(/(<div\b[^>]*class=["'][^"']*letter-document-row[^"']*["'][^>]*>\s*<span>\s*Perihal\s*<\/span>\s*<b>:\s*<\/b>\s*<strong>)[\s\S]*?(<\/strong>)/i,
    "$1" + escapeHtml(perihal) + "$2");
  html = html.replace(/(<label>\s*Perihal\s*<\/label>\s*<strong>)[\s\S]*?(<\/strong>)/i,
    "$1" + escapeHtml(perihal) + "$2");
  html = html.replace(/\{\{([a-z0-9_]+)\}\}/gi, (_match, token: string) => {
    if (token === "qr_verifikasi") return "{{qr_verifikasi}}";
    const value = values[token];
    return value?.trim() ? escapeHtml(value.trim()) : escapeHtml("[BELUM DIISI: " + token.replaceAll("_", " ").toUpperCase() + "]");
  });
  const verificationLayout = applyLetterVerificationLayout(
    html,
    LETTER_PREVIEW_QR_MARKUP,
  );
  return applyLetterUniformTypography(verificationLayout);
}
function printHtml(
  html: string,
  name: string,
  fitOnePage = true,
  orientation: LetterPrintOrientation = "portrait",
) {
  printLetterDocument({ html, title: name, fitOnePage, orientation });
}

export function LetterTransactionManager({
  desaId, templates, activeTemplateCount, issuedLetters: initialIssued, issuedTotalCount, outgoingRecords,
}: Props) {
  const db = useMemo(() => createClient() as unknown as DbClient, []);
  const searchParams = useSearchParams();
  const linkedRequestId = searchParams.get("permohonan") ?? "";
  const [linkedRequestCode, setLinkedRequestCode] = useState("");
  const [linkedRequestServiceId, setLinkedRequestServiceId] = useState("");
  const [linkedRequestServiceName, setLinkedRequestServiceName] = useState("");
  const [linkedRequestStatus, setLinkedRequestStatus] = useState("");
  const [linkedRequestLoading, setLinkedRequestLoading] = useState(false);
  const [requestTemplateVersions, setRequestTemplateVersions] = useState<Record<string, Version>>({});
  const [requestIssuedTemplateIds, setRequestIssuedTemplateIds] = useState<string[]>([]);
  const linkedRequestReady = !linkedRequestId || ["disetujui", "pembuatan_dokumen"].includes(linkedRequestStatus);
  const [step, setStep] = useState(0);
  const [activeTab, setActiveTab] = useState<"create" | "archive">("create");
  const [templateSearch, setTemplateSearch] = useState("");
  const [templateId, setTemplateId] = useState(linkedRequestId ? "" : templates[0]?.id ?? "");
  const [recipientMode, setRecipientMode] = useState<"registered" | "non_nik" | "none">("registered");
  const [nonNikValues, setNonNikValues] = useState<Record<string, NonNikRecipientValue>>({});
  const [nonNikChoiceSearch, setNonNikChoiceSearch] = useState<Record<string, string>>({});
  const [saveAsTemporaryDraft, setSaveAsTemporaryDraft] = useState(false);
  const eligibleTemplates = (linkedRequestId
    ? templates.filter((item) => Boolean(linkedRequestServiceId)
      && !requestIssuedTemplateIds.includes(item.id)
      && (
        item.jenis_layanan_id === linkedRequestServiceId
        || item.jenis_layanan_ids?.includes(linkedRequestServiceId) === true
      ))
    : templates).map((item) => requestTemplateVersions[item.id]
      ? { ...item, publishedVersion: requestTemplateVersions[item.id] }
      : item);
  const selectedTemplate = eligibleTemplates.find((item) => item.id === templateId) ?? null;
  const [residentSearch, setResidentSearch] = useState("");
  const [residentResults, setResidentResults] = useState<Resident[]>([]);
  const [selectedResident, setSelectedResident] = useState<Resident | null>(null);
  const [searchingResidents, setSearchingResidents] = useState(false);
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});
  const [nomorSurat, setNomorSurat] = useState("");
  const [nomorPreviewKey, setNomorPreviewKey] = useState("");
  const [loadingNomorSurat, setLoadingNomorSurat] = useState(Boolean(templates[0]?.id && !linkedRequestId));
  const [nomorPreviewRefresh, setNomorPreviewRefresh] = useState(0);
  const [tanggalSurat, setTanggalSurat] = useState(todayLocal());
  const [perihal, setPerihal] = useState("");
  const [archiveSearch, setArchiveSearch] = useState("");
  const [archivePage, setArchivePage] = useState(1);
  const [archivePageSize, setArchivePageSize] = useState(50);
  const [archiveTotalCount, setArchiveTotalCount] = useState(issuedTotalCount);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const archiveRequestId = useRef(0);
  const archiveBooted = useRef(false);
  const [issuedLetters, setIssuedLetters] = useState(initialIssued);
  const [outgoingRecordsState, setOutgoingRecordsState] = useState(outgoingRecords);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedTemplateId = selectedTemplate?.id ?? "";
  const currentNumberPreviewKey = selectedTemplateId + "|" + tanggalSurat;
  const currentNomorSurat = nomorPreviewKey === currentNumberPreviewKey ? nomorSurat : "";
  useEffect(() => {
    if (!selectedTemplateId || !tanggalSurat) return;
    let cancelled = false;
    void db.rpc("pratinjau_nomor_surat", {
      p_templat_id: selectedTemplateId,
      p_tanggal_surat: tanggalSurat,
    }).then(({ data, error: previewError }) => {
      if (cancelled) return;
      if (previewError) throw new Error(previewError.message);
      if (typeof data !== "string" || !data) throw new Error("Nomor surat otomatis tidak dapat dihitung.");
      setNomorSurat(data);
      setNomorPreviewKey(selectedTemplateId + "|" + tanggalSurat);
      setLoadingNomorSurat(false);
      setError("");
    }).catch((previewError: unknown) => {
      if (!cancelled) {
        setError(previewError instanceof Error ? previewError.message : "Pratinjau nomor surat gagal dimuat.");
        setLoadingNomorSurat(false);
      }
    });
    return () => { cancelled = true; };
  }, [db, selectedTemplateId, tanggalSurat, nomorPreviewRefresh]);

  useEffect(() => {
    if (!linkedRequestId) return;
    let cancelled = false;
    async function loadLinkedRequest() {
      setLinkedRequestLoading(true);
      setError("");
      try {
        const requestResult = await db.from("permohonan_layanan")
          .select("id,kode_permohonan,jenis_layanan_id,pemohon_penduduk_id,status_permohonan")
          .eq("desa_id", desaId).eq("id", linkedRequestId).limit(1);
        if (requestResult.error) throw new Error(requestResult.error.message);
        const request = requestResult.data?.[0];
        if (!request) throw new Error("Permohonan tidak ditemukan atau bukan bagian dari desa ini.");
        if (cancelled) return;
        const serviceId = String(request.jenis_layanan_id ?? "");
        setLinkedRequestCode(String(request.kode_permohonan ?? ""));
        setLinkedRequestServiceId(serviceId);
        setLinkedRequestStatus(String(request.status_permohonan ?? ""));
        const serviceResult = await db.from("jenis_layanan").select("id,nama_layanan")
          .eq("desa_id", desaId).eq("id", serviceId).limit(1);
        if (serviceResult.error) throw new Error(serviceResult.error.message);
        const service = serviceResult.data?.[0];
        if (cancelled) return;
        setLinkedRequestServiceName(String(service?.nama_layanan ?? "Jenis pelayanan tidak diketahui"));

        // Gunakan versi yang disnapshot ketika permohonan diajukan, bukan versi terbaru
        // yang mungkin diterbitkan setelah warga mengirim formulir.
        setRequestTemplateVersions({});
        setRequestIssuedTemplateIds([]);
        const planResult = await db.from("permohonan_template_surat")
          .select("templat_surat_id,versi_templat_id,surat_terbit_id")
          .eq("desa_id", desaId).eq("permohonan_id", linkedRequestId).limit(30);
        const planTableMissing = Boolean(planResult.error && /does not exist|could not find the table|schema cache/i.test(planResult.error.message));
        if (planResult.error && !planTableMissing) throw new Error(planResult.error.message);
        const planRows = planTableMissing ? [] : planResult.data ?? [];
        if (!cancelled) {
          setRequestIssuedTemplateIds(planRows
            .filter((plan) => Boolean(plan.surat_terbit_id))
            .map((plan) => String(plan.templat_surat_id ?? ""))
            .filter(Boolean));
        }
        const versionEntries = await Promise.all(planRows.map(async (plan) => {
          const templateKey = String(plan.templat_surat_id ?? "");
          const versionKey = String(plan.versi_templat_id ?? "");
          if (!templateKey || !versionKey) return null;
          const versionResult = await db.from("versi_templat_surat")
            .select("id,desa_id,templat_surat_id,nomor_versi,isi_templat,konfigurasi_tampilan,berlaku_mulai,diterbitkan")
            .eq("desa_id", desaId).eq("id", versionKey).eq("templat_surat_id", templateKey).limit(1);
          if (versionResult.error) throw new Error(versionResult.error.message);
          const version = versionResult.data?.[0] as unknown as Version | undefined;
          return version ? [templateKey, version] as const : null;
        }));
        if (!cancelled) {
          setRequestTemplateVersions(Object.fromEntries(versionEntries.filter((entry): entry is readonly [string, Version] => Boolean(entry))));
        }

        // Beberapa template dapat terhubung ke satu jenis layanan. Jangan memilih template pertama otomatis.
        setTemplateId("");
        setNomorSurat("");
        setNomorPreviewKey("");
        setLoadingNomorSurat(false);
        setPerihal("");
        setExtraValues({});
        setStep(0);
        const residentId = String(request.pemohon_penduduk_id ?? "");
        if (residentId) {
          const residentResult = await db.from("penduduk").select(RESIDENT_SELECT)
            .eq("desa_id", desaId).eq("id", residentId).limit(1);
          if (residentResult.error) throw new Error(residentResult.error.message);
          const resident = residentResult.data?.[0] as unknown as Resident | undefined;
          if (!cancelled && resident) {
            setSelectedResident(resident);
            setResidentSearch(resident.nama_lengkap);
            setStep(0);
          }
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Permohonan terkait tidak dapat dimuat.");
      } finally {
        if (!cancelled) setLinkedRequestLoading(false);
      }
    }
    void loadLinkedRequest();
    return () => { cancelled = true; };
  }, [db, desaId, linkedRequestId, templates]);

  const templateSearchTerm = templateSearch.trim().toLocaleLowerCase("id-ID");
  const filteredTemplates = eligibleTemplates.filter((item) =>
    !templateSearchTerm
    || (item.nama_templat + " " + item.kode_templat).toLocaleLowerCase("id-ID").includes(templateSearchTerm),
  );
  const config = selectedTemplate ? getTemplateConfig(selectedTemplate.publishedVersion) : { content: {}, layout: {} };
  const actualPerihal = perihal || String(config.content.perihal ?? selectedTemplate?.nama_templat ?? "");
  const requiresResident = config.layout.requiresResident !== false;
  const allowNonNik = config.layout.allowNonNik === true;
  const recipientFields = allowNonNik ? normalizeRecipientFields(config.layout.recipientFields) : [];
  const configuredDraftFields = normalizeRecipientFields(config.layout.customFields ?? config.layout.recipientFields);
  const configuredDraftFieldByKey = new Map(configuredDraftFields.map(field => [field.key, field]));
  const nonNikAddressFields = recipientFields.filter((field) => field.enabled && NON_NIK_ADDRESS_KEYS.has(field.key));
  const firstNonNikAddressFieldKey = nonNikAddressFields[0]?.key ?? "";
  const residentSelectionRequired = Boolean(linkedRequestId) || (requiresResident && recipientMode === "registered");
  const residentRequirementSatisfied = recipientMode === "non_nik"
    ? allowNonNik
    : recipientMode === "none"
      ? !requiresResident && !linkedRequestId
      : !residentSelectionRequired || Boolean(selectedResident);
  const allTokens = selectedTemplate
    ? Array.from(new Set(Array.from(selectedTemplate.publishedVersion.isi_templat.matchAll(/\{\{([a-z0-9_]+)\}\}/gi), (match) => match[1])))
    : [];
  const recipientFieldKeys = new Set(recipientFields.map((field) => field.key));
  const configuredNonNikTokens = recipientMode === "non_nik"
    ? nonNikValuesToTokens(nonNikValues, recipientFields)
    : {};
  const extraTokens = allTokens.filter((token) => {
    if (SYSTEM_TOKENS.has(token)) return false;
    if (token === "nama_kepala_desa" && String(config.layout.signerName ?? "").trim()) return false;
    if (recipientMode === "registered" && token in RESIDENT_TOKENS) return false;
    if (recipientMode === "non_nik" && recipientFieldKeys.has(token)) return false;
    return true;
  });
  const tokenValues: Record<string, string> = {
    ...(recipientMode === "registered" ? residentTokenValues(selectedResident) : {}),
    ...(recipientMode === "non_nik" ? configuredNonNikTokens : {}),
    ...extraValues,
    nomor_surat: currentNomorSurat, tanggal_surat: formatDate(tanggalSurat, true),
    tahun_peraturan: tanggalSurat.slice(0, 4),
    nama_kepala_desa: String(config.layout.signerName ?? "") || extraValues.nama_kepala_desa || "",
  };
  for (const field of configuredDraftFields) {
    if (!field.enabled || (field.type !== "date" && field.type !== "time")) continue;
    const value = tokenValues[field.key] ?? "";
    if (field.type === "date") {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      if (match) {
        const [, year, month, day] = match;
        const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
        if (date.getUTCFullYear() === Number(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day)) {
          tokenValues[field.key] = day + "/" + month + "/" + year;
        }
      }
    }
  }
  const requiredNonNikKeys = new Set(recipientFields.filter((field) => field.enabled && field.required).map((field) => field.key));
  const missingTokens = allTokens.filter((token) =>
    !SYSTEM_TOKENS.has(token)
    && !tokenValues[token]?.trim()
    && !(recipientMode === "non_nik" && recipientFieldKeys.has(token) && !requiredNonNikKeys.has(token))
  );
  const missingRequiredNonNikFields = recipientMode === "non_nik"
    ? recipientFields.filter((field) => {
      if (!field.enabled || !field.required) return false;
      if (field.key === "usia" || field.autoFrom === "tanggal_lahir") return !calculateAge(String(nonNikValues.tanggal_lahir ?? ""));
      const value = nonNikValues[field.key];
      return field.type === "address"
        ? !isCompleteRegionAddress(value)
        : Array.isArray(value) ? value.length === 0 : !String(value ?? "").trim();
    })
    : [];
  const missingRecipientLabels = [
    ...missingTokens.map((token) => TOKEN_LABELS[token] ?? RESIDENT_TOKENS[token] ?? humanize(token)),
    ...missingRequiredNonNikFields.filter((field) => !allTokens.includes(field.key)).map((field) => field.label),
  ];
  const previewHtml = renderTemplate(selectedTemplate, tokenValues, actualPerihal);
  // Archive rows are fetched from Supabase by the active search and page.
  const filteredArchive = issuedLetters;
  const archiveTotalPages = Math.max(1, Math.ceil(archiveTotalCount / archivePageSize));
  const archiveFirstRow = archiveTotalCount ? (archivePage - 1) * archivePageSize + 1 : 0;
  const archiveLastRow = Math.min(archivePage * archivePageSize, archiveTotalCount);
  const templateNameById = useMemo(() => new Map(templates.map((item) => [item.id, item.nama_templat])), [templates]);
  const outgoingById = new Map(outgoingRecordsState.map((record) => [String(record.surat_terbit_id ?? ""), record]));
  const renderArchivePagination = (position: "top" | "bottom") => (
    <div className={"bj-list-pagination bj-list-pagination--" + position}>
      <span>Menampilkan <strong>{archiveFirstRow.toLocaleString("id-ID")}–{archiveLastRow.toLocaleString("id-ID")}</strong> dari <strong>{archiveTotalCount.toLocaleString("id-ID")}</strong> surat</span>
      <div className="bj-list-pagination__controls">
        <label><span>Baris</span>
          <select value={archivePageSize} aria-label="Jumlah arsip surat per halaman" onChange={(event) => { setArchivePageSize(Number(event.target.value)); setArchivePage(1); }}>
            <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option>
          </select>
        </label>
        <button type="button" onClick={() => setArchivePage(1)} disabled={archivePage <= 1 || archiveLoading}>Pertama</button>
        <button type="button" onClick={() => setArchivePage((current) => Math.max(1, current - 1))} disabled={archivePage <= 1 || archiveLoading}>Sebelumnya</button>
        <strong>Halaman {archivePage.toLocaleString("id-ID")} dari {archiveTotalPages.toLocaleString("id-ID")}</strong>
        <button type="button" onClick={() => setArchivePage((current) => Math.min(archiveTotalPages, current + 1))} disabled={archivePage >= archiveTotalPages || archiveLoading}>Berikutnya</button>
        <button type="button" onClick={() => setArchivePage(archiveTotalPages)} disabled={archivePage >= archiveTotalPages || archiveLoading}>Terakhir</button>
      </div>
    </div>
  );

  useEffect(() => {
    // The server-rendered response already includes the first archive page.
    // Subsequent navigation/searches fetch the requested page and its register links.
    if (!archiveBooted.current) {
      archiveBooted.current = true;
      return;
    }
    let active = true;
    const requestId = ++archiveRequestId.current;

    const loadArchivePage = async () => {
      setArchiveLoading(true);
      const term = archiveSearch.trim().replace(/[,%()\\]/g, " ").replace(/[!*]/g, "").trim();
      let query = db.from("surat_terbit")
        .select("id,permohonan_id,templat_surat_id,versi_templat_id,nomor_surat,tanggal_surat,perihal,nama_penerima,isi_final,file_path,hash_dokumen,status_tanda_tangan,diterbitkan_oleh,ditandatangani_pada,dibuat_pada", { count: "exact" })
        .eq("desa_id", desaId);
      if (term) {
        query = query.or([
          "nomor_surat.ilike.%"+term+"%",
          "perihal.ilike.%"+term+"%",
          "nama_penerima.ilike.%"+term+"%",
        ].join(","));
      }
      const result = await query
        .order("dibuat_pada", { ascending: false })
        .order("id", { ascending: true })
        .range((archivePage - 1) * archivePageSize, archivePage * archivePageSize - 1);
      if (!active || requestId !== archiveRequestId.current) return;
      if (result.error) {
        setError("Arsip surat tidak dapat dimuat: " + result.error.message);
        setArchiveLoading(false);
        return;
      }

      const total = result.count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / archivePageSize));
      setArchiveTotalCount(total);
      if (archivePage > totalPages) {
        setArchivePage(totalPages);
        setArchiveLoading(false);
        return;
      }

      const pageRows = (result.data ?? []).map((row) => ({
        ...row,
        nama_templat: templateNameById.get(String(row.templat_surat_id ?? "")) ?? "Template tidak tersedia",
      })) as Issued[];
      setIssuedLetters(pageRows);

      const ids = pageRows.map((row) => String(row.id ?? "")).filter(Boolean);
      const registerRows: Row[] = [];
      for (let from = 0; ids.length > 0; from += 1000) {
        const outgoing = await db.from("surat_keluar")
          .select("id,surat_terbit_id,nomor_surat,status")
          .eq("desa_id", desaId)
          .in("surat_terbit_id", ids)
          .order("dibuat_pada", { ascending: false })
          .range(from, from + 999);
        if (outgoing.error) {
          if (active && requestId === archiveRequestId.current) {
            setError("Status register surat tidak dapat dimuat: " + outgoing.error.message);
          }
          break;
        }
        const batch = outgoing.data ?? [];
        registerRows.push(...batch);
        if (batch.length < 1000) break;
      }
      if (!active || requestId !== archiveRequestId.current) return;
      setOutgoingRecordsState(registerRows);
      setArchiveLoading(false);
    };

    const timer = window.setTimeout(() => {
      void loadArchivePage().catch((loadError) => {
        if (active && requestId === archiveRequestId.current) {
          setError(loadError instanceof Error ? loadError.message : "Arsip surat belum dapat dimuat.");
          setArchiveLoading(false);
        }
      });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [archivePage, archivePageSize, archiveSearch, db, desaId, templateNameById]);

  async function fillPartyFromNik(prefix: string, nik: string) {
    if (!/^\d{16}$/.test(nik)) { setError("Masukkan NIK lengkap 16 digit."); return; }
    const { data, error } = await db.from("penduduk").select(RESIDENT_SELECT)
      .eq("desa_id", desaId).eq("status_penduduk", "aktif").eq("nik", nik).limit(2);
    if (error || data?.length !== 1) { setError("Penduduk belum dapat dicocokkan. Periksa NIK atau isi data secara manual."); return; }
    const values = residentTokenValues(data[0] as unknown as Resident);
    values.tempat_lahir_tanggal_lahir = [values.tempat_lahir, values.tanggal_lahir].filter(Boolean).join(", ");
    const patch = Object.fromEntries(extraTokens.filter(key => key.startsWith(prefix + "_")).map(key => [key, values[key.slice(prefix.length + 1)] ?? ""]));
    setExtraValues(current => current[prefix + "_nik"] === nik ? { ...current, ...patch } : current);
    setError("");
  }

  async function searchResident(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = residentSearch.trim();
    if (term.length < 2) { setError("Masukkan minimal dua karakter nama atau NIK."); return; }
    setSearchingResidents(true);
    setError("");
    try {
      const byName = await db.from("penduduk").select(RESIDENT_SELECT)
        .eq("desa_id", desaId).eq("status_penduduk", "aktif")
        .ilike("nama_lengkap", "%" + term + "%")
        .order("nama_lengkap", { ascending: true }).limit(10);
      if (byName.error) throw new Error(byName.error.message);
      let found = (byName.data ?? []) as unknown as Resident[];
      if (/^\d{2,16}$/.test(term)) {
        // NIK dapat dicari dengan sebagian nomor, misalnya empat digit awalan 3207.
        // Pencarian prefix juga tetap mendukung NIK lengkap 16 digit.
        const byNik = await db.from("penduduk").select(RESIDENT_SELECT)
          .eq("desa_id", desaId).eq("status_penduduk", "aktif").ilike("nik", term + "%").limit(10);
        if (byNik.error) throw new Error(byNik.error.message);
        found = [...(byNik.data ?? []) as unknown as Resident[], ...found]
          .filter((row, index, rows) => rows.findIndex((candidate) => candidate.id === row.id) === index);
      }
      setResidentResults(found);
      if (!found.length) setMessage("Tidak ditemukan penduduk aktif yang cocok. Pastikan data kependudukan sudah terdaftar.");
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Pencarian penduduk gagal.");
    } finally {
      setSearchingResidents(false);
    }
  }

  async function saveIssuedLetter() {
    if (linkedRequestId && !["disetujui", "pembuatan_dokumen"].includes(linkedRequestStatus)) {
      setError("Surat terkait belum dapat dibuat karena permohonan masih pada tahap " + linkedRequestStatus.replaceAll("_", " ") + ". Selesaikan persetujuan permohonan terlebih dahulu.");
      setStep(0);
      return;
    }
    if (linkedRequestId && (!linkedRequestServiceId || !selectedTemplate || (
      selectedTemplate.jenis_layanan_id !== linkedRequestServiceId
      && selectedTemplate.jenis_layanan_ids?.includes(linkedRequestServiceId) !== true
    ))) {
      setError("Template tidak terhubung dengan jenis pelayanan pada permohonan ini. Pilih atau siapkan template yang sesuai melalui Kelola Template.");
      setStep(0);
      return;
    }
    if (!selectedTemplate
      || (recipientMode === "registered" && residentSelectionRequired && !selectedResident)
      || (linkedRequestId && (recipientMode !== "registered" || !selectedResident))
      || (recipientMode === "non_nik" && !allowNonNik)
      || (recipientMode === "none" && (requiresResident || Boolean(linkedRequestId)))) {
      setError(linkedRequestId
        ? "Permohonan yang terhubung harus menggunakan penduduk yang terdaftar pada pemohon permohonan."
        : "Pilih template dan jenis identitas penerima yang sesuai.");
      return;
    }
    if (!tanggalSurat) { setError("Tanggal surat wajib diisi."); setStep(2); return; }
    const currentPreviewKey = currentNumberPreviewKey;
    let previewNumber = currentNomorSurat.trim();
    if (loadingNomorSurat || !previewNumber || nomorPreviewKey !== currentPreviewKey) {
      setLoadingNomorSurat(true);
      try {
        const { data, error: previewError } = await db.rpc("pratinjau_nomor_surat", {
          p_templat_id: selectedTemplate.id,
          p_tanggal_surat: tanggalSurat,
        });
        if (previewError) {
          throw new Error("Pratinjau nomor surat gagal: " + previewError.message);
        }
        if (typeof data !== "string" || !data.trim()) {
          throw new Error("Database tidak mengembalikan nomor otomatis. Periksa kode klasifikasi pada master template.");
        }
        previewNumber = data.trim();
        setNomorSurat(previewNumber);
        setNomorPreviewKey(currentPreviewKey);
        setError("");
      } catch (previewError) {
        setError(previewError instanceof Error ? previewError.message : "Pratinjau nomor surat gagal dimuat.");
        setLoadingNomorSurat(false);
        setStep(2);
        return;
      }
      setLoadingNomorSurat(false);
    }
    if (missingRecipientLabels.length) {
      setError("Lengkapi isian surat: " + missingRecipientLabels.join(", "));
      setStep(2); return;
    }
    if (!window.confirm("Pratinjau nomor berikutnya: " + previewNumber + ". Nomor final akan dialokasikan ulang secara atomik oleh Supabase saat disimpan agar tidak ganda bila petugas lain membuat surat bersamaan. Buat PDF final dan simpan ke arsip privat?")) return;

    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/perangkat/surat-arsip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: selectedTemplate.id,
          versionId: selectedTemplate.publishedVersion.id,
          residentId: recipientMode === "registered" ? selectedResident?.id ?? null : null,
          linkedRequestId: linkedRequestId || null,
          recipientMode,
          nonNikValues: recipientMode === "non_nik" ? nonNikValues : {},
          saveAsTemporaryDraft: recipientMode === "non_nik" && saveAsTemporaryDraft,
          tanggalSurat,
          perihal: actualPerihal,
          extraValues,
        }),
      });
      const result = await response.json() as { error?: string; record?: Row; outgoingWarning?: string | null; temporaryDraftWarning?: string | null };
      if (!response.ok || !result.record) {
        throw new Error(result.error || "PDF final belum berhasil dibuat dan disimpan.");
      }

      const saved = result.record;
      const newRecord: Issued = {
        ...saved,
        id: String(saved.id),
        nama_templat: String(saved.nama_templat ?? selectedTemplate.nama_templat),
      };
      setIssuedLetters((current) => [newRecord, ...current.filter((row) => row.id !== newRecord.id)].slice(0, archivePageSize));
      setArchiveTotalCount((current) => current + 1);
      setArchiveSearch("");
      setArchivePage(1);
      if (!result.outgoingWarning) {
        setOutgoingRecordsState((current) => [
          { surat_terbit_id: newRecord.id, status: "konsep" },
          ...current.filter((row) => String(row.surat_terbit_id ?? "") !== newRecord.id),
        ]);
      }
      setActiveTab("archive");
      const finalNumberLabel = String(saved.nomor_surat ?? previewNumber);
      const warnings = [result.outgoingWarning, result.temporaryDraftWarning].filter(Boolean).join(" · ");
      setMessage(warnings
        ? "PDF surat nomor " + finalNumberLabel + " berhasil disimpan. Catatan: " + warnings
        : "PDF surat nomor " + finalNumberLabel + " berhasil dibuat dan disimpan di arsip privat. Register Surat Keluar berstatus Konsep; status tanda tangan: belum ditandatangani.");
      setStep(0); setSelectedResident(null);
      setRecipientMode("registered"); setNonNikValues({}); setSaveAsTemporaryDraft(false); setNonNikChoiceSearch({});
      setResidentSearch(""); setResidentResults([]); setExtraValues({});
      setNomorSurat("");
      setNomorPreviewKey("");
      setLoadingNomorSurat(true);
      setNomorPreviewRefresh((current) => current + 1);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Surat belum dapat dibuat dan disimpan.");
    } finally {
      setSaving(false);
    }
  }
  function handlePrint() {
    if (!selectedTemplate || !previewHtml) return;
    if (missingRecipientLabels.length) {
      setError("Lengkapi isian sebelum mencetak: " + missingRecipientLabels.join(", "));
      setStep(2); return;
    }
    try { printHtml(previewHtml, selectedTemplate.nama_templat + " - " + (selectedResident?.nama_lengkap ?? ""), config.layout.fitOnePage !== false, config.layout.orientation === "landscape" ? "landscape" : "portrait"); setError(""); }
    catch (printError) { setError(printError instanceof Error ? printError.message : "Jendela cetak gagal dibuka."); }
  }

  const stepLabels = ["Pilih format", allowNonNik ? "Pilih identitas" : residentSelectionRequired ? "Pilih warga" : "Pilih warga (opsional)", "Lengkapi isi", "Pratinjau"];

  return (
    <div className="bj-letter-transaction">
      <header className="bj-module-header bj-letter-transaction__header">
        <div className="bj-module-header__copy">
          <span className="bj-eyebrow"><i /> TRANSAKSI PERSURATAN</span>
          <h1>Buat Surat</h1>
          <p>Pilih template terbit, ambil data penduduk, lengkapi isian, periksa naskah, lalu buat dan simpan PDF final ke arsip privat.</p>
          {linkedRequestId && <div className="bj-letter-transaction__linked-request"><FileCheck2 size={15} /><span>{linkedRequestLoading ? "Memuat permohonan terkait..." : linkedRequestCode ? "Permohonan " + linkedRequestCode + " · " + (linkedRequestServiceName || "Memuat jenis pelayanan") + " · Status: " + linkedRequestStatus.replaceAll("_", " ") : "Tautan permohonan: " + linkedRequestId}</span></div>}
        </div>
        <div className="bj-module-header__actions">
          <Link className="bj-button bj-button--outline" href="/perangkat/surat-arsip"><FileText size={16} /> Surat & arsip</Link>
          <Link className="bj-button bj-button--outline" href="/perangkat/templat-surat"><FilePlus2 size={16} /> Kelola template</Link>
        </div>
      </header>

      <section className="bj-letter-transaction__guide">
        <div><span className="bj-eyebrow">FUNGSI HALAMAN INI</span><strong>Menyusun naskah dan menyimpan PDF final ke arsip surat.</strong><p>Halaman ini belum mengesahkan surat. Setelah PDF tersimpan, lanjutkan ke tab Dokumen & Pengesahan di Pusat Komando untuk mengajukannya kepada pejabat yang ditunjuk.</p></div>
        <div className="bj-letter-transaction__guide-steps"><span>1. Pilih template terbit</span><span>2. Pilih warga dan isi surat</span><span>3. Periksa pratinjau</span><span>4. Simpan PDF ke arsip</span><span>5. Ajukan untuk diperiksa & ditandatangani</span></div>
        <div className="bj-letter-transaction__guide-next"><strong>Setelah PDF tersimpan:</strong><Link href="/perangkat/dashboard?tab=dokumen">Buka antrean Dokumen & Pengesahan <ArrowRight size={14} /></Link></div>
      </section>

      <section className="bj-letter-transaction__summary">
        <article><span>Template aktif</span><strong>{activeTemplateCount}</strong></article>
        <article><span>{linkedRequestId ? "Sesuai jenis layanan" : "Siap digunakan"}</span><strong>{eligibleTemplates.length}</strong></article>
        <article><span>Arsip terbaru dimuat</span><strong>{issuedLetters.length}</strong></article>
        <article><span>Register surat keluar</span><strong>{outgoingRecordsState.length}</strong></article>
      </section>

      <TabList className="bj-letter-transaction__tabs" label="Area persuratan">
        <Tab active={activeTab === "create"} icon={<FilePlus2 size={15} />} onClick={() => setActiveTab("create")}>Buat surat baru</Tab>
        <Tab active={activeTab === "archive"} icon={<FileCheck2 size={15} />} badge={issuedLetters.length} onClick={() => setActiveTab("archive")}>Arsip naskah surat</Tab>
      </TabList>

      {linkedRequestId && !linkedRequestLoading && linkedRequestCode && (
        <div className="bj-letter-transaction__warning">
          <AlertCircle size={17} />
          <span>
            {![ "disetujui", "pembuatan_dokumen" ].includes(linkedRequestStatus)
              ? "Pembuatan surat belum dibuka. Permohonan harus disetujui terlebih dahulu; status saat ini: " + linkedRequestStatus.replaceAll("_", " ") + "."
              : eligibleTemplates.length === 0
                ? requestIssuedTemplateIds.length > 0
                  ? "Semua dokumen template untuk permohonan ini sudah dibuat. Periksa daftar dokumen pada detail permohonan dan lanjutkan penandatanganannya."
                  : "Belum ada template surat terbit yang ditautkan ke layanan " + linkedRequestServiceName + ". Template dari layanan lain sengaja tidak ditampilkan."
                : "Template di bawah ini dibatasi khusus untuk layanan " + linkedRequestServiceName + "."}
          </span>
        </div>
      )}
      {message && <div className="bj-letter-transaction__message"><CheckCircle2 size={17} /><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup pesan"><X size={15} /></button></div>}
      {error && <div className="bj-letter-transaction__error"><AlertCircle size={17} /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Tutup pesan"><X size={15} /></button></div>}

      {activeTab === "create" ? (
        <section className="bj-letter-transaction__workspace bj-panel">
          <nav className="bj-letter-transaction__steps" aria-label="Tahapan pembuatan surat">
            {stepLabels.map((label, index) => (
              <button type="button" key={label} className={(step === index ? "is-active " : "") + (step > index ? "is-done" : "")}
                onClick={() => {
                  const canOpen = index <= step
                    || (linkedRequestReady && Boolean(selectedTemplate) && index === 1)
                    || (linkedRequestReady && Boolean(selectedTemplate) && residentRequirementSatisfied && index === 2)
                    || (linkedRequestReady && Boolean(selectedTemplate) && residentRequirementSatisfied && index === 3);
                  if (canOpen) { setStep(index); setError(""); }
                }}>
                <span>{step > index ? <CheckCircle2 size={17} /> : index + 1}</span>{label}
              </button>
            ))}
          </nav>

          {step === 0 && (
            <div className="bj-letter-transaction__step-content">
              <div className="bj-letter-transaction__section-title"><div><span className="bj-eyebrow">LANGKAH 01</span><h2>Pilih format surat</h2><p>{linkedRequestId ? "Hanya template aktif dan terbit yang terhubung ke jenis pelayanan permohonan ini yang dapat dipilih." : "Hanya template aktif yang sudah memiliki versi terbit dapat dipakai dalam transaksi."}</p></div><span className="bj-letter-transaction__count">{filteredTemplates.length} siap digunakan</span></div>
              <label className="bj-letter-transaction__search"><Search size={17} /><input value={templateSearch} onChange={(event) => setTemplateSearch(event.target.value)} placeholder="Cari nama atau kode template..." /></label>
              {filteredTemplates.length ? (
                <div className="bj-letter-transaction__template-grid">
                  {filteredTemplates.map((template) => (
                    <button type="button" key={template.id} className={"bj-letter-template-card" + (template.id === templateId ? " is-selected" : "")} disabled={!linkedRequestReady} onClick={() => {
                      setTemplateId(template.id);
                      setRecipientMode("registered");
                      setNonNikValues({});
                      setNonNikChoiceSearch({});
                      setSaveAsTemporaryDraft(false);
                      setSelectedResident(null);
                      setResidentSearch("");
                      setResidentResults([]);
                      setNomorSurat("");
                      setLoadingNomorSurat(true);
                      setPerihal(String(getTemplateConfig(template.publishedVersion).content.perihal ?? template.nama_templat));
                      setExtraValues({}); setError(""); setStep(1);
                    }}>
                      <span className="bj-letter-template-card__icon"><FileText size={20} /></span>
                      <span className="bj-letter-template-card__body"><strong>{template.nama_templat}</strong><small>{template.kode_templat}</small><small>{template.uraian || "Format surat desa"}</small></span>
                      <span className="bj-letter-template-card__version">Versi {template.publishedVersion.nomor_versi}</span>
                    </button>
                  ))}
                </div>
              ) : linkedRequestId && !linkedRequestLoading && linkedRequestServiceId ? (
                <div className="bj-letter-transaction__empty"><FileText size={30} /><strong>Template untuk layanan ini belum siap</strong><p>Belum ada template aktif dengan versi terbit yang ditautkan ke <strong>{linkedRequestServiceName}</strong>. Template layanan lain tidak akan ditampilkan agar surat yang salah tidak dibuat. Buka Kelola Template, lalu buat atau pilih template yang benar, hubungkan pada kolom Jenis Pelayanan, simpan, dan terbitkan versinya.</p><Link className="bj-button bj-button--primary" href="/perangkat/templat-surat">Hubungkan / buat template <ArrowRight size={15} /></Link></div>
              ) : (
                <div className="bj-letter-transaction__empty"><FileText size={30} /><strong>{activeTemplateCount ? "Belum ada versi template yang diterbitkan" : "Belum ada template aktif"}</strong><p>Terbitkan versi template terlebih dahulu pada menu Kelola Template Surat. Draft template tidak dapat dipakai untuk penerbitan.</p><Link className="bj-button bj-button--primary" href="/perangkat/templat-surat">Buka Kelola Template <ArrowRight size={15} /></Link></div>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="bj-letter-transaction__step-content">
              <div className="bj-letter-transaction__section-title"><div><span className="bj-eyebrow">LANGKAH 02</span><h2>{recipientMode === "non_nik" ? "Penerima Non-NIK / belum terdaftar" : recipientMode === "none" ? "Tanpa identitas penduduk" : residentSelectionRequired ? "Pilih penduduk terdaftar" : "Data penduduk (opsional)"}</h2><p>{linkedRequestId ? "Surat yang berasal dari permohonan tetap wajib memakai penduduk yang terhubung pada permohonan tersebut." : "Pilih sumber identitas untuk penerima surat. Data Non-NIK tidak akan dibuat sebagai penduduk tetap."}</p></div><span className="bj-letter-transaction__count">{residentSelectionRequired ? "Wajib memilih penduduk" : recipientMode === "non_nik" ? "Input Non-NIK" : "Opsional"}</span></div>
              <div className="bj-letter-transaction__selected-template"><FileText size={17} /><span>Format: <strong>{selectedTemplate?.nama_templat ?? "Belum dipilih"}</strong></span><button type="button" onClick={() => setStep(0)}>Ganti template</button></div>
              {allowNonNik && !linkedRequestId && <TabList className="bj-recipient-mode-picker" appearance="choices" label="Mode identitas penerima">
                <Tab appearance="choice" active={recipientMode === "registered"} onClick={() => { setRecipientMode("registered"); setError(""); }}>Penduduk terdaftar <small>Gunakan data master penduduk desa</small></Tab>
                <Tab appearance="choice" active={recipientMode === "non_nik"} onClick={() => { setRecipientMode("non_nik"); setSelectedResident(null); setResidentResults([]); setError(""); }}>NIK belum terdaftar / Non-NIK <small>Penduduk luar, belum punya NIK, atau bayi baru lahir</small></Tab>
                {!requiresResident && <Tab appearance="choice" active={recipientMode === "none"} onClick={() => { setRecipientMode("none"); setSelectedResident(null); setResidentResults([]); setError(""); }}>Tanpa identitas penerima <small>Untuk berita acara atau dokumen administrasi umum</small></Tab>}
              </TabList>}
              {recipientMode === "registered" && <>
                <form className="bj-letter-resident-search" onSubmit={searchResident}>
                  <label><span>Nama atau NIK penduduk</span><div className="bj-letter-transaction__search"><Search size={17} /><input value={residentSearch} onChange={(event) => setResidentSearch(event.target.value)} placeholder="Ketik nama lengkap atau NIK..." /></div></label>
                  <button className="bj-button bj-button--primary" type="submit" disabled={searchingResidents}>{searchingResidents ? "Mencari..." : "Cari penduduk"}</button>
                </form>
                {residentResults.length > 0 && <div className="bj-letter-resident-results">{residentResults.map((resident) => (
                  <button type="button" key={resident.id} onClick={() => { setSelectedResident(resident); setResidentResults([]); setResidentSearch(resident.nama_lengkap); setError(""); setMessage("Penduduk dipilih. Data yang tersedia akan terisi otomatis."); }}>
                    <span className="bj-letter-resident-results__avatar"><UserRound size={19} /></span><span><strong>{resident.nama_lengkap}</strong><small>{formatFullAddress(resident) || "Alamat belum diisi"}</small></span><ArrowRight size={17} />
                  </button>
                ))}</div>}
                {selectedResident && <div className="bj-letter-resident-selected"><span><CheckCircle2 size={19} /></span><div><small>PENDUDUK TERPILIH</small><strong>{selectedResident.nama_lengkap}</strong><p>{selectedResident.tempat_lahir ? selectedResident.tempat_lahir + ", " : ""}{formatDate(selectedResident.tanggal_lahir, true)} · {formatFullAddress(selectedResident) || "Alamat belum tersedia"}</p></div><button type="button" onClick={() => { setSelectedResident(null); setResidentSearch(""); }}><X size={16} /> Ganti</button></div>}
              </>}
              {recipientMode === "non_nik" && <div className="bj-letter-transaction__resident-facts"><strong><ShieldCheck size={16} /> Identitas akan melekat pada arsip surat</strong><p>Isi detail penerima pada langkah berikutnya. NIK boleh dikosongkan. Sistem menyimpan snapshot pada arsip, bukan pada master penduduk tetap.</p></div>}
              {recipientMode === "none" && <div className="bj-letter-transaction__resident-facts"><strong>Dokumen administrasi umum</strong><p>Template ini mengizinkan penerbitan tanpa identitas penduduk maupun penerima tertentu.</p></div>}
              {linkedRequestId && <div className="bj-letter-transaction__warning"><AlertCircle size={16} /><span>Mode Non-NIK tidak tersedia untuk surat yang terikat ke permohonan. Identitas harus sama dengan pemohon pada permohonan yang telah disetujui.</span></div>}
              <div className="bj-letter-transaction__footer"><button type="button" className="bj-button bj-button--outline" onClick={() => setStep(0)}><ArrowLeft size={16} /> Kembali</button><button type="button" className="bj-button bj-button--primary" disabled={!residentRequirementSatisfied} onClick={() => setStep(2)}>Lanjut isi surat <ArrowRight size={16} /></button></div>
            </div>
          )}

          {step === 2 && (
            <div className="bj-letter-transaction__step-content">
              <div className="bj-letter-transaction__section-title"><div><span className="bj-eyebrow">LANGKAH 03</span><h2>Lengkapi isi surat</h2><p>{residentSelectionRequired ? "Data penduduk terisi otomatis. Periksa nomor otomatis dan lengkapi kolom khusus dari format yang dipilih." : "Lengkapi data kejadian, para pihak, objek, hasil pemeriksaan, atau kesepakatan sesuai format yang dipilih."}</p></div><span className="bj-letter-transaction__count">Isian transaksi</span></div>
              <div className="bj-letter-transaction__selected-template"><FileText size={17} /><span>{selectedTemplate?.nama_templat ?? "Template"}</span><span className="bj-letter-transaction__dot" /><span>{recipientMode === "non_nik" ? "Penerima Non-NIK" : recipientMode === "registered" ? selectedResident?.nama_lengkap ?? (residentSelectionRequired ? "Penduduk belum dipilih" : "Penduduk opsional") : "Tanpa identitas penerima"}</span></div>
              <div className="bj-letter-transaction__form-grid">
                <label className="is-wide"><span>Nomor surat otomatis</span><input value={currentNomorSurat || (selectedTemplateId ? "Menghitung nomor berikutnya..." : "")} readOnly placeholder="Pilih template dan tanggal surat" /><small>Nomor dialokasikan otomatis saat surat disimpan. Pola: nomor/kode klasifikasi/BJ/bulan Romawi/tahun.</small></label>
                <label><span>Tanggal surat <i>*</i></span><input type="date" value={tanggalSurat} onChange={(event) => { setTanggalSurat(event.target.value); setNomorSurat(""); setNomorPreviewKey(""); setLoadingNomorSurat(true); }} /></label>
                <label className="is-wide"><span>Perihal</span><input value={actualPerihal} onChange={(event) => setPerihal(event.target.value)} /></label>
                {recipientMode === "non_nik" && allowNonNik && Array.from(new Set(recipientFields.filter((field) => field.enabled).map((field) => field.category))).map((category) => (
                  <section className="bj-nonnik-field-group is-wide" key={category}>
                    <header><strong>{category}</strong><small>Isi informasi sesuai dokumen atau keterangan yang diberikan penerima.</small></header>
                    <div className="bj-letter-transaction__form-grid">
                      {recipientFields.filter((field) => field.enabled && field.category === category).map((field) => {
                        if (NON_NIK_ADDRESS_KEYS.has(field.key)) {
                          if (field.key !== firstNonNikAddressFieldKey) return null;
                          const requiredRegion = nonNikAddressFields.some((item) => item.key === "alamat_wilayah" && item.required);
                          const requiredStreet = nonNikAddressFields.some((item) => item.key === "alamat" && item.required);
                          return (
                            <div className="bj-nonnik-field is-wide" key="alamat-lengkap">
                              <AlamatLengkapField
                                label="Alamat lengkap"
                                regionValue={parseRegionAddress(nonNikValues.alamat_wilayah)}
                                onRegionChange={(next) => setNonNikValues((current) => ({
                                  ...current,
                                  alamat_wilayah: next,
                                  desa_kelurahan: next?.village_name ?? "",
                                  kecamatan: next?.district_name ?? "",
                                  kabupaten_kota: next?.regency_name ?? "",
                                  provinsi: next?.province_name ?? "",
                                }))}
                                streetValue={String(nonNikValues.alamat ?? "")}
                                onStreetChange={(next) => setNonNikValues((current) => ({ ...current, alamat: next }))}
                                rtValue={String(nonNikValues.rt ?? "")}
                                onRtChange={(next) => setNonNikValues((current) => ({ ...current, rt: next }))}
                                rwValue={String(nonNikValues.rw ?? "")}
                                onRwChange={(next) => setNonNikValues((current) => ({ ...current, rw: next }))}
                                dusunValue={String(nonNikValues.dusun ?? "")}
                                onDusunChange={(next) => setNonNikValues((current) => ({ ...current, dusun: next }))}
                                showStreet={nonNikAddressFields.some((item) => item.key === "alamat")}
                                showRt={nonNikAddressFields.some((item) => item.key === "rt")}
                                showRw={nonNikAddressFields.some((item) => item.key === "rw")}
                                showDusun={nonNikAddressFields.some((item) => item.key === "dusun")}
                                required={requiredRegion}
                                streetRequired={requiredStreet}
                              />
                            </div>
                          );
                        }
                        const rawValue = nonNikValues[field.key];
                        const fieldValue = typeof rawValue === "string" ? rawValue : "";
                        const regionValue = field.type === "address" ? parseRegionAddress(rawValue) : null;
                        const selectedOptions = Array.isArray(rawValue) ? rawValue : [];
                        const searchValue = nonNikChoiceSearch[field.key] ?? "";
                        const visibleOptions = field.options.filter((option) => option.toLocaleLowerCase("id-ID").includes(searchValue.toLocaleLowerCase("id-ID")));
                        const isAgeField = field.key === "usia" || field.autoFrom === "tanggal_lahir";
                        return <div className="bj-nonnik-field" key={field.id}>
                          <label><span>{field.label}{field.required ? <i>*</i> : null}</span>
                            {isAgeField
                              ? <input value={calculateAge(String(nonNikValues.tanggal_lahir ?? ""))} readOnly placeholder="Otomatis dihitung dari tanggal lahir" />
                              : field.type === "address"
                                ? <AddressIndonesiaField value={regionValue} onChange={(next) => setNonNikValues((current) => ({ ...current, [field.key]: next }))} required={field.required} />
                                : field.type === "date"
                                  ? <div className="bj-nonnik-date"><input type="date" value={fieldValue} required={field.required} onChange={(event) => setNonNikValues((current) => ({ ...current, [field.key]: event.target.value }))} /><button type="button" onClick={() => setNonNikValues((current) => ({ ...current, [field.key]: todayLocal() }))}>Set Today</button></div>
                                  : field.type === "time"
                                    ? <><input type="time" value={fieldValue} required={field.required} onChange={(event) => setNonNikValues((current) => ({ ...current, [field.key]: event.target.value }))} /><small>Format 24 jam HH:mm (00:00–23:59).</small></>
                                  : field.type === "textarea"
                                    ? <textarea rows={3} value={fieldValue} required={field.required} onChange={(event) => setNonNikValues((current) => ({ ...current, [field.key]: event.target.value }))} placeholder={"Isi " + field.label.toLowerCase() + "..."} />
                                  : field.type === "text"
                                    ? <>
                                      <input type="text" inputMode={field.key === "nik" ? "numeric" : undefined} value={fieldValue} required={field.required} maxLength={field.key === "nik" ? 16 : undefined} onChange={(event) => setNonNikValues((current) => ({ ...current, [field.key]: field.key === "nik" ? event.target.value.replace(/\D/g, "").slice(0, 16) : event.target.value }))} placeholder={field.key === "nik" ? "NIK sesuai KTP-el" : "Isi " + field.label.toLowerCase() + "..."} />
                                      {field.key === "nik" && <small>Rekomendasi untuk NIK yang diterbitkan di Kecamatan Sekayu: enam digit awal 160601. Gunakan nomor persis seperti dokumen Dukcapil; NIK dari kecamatan lain tetap mengikuti dokumennya.</small>}
                                    </>
                                    : field.type === "number"
                                    ? <input type="number" value={fieldValue} required={field.required} onChange={(event) => setNonNikValues((current) => ({ ...current, [field.key]: event.target.value }))} placeholder="Masukkan angka" />
                                    : field.type === "scroll_select"
                                      ? <div className="bj-nonnik-scroll-select"><input type="search" value={searchValue} onChange={(event) => setNonNikChoiceSearch((current) => ({ ...current, [field.key]: event.target.value }))} placeholder={"Cari " + field.label.toLowerCase() + "..."} /><select size={Math.max(2, Math.min(6, visibleOptions.length + (searchValue ? 0 : 1)))} value={fieldValue} required={field.required} onChange={(event) => setNonNikValues((current) => ({ ...current, [field.key]: event.target.value }))}><option value="">Pilih {field.label.toLowerCase()}...</option>{visibleOptions.map((option) => <option key={option} value={option}>{option}</option>)}</select>{visibleOptions.length === 0 && <small>Tidak ada opsi yang cocok.</small>}</div>
                                      : field.type === "checkbox_group"
                                        ? <div className="bj-nonnik-choice-list">{field.options.map((option) => <label key={option}><input type="checkbox" checked={selectedOptions.includes(option)} onChange={(event) => setNonNikValues((current) => { const selected = Array.isArray(current[field.key]) ? current[field.key] as string[] : []; return { ...current, [field.key]: event.target.checked ? [...selected, option] : selected.filter((item) => item !== option) }; })} /><span>{option}</span></label>)}</div>
                                        : <div className="bj-nonnik-choice-list">{field.options.map((option) => <label key={option}><input type="radio" name={"nonnik-" + field.key} checked={fieldValue === option} required={field.required} onChange={() => setNonNikValues((current) => ({ ...current, [field.key]: option }))} /><span>{option}</span></label>)}</div>}
                          </label>
                        </div>;
                      })}
                    </div>
                  </section>
                ))}
                {recipientMode === "non_nik" && allowNonNik && <label className="bj-nonnik-temporary-save is-wide"><input type="checkbox" checked={saveAsTemporaryDraft} onChange={(event) => setSaveAsTemporaryDraft(event.target.checked)} /><span><strong>Simpan juga sebagai data penduduk sementara / draft</strong><small>Salinan identitas disimpan pada tabel terpisah dan ditautkan ke arsip surat. Tidak dimasukkan ke master penduduk resmi.</small></span></label>}
                {extraTokens.map((token) => { const configuredField = configuredDraftFieldByKey.get(token); return <label key={token} className={MULTILINE_TOKENS.has(token) ? "is-wide" : ""}>
                  <span>{TOKEN_LABELS[token] ?? RESIDENT_TOKENS[token] ?? humanize(token)}{token === "keperluan" ? <i>*</i> : null}</span>
                  {configuredField?.type === "date" || configuredField?.type === "time"
                    ? <><input type={configuredField.type} value={extraValues[token] ?? ""} onChange={(event) => setExtraValues((current) => ({ ...current, [token]: event.target.value }))} />{configuredField.type === "date" ? <small>Disimpan sebagai YYYY-MM-DD, tampil sebagai DD/MM/YYYY.</small> : <small>Format 24 jam HH:mm (00:00–23:59).</small>}</>
                    : MULTILINE_TOKENS.has(token)
                    ? <textarea rows={3} value={extraValues[token] ?? ""} onChange={(event) => setExtraValues((current) => ({ ...current, [token]: event.target.value }))} placeholder={"Isi " + (TOKEN_LABELS[token] ?? RESIDENT_TOKENS[token] ?? humanize(token)).toLowerCase() + "..."} />
                    : <input value={extraValues[token] ?? ""} onChange={(event) => setExtraValues((current) => ({ ...current, [token]: event.target.value }))} placeholder={"Isi " + (TOKEN_LABELS[token] ?? RESIDENT_TOKENS[token] ?? humanize(token)).toLowerCase() + "..."} />}
                { token.startsWith("party_") && token.endsWith("_nik") && <button type="button" onClick={() => void fillPartyFromNik(token.slice(0,-4), extraValues[token] ?? "")}>Isi dari data penduduk</button>}
                </label>;})}
              </div>
              {recipientMode === "registered" && selectedResident ? <div className="bj-letter-transaction__resident-facts"><strong><UserRound size={16} /> Identitas warga yang diambil</strong>
                <div><span>Nama</span><b>{selectedResident.nama_lengkap}</b></div><div><span>NIK</span><b>{selectedResident.nik ?? "Tidak tersedia"}</b></div>
                <div><span>Tempat, tanggal lahir</span><b>{[selectedResident.tempat_lahir, formatDate(selectedResident.tanggal_lahir, true)].filter(Boolean).join(", ") || "Tidak tersedia"}</b></div>
                <div><span>Alamat lengkap</span><b>{formatFullAddress(selectedResident) || "Tidak tersedia"}</b></div>
              </div> : recipientMode === "non_nik" ? <div className="bj-letter-transaction__resident-facts"><strong><ShieldCheck size={16} /> Snapshot penerima Non-NIK</strong><p>Data yang Anda isi akan disimpan bersama arsip surat. NIK tidak diwajibkan kecuali field pada template ditandai wajib.</p></div> : recipientMode === "none" ? <div className="bj-letter-transaction__resident-facts"><strong>Dokumen administrasi umum</strong><p>Template ini tidak memerlukan identitas penduduk. Data pihak atau kegiatan dapat dimasukkan pada field khusus.</p></div> : !requiresResident ? <div className="bj-letter-transaction__resident-facts"><strong>Identitas penduduk opsional</strong><p>Template ini dapat diterbitkan tanpa penduduk terdaftar.</p></div> : null}
              {missingRecipientLabels.length > 0 && <div className="bj-letter-transaction__warning"><AlertCircle size={17} /><span>Masih kosong: {missingRecipientLabels.join(", ")}. Lengkapi sebelum mencetak atau menyimpan surat.</span></div>}
              <div className="bj-letter-transaction__footer"><button type="button" className="bj-button bj-button--outline" onClick={() => setStep(1)}><ArrowLeft size={16} /> Kembali</button><button type="button" className="bj-button bj-button--primary" disabled={!residentRequirementSatisfied || missingRecipientLabels.length > 0} onClick={() => { setError(""); setStep(3); }}>Lihat pratinjau <ArrowRight size={16} /></button></div>
            </div>
          )}

          {step === 3 && (
            <div className="bj-letter-transaction__step-content">
              <div className="bj-letter-transaction__section-title"><div><span className="bj-eyebrow">LANGKAH 04</span><h2>Pratinjau dan penerbitan</h2><p>Periksa dokumen final sebelum dicatat dalam arsip surat desa.</p></div><span className="bj-letter-transaction__count">Snapshot versi {selectedTemplate?.publishedVersion.nomor_versi ?? "—"}</span></div>
              {missingRecipientLabels.length > 0 && <div className="bj-letter-transaction__warning"><AlertCircle size={17} /><span>Masih ada {missingRecipientLabels.length} isian kosong: {missingRecipientLabels.join(", ")}. Kembali ke langkah sebelumnya.</span></div>}
              <div className="bj-letter-transaction__preview-toolbar"><span><ShieldCheck size={16} /> Pratinjau dokumen A4</span><button type="button" className="bj-button bj-button--outline" onClick={handlePrint} disabled={missingRecipientLabels.length > 0}><Printer size={16} /> Pratinjau cetak</button></div>
              <div className="bj-letter-transaction__preview"><iframe title="Pratinjau surat warga" srcDoc={previewHtml} sandbox="allow-same-origin" /></div>
              <div className="bj-letter-transaction__issue-note"><ShieldCheck size={18} /><p><strong>Catatan naskah dan arsip.</strong> Nomor di atas adalah pratinjau urutan berikutnya. Nomor final dialokasikan secara atomik di Supabase saat disimpan, sehingga dua petugas tidak memperoleh nomor yang sama. Penghitung tersimpan terpisah dari arsip dan tidak kembali mundur ketika surat dihapus. PDF A4 dan hash SHA-256 disimpan di bucket privat; status awal <strong>Belum ditandatangani</strong>.</p></div>
              <div className="bj-letter-transaction__footer"><button type="button" className="bj-button bj-button--outline" onClick={() => setStep(2)}><ArrowLeft size={16} /> Kembali edit</button><button type="button" className="bj-button bj-button--primary" onClick={() => void saveIssuedLetter()} disabled={saving || missingRecipientLabels.length > 0 || !residentRequirementSatisfied}>{saving ? "Menyimpan..." : "Simpan ke arsip surat"} <CheckCircle2 size={16} /></button></div>
            </div>
          )}
        </section>
      ) : (
        <section className="bj-letter-transaction__archive bj-panel">
          <div className="bj-letter-transaction__section-title"><div><span className="bj-eyebrow">DOKUMEN TERCATAT</span><h2>Arsip PDF surat</h2><p>PDF final disimpan di bucket privat. Unduhan menggunakan tautan sementara setelah pemeriksaan hak akses.</p></div><label className="bj-letter-transaction__search"><Search size={16} /><input value={archiveSearch} onChange={(event) => { setArchiveSearch(event.target.value); setArchivePage(1); }} placeholder="Cari nomor, nama, perihal..." /></label></div>
          {archiveTotalCount > 0 && renderArchivePagination("top")}
          {archiveLoading ? <div className="bj-module-loading">Memuat arsip surat...</div> : filteredArchive.length ? <div className="bj-letter-archive-list">{filteredArchive.map((record) => {
            const outgoing = outgoingById.get(String(record.id));
            const isPortalDraft = Boolean(record.permohonan_id) && String(record.nomor_surat ?? "").startsWith("DRAFT-");
            const archivedHtml = String(record.isi_final ?? "");
            return <article key={String(record.id)}><span className="bj-letter-archive-list__icon"><FileText size={20} /></span>
              <div className="bj-letter-archive-list__main"><strong>{String(record.perihal ?? record.nama_templat)}</strong><span>{String(record.nomor_surat ?? "Nomor kosong")} · {String(record.nama_penerima ?? "Penerima tidak tercatat")}</span><small>{String(record.nama_templat)} · {formatDate(String(record.tanggal_surat ?? ""), true)}</small></div>
              <div className="bj-letter-archive-list__status"><span className={record.status_tanda_tangan === "ditandatangani" ? "is-signed" : "is-pending"}>{record.status_tanda_tangan === "ditandatangani" ? "Ditandatangani" : record.status_tanda_tangan === "dibatalkan" ? "Dibatalkan" : "Belum ditandatangani"}</span><small>Register: {String(outgoing?.status ?? "Tidak tercatat")}</small></div>
              {String(record.file_path ?? "") ? (
                <a className="bj-button bj-button--outline" href={"/api/perangkat/surat-arsip/" + encodeURIComponent(String(record.id)) + "/download"}>
                  <Download size={15} /> Unduh PDF
                </a>
              ) : isPortalDraft ? (
                <Link className="bj-button bj-button--primary" href={"/perangkat/surat-arsip/draft/" + encodeURIComponent(String(record.id))}>
                  <FileText size={15} /> Lanjutkan draft & buat PDF final
                </Link>
              ) : (
                <button type="button" className="bj-button bj-button--outline" disabled={!archivedHtml.trim()} title={!archivedHtml.trim() ? "Isi naskah lama tidak tersedia untuk dicetak." : "Buka dialog cetak dari naskah HTML yang tersimpan."} onClick={() => { try { if (!archivedHtml.trim()) throw new Error("Isi naskah lama tidak tersedia. Periksa versi dan arsip surat sebelum mencetak ulang."); const archivedOrientation = /A4 landscape/i.test(archivedHtml) ? "landscape" : "portrait"; printHtml(archivedHtml, String(record.nama_templat ?? "Surat") + " - " + String(record.nomor_surat ?? ""), true, archivedOrientation); } catch (printError) { setError(printError instanceof Error ? printError.message : "Dokumen gagal dibuka."); } }}>
                  <Download size={15} /> Pratinjau / cetak naskah
                </button>
              )}
              <Link className="bj-button bj-button--outline" href={"/perangkat/dashboard?surat=" + encodeURIComponent(String(record.id))}>
                <FileCheck2 size={15} /> Kelola di Pusat Komando
              </Link>
            </article>;
          })}</div> : <div className="bj-letter-transaction__empty"><FileCheck2 size={30} /><strong>{archiveSearch ? "Tidak ada surat yang cocok" : "Belum ada surat pada arsip"}</strong><p>{archiveSearch ? "Ubah kata kunci pencarian atau hapus pencarian." : "Surat yang disimpan melalui modul Buat Surat akan muncul di sini."}</p><button type="button" className="bj-button bj-button--primary" onClick={() => { if (archiveSearch) { setArchiveSearch(""); setArchivePage(1); } else setActiveTab("create"); }}>{archiveSearch ? "Hapus pencarian" : "Buat surat pertama"} <ArrowRight size={15} /></button></div>}
          {archiveTotalCount > 0 && renderArchivePagination("bottom")}
        </section>
      )}
      <aside className="bj-letter-transaction__security"><ShieldCheck size={16} /><span>Data identitas hanya dicari saat petugas membutuhkan. Gunakan akun internal berwenang. Kebijakan RLS database masih perlu dibatasi berdasarkan desa, peran, dan tindakan.</span></aside>
    </div>
  );
}
