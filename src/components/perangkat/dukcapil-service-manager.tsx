"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight, CheckCircle2, CircleAlert, CircleHelp, ClipboardCheck, Clock3, Download, FileCheck2,
  FileClock, FileText, LoaderCircle, Plus, RefreshCw, Search,
  Send, ShieldAlert, UserRound, X, FileSignature, History,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatRegionAddress } from "@/components/ui/alamat-indonesia-field";
import { DASHBOARD_REQUESTS_CHANGED } from "./notification-center";

type Row = Record<string, unknown>;
type DbError = { message: string } | null;
type DbResult<T> = { data: T; error: DbError };
type QueryBuilder = PromiseLike<DbResult<Row[] | null>> & {
  eq: (column: string, value: unknown) => QueryBuilder;
  ilike: (column: string, value: string) => QueryBuilder;
  in: (column: string, values: string[]) => QueryBuilder;
  order: (column: string, options: { ascending: boolean }) => QueryBuilder;
  limit: (value: number) => QueryBuilder;
  range: (from: number, to: number) => QueryBuilder;
  select: (columns: string) => QueryBuilder;
  maybeSingle: () => Promise<DbResult<Row | null>>;
  single: () => Promise<DbResult<Row | null>>;
};
type DynamicClient = {
  from: (table: string) => {
    select: (columns: string) => QueryBuilder;
    insert: (values: Row | Row[]) => QueryBuilder;
    update: (values: Row) => QueryBuilder;
    upsert: (values: Row, options: { onConflict: string }) => QueryBuilder;
  };
  rpc: (name: string, args: Row) => Promise<{ data: unknown; error: DbError }>;
};

type Service = { id: string; kode_layanan: string; nama_layanan: string; estimasi_hari_kerja: number; kelompok_layanan?: string };
type Resident = { id: string; nama_lengkap: string; rt?: string | null; rw?: string | null; dusun?: string | null };
type RequestRow = {
  id: string;
  kode_permohonan: string;
  jenis_layanan_id: string;
  pemohon_penduduk_id: string | null;
  status_permohonan: Status;
  prioritas: string;
  tanggal_pengajuan: string;
  tanggal_selesai: string | null;
  catatan_pemohon: string | null;
  catatan_internal: string | null;
  diperbarui_pada: string;
};
type Requirement = { id: string; nama_persyaratan: string; uraian: string | null; wajib: boolean; format_diizinkan: string[]; ukuran_maksimum_mb: number };
type CheckState = "belum_diperiksa" | "lengkap" | "tidak_lengkap" | "tidak_berlaku";
type ChecklistItem = {
  persyaratanId: string;
  namaPersyaratan: string;
  wajib: boolean;
  status: CheckState;
  catatan: string;
  diperiksaPada?: string;
  diperiksaOleh?: string;
};
type Status =
  | "draft" | "diajukan" | "verifikasi_rt_rw" | "verifikasi_desa" | "perlu_perbaikan"
  | "menunggu_persetujuan" | "disetujui" | "ditolak" | "pembuatan_dokumen"
  | "ditandatangani" | "diterbitkan" | "selesai" | "dibatalkan";
type StatusHistory = { id: string; status_sebelumnya: string | null; status_baru: Status; catatan: string | null; diubah_pada: string };
type ActionHistory = { id: string; tindakan: "disetujui" | "ditolak" | "dikembalikan" | "diteruskan" | "catatan"; catatan: string | null; dilakukan_pada: string };
type CoverLetter = {
  id: string;
  surat_terbit_id: string | null;
  nomor_surat: string;
  status_tanda_tangan: string;
  nama_templat: string;
  wajib: boolean;
  status_dokumen: string;
  perihal?: string | null;
  nama_penerima?: string | null;
  tanggal_surat?: string | null;
  dibuat_pada?: string | null;
  file_path?: string | null;
  hash_dokumen?: string | null;
};
type SigningWorkflowSnapshot = {
  id: string;
  surat_terbit_id: string;
  status: string;
  diajukan_pada: string | null;
  diperiksa_pada: string | null;
  ditandatangani_pada: string | null;
  metode_tanda_tangan: string | null;
  catatan_pengajuan: string | null;
  catatan_pemeriksaan: string | null;
};
type SigningHistorySnapshot = {
  id: string;
  surat_terbit_id: string;
  tindakan: string;
  status_sebelumnya: string | null;
  status_baru: string | null;
  catatan: string | null;
  dilakukan_pada: string;
};
type RequestAttachment = { id: string; nama_file: string; file_path: string; tipe_mime: string | null; ukuran_byte: number | null; status_verifikasi: string; persyaratan_id: string | null };
type PortalAnswer = { id: string; nama_kolom: string; nilai_jawaban: unknown };
type StorageSigningClient = { storage: { from: (bucket: string) => { createSignedUrl: (path: string, expiresIn: number) => Promise<{ data: { signedUrl: string } | null; error: DbError }> } } };
type PendingResidentLink = { id: string; nama_lengkap: string; nik_akhiran: string; kk_akhiran: string; email: string | null; dibuat_pada: string };

type Props = { desaId: string; authUserId: string; penggunaId: string; roleCodes: string[]; initialRequestId?: string | null };

const STATUS: Record<Status, { label: string; description: string }> = {
  draft: { label: "Draft", description: "Permohonan belum diajukan." },
  diajukan: { label: "Diterima desa", description: "Permohonan telah dicatat oleh petugas desa." },
  verifikasi_rt_rw: { label: "Verifikasi RT/RW", description: "Keterangan wilayah dan pengantar lingkungan sedang diperiksa." },
  verifikasi_desa: { label: "Verifikasi desa", description: "Petugas desa memeriksa identitas dan kelengkapan persyaratan." },
  perlu_perbaikan: { label: "Perlu perbaikan", description: "Pemohon perlu melengkapi atau memperbaiki persyaratan." },
  menunggu_persetujuan: { label: "Menunggu persetujuan", description: "Menunggu pemeriksaan atau persetujuan pejabat desa." },
  disetujui: { label: "Berkas lengkap", description: "Pemeriksaan desa selesai dan berkas layak diproses untuk pengantar." },
  ditolak: { label: "Ditolak", description: "Permohonan tidak dapat dilanjutkan; alasan harus tercatat." },
  pembuatan_dokumen: { label: "Menyiapkan pengantar", description: "Surat pengantar desa sedang dibuat." },
  ditandatangani: { label: "Pengantar ditandatangani", description: "Surat pengantar desa siap disampaikan ke Disdukcapil." },
  diterbitkan: { label: "Hasil Dukcapil diterima", description: "Dokumen hasil dari Disdukcapil telah diterima atau dikonfirmasi terbit." },
  selesai: { label: "Diserahkan ke warga", description: "Dokumen hasil telah diserahkan kepada pemohon." },
  dibatalkan: { label: "Dibatalkan", description: "Permohonan dihentikan dan tidak dilanjutkan." },
};

const NEXT: Partial<Record<Status, Status[]>> = {
  diajukan: ["verifikasi_rt_rw", "verifikasi_desa", "perlu_perbaikan", "ditolak", "dibatalkan"],
  verifikasi_rt_rw: ["verifikasi_desa", "perlu_perbaikan", "ditolak", "dibatalkan"],
  verifikasi_desa: ["perlu_perbaikan", "menunggu_persetujuan", "disetujui", "ditolak", "dibatalkan"],
  perlu_perbaikan: ["diajukan", "verifikasi_desa", "ditolak", "dibatalkan"],
  menunggu_persetujuan: ["disetujui", "perlu_perbaikan", "ditolak"],
  disetujui: ["pembuatan_dokumen", "dibatalkan"],
  pembuatan_dokumen: ["ditandatangani", "perlu_perbaikan", "dibatalkan"],
  ditandatangani: ["diterbitkan", "ditolak"],
  diterbitkan: ["selesai"],
};
const ACTION_LABEL: Record<ActionHistory["tindakan"], string> = {
  disetujui: "Persetujuan",
  ditolak: "Penolakan",
  dikembalikan: "Dikembalikan untuk perbaikan",
  diteruskan: "Diteruskan ke Disdukcapil",
  catatan: "Catatan petugas",
};
const CHECK_LABEL: Record<CheckState, string> = {
  belum_diperiksa: "Belum diperiksa",
  lengkap: "Lengkap",
  tidak_lengkap: "Belum lengkap",
  tidak_berlaku: "Tidak berlaku",
};
const SIGNING_STATUS_LABEL: Record<string, string> = {
  belum_diajukan: "Belum diajukan",
  diajukan: "Menunggu pemeriksaan",
  siap_ditandatangani: "Siap ditandatangani",
  perlu_perbaikan: "Perlu perbaikan",
  ditolak: "Ditolak",
  ditandatangani_fisik: "Ditandatangani fisik",
  ditandatangani_elektronik: "Ditandatangani elektronik",
  dibatalkan: "Dibatalkan",
};
const SIGNING_ACTION_LABEL: Record<string, string> = {
  diajukan: "Diajukan untuk pemeriksaan",
  siap_ditandatangani: "Disetujui untuk tanda tangan",
  perlu_perbaikan: "Dikembalikan untuk perbaikan",
  ditolak: "Pengajuan tanda tangan ditolak",
  ditandatangani_fisik: "Ditandatangani secara fisik",
  ditandatangani_elektronik: "Ditandatangani secara elektronik",
  dibatalkan: "Alur penandatanganan dibatalkan",
  revisi_naskah: "Naskah surat direvisi",
};

function dateLabel(value: string | null | undefined, withTime = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", withTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" }).format(date);
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Terjadi kesalahan. Silakan coba kembali.";
}

export function DukcapilServiceManager({ desaId, penggunaId, roleCodes, initialRequestId }: Props) {
  const supabase = useMemo(() => createClient() as unknown as DynamicClient, []);
  const canProcessRequests = roleCodes.some((role) => [
    "administrator_platform", "operator_desa", "petugas_pelayanan",
  ].includes(role));
  const isHeadWithoutProcessingRole = roleCodes.includes("kepala_desa") && !canProcessRequests;
  const canReviewResidentLinks = roleCodes.some((role) => ["administrator_platform","kepala_desa","sekretaris_desa","kasi_pemerintahan","operator_desa","petugas_pelayanan"].includes(role));
  const isReviewerReadOnly = !canProcessRequests && roleCodes.some((role) =>
    ["sekretaris_desa", "kasi_pemerintahan"].includes(role),
  );
  const [services, setServices] = useState<Service[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [residentNames, setResidentNames] = useState<Record<string, string>>({});
  const [applicantSnapshots, setApplicantSnapshots] = useState<Record<string, Row>>({});
  const [portalAnswers, setPortalAnswers] = useState<Record<string, PortalAnswer[]>>({});
  const [attachments, setAttachments] = useState<RequestAttachment[]>([]);
  const [pendingResidentLinks, setPendingResidentLinks] = useState<PendingResidentLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("semua");
  const [requestPage, setRequestPage] = useState(1);
  const [requestPageSize, setRequestPageSize] = useState(50);
  const [active, setActive] = useState<RequestRow | null>(null);
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [statusHistory, setStatusHistory] = useState<StatusHistory[]>([]);
  const [actionHistory, setActionHistory] = useState<ActionHistory[]>([]);
  const [coverLetters, setCoverLetters] = useState<CoverLetter[]>([]);
  const [signingFlows, setSigningFlows] = useState<SigningWorkflowSnapshot[]>([]);
  const [signingHistory, setSigningHistory] = useState<SigningHistorySnapshot[]>([]);
  const [signingJourneyError, setSigningJourneyError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [actionNote, setActionNote] = useState("");
  const [selectedNextStatus, setSelectedNextStatus] = useState<Status | "">("");
  const [forwardNote, setForwardNote] = useState("");
  const [progressNote, setProgressNote] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [residentSearch, setResidentSearch] = useState("");
  const [residentResults, setResidentResults] = useState<Resident[]>([]);
  const [selectedResident, setSelectedResident] = useState<Resident | null>(null);
  const [searchingResidents, setSearchingResidents] = useState(false);
  const [applicantNote, setApplicantNote] = useState("");

  const loadDashboardData = useCallback(async () => {
    const nextServices: Service[] = [];
    for (let from = 0; ; from += 1000) {
      const serviceResult = await supabase.from("jenis_layanan")
        .select("id,kode_layanan,nama_layanan,estimasi_hari_kerja,kelompok_layanan")
        .eq("desa_id", desaId).eq("aktif", true)
        .order("urutan", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (serviceResult.error) throw new Error(serviceResult.error.message);
      const batch = (serviceResult.data ?? []) as unknown as Service[];
      nextServices.push(...batch);
      if (batch.length < 1000) break;
    }

    // Read every request in deterministic batches; 1,000 is only the API batch
    // size, never a total-record cap.
    const nextRequests: RequestRow[] = [];
    for (let from = 0; ; from += 1000) {
      const requestResult = await supabase.from("permohonan_layanan")
        .select("id,kode_permohonan,jenis_layanan_id,pemohon_penduduk_id,status_permohonan,prioritas,tanggal_pengajuan,tanggal_selesai,catatan_pemohon,catatan_internal,diperbarui_pada")
        .eq("desa_id", desaId)
        .order("tanggal_pengajuan", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (requestResult.error) throw new Error(requestResult.error.message);
      const batch = (requestResult.data ?? []) as unknown as RequestRow[];
      nextRequests.push(...batch);
      if (batch.length < 1000) break;
    }

    setServices(nextServices);
    setRequests(nextRequests);
    if (nextServices[0]) setSelectedServiceId((current) => current || nextServices[0].id);

    const snapshots: Record<string, Row> = {};
    const residentNamesNext: Record<string, string> = {};
    const residentIds = Array.from(new Set(nextRequests
      .map((item) => item.pemohon_penduduk_id)
      .filter((value): value is string => Boolean(value))));

    // Batch relation lookups to stay below PostgREST URL/parameter limits.
    for (let index = 0; index < nextRequests.length; index += 500) {
      const requestIds = nextRequests.slice(index, index + 500).map((item) => item.id);
      for (let from = 0; ; from += 1000) {
        const snapshotResult = await supabase.from("jawaban_formulir_permohonan")
          .select("permohonan_id,nilai_jawaban")
          .eq("desa_id", desaId).eq("nama_kolom", "data_pemohon_portal")
          .in("permohonan_id", requestIds)
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (snapshotResult.error) break;
        const batch = (snapshotResult.data ?? []) as unknown as Row[];
        for (const row of batch) {
          if (row.permohonan_id && row.nilai_jawaban && typeof row.nilai_jawaban === "object") {
            snapshots[String(row.permohonan_id)] = row.nilai_jawaban as Row;
          }
        }
        if (batch.length < 1000) break;
      }
    }
    setApplicantSnapshots(snapshots);

    for (let index = 0; index < residentIds.length; index += 500) {
      const batchIds = residentIds.slice(index, index + 500);
      const residentResult = await supabase.from("penduduk")
        .select("id,nama_lengkap")
        .eq("desa_id", desaId)
        .in("id", batchIds)
        .range(0, batchIds.length - 1);
      if (!residentResult.error) {
        for (const row of (residentResult.data ?? []) as unknown as Resident[]) {
          residentNamesNext[row.id] = row.nama_lengkap;
        }
      }
    }
    setResidentNames(residentNamesNext);

    if (canReviewResidentLinks) {
      const linkResult = await supabase.rpc("portal_daftar_pengaitan_menunggu", {});
      if (!linkResult.error && Array.isArray(linkResult.data)) {
        setPendingResidentLinks(linkResult.data as PendingResidentLink[]);
      }
    } else {
      setPendingResidentLinks([]);
    }
  }, [desaId, supabase, canReviewResidentLinks]);

  const latestLoad = useRef(Promise.resolve());
  const loadAll = useCallback(() => {
    latestLoad.current = latestLoad.current.then(loadDashboardData, loadDashboardData);
    return latestLoad.current;
  }, [loadDashboardData]);

  useEffect(() => {
    let alive = true;
    let running = false;
    let pendingRefresh = false;

    const load = async () => {
      if (running) {
        pendingRefresh = true;
        return;
      }
      running = true;
      do {
        pendingRefresh = false;
        try {
          await loadAll();
        } catch (error) {
          if (alive) setPageError(errorText(error));
        } finally {
          if (alive) setLoading(false);
        }
      } while (alive && pendingRefresh);
      running = false;
    };

    const refresh = (event: Event) => {
      if ((event as CustomEvent<string>).detail === desaId) void load();
    };

    window.addEventListener(DASHBOARD_REQUESTS_CHANGED, refresh);
    queueMicrotask(() => { if (alive) void load(); });
    return () => {
      alive = false;
      window.removeEventListener(DASHBOARD_REQUESTS_CHANGED, refresh);
    };
  }, [desaId, loadAll]);

  const loadDetail = useCallback(async (request: RequestRow) => {
    setActive(request);
    setDetailLoading(true);
    setDetailError("");
    setActionMessage("");
    setSelectedNextStatus("");
    setActionNote("");
    setSigningFlows([]);
    setSigningHistory([]);
    setSigningJourneyError("");
    try {
      const [requirementResult, historyResult, actionResult, answerResult, portalAnswerResult, attachmentResult, coverLetterResult, documentPlanResult] = await Promise.all([
        supabase.from("persyaratan_layanan").select("id,nama_persyaratan,uraian,wajib,format_diizinkan,ukuran_maksimum_mb")
          .eq("desa_id", desaId).eq("jenis_layanan_id", request.jenis_layanan_id).eq("aktif", true)
          .order("urutan", { ascending: true }).limit(100),
        supabase.from("riwayat_status_permohonan").select("id,status_sebelumnya,status_baru,catatan,diubah_pada")
          .eq("desa_id", desaId).eq("permohonan_id", request.id).order("diubah_pada", { ascending: true }).limit(100),
        supabase.from("tindakan_persetujuan").select("id,tindakan,catatan,dilakukan_pada")
          .eq("desa_id", desaId).eq("permohonan_id", request.id).order("dilakukan_pada", { ascending: true }).limit(100),
        supabase.from("jawaban_formulir_permohonan").select("id,nilai_jawaban")
          .eq("desa_id", desaId).eq("permohonan_id", request.id).eq("nama_kolom", "pemeriksaan_persyaratan").maybeSingle(),
        supabase.from("jawaban_formulir_permohonan").select("id,nama_kolom,nilai_jawaban")
          .eq("desa_id", desaId).eq("permohonan_id", request.id).order("dibuat_pada", { ascending: true }).limit(100),
        supabase.from("lampiran_permohonan").select("id,nama_file,file_path,tipe_mime,ukuran_byte,status_verifikasi,persyaratan_id")
          .eq("desa_id", desaId).eq("permohonan_id", request.id).order("dibuat_pada", { ascending: true }).limit(100),
        supabase.from("surat_terbit").select("id,nomor_surat,status_tanda_tangan,templat_surat_id,perihal,nama_penerima,tanggal_surat,dibuat_pada,file_path,hash_dokumen")
          .eq("desa_id", desaId).eq("permohonan_id", request.id).order("dibuat_pada", { ascending: false }).limit(30),
        supabase.from("permohonan_template_surat").select("id,templat_surat_id,nama_templat,urutan,wajib,status_dokumen,surat_terbit_id")
          .eq("desa_id", desaId).eq("permohonan_id", request.id).order("urutan", { ascending: true }).limit(30),
      ]);
      if (requirementResult.error) throw new Error(requirementResult.error.message);
      if (historyResult.error) throw new Error(historyResult.error.message);
      if (actionResult.error) throw new Error(actionResult.error.message);
      if (answerResult.error) throw new Error(answerResult.error.message);
      if (portalAnswerResult.error) throw new Error(portalAnswerResult.error.message);
      if (attachmentResult.error) throw new Error(attachmentResult.error.message);
      if (coverLetterResult.error) throw new Error(coverLetterResult.error.message);
      const documentPlanTableMissing = Boolean(documentPlanResult.error && /does not exist|could not find the table|schema cache/i.test(documentPlanResult.error.message));
      if (documentPlanResult.error && !documentPlanTableMissing) throw new Error(documentPlanResult.error.message);
      const nextRequirements = (requirementResult.data ?? []) as unknown as Requirement[];
      const savedChecklist = Array.isArray(answerResult.data?.nilai_jawaban)
        ? answerResult.data?.nilai_jawaban as unknown as ChecklistItem[]
        : [];
      const nextChecklist = nextRequirements.map((item) => {
        const saved = savedChecklist.find((row) => row.persyaratanId === item.id);
        return saved ?? {
          persyaratanId: item.id,
          namaPersyaratan: item.nama_persyaratan,
          wajib: item.wajib,
          status: "belum_diperiksa" as CheckState,
          catatan: "",
        };
      });
      setRequirements(nextRequirements);
      setChecklist(nextChecklist);
      setStatusHistory((historyResult.data ?? []) as unknown as StatusHistory[]);
      setActionHistory((actionResult.data ?? []) as unknown as ActionHistory[]);
      const issuedRows = (coverLetterResult.data ?? []) as unknown as Array<{
        id: string;
        nomor_surat: string;
        status_tanda_tangan: string;
        templat_surat_id: string | null;
        perihal: string | null;
        nama_penerima: string | null;
        tanggal_surat: string | null;
        dibuat_pada: string;
        file_path: string | null;
        hash_dokumen: string | null;
      }>;
      const planRows = (documentPlanTableMissing ? [] : documentPlanResult.data ?? []) as unknown as Array<{
        id: string; templat_surat_id: string; nama_templat: string; urutan: number;
        wajib: boolean; status_dokumen: string; surat_terbit_id: string | null;
      }>;
      const plannedIssuedIds = new Set(planRows.map((item) => item.surat_terbit_id).filter(Boolean));
      const nextCoverLetters: CoverLetter[] = planRows.map((plan) => {
        const issued = issuedRows.find((item) => item.id === plan.surat_terbit_id);
        return {
          id: plan.id,
          surat_terbit_id: plan.surat_terbit_id,
          nomor_surat: issued?.nomor_surat ?? "Belum dibuat",
          status_tanda_tangan: issued?.status_tanda_tangan ?? "belum_ditandatangani",
          nama_templat: plan.nama_templat,
          wajib: plan.wajib,
          status_dokumen: plan.status_dokumen,
          perihal: issued?.perihal ?? null,
          nama_penerima: issued?.nama_penerima ?? null,
          tanggal_surat: issued?.tanggal_surat ?? null,
          dibuat_pada: issued?.dibuat_pada ?? undefined,
          file_path: issued?.file_path ?? null,
          hash_dokumen: issued?.hash_dokumen ?? null,
        };
      });
      for (const issued of issuedRows) {
        if (!plannedIssuedIds.has(issued.id)) {
          nextCoverLetters.push({
            id: issued.id,
            surat_terbit_id: issued.id,
            nomor_surat: issued.nomor_surat,
            status_tanda_tangan: issued.status_tanda_tangan,
            nama_templat: "Surat layanan",
            wajib: true,
            status_dokumen: "draft_terbuat",
            perihal: issued.perihal,
            nama_penerima: issued.nama_penerima,
            tanggal_surat: issued.tanggal_surat,
            dibuat_pada: issued.dibuat_pada,
            file_path: issued.file_path,
            hash_dokumen: issued.hash_dokumen,
          });
        }
      }
      setCoverLetters(nextCoverLetters);

      const linkedLetterIds = Array.from(new Set(issuedRows.map((item) => item.id)));
      if (linkedLetterIds.length > 0) {
        const [signingFlowResult, signingHistoryResult] = await Promise.all([
          supabase.from("alur_penandatanganan_surat")
            .select("id,surat_terbit_id,status,diajukan_pada,diperiksa_pada,ditandatangani_pada,metode_tanda_tangan,catatan_pengajuan,catatan_pemeriksaan,dibuat_pada")
            .eq("desa_id", desaId).in("surat_terbit_id", linkedLetterIds)
            .order("dibuat_pada", { ascending: false }).limit(100),
          supabase.from("riwayat_penandatanganan_surat")
            .select("id,surat_terbit_id,tindakan,status_sebelumnya,status_baru,catatan,dilakukan_pada")
            .eq("desa_id", desaId).in("surat_terbit_id", linkedLetterIds)
            .order("dilakukan_pada", { ascending: true }).limit(300),
        ]);
        if (signingFlowResult.error) {
          setSigningJourneyError("Alur pengesahan surat belum dapat dibaca: " + signingFlowResult.error.message);
          setSigningFlows([]);
        } else {
          setSigningFlows((signingFlowResult.data ?? []) as unknown as SigningWorkflowSnapshot[]);
        }
        const signingHistoryError = signingHistoryResult.error?.message;
        if (signingHistoryError) {
          setSigningJourneyError((current) => [
            current,
            "Riwayat tanda tangan belum dapat dibaca: " + signingHistoryError,
          ].filter(Boolean).join(" "));
          setSigningHistory([]);
        } else {
          setSigningHistory((signingHistoryResult.data ?? []) as unknown as SigningHistorySnapshot[]);
        }
      } else {
        setSigningFlows([]);
        setSigningHistory([]);
        setSigningJourneyError("");
      }

      const answerRows = (portalAnswerResult.data ?? []) as unknown as PortalAnswer[];
      setPortalAnswers((current) => ({ ...current, [request.id]: answerRows }));
      const snapshotRow = answerRows.find((row) => row.nama_kolom === "data_pemohon_portal");
      if (snapshotRow?.nilai_jawaban && typeof snapshotRow.nilai_jawaban === "object") {
        setApplicantSnapshots((current) => ({ ...current, [request.id]: snapshotRow.nilai_jawaban as Row }));
      }
      setAttachments((attachmentResult.data ?? []) as unknown as RequestAttachment[]);
      setActionMessage("");
    } catch (error) {
      setDetailError(errorText(error));
      setRequirements([]);
      setChecklist([]);
      setStatusHistory([]);
      setActionHistory([]);
      setCoverLetters([]);
      setPortalAnswers((current) => ({ ...current, [request.id]: [] }));
      setAttachments([]);
    } finally {
      setDetailLoading(false);
    }
  }, [desaId, supabase]);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id-ID");
    return requests.filter((request) => {
      const snapshot = applicantSnapshots[request.id] ?? {};
      const name = residentNames[request.pemohon_penduduk_id ?? ""] ?? String(snapshot.nama_lengkap ?? snapshot.nama_wali ?? "");
      const service = services.find((item) => item.id === request.jenis_layanan_id)?.nama_layanan ?? "";
      const matchesSearch = !term || [request.kode_permohonan, name, service].some((value) => value.toLocaleLowerCase("id-ID").includes(term));
      return matchesSearch && (statusFilter === "semua" || request.status_permohonan === statusFilter);
    });
  }, [requests, residentNames, applicantSnapshots, services, search, statusFilter]);

  const requestTotalPages = Math.max(1, Math.ceil(filteredRequests.length / requestPageSize));
  const pagedRequests = useMemo(() => filteredRequests.slice(
    (requestPage - 1) * requestPageSize,
    requestPage * requestPageSize,
  ), [filteredRequests, requestPage, requestPageSize]);
  const requestFirstRow = filteredRequests.length ? (requestPage - 1) * requestPageSize + 1 : 0;
  const requestLastRow = Math.min(requestPage * requestPageSize, filteredRequests.length);
  const renderRequestPagination = (position: "top" | "bottom") => (
    <div className={"bj-list-pagination bj-list-pagination--" + position}>
      <span>Menampilkan <strong>{requestFirstRow.toLocaleString("id-ID")}–{requestLastRow.toLocaleString("id-ID")}</strong> dari <strong>{filteredRequests.length.toLocaleString("id-ID")}</strong> permohonan</span>
      <div className="bj-list-pagination__controls">
        <label><span>Baris</span>
          <select value={requestPageSize} aria-label="Jumlah permohonan per halaman" onChange={(event) => { setRequestPageSize(Number(event.target.value)); setRequestPage(1); }}>
            <option value={25}>25</option><option value={50}>50</option><option value={100}>100</option><option value={200}>200</option>
          </select>
        </label>
        <button type="button" onClick={() => setRequestPage(1)} disabled={requestPage <= 1 || loading}>Pertama</button>
        <button type="button" onClick={() => setRequestPage((current) => Math.max(1, current - 1))} disabled={requestPage <= 1 || loading}>Sebelumnya</button>
        <strong>Halaman {requestPage.toLocaleString("id-ID")} dari {requestTotalPages.toLocaleString("id-ID")}</strong>
        <button type="button" onClick={() => setRequestPage((current) => Math.min(requestTotalPages, current + 1))} disabled={requestPage >= requestTotalPages || loading}>Berikutnya</button>
        <button type="button" onClick={() => setRequestPage(requestTotalPages)} disabled={requestPage >= requestTotalPages || loading}>Terakhir</button>
      </div>
    </div>
  );

  const initialRequestHandled = useRef<string | null>(null);
  useEffect(() => {
    if (!initialRequestId || loading || initialRequestHandled.current === initialRequestId) return;
    initialRequestHandled.current = initialRequestId;

    void (async () => {
      let target = requests.find((request) => request.id === initialRequestId);
      if (!target) {
        const result = await supabase.from("permohonan_layanan")
          .select("id,kode_permohonan,jenis_layanan_id,pemohon_penduduk_id,status_permohonan,prioritas,tanggal_pengajuan,tanggal_selesai,catatan_pemohon,catatan_internal,diperbarui_pada")
          .eq("desa_id", desaId).eq("id", initialRequestId).maybeSingle();
        if (result.error) throw new Error(result.error.message);
        target = result.data as unknown as RequestRow | null ?? undefined;
        if (target) setRequests((current) => [target!, ...current.filter((item) => item.id !== target!.id)]);
      }
      if (!target) {
        setPageError("Permohonan yang dituju tidak ditemukan atau tidak dapat diakses oleh akun ini.");
        return;
      }
      setSearch(target.kode_permohonan);
      setStatusFilter("semua");
      await loadDetail(target);
    })().catch((error) => setPageError(errorText(error)));
  }, [initialRequestId, loading, requests, supabase, desaId, loadDetail]);

  const requiredChecklist = checklist.filter((item) => item.wajib);
  const requiredComplete = requiredChecklist.length > 0 && requiredChecklist.every((item) => item.status === "lengkap");
  const forwarded = actionHistory.some((item) => item.tindakan === "diteruskan");
  const requiredCoverLetters = coverLetters.filter((item) => item.wajib);
  const signedCoverLettersComplete = requiredCoverLetters.length === 0
    || requiredCoverLetters.every((item) => item.status_tanda_tangan === "ditandatangani");
  const openCount = requests.filter((item) => !["selesai", "ditolak", "dibatalkan"].includes(item.status_permohonan)).length;
  const returnedCount = requests.filter((item) => item.status_permohonan === "perlu_perbaikan").length;
  const completedCount = requests.filter((item) => item.status_permohonan === "selesai").length;
  const nextStatuses = active ? (NEXT[active.status_permohonan] ?? []).filter((status) => {
    if (status === "disetujui") return requiredComplete;
    if (status === "ditandatangani") return signedCoverLettersComplete;
    if (status === "diterbitkan") return forwarded;
    return true;
  }) : [];

  async function refresh() {
    setRefreshing(true);
    try {
      await loadAll();
      if (active) {
        const refreshed = await supabase.from("permohonan_layanan")
          .select("id,kode_permohonan,jenis_layanan_id,pemohon_penduduk_id,status_permohonan,prioritas,tanggal_pengajuan,tanggal_selesai,catatan_pemohon,catatan_internal,diperbarui_pada")
          .eq("desa_id", desaId).eq("id", active.id).maybeSingle();
        if (refreshed.error) throw new Error(refreshed.error.message);
        if (refreshed.data) await loadDetail(refreshed.data as unknown as RequestRow);
      }
    } catch (error) {
      setPageError(errorText(error));
    } finally {
      setRefreshing(false);
    }
  }

  async function findResidents() {
    const term = residentSearch.trim();
    if (term.length < 2) return;
    setSearchingResidents(true);
    setResidentResults([]);
    try {
      let result;
      if (/^\d+$/.test(term)) {
        result = await supabase.from("penduduk").select("id,nama_lengkap,rt,rw,dusun")
          .eq("desa_id", desaId).ilike("nik", term + "%").order("nama_lengkap", { ascending: true }).limit(12);
      } else {
        result = await supabase.from("penduduk").select("id,nama_lengkap,rt,rw,dusun")
          .eq("desa_id", desaId).ilike("nama_lengkap", "%" + term + "%").order("nama_lengkap", { ascending: true }).limit(12);
      }
      if (result.error) throw new Error(result.error.message);
      setResidentResults((result.data ?? []) as unknown as Resident[]);
    } catch (error) {
      setPageError(errorText(error));
    } finally {
      setSearchingResidents(false);
    }
  }

  async function createRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedServiceId || !selectedResident) return;
    setCreating(true);
    setPageError("");
    try {
      const code = "ADM-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
      const created = await supabase.rpc("buat_permohonan_layanan", {
        p_kode_permohonan: code,
        p_jenis_layanan_id: selectedServiceId,
        p_pemohon_penduduk_id: selectedResident.id,
        p_catatan_pemohon: applicantNote.trim() || null,
      });
      if (created.error || !created.data) {
        throw new Error(created.error?.message ?? "Permohonan gagal dibuat.");
      }
      const createdId = String(created.data);
      setCreateOpen(false);
      setSelectedResident(null);
      setResidentSearch("");
      setResidentResults([]);
      setApplicantNote("");
      await loadAll();
      const newRequest = await supabase.from("permohonan_layanan").select("id,kode_permohonan,jenis_layanan_id,pemohon_penduduk_id,status_permohonan,prioritas,tanggal_pengajuan,tanggal_selesai,catatan_pemohon,catatan_internal,diperbarui_pada")
        .eq("desa_id", desaId).eq("id", createdId).single();
      if (newRequest.data) await loadDetail(newRequest.data as unknown as RequestRow);
      setActionMessage("Permohonan dan riwayat awal berhasil dicatat dalam satu transaksi.");
    } catch (error) {
      setPageError(errorText(error));
    } finally {
      setCreating(false);
    }
  }

  async function saveChecklist() {
    if (!active || !requirements.length) return;
    setSavingChecklist(true);
    setDetailError("");
    try {
      const saved = await supabase.rpc("simpan_pemeriksaan_persyaratan_permohonan", {
        p_permohonan_id: active.id,
        p_checklist: checklist,
      });
      if (saved.error) throw new Error(saved.error.message);
      await loadDetail(active);
      setActionMessage("Checklist seluruh persyaratan dan catatan audit berhasil disimpan dalam satu transaksi.");
    } catch (error) {
      setDetailError(errorText(error));
    } finally {
      setSavingChecklist(false);
    }
  }

  async function changeStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !selectedNextStatus) return;
    if (["perlu_perbaikan", "ditolak", "diterbitkan", "selesai"].includes(selectedNextStatus) && !actionNote.trim()) {
      setDetailError("Isi catatan alasan atau keterangan untuk tahapan ini.");
      return;
    }
    setChangingStatus(true);
    setDetailError("");
    setActionMessage("");
    try {
      const updated = await supabase.rpc("ubah_status_permohonan_layanan", {
        p_permohonan_id: active.id,
        p_status_baru: selectedNextStatus,
        p_catatan: actionNote.trim() || null,
      });
      if (updated.error) throw new Error(updated.error.message);
      setActionNote("");
      setSelectedNextStatus("");
      await loadAll();
      const refreshed = await supabase.from("permohonan_layanan").select("id,kode_permohonan,jenis_layanan_id,pemohon_penduduk_id,status_permohonan,prioritas,tanggal_pengajuan,tanggal_selesai,catatan_pemohon,catatan_internal,diperbarui_pada")
        .eq("desa_id", desaId).eq("id", active.id).single();
      if (refreshed.data) await loadDetail(refreshed.data as unknown as RequestRow);
      setActionMessage("Tahapan permohonan dan riwayat audit berhasil disimpan dalam satu transaksi.");
    } catch (error) {
      setDetailError(errorText(error));
    } finally {
      setChangingStatus(false);
    }
  }

  async function recordForward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || active.status_permohonan !== "ditandatangani") return;
    setChangingStatus(true);
    setDetailError("");
    try {
      const result = await supabase.rpc("teruskan_permohonan_layanan", {
        p_permohonan_id: active.id,
        p_catatan: forwardNote.trim() || null,
      });
      if (result.error) throw new Error(result.error.message);
      setForwardNote("");
      await loadDetail(active);
      setActionMessage("Pengiriman berkas ke Disdukcapil berhasil dicatat. Status proses dokumen tetap dipantau sampai ada hasil dari Disdukcapil.");
    } catch (error) {
      setDetailError(errorText(error));
    } finally {
      setChangingStatus(false);
    }
  }

  async function recordProgress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !progressNote.trim()) return;
    setChangingStatus(true);
    setDetailError("");
    try {
      const result = await supabase.from("tindakan_persetujuan").insert({
        desa_id: desaId,
        permohonan_id: active.id,
        petugas_id: penggunaId,
        tindakan: "catatan",
        catatan: "Pembaruan proses Disdukcapil: " + progressNote.trim(),
      });
      if (result.error) throw new Error(result.error.message);
      setProgressNote("");
      await loadDetail(active);
      setActionMessage("Pembaruan proses berhasil dicatat.");
    } catch (error) {
      setDetailError(errorText(error));
    } finally {
      setChangingStatus(false);
    }
  }

  async function verifyResidentLink(linkId: string, status: "disetujui" | "ditolak") {
    setPageError("");
    setActionMessage("");
    try {
      const result = await supabase.rpc("portal_verifikasi_pengaitan_penduduk", {
        p_pengaitan_id: linkId,
        p_status: status,
      });
      if (result.error) throw new Error(result.error.message);
      await loadAll();
      setActionMessage(status === "disetujui"
        ? "Pengaitan akun warga disetujui. Warga kini dapat menggunakan jalur penduduk terdaftar."
        : "Permintaan pengaitan ditolak dan tidak memperoleh akses ke data penduduk.");
    } catch (error) {
      setPageError(errorText(error));
    }
  }
  async function openPortalAttachment(file: RequestAttachment) {
    try {
      const storage = (supabase as unknown as StorageSigningClient).storage;
      const { data, error } = await storage.from("permohonan-warga-private").createSignedUrl(file.file_path, 300);
      if (error || !data?.signedUrl) throw new Error(error?.message ?? "Tautan unduhan tidak tersedia.");
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      setDetailError(errorText(error));
    }
  }
  const serviceName = (serviceId: string) => services.find((service) => service.id === serviceId)?.nama_layanan ?? "Layanan kependudukan";
  const timeline = [
    ...statusHistory.map((item) => ({
      id: "status-" + item.id, date: item.diubah_pada, title: "Status: " + (STATUS[item.status_baru]?.label ?? item.status_baru),
      detail: item.catatan ?? "",
    })),
    ...actionHistory.map((item) => ({
      id: "action-" + item.id, date: item.dilakukan_pada, title: ACTION_LABEL[item.tindakan],
      detail: item.catatan ?? "",
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return (
    <div className="bj-dukcapil-page">
      <header className="bj-dukcapil-header">
        <div>
          <span className="bj-eyebrow"><i /> FASILITASI ADMINISTRASI KEPENDUDUKAN</span>
          <h1>Permohonan & Verifikasi</h1>
          <p>Antrean pelayanan warga untuk memeriksa identitas dan dokumen, menyimpan checklist, memproses status, serta memantau hasil layanan sampai diserahkan.</p>
        </div>
        <div className="bj-dukcapil-header__actions">
          <details className="bj-dukcapil-help">
            <summary><CircleHelp size={14} /> Bantuan</summary>
            <div className="bj-dukcapil-help__panel">
              <section className="bj-dukcapil-guide">
                <div><span className="bj-eyebrow">FUNGSI HALAMAN INI</span><strong>Meja kerja untuk memproses permohonan administrasi kependudukan warga.</strong><p>Gunakan di sini untuk mencatat pengajuan, memeriksa persyaratan, memperbarui status, menautkan surat pengantar, serta memantau hasil dari Disdukcapil. Untuk mengatur jenis layanan dan persyaratan baku, gunakan <Link href="/perangkat/pelayanan">Standar Pelayanan & SPM</Link>.</p></div>
                <div className="bj-dukcapil-guide__steps"><span>1. Catat pengajuan</span><span>2. Periksa berkas</span><span>3. Persetujuan</span><span>4. Surat & tanda tangan</span><span>5. Disdukcapil & serah hasil</span></div>
              </section>
              <aside className="bj-dukcapil-notice">
                <ShieldAlert size={18} />
                <p><strong>Batas kewenangan desa:</strong> modul ini digunakan untuk fasilitasi administrasi, pemeriksaan berkas, surat pengantar, dan pencatatan penyerahan/pemantauan. Modul tidak mengakses SIAK, tidak mengubah data pusat Dukcapil, dan tidak menerbitkan KTP-el atau KK.</p>
              </aside>
            </div>
          </details>
          <button type="button" className="bj-button bj-button--outline" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? "bj-spin" : ""} /> Segarkan
          </button>
          {canProcessRequests && (
            <button type="button" className="bj-button bj-button--primary" onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> Permohonan baru
            </button>
          )}
        </div>
      </header>

      {canReviewResidentLinks && pendingResidentLinks.length > 0 && (
        <section className="bj-panel bj-dukcapil-link-queue">
          <div className="bj-dukcapil-panel-heading">
            <div><span className="bj-eyebrow">VERIFIKASI IDENTITAS WARGA</span><h2>Permintaan pengaitan akun</h2></div>
            <span className="bj-dukcapil-count">{pendingResidentLinks.length} menunggu</span>
          </div>
          <p className="bj-dukcapil-link-queue__note">Setujui hanya setelah petugas mencocokkan langsung identitas warga dengan KTP dan Kartu Keluarga asli. NIK dan nomor KK di daftar ini disamarkan.</p>
          <div className="bj-dukcapil-link-queue__list">
            {pendingResidentLinks.map((link) => (
              <article key={link.id}>
                <div><strong>{link.nama_lengkap}</strong><small>{link.email || "Email akun tidak tersedia"} · NIK berakhir {link.nik_akhiran || "—"} · KK berakhir {link.kk_akhiran || "—"}</small><small>Diajukan {dateLabel(link.dibuat_pada, true)}</small></div>
                <div className="bj-dukcapil-link-queue__actions">
                  <button type="button" className="bj-button bj-button--outline" onClick={() => void verifyResidentLink(link.id, "ditolak")}>Tolak</button>
                  <button type="button" className="bj-button bj-button--success" onClick={() => void verifyResidentLink(link.id, "disetujui")}>Setujui pengaitan</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="bj-dukcapil-stats">
        <article><span className="bj-dukcapil-stat-icon"><FileClock size={18} /></span><strong>{requests.length.toLocaleString("id-ID")}</strong><small>Total permohonan</small></article>
        <article><span className="bj-dukcapil-stat-icon is-blue"><Clock3 size={18} /></span><strong>{openCount.toLocaleString("id-ID")}</strong><small>Masih diproses desa</small></article>
        <article><span className="bj-dukcapil-stat-icon is-amber"><CircleAlert size={18} /></span><strong>{returnedCount.toLocaleString("id-ID")}</strong><small>Perlu perbaikan</small></article>
        <article><span className="bj-dukcapil-stat-icon is-green"><Send size={18} /></span><strong>{completedCount.toLocaleString("id-ID")}</strong><small>Diserahkan kembali kepada warga</small></article>
      </section>

      {pageError && <div className="bj-dukcapil-error"><CircleAlert size={17} />{pageError}</div>}

      <div className="bj-dukcapil-layout">
        <section className="bj-panel bj-dukcapil-queue">
          <div className="bj-dukcapil-panel-heading">
            <div><span className="bj-eyebrow">MEJA PELAYANAN</span><h2>Daftar permohonan</h2></div>
            <span className="bj-dukcapil-count">{filteredRequests.length} data</span>
          </div>
          <label className="bj-dukcapil-search"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setRequestPage(1); }} placeholder="Cari nomor, nama, atau layanan..." /></label>
          <select className="bj-dukcapil-filter" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setRequestPage(1); }}>
            <option value="semua">Semua status</option>
            {Object.entries(STATUS).filter(([key]) => key !== "draft").map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
          </select>
          {loading ? <div className="bj-dukcapil-loading"><LoaderCircle className="bj-spin" size={20} /> Memuat permohonan...</div>
            : filteredRequests.length ? <div className="bj-dukcapil-request-list">
              {pagedRequests.map((request) => (
                <button type="button" key={request.id} className={"bj-dukcapil-request" + (active?.id === request.id ? " is-active" : "")} onClick={() => void loadDetail(request)}>
                  <span className="bj-dukcapil-request__main">
                    <strong>{request.kode_permohonan}</strong>
                    <small>{residentNames[request.pemohon_penduduk_id ?? ""] ?? String(applicantSnapshots[request.id]?.nama_lengkap ?? applicantSnapshots[request.id]?.nama_wali ?? "Pemohon Portal")}</small>
                    <small>{serviceName(request.jenis_layanan_id)} · {dateLabel(request.tanggal_pengajuan)}</small>
                  </span>
                  <span className={"bj-dukcapil-status status-" + request.status_permohonan}>{STATUS[request.status_permohonan]?.label ?? request.status_permohonan}</span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
            : <div className="bj-dukcapil-empty"><ClipboardCheck size={26} /><strong>Belum ada permohonan</strong><p>Permohonan yang dicatat petugas akan muncul di sini.</p>{canProcessRequests && <button type="button" className="bj-text-button" onClick={() => setCreateOpen(true)}>Catat permohonan pertama</button>}</div>}
          {filteredRequests.length > 0 && renderRequestPagination("bottom")}
        </section>

        <section className="bj-panel bj-dukcapil-detail">
          {!active ? <div className="bj-dukcapil-empty bj-dukcapil-empty--detail"><FileCheck2 size={30} /><strong>Pilih permohonan</strong><p>Pilih satu nomor permohonan untuk memeriksa kelengkapan, mengubah tahapan, dan melihat riwayat proses.</p></div>
            : <>
              <div className="bj-dukcapil-panel-heading">
                <div><span className="bj-eyebrow">RINCIAN PERMOHONAN</span><h2>{active.kode_permohonan}</h2></div>
                <span className={"bj-dukcapil-status status-" + active.status_permohonan}>{STATUS[active.status_permohonan]?.label ?? active.status_permohonan}</span>
              </div>
              {detailLoading ? <div className="bj-dukcapil-loading"><LoaderCircle size={20} className="bj-spin" /> Memuat rincian...</div>
                : <>
                  <div className="bj-dukcapil-detail-core">
                  <div className="bj-dukcapil-facts">
                    <div><small>Pemohon</small><strong>{residentNames[active.pemohon_penduduk_id ?? ""] ?? String(applicantSnapshots[active.id]?.nama_lengkap ?? applicantSnapshots[active.id]?.nama_wali ?? "Pemohon Portal")}</strong></div>
                    <div><small>Jenis layanan</small><strong>{serviceName(active.jenis_layanan_id)}</strong></div>
                    <div><small>Tanggal diterima</small><strong>{dateLabel(active.tanggal_pengajuan, true)}</strong></div>
                    <div><small>Status terakhir</small><strong>{STATUS[active.status_permohonan]?.description}</strong></div>
                  </div>
                  {active.catatan_pemohon && <div className="bj-dukcapil-notes"><strong>Catatan saat pengajuan</strong><p>{active.catatan_pemohon}</p></div>}
                  {detailError && <div className="bj-dukcapil-error"><CircleAlert size={16} />{detailError}</div>}
                  {actionMessage && <div className="bj-dukcapil-success"><CheckCircle2 size={16} />{actionMessage}</div>}

                  {applicantSnapshots[active.id] && (
                    <section className="bj-dukcapil-subsection bj-dukcapil-portal-data">
                      <div className="bj-dukcapil-subheading"><div><span className="bj-eyebrow">DATA DARI PORTAL WARGA</span><h3>Identitas pemohon</h3></div><span>{String(applicantSnapshots[active.id].kategori_penduduk ?? "").replaceAll("_", " ")}</span></div>
                      <div className="bj-dukcapil-portal-grid">
                        {Object.entries(applicantSnapshots[active.id]).filter(([key, value]) => !["versi","sumber","wilayah_id"].includes(key) && value !== null && value !== undefined && String(value).trim() !== "").map(([key, value]) => (
                          <div key={key}><small>{key.replaceAll("_", " ")}</small><strong>{typeof value === "object" ? (formatRegionAddress(value) || "—") : String(value)}</strong></div>
                        ))}
                      </div>
                    </section>
                  )}

                  {(portalAnswers[active.id] ?? []).some((row) => !["data_pemohon_portal","pemeriksaan_persyaratan","tanggapan_pemohon"].includes(row.nama_kolom)) && (
                    <section className="bj-dukcapil-subsection">
                      <div className="bj-dukcapil-subheading"><div><span className="bj-eyebrow">FORMULIR WARGA</span><h3>Jawaban formulir layanan</h3></div></div>
                      <div className="bj-dukcapil-portal-grid">
                        {(portalAnswers[active.id] ?? []).filter((row) => !["data_pemohon_portal","pemeriksaan_persyaratan","tanggapan_pemohon"].includes(row.nama_kolom)).map((row) => (
                          <div key={row.id}><small>{row.nama_kolom.replaceAll("_", " ")}</small><strong>{typeof row.nilai_jawaban === "object" ? JSON.stringify(row.nilai_jawaban) : String(row.nilai_jawaban ?? "—")}</strong></div>
                        ))}
                      </div>
                    </section>
                  )}

                  {(portalAnswers[active.id] ?? []).some((row) => row.nama_kolom === "tanggapan_pemohon") && (
                    <section className="bj-dukcapil-subsection">
                      <div className="bj-dukcapil-subheading"><div><span className="bj-eyebrow">TANGGAPAN WARGA</span><h3>Respons atas permintaan perbaikan</h3></div></div>
                      {(() => {
                        const row = (portalAnswers[active.id] ?? []).find((item) => item.nama_kolom === "tanggapan_pemohon");
                        const replies = Array.isArray(row?.nilai_jawaban) ? row.nilai_jawaban as Record<string, unknown>[] : [];
                        return replies.map((reply, index) => <div className="bj-dukcapil-notes" key={index}><strong>{dateLabel(String(reply.dikirim_pada ?? "" ), true)}</strong><p>{String(reply.pesan ?? "")}</p></div>);
                      })()}
                    </section>
                  )}

                  {attachments.length > 0 && (
                    <section className="bj-dukcapil-subsection">
                      <div className="bj-dukcapil-subheading"><div><span className="bj-eyebrow">DOKUMEN PEMOHON</span><h3>Lampiran dari portal masyarakat</h3></div><span>{attachments.length} file</span></div>
                      <div className="bj-dukcapil-attachments">
                        {attachments.map((file) => (
                          <article key={file.id}>
                            <span><FileText size={17} /><strong>{file.nama_file}</strong><small>{file.status_verifikasi === "valid" ? "Terverifikasi" : file.status_verifikasi === "tidak_valid" ? "Tidak valid" : "Menunggu pemeriksaan"} · {file.ukuran_byte ? Math.max(1, Math.round(file.ukuran_byte / 1024)) + " KB" : "Ukuran tidak tersedia"}</small></span>
                            <button type="button" className="bj-button bj-button--outline" onClick={() => void openPortalAttachment(file)}><Download size={14} /> Buka file</button>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                  </div>
                  <aside className="bj-dukcapil-inspector" aria-label="Workflow dan tindakan permohonan">
                  <section className="bj-dukcapil-subsection">
                    <div className="bj-dukcapil-subheading"><div><span className="bj-eyebrow">PEMERIKSAAN BERKAS</span><h3>Checklist persyaratan</h3></div><span>{requiredChecklist.filter((item) => item.status === "lengkap").length}/{requiredChecklist.length} wajib lengkap</span></div>
                    {requirements.length === 0 ? <div className="bj-dukcapil-inline-warning"><CircleAlert size={16} /><span>Belum ada persyaratan aktif untuk layanan ini. Lengkapi dahulu melalui <Link href="/perangkat/pelayanan">Katalog layanan & persyaratan</Link>.</span></div>
                      : <>
                        <div className="bj-dukcapil-checklist">
                          {checklist.map((item, index) => (
                            <div className="bj-dukcapil-check-row" key={item.persyaratanId}>
                              <div className="bj-dukcapil-check-copy"><strong>{index + 1}. {item.namaPersyaratan}</strong><small>{item.wajib ? "Wajib untuk setiap permohonan" : "Kondisional · periksa bila sesuai skenario pengajuan"}{requirements[index]?.uraian ? " · " + requirements[index].uraian : ""}</small></div>
                              <select disabled={!canProcessRequests} value={item.status} aria-label={"Status " + item.namaPersyaratan} onChange={(event) => setChecklist((current) => current.map((row) => row.persyaratanId === item.persyaratanId ? { ...row, status: event.target.value as CheckState } : row))}>
                                {Object.entries(CHECK_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                              </select>
                              <input disabled={!canProcessRequests} value={item.catatan} onChange={(event) => setChecklist((current) => current.map((row) => row.persyaratanId === item.persyaratanId ? { ...row, catatan: event.target.value } : row))} placeholder="Catatan petugas (opsional)" />
                            </div>
                          ))}
                        </div>
                        <div className="bj-dukcapil-check-footer">
                          <span>{requiredComplete ? "Semua persyaratan wajib telah dinyatakan lengkap." : "Periksa setiap persyaratan wajib sebelum menyetujui berkas."}</span>
                          {canProcessRequests
                            ? <button type="button" className="bj-button bj-button--outline" onClick={() => void saveChecklist()} disabled={savingChecklist}>
                                {savingChecklist ? <LoaderCircle size={15} className="bj-spin" /> : <ClipboardCheck size={15} />} Simpan pemeriksaan
                              </button>
                            : <small className="bj-dukcapil-readonly">Akun ini hanya dapat melihat checklist. Pemeriksaan dan penyimpanan dilakukan oleh petugas berwenang.</small>}
                        </div>
                      </>}
                  </section>

                  <section className="bj-dukcapil-subsection bj-dukcapil-linked-journey">
                    <div className="bj-dukcapil-subheading">
                      <div><span className="bj-eyebrow">ALUR DESA DAN DOKUMEN</span><h3>Perjalanan pekerjaan terkait</h3></div>
                      <span>Permohonan · Surat · Pengesahan</span>
                    </div>

                    <div className="bj-dukcapil-journey-grid">
                      <div className="bj-dukcapil-journey-lane bj-dukcapil-journey-lane--request">
                        <div className="bj-dukcapil-journey-lane__heading">
                          <span className="bj-dukcapil-journey-lane__number">01</span>
                          <div><strong>Perjalanan permohonan</strong><small>Verifikasi desa sampai hasil pelayanan</small></div>
                          <span className={"bj-dukcapil-status status-" + active.status_permohonan}>{STATUS[active.status_permohonan]?.label ?? active.status_permohonan}</span>
                        </div>

                        <div className="bj-dukcapil-stage-strip">
                          {(["diajukan", "verifikasi_rt_rw", "verifikasi_desa", "menunggu_persetujuan", "disetujui", "pembuatan_dokumen", "ditandatangani", "diterbitkan", "selesai"] as Status[]).map((status, itemIndex, order) => {
                            const currentIndex = order.indexOf(active.status_permohonan);
                            return <div className={"bj-dukcapil-stage" + (currentIndex >= 0 && itemIndex < currentIndex ? " is-done" : currentIndex === itemIndex ? " is-current" : "")} key={status}>
                              <span>{currentIndex >= 0 && itemIndex < currentIndex ? <CheckCircle2 size={13} /> : itemIndex + 1}</span><small>{STATUS[status].label}</small>
                            </div>;
                          })}
                        </div>

                        {["perlu_perbaikan", "ditolak", "dibatalkan"].includes(active.status_permohonan) && (
                          <div className="bj-dukcapil-branch-note">
                            <strong>Jalur khusus: {STATUS[active.status_permohonan]?.label ?? active.status_permohonan}</strong>
                            <span>Status ini berada di luar urutan utama. Baca alasan dan tindakan terakhir pada Riwayat tindakan sebelum melanjutkan atau menutup permohonan.</span>
                          </div>
                        )}

                        {isHeadWithoutProcessingRole ? (
                          <div className="bj-dukcapil-authority-lock">
                            <ShieldAlert size={17} />
                            <div><strong>Keputusan Kepala Desa belum dapat dijalankan dari akun ini.</strong><p>Anda dapat membaca detail dan riwayatnya. Keputusan resmi tetap mengikuti kewenangan database yang aktif.</p></div>
                          </div>
                        ) : isReviewerReadOnly ? (
                          <div className="bj-dukcapil-authority-lock">
                            <ShieldAlert size={17} />
                            <div><strong>Ruang ini merupakan area baca untuk peran pemeriksa.</strong><p>Telaah naskah Sekretaris Desa/Kasi tersedia pada jalur Dokumen & Pengesahan. Perubahan status permohonan dilakukan oleh Operator/Petugas Pelayanan.</p><Link href="/perangkat/dashboard?tab=dokumen">Buka Dokumen & Pengesahan <ArrowRight size={14} /></Link></div>
                          </div>
                        ) : canProcessRequests ? (
                          <form className="bj-dukcapil-transition" onSubmit={changeStatus}>
                            <label>Tahapan berikutnya
                              <select required value={selectedNextStatus} onChange={(event) => setSelectedNextStatus(event.target.value as Status | "")}>
                                <option value="">Pilih tahapan...</option>
                                {nextStatuses.map((status) => <option key={status} value={status}>{STATUS[status].label}</option>)}
                              </select>
                            </label>
                            <label>Catatan / alasan
                              <textarea value={actionNote} onChange={(event) => setActionNote(event.target.value)} placeholder="Wajib diisi untuk pengembalian, penolakan, dan pencatatan hasil." rows={2} />
                            </label>
                            {selectedNextStatus === "disetujui" && <p className="bj-dukcapil-inline-success">Checklist persyaratan wajib sudah lengkap.</p>}
                            {selectedNextStatus === "diterbitkan" && <p className="bj-dukcapil-inline-warning"><CircleAlert size={15} /> Gunakan tahap ini hanya setelah ada konfirmasi dokumen hasil dari Disdukcapil.</p>}
                            <button type="submit" className={"bj-button " + (selectedNextStatus === "perlu_perbaikan" ? "bj-button--warning" : ["ditolak", "dibatalkan"].includes(selectedNextStatus) ? "bj-button--danger" : ["disetujui", "diterbitkan", "selesai"].includes(selectedNextStatus) ? "bj-button--success" : "bj-button--primary")} disabled={!selectedNextStatus || changingStatus}>
                              {changingStatus ? <LoaderCircle size={15} className="bj-spin" /> : <ArrowRight size={15} />} Simpan tahapan
                            </button>
                          </form>
                        ) : null}

                        {canProcessRequests && active.status_permohonan === "ditandatangani" && (
                          <form className="bj-dukcapil-external-form" onSubmit={recordForward}>
                            <div><strong>Catat pengiriman ke Disdukcapil</strong><small>Gunakan setelah berkas dan surat pengantar benar-benar disampaikan melalui kanal yang berlaku.</small></div>
                            <input value={forwardNote} onChange={(event) => setForwardNote(event.target.value)} placeholder="Nomor agenda / tanggal / kanal penyerahan" />
                            <button type="submit" className="bj-button bj-button--outline" disabled={changingStatus}><Send size={15} /> Catat diteruskan</button>
                          </form>
                        )}
                        {canProcessRequests && !["selesai", "ditolak", "dibatalkan"].includes(active.status_permohonan) && (
                          <form className="bj-dukcapil-progress-form" onSubmit={recordProgress}>
                            <strong>Catat pembaruan dari Disdukcapil / petugas</strong>
                            <textarea rows={2} value={progressNote} onChange={(event) => setProgressNote(event.target.value)} placeholder="Contoh: berkas diminta koreksi, sedang diverifikasi, atau hasil telah diinformasikan." />
                            <button type="submit" className="bj-button bj-button--outline" disabled={changingStatus || !progressNote.trim()}><Plus size={15} /> Simpan catatan proses</button>
                          </form>
                        )}
                        <p className="bj-dukcapil-permission-note">Tahap “Hasil Dukcapil diterima” hanya mencatat hasil dari instansi penerbit. Tahap “Diserahkan ke warga” menandai bahwa proses fasilitasi di desa sudah selesai.</p>
                      </div>

                      <div className="bj-dukcapil-journey-lane bj-dukcapil-journey-lane--letter">
                        <div className="bj-dukcapil-journey-lane__heading">
                          <span className="bj-dukcapil-journey-lane__number">02</span>
                          <div><strong>Perjalanan surat</strong><small>Draft, pemeriksaan, dan pengesahan</small></div>
                          <span className="bj-dukcapil-journey-lane__count">{coverLetters.length} surat</span>
                        </div>

                        <div className="bj-dukcapil-letter-create">
                          <div>
                            <strong>Dokumen layanan terkait</strong>
                            <small>{canProcessRequests && ["disetujui", "pembuatan_dokumen"].includes(active.status_permohonan)
                              ? "Buat atau lanjutkan surat yang ditautkan ke permohonan ini."
                              : canProcessRequests
                                ? "Pembuatan surat baru dibuka setelah permohonan disetujui."
                                : "Daftar surat yang dibuat dari permohonan ini."}</small>
                          </div>
                          {canProcessRequests && ["disetujui", "pembuatan_dokumen"].includes(active.status_permohonan) && (
                            <Link href={"/perangkat/surat-arsip/buat?permohonan=" + encodeURIComponent(active.id)}>
                              {coverLetters.some((letter) => !letter.surat_terbit_id) ? "Lanjutkan draft" : coverLetters.length ? "Tambah / kelola surat" : "Buat surat"} <ArrowRight size={14} />
                            </Link>
                          )}
                        </div>

                        {signingJourneyError && <div className="bj-dukcapil-inline-warning"><CircleAlert size={15} />{signingJourneyError}</div>}

                        {coverLetters.length ? (
                          <div className="bj-dukcapil-letter-journey-list">
                            {coverLetters.map((letter) => {
                              const flow = letter.surat_terbit_id
                                ? signingFlows.find((item) => item.surat_terbit_id === letter.surat_terbit_id)
                                : undefined;
                              const signed = ["ditandatangani_fisik", "ditandatangani_elektronik"].includes(flow?.status ?? "")
                                || (!flow && letter.status_tanda_tangan === "ditandatangani");
                              const signingStatus = flow?.status ?? (signed ? "ditandatangani_fisik" : "belum_diajukan");
                              const isSigningBranch = ["perlu_perbaikan", "ditolak", "dibatalkan"].includes(signingStatus);
                              const events = letter.surat_terbit_id
                                ? signingHistory.filter((item) => item.surat_terbit_id === letter.surat_terbit_id).slice(-3).reverse()
                                : [];
                              const signingSteps = [
                                { label: "Naskah dibuat", complete: Boolean(letter.surat_terbit_id), date: dateLabel(letter.dibuat_pada ?? letter.tanggal_surat, true) },
                                { label: "Diajukan untuk pemeriksaan", complete: Boolean(flow?.diajukan_pada), date: dateLabel(flow?.diajukan_pada, true) },
                                { label: "Pemeriksaan naskah", complete: Boolean(flow?.diperiksa_pada) || signingStatus === "siap_ditandatangani" || signed, date: dateLabel(flow?.diperiksa_pada, true) },
                                { label: "Ditandatangani", complete: signed, date: dateLabel(flow?.ditandatangani_pada, true) },
                              ];
                              return (
                                <article className="bj-dukcapil-letter-journey" key={letter.id}>
                                  <div className="bj-dukcapil-letter-journey__top">
                                    <div>
                                      <span className="bj-eyebrow">{letter.nama_templat} · {letter.wajib ? "WAJIB" : "OPSIONAL"}</span>
                                      <strong>{letter.perihal || letter.nama_templat}</strong>
                                      <small>{letter.nomor_surat} · {letter.nama_penerima || "Penerima mengikuti permohonan"}</small>
                                    </div>
                                    <span className={"bj-dukcapil-letter-status " + (
                                      signed ? "is-signed" :
                                      signingStatus === "siap_ditandatangani" ? "is-ready" :
                                      signingStatus === "diajukan" ? "is-pending" :
                                      isSigningBranch ? "is-branch" : "is-muted"
                                    )}>{SIGNING_STATUS_LABEL[signingStatus] ?? "Belum diajukan"}</span>
                                  </div>

                                  {!letter.surat_terbit_id ? (
                                    <div className={"bj-dukcapil-letter-placeholder" + (letter.status_dokumen === "gagal" ? " is-error" : "")}>
                                      <Clock3 size={15} />
                                      <span>{letter.status_dokumen === "gagal" ? "Pembuatan draft gagal. Perlu dicoba ulang." : "Surat belum dibuat dari template layanan."}</span>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="bj-dukcapil-letter-steps">
                                        {signingSteps.map((step, index) => (
                                          <div className={"bj-dukcapil-letter-step" + (step.complete ? " is-done" : "")} key={step.label}>
                                            <span>{step.complete ? <CheckCircle2 size={12} /> : index + 1}</span>
                                            <div><strong>{step.label}</strong><small>{step.complete ? step.date : index === 0 && letter.file_path ? "PDF final tersedia" : "Menunggu tahap sebelumnya"}</small></div>
                                          </div>
                                        ))}
                                      </div>
                                      {isSigningBranch && <div className="bj-dukcapil-branch-note"><strong>{SIGNING_STATUS_LABEL[signingStatus]}</strong><span>{flow?.catatan_pemeriksaan || flow?.catatan_pengajuan || "Periksa catatan pada riwayat pengesahan."}</span></div>}
                                      {flow?.catatan_pemeriksaan && !isSigningBranch && <p className="bj-dukcapil-letter-note">Catatan pemeriksaan: {flow.catatan_pemeriksaan}</p>}
                                      {events.length > 0 && (
                                        <details className="bj-dukcapil-letter-history">
                                          <summary><History size={13} /> Riwayat pengesahan ({events.length} terbaru)</summary>
                                          <div>{events.map((event) => (
                                            <article key={event.id}>
                                              <span><strong>{SIGNING_ACTION_LABEL[event.status_baru ?? event.tindakan] ?? event.tindakan.replaceAll("_", " ")}</strong><small>{dateLabel(event.dilakukan_pada, true)}</small></span>
                                              {event.catatan && <p>{event.catatan}</p>}
                                            </article>
                                          ))}</div>
                                        </details>
                                      )}
                                      <Link className="bj-dukcapil-letter-open" href={"/perangkat/dashboard?surat=" + encodeURIComponent(letter.surat_terbit_id)}>
                                        Buka detail pengesahan surat <ArrowRight size={13} />
                                      </Link>
                                    </>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="bj-dukcapil-letter-empty">
                            <FileSignature size={22} />
                            <strong>Belum ada surat terkait</strong>
                            <p>Surat akan muncul di sini setelah dibuat dari permohonan ini. Riwayat surat tidak dicampur dengan permohonan lain.</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  <section className="bj-dukcapil-subsection">
                    <div className="bj-dukcapil-subheading"><div><span className="bj-eyebrow">JEJAK ADMINISTRASI</span><h3>Riwayat tindakan</h3></div><span>{timeline.length} aktivitas</span></div>
                    {timeline.length ? <div className="bj-dukcapil-timeline">
                      {timeline.map((item) => <article key={item.id}><i /><div><strong>{item.title}</strong><small>{dateLabel(item.date, true)}</small>{item.detail && <p>{item.detail}</p>}</div></article>)}
                    </div> : <p className="bj-dukcapil-muted">Belum ada riwayat tindakan selain status saat ini.</p>}
                  </section>
                  </aside>
                </>}
            </>}
        </section>
      </div>

      {createOpen && canProcessRequests && (
        <div className="bj-dukcapil-modal-backdrop" role="presentation" onClick={() => !creating && setCreateOpen(false)}>
          <section className="bj-dukcapil-modal bj-panel" role="dialog" aria-modal="true" aria-labelledby="bj-dukcapil-new-title" onClick={(event) => event.stopPropagation()}>
            <header><div><span className="bj-eyebrow">PENCATATAN BARU</span><h2 id="bj-dukcapil-new-title">Permohonan administrasi kependudukan</h2><p>Catat pemohon yang sudah terdata dalam database penduduk desa.</p></div><button type="button" aria-label="Tutup" onClick={() => setCreateOpen(false)} disabled={creating}><X size={19} /></button></header>
            <form onSubmit={createRequest}>
              <label>Jenis layanan
                <select required value={selectedServiceId} onChange={(event) => setSelectedServiceId(event.target.value)}>
                  <option value="">Pilih layanan...</option>
                  {services.map((service) => <option key={service.id} value={service.id}>{service.kode_layanan} · {service.nama_layanan}</option>)}
                </select>
              </label>
              <div className="bj-dukcapil-resident-search">
                <label>Cari pemohon berdasarkan nama atau awalan NIK
                  <div><input value={residentSearch} onChange={(event) => setResidentSearch(event.target.value)} placeholder="Ketik nama atau beberapa digit awal NIK" />
                    <button type="button" className="bj-button bj-button--outline" onClick={() => void findResidents()} disabled={searchingResidents || residentSearch.trim().length < 2}>
                      {searchingResidents ? <LoaderCircle size={15} className="bj-spin" /> : <Search size={15} />} Cari
                    </button></div>
                </label>
                {residentResults.length > 0 && <div className="bj-dukcapil-resident-results">{residentResults.map((resident) => <button type="button" key={resident.id} onClick={() => { setSelectedResident(resident); setResidentResults([]); }}>
                  <UserRound size={16} /><span><strong>{resident.nama_lengkap}</strong><small>{[resident.dusun, resident.rw ? "RW " + resident.rw : "", resident.rt ? "RT " + resident.rt : ""].filter(Boolean).join(" · ") || "Wilayah belum diisi"}</small></span><ArrowRight size={14} />
                </button>)}</div>}
                {residentSearch.trim().length >= 2 && !searchingResidents && residentResults.length === 0 && !selectedResident && <small className="bj-dukcapil-helper">Tidak ada hasil pada pencarian terakhir. Periksa ejaan atau data induk penduduk.</small>}
              </div>
              {selectedResident && <div className="bj-dukcapil-selected-resident"><UserRound size={17} /><span><strong>{selectedResident.nama_lengkap}</strong><small>Pemohon dipilih · identitas sensitif tidak ditampilkan pada daftar.</small></span><button type="button" onClick={() => setSelectedResident(null)}>Ganti</button></div>}
              <label>Keterangan pengajuan
                <textarea value={applicantNote} onChange={(event) => setApplicantNote(event.target.value)} rows={3} placeholder="Contoh: permohonan KTP baru karena perubahan status atau KK karena perubahan anggota keluarga." />
              </label>
              {services.length === 0 && <div className="bj-dukcapil-inline-warning"><CircleAlert size={16} /> Belum ada jenis layanan kependudukan aktif. Tambahkan di Katalog Pelayanan & SPM.</div>}
              <div className="bj-dukcapil-modal-footer">
                <span>Nomor permohonan dibuat otomatis saat disimpan.</span>
                <button type="button" className="bj-button bj-button--outline" onClick={() => setCreateOpen(false)} disabled={creating}>Batal</button>
                <button type="submit" className="bj-button bj-button--primary" disabled={creating || !selectedResident || !selectedServiceId || services.length === 0}>
                  {creating ? <LoaderCircle size={15} className="bj-spin" /> : <Plus size={15} />} Catat permohonan
                </button>
              </div>
            </form>
            <p className="bj-dukcapil-modal-note">Pemohon harus dipilih dari data penduduk desa. Pencarian NIK hanya digunakan untuk menemukan data dan NIK tidak ditampilkan kembali pada hasil pencarian.</p>
          </section>
        </div>
      )}
    </div>
  );
}
