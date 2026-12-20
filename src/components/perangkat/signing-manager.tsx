"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle, ArrowDownToLine, ArrowRight, CheckCircle2, Clock3, FileCheck2,
  FileClock, FileSignature, FileText, History, LoaderCircle,
  LockKeyhole, RefreshCw, Search, Send, ShieldCheck, Upload, UserRound, XCircle, Eye, ChevronDown, X,
  MoreHorizontal, Download, Maximize2, Minimize2, EyeOff, PanelRightOpen, HelpCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Tab, TabList } from "@/components/ui/tabs";

type Row = Record<string, unknown>;
type Letter = Row & {
  id: string; nomor_surat: string; tanggal_surat: string; perihal: string | null;
  nama_penerima: string | null; file_path: string | null; hash_dokumen: string | null;
  isi_final?: string | null;
  templat_surat_id?: string | null;
  status_tanda_tangan: string; nama_templat: string;
};
type Workflow = Row & {
  id: string; surat_terbit_id: string; status: string; pejabat_penandatangan_id: string;
  mandat_penandatangan_id?: string | null;
  pejabat_yang_diatasnamakan_id?: string | null;
  jenis_pelimpahan?: string | null;
  nomor_dasar_pelimpahan?: string | null;
  diajukan_pada: string; catatan_pengajuan: string | null; catatan_pemeriksaan: string | null;
  naskah_path: string; naskah_hash: string;
  file_ttd_path: string | null; hash_file_ttd: string | null; ditandatangani_pada?: string | null;
};
type HistoryItem = Row & {
  id: string; alur_penandatanganan_id: string; surat_terbit_id: string; tindakan: string;
  catatan: string | null; detail?: Row | null; dilakukan_pada: string;
};
type Signer = {
  pengguna_id: string;
  nama_lengkap: string;
  kode_peran: string;
  nama_peran: string;
  mandat_id?: string | null;
  pejabat_yang_diatasnamakan_id?: string | null;
  nama_pejabat_yang_diatasnamakan?: string | null;
  jenis_pelimpahan?: string | null;
  nomor_dasar?: string | null;
  tanggal_dasar?: string | null;
  bukti_path?: string | null;
  berlaku_mulai?: string | null;
  berlaku_sampai?: string | null;
  seluruh_template?: boolean;
  templat_surat_ids?: string[];
};
type MandateRecipient = {
  pengguna_id: string;
  nama_lengkap: string;
  kode_jabatan: string;
  nama_jabatan: string;
};
type TemplateOption = { id: string; nama_templat: string };
type Props = {
  desaId: string; penggunaId: string; roleCodes: string[]; initialLetterId?: string | null;
  letters: Letter[]; workflows: Workflow[]; history: HistoryItem[];
  signers: Signer[];
  mandateRecipients: MandateRecipient[];
  templateOptions: TemplateOption[];
  loadError: string | null;
};
type DbError = { message: string } | null;
type Client = {
  rpc: (name: string, args: Row) => Promise<{ data: unknown; error: DbError }>;
  storage: {
    from: (bucket: string) => {
      upload: (path: string, file: File, options: { contentType: string; upsert: boolean }) => Promise<{ error: DbError }>;
      createSignedUrl: (path: string, expiresIn: number, options?: { download?: string | boolean }) => Promise<{ data: { signedUrl: string } | null; error: DbError }>;
      remove: (paths: string[]) => Promise<{ error: DbError }>;
    };
  };
};

const BUCKET = "arsip-surat-private";
function signerOptionKey(signer: Signer) {
  return signer.mandat_id ? signer.pengguna_id + "::" + signer.mandat_id : signer.pengguna_id;
}
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const STATUS: Record<string, string> = {
  diajukan: "Menunggu pemeriksaan",
  siap_ditandatangani: "Siap ditandatangani",
  perlu_perbaikan: "Perlu perbaikan",
  ditolak: "Ditolak",
  ditandatangani_fisik: "Ditandatangani secara fisik",
  ditandatangani_elektronik: "Ditandatangani elektronik",
  dibatalkan: "Dibatalkan",
};
const STATUS_STYLE: Record<string, string> = {
  diajukan: "is-pending",
  siap_ditandatangani: "is-ready",
  perlu_perbaikan: "is-returned",
  ditolak: "is-rejected",
  ditandatangani_fisik: "is-signed",
  ditandatangani_elektronik: "is-signed",
  dibatalkan: "is-muted",
};
function dateLabel(value: unknown, withTime = false) {
  if (!value) return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", withTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" }).format(date);
}
function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + " MB" : Math.ceil(bytes / 1024) + " KB";
}
async function sha256(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Terjadi kesalahan. Silakan coba kembali.";
}
function todayJakarta() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

export function MandateControl({ roleCodes, penggunaId, letters, workflows, signers, mandateRecipients, templateOptions }: Pick<Props, "roleCodes" | "penggunaId" | "letters" | "workflows" | "signers" | "mandateRecipients" | "templateOptions">) {
  const router = useRouter();
  const db = useMemo(() => createClient() as unknown as Client, []);
  const [busyId, setBusyId] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [mandateRecipientId, setMandateRecipientId] = useState(() => mandateRecipients.find(person => person.kode_jabatan === "sekretaris_desa")?.pengguna_id ?? "");
  const [mandateStartDate, setMandateStartDate] = useState(todayJakarta);
  const [mandateEndDate, setMandateEndDate] = useState("");
  const [mandateScopeAll, setMandateScopeAll] = useState(false);
  const [mandateTemplateIds, setMandateTemplateIds] = useState<string[]>([]);
  const [mandateNote, setMandateNote] = useState("");
  const [mandateConfirmed, setMandateConfirmed] = useState(false);

  const canManageMandates = roleCodes.includes("kepala_desa");
  const canRevokeMandates = canManageMandates || roleCodes.includes("administrator_platform");
  const activeMandates = signers.filter((item) => Boolean(item.mandat_id));

  const popupId = "bj-mandate-popup";
  const refresh = () => router.refresh();
  async function createMandate() {
    if (!canManageMandates || busyId) return;
    if (!mandateRecipientId || !mandateNote.trim() || !mandateConfirmed || (!mandateScopeAll && !mandateTemplateIds.length) || (mandateEndDate && mandateEndDate < mandateStartDate)) {
      return setFeedback({ kind:"error", text:"Lengkapi penerima, periode, alasan, cakupan dan konfirmasi mandat." });
    }
    setBusyId("mandate-create");
    setFeedback(null);
    try {
      const response = await fetch("/api/perangkat/mandat", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({recipientId:mandateRecipientId,start:mandateStartDate,end:mandateEndDate,all:mandateScopeAll,templates:mandateTemplateIds,reason:mandateNote,confirmed:mandateConfirmed}) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Gagal menyimpan mandat.");
      setMandateConfirmed(false);
      setMandateNote("");
      setFeedback({kind:"success",text:"Mandat tersimpan. Log PDF dibuat otomatis dan berlaku sesuai periode serta cakupan."});
      refresh();
    } catch(error) { setFeedback({kind:"error",text:errorMessage(error)}); }
    finally { setBusyId(""); }
  }

  function downloadMandateReport() {
    const rows = [["Referensi mandat","Nomor surat","Perihal","Penandatangan (ID)","Status","Tanggal tanda tangan"], ...workflows.filter(flow => flow.mandat_penandatangan_id).map(flow => {
      const letter = letters.find(item => item.id === flow.surat_terbit_id);
      return [flow.nomor_dasar_pelimpahan || "",letter?.nomor_surat || "",letter?.perihal || "",flow.pejabat_penandatangan_id,STATUS[flow.status] || flow.status,flow.ditandatangani_pada || ""];
    })];
    const csv = rows.map(row => row.map(value => {
      const safe = /^[=+@-]/.test(value.trim()) ? "'" + value : value;
      return '"' + safe.replaceAll('"','""') + '"';
    }).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
    const link = document.createElement("a"); link.href = url; link.download = "Laporan-penggunaan-mandat.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }

  async function revokeMandate(item: Signer) {
    if (!canRevokeMandates || !item.mandat_id) return;
    const reason = window.prompt("Tuliskan alasan pencabutan mandat:");
    if (!reason?.trim()) return;
    setBusyId("mandate-revoke-" + item.mandat_id);
    setFeedback(null);
    try {
      const result = await db.rpc("cabut_mandat_penandatangan_surat", {
        p_mandat_id: item.mandat_id,
        p_alasan: reason.trim(),
      });
      if (result.error) throw new Error(result.error.message);
      setFeedback({ kind: "success", text: "Mandat berhasil dicabut. Penerima mandat tidak dapat lagi menandatangani surat baru atas nama Kepala Desa." });
      refresh();
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }

  async function downloadPrivatePdf(path: string, filename = "Surat-bertanda-tangan.pdf") {
    setBusyId("download-" + path);
    setFeedback(null);
    try {
      const result = await db.storage.from(BUCKET).createSignedUrl(path, 90, { download: filename });
      if (result.error || !result.data?.signedUrl) throw new Error(result.error?.message ?? "Tautan unduhan tidak dapat dibuat.");
      window.open(result.data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }


  if (!canRevokeMandates && !activeMandates.some(item => item.pengguna_id === penggunaId)) return null;
  return (
    <>
      <button type="button" className="bj-button bj-button--primary bj-mandate-trigger" popoverTarget={popupId} aria-haspopup="dialog"><ShieldCheck size={16} /> Mandat Penandatanganan {activeMandates.length > 0 ? "(Aktif)" : ""}</button>
      <div id={popupId} popover="auto" role="dialog" aria-label="Mandat Penandatanganan" className="bj-mandate-dialog">
        <div className="bj-mandate-dialog__toolbar"><strong>Pengaturan mandat</strong><button type="button" className="bj-button bj-button--outline" popoverTarget={popupId} popoverTargetAction="hide" aria-label="Tutup mandat"><X size={18} /> Tutup</button></div>
        {feedback && <p role="status" style={{padding:"12px",color:feedback.kind === "error" ? "#b91c1c" : "#166534"}}>{feedback.text}</p>}
        <section className="bj-mandate-panel">
          <header className="bj-mandate-panel__header">
            <div>
              <span className="bj-eyebrow">PENUGASAN RESMI</span>
              <h2>Mandat Penandatangan Atas Nama Kepala Desa</h2>
              <p>Gunakan saat Kepala Desa berhalangan. Penerima mandat harus perangkat desa aktif dan memiliki kewenangan sesuai cakupan mandat. Log PDF dibuat otomatis.</p>
            </div>
            <span>{activeMandates.length} mandat aktif</span>
            <button type="button" className="bj-button bj-button--outline" onClick={downloadMandateReport}><ArrowDownToLine size={14} /> Laporan penggunaan (CSV)</button>
          </header>

          {!canManageMandates && <p className="bj-mandate-form__empty">Pemberian mandat baru hanya dapat dilakukan oleh Kepala Desa. Akun Anda dapat melihat mandat yang tersedia.</p>}
          {canManageMandates && (
            <div className="bj-mandate-form">
              <div className="bj-mandate-form__heading">
                <strong>Buat mandat baru</strong>
                <small>Mandat hanya dapat diterbitkan oleh akun Kepala Desa yang aktif.</small>
              </div>
              {mandateRecipients.length ? (
                <div className="bj-mandate-form__grid">
                  <label>
                    Penerima mandat
                    <select value={mandateRecipientId} onChange={(event) => setMandateRecipientId(event.target.value)}>
                      <option value="">Pilih perangkat desa</option>
                      {mandateRecipients.map((person) => <option key={person.pengguna_id} value={person.pengguna_id}>{person.nama_lengkap} · {person.nama_jabatan}</option>)}
                    </select>
                  </label>
                  <label>
                    Mulai berlaku
                    <input type="date" value={mandateStartDate} onChange={(event) => setMandateStartDate(event.target.value)} />
                  </label>
                  <label>
                    Berakhir pada (opsional)
                    <input type="date" min={mandateStartDate} value={mandateEndDate} onChange={(event) => setMandateEndDate(event.target.value)} />
                  </label>

                </div>
              ) : (
                <p className="bj-mandate-form__empty">Belum ada perangkat desa aktif dengan akun aktif yang dapat menerima mandat.</p>
              )}

              <div className="bj-mandate-scope">
                <strong>Cakupan surat yang boleh ditandatangani</strong>
                <label className="bj-mandate-scope__all">
                  <input type="checkbox" checked={mandateScopeAll} onChange={(event) => setMandateScopeAll(event.target.checked)} />
                  <span>Semua Master Template surat aktif</span>
                </label>
                {!mandateScopeAll && (
                  <div className="bj-mandate-scope__templates">
                    {templateOptions.map((template) => (
                      <label key={template.id}>
                        <input type="checkbox" checked={mandateTemplateIds.includes(template.id)} onChange={(event) => setMandateTemplateIds((current) => event.target.checked ? [...current, template.id] : current.filter((id) => id !== template.id))} />
                        <span>{template.nama_templat}</span>
                      </label>
                    ))}
                    {!templateOptions.length && <small>Daftar Master Template belum tersedia untuk dipilih.</small>}
                  </div>
                )}
              </div>
              <label className="bj-mandate-form__note">
                Alasan pemberian mandat (wajib)
                <textarea rows={2} value={mandateNote} onChange={(event) => setMandateNote(event.target.value)} maxLength={500} placeholder="Contoh: Kepala Desa sedang berhalangan." />
              </label>
              <label><input type="checkbox" checked={mandateConfirmed} onChange={event => setMandateConfirmed(event.target.checked)} /> Saya memberikan mandat sesuai periode dan cakupan kewenangan di atas.</label>
              <div className="bj-mandate-form__footer">
                <p>Surat yang diproses oleh penerima akan dicatat sebagai ditandatangani <strong>atas nama Kepala Desa</strong>, dilengkapi nomor dasar mandat dan identitas pejabat pengganti.</p>
                <button type="button" className="bj-button bj-button--primary" disabled={busyId === "mandate-create" || !mandateRecipients.length || !mandateConfirmed || !mandateNote.trim()} onClick={() => void createMandate()}>
                  {busyId === "mandate-create" ? <LoaderCircle className="bj-spin" size={15} /> : <ShieldCheck size={15} />} Aktifkan mandat
                </button>
              </div>
            </div>
          )}

          <div className="bj-mandate-list">
            <div className="bj-mandate-list__heading"><strong>Mandat yang masih aktif</strong><small>Mandat yang kedaluwarsa atau dicabut tidak dapat digunakan untuk pengajuan baru.</small></div>
            {activeMandates.length ? activeMandates.map((item) => (
              <article className="bj-mandate-card" key={item.mandat_id}>
                <div>
                  <strong>{item.nama_lengkap} · {item.nama_peran}</strong>
                  <small>Atas nama: {item.nama_pejabat_yang_diatasnamakan || "Kepala Desa"} · Dasar: {item.nomor_dasar || "—"}</small>
                  <small>Masa berlaku: {dateLabel(item.berlaku_mulai)} sampai {item.berlaku_sampai ? dateLabel(item.berlaku_sampai) : "sampai dicabut"}</small>
                  <small>Cakupan: {item.seluruh_template ? "Semua Master Template" : (item.templat_surat_ids ?? []).map((templateId) => templateOptions.find((template) => template.id === templateId)?.nama_templat ?? "Template terbatas").join(", ")}</small>
                </div>
                <div className="bj-mandate-card__actions">
                  {item.bukti_path && <button type="button" className="bj-button bj-button--outline" disabled={busyId === "download-" + item.bukti_path} onClick={() => void downloadPrivatePdf(item.bukti_path!, "Bukti-mandat.pdf")}><ArrowDownToLine size={14} /> Bukti</button>}
                  {canRevokeMandates && <button type="button" className="bj-button bj-button--danger" disabled={busyId === "mandate-revoke-" + item.mandat_id} onClick={() => void revokeMandate(item)}>{busyId === "mandate-revoke-" + item.mandat_id ? <LoaderCircle className="bj-spin" size={14} /> : <XCircle size={14} />} Cabut</button>}
                </div>
              </article>
            )) : <p className="bj-mandate-form__empty">Belum ada mandat penandatangan yang aktif.</p>}
          </div>
        </section>

      </div>
    </>
  );
}

export function SigningManager({
  desaId, penggunaId, roleCodes, initialLetterId, letters, workflows: initialWorkflows,
  history: initialHistory, signers, loadError,
}: Props) {
  const router = useRouter();
  const db = useMemo(() => createClient() as unknown as Client, []);
  const initialLetter = initialLetterId ? letters.find((letter) => letter.id === initialLetterId) : undefined;
  const initialFlow = initialLetter ? initialWorkflows.find((item) => item.surat_terbit_id === initialLetter.id) : undefined;
  const initialFilter = !initialFlow
    ? initialLetter?.status_tanda_tangan === "ditandatangani" ? "selesai" : initialLetter ? "belum" : "semua"
    : initialFlow.status === "diajukan" ? "menunggu"
      : initialFlow.status === "siap_ditandatangani" ? "siap"
        : ["ditandatangani_fisik", "ditandatangani_elektronik"].includes(initialFlow.status) ? "selesai"
          : ["perlu_perbaikan", "ditolak", "dibatalkan"].includes(initialFlow.status) ? "lainnya" : "semua";
  const [workflows, setWorkflows] = useState(initialWorkflows as Workflow[]);
  const [history, setHistory] = useState(initialHistory as HistoryItem[]);
  const [filter, setFilter] = useState(initialFilter);
  const [search, setSearch] = useState(initialLetter?.nomor_surat || initialLetter?.perihal || "");
  const [responsibleFilter, setResponsibleFilter] = useState("semua");
  const [letterPage, setLetterPage] = useState(1);
  const [letterPageSize, setLetterPageSize] = useState(50);
  const [focusedLetterId, setFocusedLetterId] = useState(initialLetterId ?? "");
  const [selectedLetterId, setSelectedLetterId] = useState(initialLetterId ?? letters[0]?.id ?? "");
  const [signerByLetter, setSignerByLetter] = useState<Record<string, string>>({});
  const [noteByLetter, setNoteByLetter] = useState<Record<string, string>>({});
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [revisionFiles, setRevisionFiles] = useState<Record<string, File | null>>({});
  const [revisionNotes, setRevisionNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [expandedLetterId, setExpandedLetterId] = useState(initialLetterId ?? letters[0]?.id ?? "");
  const [pdfPreview, setPdfPreview] = useState<{ url: string; title: string; subtitle: string; letterId: string } | null>(null);
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [showQueue, setShowQueue] = useState(true);
  const [showPreview, setShowPreview] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [listPanelWidth, setListPanelWidth] = useState(860);
  const [previewPanelWidth, setPreviewPanelWidth] = useState(390);
  const resizeDrag = useRef<{ panel: "list" | "preview"; startX: number; startWidth: number } | null>(null);
  const workbenchRef = useRef<HTMLDivElement>(null);
  const [previewedLetterIds, setPreviewedLetterIds] = useState<string[]>([]);
  useEffect(() => {
    setWorkflows(initialWorkflows as Workflow[]);
    setHistory(initialHistory as HistoryItem[]);
  }, [initialWorkflows, initialHistory]);

  const canSubmit = roleCodes.some((role) => ["administrator_platform", "sekretaris_desa", "kasi_pemerintahan", "operator_desa", "petugas_pelayanan"].includes(role));
  const canReview = roleCodes.some((role) => ["administrator_platform", "sekretaris_desa", "kasi_pemerintahan"].includes(role));
  const canSign = roleCodes.some((role) => ["kepala_desa", "sekretaris_desa"].includes(role));

  const workflowByLetter = useMemo(() => {
    const map = new Map<string, Workflow>();
    for (const flow of workflows) if (!map.has(flow.surat_terbit_id)) map.set(flow.surat_terbit_id, flow);
    return map;
  }, [workflows]);
  const signerById = useMemo(() => new Map(signers.map((signer) => [signerOptionKey(signer), signer])), [signers]);
  const counts = useMemo(() => ({
    belum: letters.filter((letter) => {
      const flow = workflowByLetter.get(letter.id);
      return (flow?.status ?? (letter.status_tanda_tangan === "ditandatangani" ? "ditandatangani_fisik" : "belum_diajukan")) === "belum_diajukan";
    }).length,
    diajukan: letters.filter((letter) => workflowByLetter.get(letter.id)?.status === "diajukan").length,
    siap: letters.filter((letter) => workflowByLetter.get(letter.id)?.status === "siap_ditandatangani").length,
    selesai: letters.filter((letter) => {
      const status = workflowByLetter.get(letter.id)?.status ?? (letter.status_tanda_tangan === "ditandatangani" ? "ditandatangani_fisik" : "belum_diajukan");
      return ["ditandatangani_fisik", "ditandatangani_elektronik"].includes(status);
    }).length,
    lainnya: letters.filter((letter) => ["perlu_perbaikan", "ditolak", "dibatalkan"].includes(workflowByLetter.get(letter.id)?.status ?? "")).length,
  }), [letters, workflowByLetter]);
  const visibleLetters = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id-ID");
    return letters.filter((letter) => {
      const flow = workflowByLetter.get(letter.id);
      const text = [letter.nomor_surat, letter.perihal, letter.nama_penerima, letter.nama_templat]
        .map((value) => String(value ?? "")).join(" ").toLocaleLowerCase("id-ID");
      const status = flow?.status ?? (letter.status_tanda_tangan === "ditandatangani" ? "ditandatangani_fisik" : "belum_diajukan");
      const responsibleMatch = responsibleFilter === "semua"
        || (responsibleFilter === "belum" && !flow?.pejabat_penandatangan_id)
        || flow?.pejabat_penandatangan_id === responsibleFilter;
      const filterMatch = filter === "semua"
        || (filter === "belum" && status === "belum_diajukan")
        || (filter === "menunggu" && status === "diajukan")
        || (filter === "siap" && status === "siap_ditandatangani")
        || (filter === "selesai" && ["ditandatangani_fisik", "ditandatangani_elektronik"].includes(status))
        || (filter === "lainnya" && ["perlu_perbaikan", "ditolak", "dibatalkan"].includes(status));
      return (!term || text.includes(term)) && filterMatch && responsibleMatch;
    });
  }, [letters, workflowByLetter, search, filter, responsibleFilter]);

  const letterTotalPages = Math.max(1, Math.ceil(visibleLetters.length / letterPageSize));
  const pagedLetters = useMemo(() => visibleLetters.slice(
    (letterPage - 1) * letterPageSize,
    letterPage * letterPageSize,
  ), [visibleLetters, letterPage, letterPageSize]);
  const letterFirstRow = visibleLetters.length ? (letterPage - 1) * letterPageSize + 1 : 0;
  const letterLastRow = Math.min(letterPage * letterPageSize, visibleLetters.length);
  const selectedLetter = pagedLetters.find((letter) => letter.id === selectedLetterId) ?? pagedLetters[0];
  const signingGridColumns = [
    ...(showQueue ? [`${listPanelWidth}px`] : []),
    ...(showQueue && (showPreview || showInspector) ? ["6px"] : []),
    ...(showPreview ? [`${previewPanelWidth}px`] : []),
    ...(showPreview && showInspector ? ["6px"] : []),
    ...(showInspector ? ["minmax(340px,1fr)"] : []),
  ].join(" ") || "minmax(0,1fr)";
  function beginPanelResize(panel: "list" | "preview", event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeDrag.current = { panel, startX: event.clientX, startWidth: panel === "list" ? listPanelWidth : previewPanelWidth };
  }
  function movePanelResize(event: PointerEvent<HTMLButtonElement>) {
    const drag = resizeDrag.current;
    if (!drag) return;
    const width = drag.startWidth + event.clientX - drag.startX;
    const availableWidth = workbenchRef.current?.clientWidth ?? window.innerWidth;
    if (drag.panel === "list") {
      const reserved = (showPreview ? 320 : 0) + (showInspector ? 340 : 0) + ((showPreview || showInspector) ? 6 : 0) + (showPreview && showInspector ? 6 : 0);
      setListPanelWidth(Math.min(Math.max(520, availableWidth - reserved), Math.max(520, width)));
    } else {
      const reserved = (showQueue ? listPanelWidth : 0) + (showInspector ? 340 : 0) + (showQueue ? 6 : 0) + (showInspector ? 6 : 0);
      setPreviewPanelWidth(Math.min(Math.max(320, availableWidth - reserved), Math.max(320, width)));
    }
  }
  function endPanelResize() { resizeDrag.current = null; }
  function resizePanelByKeyboard(panel: "list" | "preview", event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const change = event.key === "ArrowRight" ? 24 : -24;
    const availableWidth = workbenchRef.current?.clientWidth ?? window.innerWidth;
    if (panel === "list") {
      const reserved = (showPreview ? 320 : 0) + (showInspector ? 340 : 0) + ((showPreview || showInspector) ? 6 : 0) + (showPreview && showInspector ? 6 : 0);
      setListPanelWidth((width) => Math.min(Math.max(520, availableWidth - reserved), Math.max(520, width + change)));
    } else {
      const reserved = (showQueue ? listPanelWidth : 0) + (showInspector ? 340 : 0) + (showQueue ? 6 : 0) + (showInspector ? 6 : 0);
      setPreviewPanelWidth((width) => Math.min(Math.max(320, availableWidth - reserved), Math.max(320, width + change)));
    }
  }
  const renderLetterPagination = (position: "top" | "bottom") => (
    <div className={"bj-list-pagination bj-list-pagination--" + position}>
      <span>Menampilkan <strong>{letterFirstRow.toLocaleString("id-ID")}–{letterLastRow.toLocaleString("id-ID")}</strong> dari <strong>{visibleLetters.length.toLocaleString("id-ID")}</strong> surat</span>
      <div className="bj-list-pagination__controls">
        <label><span>Baris</span>
          <select value={letterPageSize} aria-label="Jumlah surat per halaman" onChange={(event) => { setLetterPageSize(Number(event.target.value)); setLetterPage(1); }}>
            <option value={25}>25</option><option value={50}>50</option><option value={100}>100</option><option value={200}>200</option>
          </select>
        </label>
        <button type="button" onClick={() => setLetterPage(1)} disabled={letterPage <= 1}>Pertama</button>
        <button type="button" onClick={() => setLetterPage((current) => Math.max(1, current - 1))} disabled={letterPage <= 1}>Sebelumnya</button>
        <strong>Halaman {letterPage.toLocaleString("id-ID")} dari {letterTotalPages.toLocaleString("id-ID")}</strong>
        <button type="button" onClick={() => setLetterPage((current) => Math.min(letterTotalPages, current + 1))} disabled={letterPage >= letterTotalPages}>Berikutnya</button>
        <button type="button" onClick={() => setLetterPage(letterTotalPages)} disabled={letterPage >= letterTotalPages}>Terakhir</button>
      </div>
    </div>
  );

  useEffect(() => {
    if (!focusedLetterId) return;
    const matchIndex = visibleLetters.findIndex((letter) => letter.id === focusedLetterId);
    if (matchIndex < 0) return;
    const frame = window.requestAnimationFrame(() => {
      setLetterPage(Math.floor(matchIndex / letterPageSize) + 1);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusedLetterId, visibleLetters, letterPageSize]);

  useEffect(() => {
    if (!focusedLetterId) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("signing-letter-" + focusedLetterId)?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusedLetterId, visibleLetters.length, letterPage]);

  function refresh() {
    router.refresh();
  }
  function updateWorkflowAndHistory(flow: Workflow, nextStatus: string, note: string, action: string) {
    setWorkflows((current) => current.map((item) => item.id === flow.id ? { ...item, status: nextStatus } : item));
    setHistory((current) => [{
      id: "local-" + crypto.randomUUID(),
      alur_penandatanganan_id: flow.id,
      surat_terbit_id: flow.surat_terbit_id,
      tindakan: action,
      status_sebelumnya: flow.status,
      status_baru: nextStatus,
      dilakukan_oleh: penggunaId,
      catatan: note || null,
      dilakukan_pada: new Date().toISOString(),
    } as HistoryItem, ...current]);
  }

  function preferredSigner(letter: Letter) {
    const eligible = signers.filter(item => item.mandat_id && (item.seluruh_template || (letter.templat_surat_id && item.templat_surat_ids?.includes(letter.templat_surat_id))));
    const preferred = signers.find(item => !item.mandat_id && item.kode_peran === "kepala_desa") ?? (eligible.length === 1 ? eligible[0] : undefined);
    return preferred ? signerOptionKey(preferred) : "";
  }

  async function submitForSignature(letter: Letter) {
    if (!previewedLetterIds.includes(letter.id)) {
      return setFeedback({ kind: "error", text: "Buka dan periksa pratinjau PDF surat terlebih dahulu sebelum mengajukan penandatanganan." });
    }
    const signerChoice = signerByLetter[letter.id] ?? preferredSigner(letter);
    const selectedSigner = signerById.get(signerChoice);
    if (!selectedSigner) return setFeedback({ kind: "error", text: "Pilih pejabat penandatangan atau penerima mandat terlebih dahulu." });
    if (!letter.file_path || !letter.hash_dokumen || !/^[0-9a-f]{64}$/i.test(letter.hash_dokumen)) {
      return setFeedback({ kind: "error", text: "Surat belum mempunyai PDF final dan hash SHA-256 yang valid. Buat ulang PDF melalui menu Buat Surat." });
    }
    setBusyId(letter.id);
    setFeedback(null);
    try {
      if (selectedSigner.mandat_id) {
        if (!letter.isi_final) {
          throw new Error("Isi HTML naskah belum tersedia untuk menyesuaikan blok a.n. Kepala Desa. Buka editor draft surat terlebih dahulu.");
        }
        const response = await fetch(
          "/api/perangkat/surat-arsip/" + encodeURIComponent(letter.id) + "/finalisasi-draft",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "submit",
              html: letter.isi_final,
              hasChanges: false,
              perihal: letter.perihal ?? "",
              signerId: selectedSigner.pengguna_id,
              mandateId: selectedSigner.mandat_id,
              note: noteByLetter[letter.id] ?? "",
            }),
          },
        );
        const result = await response.json() as {
          ok?: boolean; error?: string; warning?: string; message?: string; submitted?: boolean;
        };
        if (!response.ok || !result.ok) throw new Error(result.error || "Surat gagal diajukan menggunakan mandat.");
        if (result.submitted === false) {
          throw new Error(result.warning || "PDF berhasil disimpan, tetapi surat belum masuk antrean pemeriksaan.");
        }
      } else {
        const result = await db.rpc("ajukan_penandatanganan_surat", {
          p_surat_terbit_id: letter.id,
          p_pejabat_penandatangan_id: selectedSigner.pengguna_id,
          p_catatan: noteByLetter[letter.id] ?? "",
        });
        if (result.error) throw new Error(result.error.message);
      }
      setFeedback({ kind: "success", text: selectedSigner.mandat_id
        ? "Surat final diperbarui dengan identitas pejabat pengganti (a.n. Kepala Desa) dan berhasil diajukan ke antrean pemeriksaan."
        : "Surat berhasil diajukan ke antrean pemeriksaan penandatanganan." });
      refresh();
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }

  async function submitRevision(letter: Letter, flow: Workflow) {
    const file = revisionFiles[flow.id];
    if (!file) return setFeedback({ kind: "error", text: "Pilih PDF hasil perbaikan terlebih dahulu." });
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      return setFeedback({ kind: "error", text: "Naskah revisi harus berupa PDF." });
    }
    if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
      return setFeedback({ kind: "error", text: "Ukuran PDF revisi harus lebih dari 0 dan maksimal 15 MB." });
    }

    setBusyId(flow.id);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("note", revisionNotes[flow.id] ?? "");
      const response = await fetch("/api/perangkat/surat-arsip/" + encodeURIComponent(letter.id) + "/revisi", {
        method: "POST",
        body: form,
      });
      const result = await response.json() as {
        ok?: boolean; error?: string; filePath?: string; hash?: string;
        previousFilePath?: string; previousHash?: string; outgoingWarning?: string | null;
      };
      if (!response.ok || !result.ok) throw new Error(result.error || "PDF revisi belum berhasil disimpan.");
      setHistory((current) => [{
        id: "local-" + crypto.randomUUID(),
        alur_penandatanganan_id: flow.id,
        surat_terbit_id: letter.id,
        tindakan: "revisi_naskah",
        status_sebelumnya: "perlu_perbaikan",
        status_baru: "perlu_perbaikan",
        dilakukan_oleh: penggunaId,
        catatan: (revisionNotes[flow.id] ?? "").trim() || "Petugas mengunggah naskah revisi untuk pengajuan ulang.",
        detail: {
          previous_naskah_path: result.previousFilePath,
          previous_naskah_hash: result.previousHash,
          new_naskah_path: result.filePath,
          new_naskah_hash: result.hash,
        },
        dilakukan_pada: new Date().toISOString(),
      } as HistoryItem, ...current]);
      setRevisionFiles((current) => ({ ...current, [flow.id]: null }));
      setRevisionNotes((current) => ({ ...current, [flow.id]: "" }));
      setFeedback({ kind: "success", text: result.outgoingWarning
        ? "PDF revisi tersimpan dan naskah lama tetap dipertahankan. Perhatian: register Surat Keluar belum tersinkron: " + result.outgoingWarning
        : "PDF revisi tersimpan sebagai berkas baru, naskah lama tetap dipertahankan, dan arsip Surat Keluar sudah tersinkron. Surat sekarang siap diajukan ulang." });
      refresh();
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }

  async function reviewWorkflow(flow: Workflow, decision: "siap_ditandatangani" | "perlu_perbaikan" | "ditolak") {
    if (!previewedLetterIds.includes(flow.surat_terbit_id)) {
      return setFeedback({ kind: "error", text: "Buka pratinjau PDF dan periksa naskah sebelum memberikan keputusan." });
    }
    const note = (reviewNote[flow.id] ?? "").trim();
    if (decision !== "siap_ditandatangani" && !note) {
      return setFeedback({ kind: "error", text: "Catatan wajib diisi untuk mengembalikan atau menolak surat." });
    }
    setBusyId(flow.id);
    setFeedback(null);
    try {
      const result = await db.rpc("tinjau_penandatanganan_surat", {
        p_alur_id: flow.id, p_keputusan: decision, p_catatan: note,
      });
      if (result.error) throw new Error(result.error.message);
      updateWorkflowAndHistory(flow, decision, note, decision);
      setFeedback({ kind: "success", text: decision === "siap_ditandatangani"
        ? "Naskah disetujui dan masuk ke antrean pejabat penandatangan."
        : decision === "perlu_perbaikan" ? "Naskah dikembalikan untuk diperbaiki." : "Pengajuan penandatanganan ditolak." });
      refresh();
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }

  async function signPhysical(flow: Workflow) {
    if (!previewedLetterIds.includes(flow.surat_terbit_id)) {
      return setFeedback({ kind: "error", text: "Periksa PDF asli melalui pratinjau sebelum mencatat tanda tangan." });
    }
    const file = files[flow.id];
    if (!file) return setFeedback({ kind: "error", text: "Pilih PDF hasil pemindaian yang sudah ditandatangani terlebih dahulu." });
    if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) {
      return setFeedback({ kind: "error", text: "Bukti tanda tangan harus berupa file PDF." });
    }
    if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
      return setFeedback({ kind: "error", text: "Ukuran PDF harus lebih dari 0 dan maksimal 15 MB." });
    }
    setBusyId(flow.id);
    setFeedback(null);
    try {
      const digest = await sha256(file);
      const year = new Intl.DateTimeFormat("en", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date());
      const path = desaId + "/" + year + "/" + crypto.randomUUID() + ".pdf";
      const upload = await db.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false });
      if (upload.error) throw new Error("Unggah bukti tanda tangan gagal: " + upload.error.message);
      const result = await db.rpc("tandai_penandatanganan_fisik", {
        p_alur_id: flow.id, p_file_ttd_path: path, p_hash_file_ttd: digest,
      });
      if (result.error) throw new Error("PDF sudah terunggah secara privat, tetapi pencatatan tanda tangan belum selesai: " + result.error.message);
      updateWorkflowAndHistory(flow, "ditandatangani_fisik", "", "ditandatangani_fisik");
      setWorkflows((current) => current.map((item) => item.id === flow.id ? {
        ...item, status: "ditandatangani_fisik", file_ttd_path: path,
        hash_file_ttd: digest, ditandatangani_pada: new Date().toISOString(),
      } : item));
      setFiles((current) => ({ ...current, [flow.id]: null }));
      if (focusedLetterId === flow.surat_terbit_id) setFilter("selesai");
      setExpandedLetterId(flow.surat_terbit_id);
      setFeedback({ kind: "success", text: "Tanda tangan fisik tercatat. Salinan bertanda tangan dan hash-nya sudah disimpan." });
      refresh();
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }

  async function downloadPrivatePdf(path: string, filename = "Surat-bertanda-tangan.pdf") {
    setBusyId("download-" + path);
    setFeedback(null);
    try {
      const result = await db.storage.from(BUCKET).createSignedUrl(path, 90, { download: filename });
      if (result.error || !result.data?.signedUrl) throw new Error(result.error?.message ?? "Tautan unduhan tidak dapat dibuat.");
      window.open(result.data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }

  async function openPdfPreview(letter: Letter, flow?: Workflow) {
    const path = letter.file_path || flow?.naskah_path || "";
    if (!path) {
      setFeedback({ kind: "error", text: "PDF final belum tersedia. Selesaikan draft melalui editor surat terlebih dahulu." });
      return;
    }
    setBusyId("preview-" + letter.id);
    setFeedback(null);
    try {
      const result = await db.storage.from(BUCKET).createSignedUrl(path, 120);
      if (result.error || !result.data?.signedUrl) {
        throw new Error(result.error?.message ?? "Pratinjau PDF tidak dapat dibuka.");
      }
      setPdfPreview({
        url: result.data.signedUrl,
        title: letter.perihal || "Pratinjau naskah surat",
        subtitle: [letter.nomor_surat, letter.nama_penerima || "Penerima tidak tercatat"].join(" · "),
        letterId: letter.id,
      });
      setSelectedLetterId(letter.id);
      setExpandedLetterId(letter.id);
      setPreviewedLetterIds((current) => current.includes(letter.id) ? current : [...current, letter.id]);
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusyId("");
    }
  }

  function handleFileChange(flowId: string, event: ChangeEvent<HTMLInputElement>) {
    setFiles((current) => ({ ...current, [flowId]: event.target.files?.[0] ?? null }));
  }

  return (
    <div className="bj-signing-page">
      <div className="bj-signing-context-toolbar">
        <strong className="bj-signing-context-toolbar__title">Dokumen & Pengesahan</strong>
        <label className="bj-signing-context-toolbar__search"><Search size={15} aria-hidden="true" />
          <Input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setLetterPage(1); }}
            placeholder="Cari surat..." aria-label="Cari nomor surat, perihal, atau penerima" />
        </label>
        <Select className="bj-signing-context-toolbar__filter" value={responsibleFilter} aria-label="Filter penanggung jawab"
          onChange={(event) => { setResponsibleFilter(event.target.value); setLetterPage(1); }}>
          <option value="semua">Semua penanggung jawab</option>
          <option value="belum">Belum ditugaskan</option>
          {signers.filter((item, index, all) => all.findIndex((candidate) => candidate.pengguna_id === item.pengguna_id) === index).map((item) =>
            <option key={item.pengguna_id} value={item.pengguna_id}>{item.nama_lengkap}</option>
          )}
        </Select>
        <Button variant="secondary" size="small" onClick={() => setHelpOpen(true)}><HelpCircle size={14} /> Bantuan</Button>
        <Button variant="secondary" size="small" onClick={refresh}><RefreshCw size={14} /> Segarkan</Button>
        <Button variant="primary" size="small" onClick={() => router.push("/perangkat/surat-arsip/buat")}><FileSignature size={14} /> Buat surat</Button>
        {!showQueue && <IconButton label="Tampilkan antrean surat" variant="secondary" icon={<Eye size={15} />} onClick={() => setShowQueue(true)} />}
        {!showPreview && <IconButton label="Tampilkan preview PDF" variant="secondary" icon={<Eye size={15} />} onClick={() => setShowPreview(true)} />}
        {!showInspector && <IconButton label="Tampilkan inspector" variant="secondary" icon={<PanelRightOpen size={15} />} onClick={() => setShowInspector(true)} />}
      </div>

      <TabList label="Filter status surat" className="bj-signing-status-tabs">
        <Tab active={filter === "semua"} badge={letters.length} onClick={() => { setFilter("semua"); setLetterPage(1); }}>Semua</Tab>
        <Tab active={filter === "belum"} badge={counts.belum} onClick={() => { setFilter("belum"); setLetterPage(1); }}>Belum diajukan</Tab>
        <Tab active={filter === "menunggu"} badge={counts.diajukan} onClick={() => { setFilter("menunggu"); setLetterPage(1); }}>Pemeriksaan</Tab>
        <Tab active={filter === "siap"} badge={counts.siap} onClick={() => { setFilter("siap"); setLetterPage(1); }}>Siap ditandatangani</Tab>
        <Tab active={filter === "selesai"} badge={counts.selesai} onClick={() => { setFilter("selesai"); setLetterPage(1); }}>Ditandatangani</Tab>
        <Tab active={filter === "lainnya"} badge={counts.lainnya} onClick={() => { setFilter("lainnya"); setLetterPage(1); }}>Lainnya</Tab>
      </TabList>

      {loadError && <div className="bj-signing-alert is-error"><AlertCircle size={17} /> Data alur penandatanganan belum dapat dimuat: {loadError}</div>}
      {feedback && (
        <div className={"bj-signing-alert " + (feedback.kind === "success" ? "is-success" : "is-error")}>
          {feedback.kind === "success" ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}{feedback.text}
          <button type="button" aria-label="Tutup pesan" onClick={() => setFeedback(null)}><XCircle size={16} /></button>
        </div>
      )}

        {visibleLetters.length === 0 ? (
          <div className="bj-signing-empty"><FileSignature size={26} /><strong>Belum ada surat yang sesuai</strong><p>Ubah pencarian atau filter untuk melihat dokumen lain.</p></div>
        ) : (
          <div ref={workbenchRef} className="bj-signing-workbench" style={{ gridTemplateColumns: signingGridColumns }}>
            {showQueue && <section className="bj-signing-table-panel" aria-label="Daftar antrean surat">
              <header className="bj-signing-workbench__head">
                <div><strong>Antrean surat</strong><small>{visibleLetters.length.toLocaleString("id-ID")} dokumen</small></div>
                <IconButton label="Sembunyikan daftar surat" variant="ghost" icon={<EyeOff size={15} />} onClick={() => setShowQueue(false)} />
              </header>
              <div className="bj-signing-table-scroll">
                <table className="bj-signing-table">
                  <thead><tr>
                    <th scope="col">Nomor surat</th><th scope="col">Perihal / dokumen</th><th scope="col">Penerima</th>
                    <th scope="col">Tanggal</th><th scope="col">Status</th><th scope="col">Penanggung jawab</th>
                    <th scope="col">Mandat</th><th scope="col"><span className="bj-sr-only">Aksi</span></th>
                  </tr></thead>
                  <tbody>
                    {pagedLetters.map((letter) => {
                      const flow = workflowByLetter.get(letter.id);
                      const signerKey = flow?.mandat_penandatangan_id
                        ? flow.pejabat_penandatangan_id + "::" + flow.mandat_penandatangan_id
                        : flow?.pejabat_penandatangan_id ?? "";
                      const signer = flow ? signerById.get(signerKey) : null;
                      const status = flow?.status ?? (letter.status_tanda_tangan === "ditandatangani" ? "ditandatangani_fisik" : "belum_diajukan");
                      const previewAvailable = Boolean(letter.file_path || flow?.naskah_path);
                      const downloadPath = flow?.file_ttd_path || letter.file_path;
                      return (
                        <tr key={letter.id} id={"signing-letter-" + letter.id}
                          className={selectedLetter?.id === letter.id ? "is-selected" : ""}
                          tabIndex={0}
                          aria-selected={selectedLetter?.id === letter.id}
                          onClick={() => { setSelectedLetterId(letter.id); setExpandedLetterId(letter.id); }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedLetterId(letter.id);
                              setExpandedLetterId(letter.id);
                            }
                          }}>
                          <td className="bj-signing-table__number" title={letter.nomor_surat}>{letter.nomor_surat}</td>
                          <td className="bj-signing-table__subject" title={letter.perihal || letter.nama_templat}>{letter.perihal || letter.nama_templat}</td>
                          <td className="bj-signing-table__recipient" title={letter.nama_penerima || "Penerima tidak tercatat"}>{letter.nama_penerima || "—"}</td>
                          <td className="bj-signing-table__date">{dateLabel(letter.tanggal_surat)}</td>
                          <td><span className={"bj-signing-status " + (STATUS_STYLE[status] ?? "is-muted")}>{status === "siap_ditandatangani" ? "Menunggu tanda tangan" : STATUS[status] ?? "Belum diajukan"}</span></td>
                          <td className="bj-signing-table__owner">
                            {flow ? <><span>{signer?.nama_lengkap ?? (flow.pejabat_penandatangan_id === penggunaId ? "Anda" : "Pejabat ditugaskan")}</span>
                              <small>{signer?.nama_peran ?? "Penandatangan"}{signer?.mandat_id ? " · a.n. Kades" : ""}</small></>
                              : <span className="is-muted">Belum ditugaskan</span>}
                          </td>
                          <td className="bj-signing-table__mandate">
                            {flow?.mandat_penandatangan_id || signer?.mandat_id
                              ? <span title={signer?.nomor_dasar || flow?.nomor_dasar_pelimpahan || "Mandat penandatanganan tercatat"}>Mandat · a.n. {signer?.nama_pejabat_yang_diatasnamakan || "Kades"}</span>
                              : <span className="is-muted">—</span>}
                          </td>
                          <td className="bj-signing-table__actions" onClick={(event) => event.stopPropagation()}>
                            <IconButton label="Pratinjau PDF" variant="ghost" disabled={!previewAvailable || busyId === "preview-" + letter.id}
                              icon={busyId === "preview-" + letter.id ? <LoaderCircle className="bj-spin" size={15} /> : <Eye size={15} />}
                              onClick={() => { setSelectedLetterId(letter.id); setExpandedLetterId(letter.id); void openPdfPreview(letter, flow); }} />
                            <IconButton label="Unduh PDF" variant="ghost" disabled={!downloadPath || busyId === "download-" + downloadPath}
                              icon={<Download size={15} />} onClick={() => downloadPath && void downloadPrivatePdf(downloadPath, letter.nomor_surat + ".pdf")} />
                            <IconButton label="Tindakan dan detail" variant="ghost" icon={<MoreHorizontal size={16} />}
                              onClick={() => { setSelectedLetterId(letter.id); setExpandedLetterId(letter.id); }} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {renderLetterPagination("bottom")}
            </section>}

            {showQueue && (showPreview || showInspector) && <button type="button" role="separator" aria-orientation="vertical" aria-label="Ubah lebar daftar surat"
              aria-valuemin={520} aria-valuemax={1100} aria-valuenow={listPanelWidth} className="bj-signing-splitter"
              onPointerDown={(event) => beginPanelResize("list", event)} onPointerMove={movePanelResize}
              onPointerUp={endPanelResize} onLostPointerCapture={endPanelResize} onKeyDown={(event) => resizePanelByKeyboard("list", event)} />}

            {showPreview && (
              <>
                <section className="bj-signing-preview-panel" aria-label="Pratinjau dokumen">
                  <header className="bj-signing-workbench__head">
                    <div><strong>Preview PDF</strong><small>{pdfPreview?.letterId === selectedLetter?.id ? pdfPreview.title : selectedLetter?.nomor_surat ?? "Pilih surat"}</small></div>
                    <div className="bj-signing-workbench__head-actions">
                      {pdfPreview?.letterId === selectedLetter?.id && <IconButton label="Layar penuh" variant="ghost" icon={<Maximize2 size={15} />} onClick={() => setFullscreenPreview(true)} />}
                      <IconButton label="Sembunyikan preview" variant="ghost" icon={<EyeOff size={15} />} onClick={() => setShowPreview(false)} />
                    </div>
                  </header>
                  {pdfPreview?.letterId === selectedLetter?.id ? (
                    <div className="bj-signing-inline-viewer"><iframe title={"Pratinjau PDF " + pdfPreview.title} src={pdfPreview.url + "#toolbar=1&navpanes=0&view=FitH"} /></div>
                  ) : (
                    <div className="bj-signing-preview-empty"><FileText size={25} /><strong>PDF belum dibuka</strong><span>Pilih ikon pratinjau pada baris surat. Dokumen akan tampil di panel ini.</span>
                      {selectedLetter && <Button variant="secondary" size="small" disabled={busyId === "preview-" + selectedLetter.id}
                        onClick={() => void openPdfPreview(selectedLetter, workflowByLetter.get(selectedLetter.id))}><Eye size={14} /> Buka pratinjau</Button>}
                    </div>
                  )}
                </section>
                {showInspector && <button type="button" role="separator" aria-orientation="vertical" aria-label="Ubah lebar pratinjau PDF"
                  aria-valuemin={320} aria-valuemax={900} aria-valuenow={previewPanelWidth} className="bj-signing-splitter"
                  onPointerDown={(event) => beginPanelResize("preview", event)} onPointerMove={movePanelResize}
                  onPointerUp={endPanelResize} onLostPointerCapture={endPanelResize} onKeyDown={(event) => resizePanelByKeyboard("preview", event)} />}
              </>
            )}

            {showInspector && (
              <aside className="bj-signing-inspector" aria-label="Inspector tindakan dan status">
                <header className="bj-signing-workbench__head">
                  <div><strong>Inspector</strong><small>{selectedLetter?.nomor_surat ?? "Pilih surat"}</small></div>
                  <IconButton label="Sembunyikan inspector" variant="ghost" icon={<EyeOff size={15} />} onClick={() => setShowInspector(false)} />
                </header>
                <div className="bj-signing-inspector-scroll">
          <div className="bj-signing-inspector-content">
            {(selectedLetter ? [selectedLetter] : []).map((letter) => {
              const flow = workflowByLetter.get(letter.id);
              const assignedSignerKey = flow?.mandat_penandatangan_id
                ? flow.pejabat_penandatangan_id + "::" + flow.mandat_penandatangan_id
                : flow?.pejabat_penandatangan_id ?? "";
              const signer = flow ? signerById.get(assignedSignerKey) : null;
              const isAssignedSigner = Boolean(flow
                && flow.pejabat_penandatangan_id === penggunaId
                && (flow.mandat_penandatangan_id ? Boolean(signer?.mandat_id) : canSign));
              const availableSigners = signers.filter((item) =>
                !item.mandat_id
                || item.seluruh_template === true
                || Boolean(letter.templat_surat_id && item.templat_surat_ids?.includes(letter.templat_surat_id))
              );
              const isCurrentReviewer = canReview && flow?.status === "diajukan";
              const isReturned = flow?.status === "perlu_perbaikan";
              const revisionEvent = history.find((event) =>
                event.alur_penandatanganan_id === flow?.id &&
                event.tindakan === "revisi_naskah" &&
                String(event.detail?.new_naskah_path ?? "") === String(letter.file_path ?? "") &&
                String(event.detail?.new_naskah_hash ?? "").toLowerCase() === String(letter.hash_dokumen ?? "").toLowerCase()
              );
              const hasNewRevision = Boolean(isReturned && revisionEvent);
              const status = flow?.status ?? (letter.status_tanda_tangan === "ditandatangani" ? "ditandatangani_fisik" : "belum_diajukan");
              const canRequest = (!flow && letter.status_tanda_tangan === "belum_ditandatangani") || (isReturned && hasNewRevision);
              const hasPreviewPdf = Boolean(letter.file_path || flow?.naskah_path);
              const hasSourcePdf = Boolean(
                letter.file_path &&
                letter.hash_dokumen &&
                /^[0-9a-f]{64}$/i.test(String(letter.hash_dokumen)) &&
                !letter.nomor_surat.startsWith("DRAFT-")
              );
              const wasPreviewed = previewedLetterIds.includes(letter.id);
              const events = history.filter((item) => item.surat_terbit_id === letter.id);
              return (
                <article
                  className={"bj-signing-card" + (focusedLetterId === letter.id ? " is-focused" : "")}
                  id={"signing-inspector-" + letter.id}
                  key={letter.id}
                >
                  <div className="bj-signing-card__main">
                    <div className="bj-signing-card__title">
                      <div><span className="bj-eyebrow">{letter.nama_templat}</span><h3>{letter.perihal || "Tanpa perihal"}</h3></div>
                      <span className={"bj-signing-status " + (STATUS_STYLE[status] ?? "is-muted")}>
                        {STATUS[status] ?? "Belum diajukan"}
                      </span>
                    </div>
                    <div className="bj-signing-meta">
                      <span><FileText size={14} /> {letter.nomor_surat}</span>
                      <span><UserRound size={14} /> {letter.nama_penerima || "Penerima tidak tercatat"}</span>
                      <span><Clock3 size={14} /> {dateLabel(letter.tanggal_surat)}</span>
                    </div>

                    <div className="bj-signing-card__quick-actions">
                      {hasPreviewPdf ? (
                        <button
                          type="button"
                          className="bj-signing-quick-preview"
                          disabled={busyId === "preview-" + letter.id}
                          onClick={() => void openPdfPreview(letter, flow)}
                        >
                          {busyId === "preview-" + letter.id ? <LoaderCircle size={15} className="bj-spin" /> : <Eye size={15} />}
                          Pratinjau PDF
                        </button>
                      ) : letter.nomor_surat.startsWith("DRAFT-") && canSubmit ? (
                        <Link className="bj-signing-quick-preview" href={"/perangkat/surat-arsip/draft/" + encodeURIComponent(letter.id)}>
                          <FileText size={15} /> Lanjutkan draft
                        </Link>
                      ) : (
                        <span className="bj-signing-preview-missing">PDF final belum tersedia</span>
                      )}
                      {flow?.status === "siap_ditandatangani" && isAssignedSigner && (
                        <button type="button" className="bj-button bj-button--primary" aria-expanded={expandedLetterId === letter.id} onClick={() => setExpandedLetterId(letter.id)}>
                          <FileSignature size={15} /> Proses tanda tangan
                        </button>
                      )}
                      <button
                        type="button"
                        className="bj-signing-quick-manage"
                        aria-expanded={expandedLetterId === letter.id}
                        onClick={() => setExpandedLetterId((current) => current === letter.id ? "" : letter.id)}
                      >
                        {expandedLetterId === letter.id ? "Tutup tindakan" : "Kelola tindakan"}
                        <ChevronDown className={expandedLetterId === letter.id ? "is-open" : ""} size={15} />
                      </button>
                    </div>

                    {flow?.status === "siap_ditandatangani" && !isAssignedSigner && (
                      <div className="bj-signing-inline-warning"><LockKeyhole size={15} />
                        {flow.pejabat_penandatangan_id !== penggunaId
                          ? `Menunggu tanda tangan ${signer?.nama_lengkap || "pejabat yang ditugaskan"}. Masuk dengan akun pejabat tersebut untuk mencatat tanda tangan.`
                          : "Akun Anda belum memiliki kewenangan penandatanganan yang aktif untuk surat ini. Periksa peran atau masa berlaku mandat."}
                      </div>
                    )}
                    {expandedLetterId === letter.id && <div className="bj-signing-card__details">
                    {wasPreviewed && <div className="bj-signing-preview-confirmed"><CheckCircle2 size={14} /> PDF telah dibuka untuk diperiksa pada sesi ini.</div>}
                    {hasSourcePdf && !wasPreviewed && (canRequest || isCurrentReviewer || isAssignedSigner) && (
                      <div className="bj-signing-preview-hint"><Eye size={14} /> Baca naskah melalui Pratinjau PDF terlebih dahulu. Tindakan proses akan aktif setelah pratinjau dibuka.</div>
                    )}
                    {flow && (
                      <div className="bj-signing-flow-summary">
                        <span>Pejabat: <strong>{signer?.nama_lengkap ?? (flow.pejabat_penandatangan_id === penggunaId ? "Anda" : "Pejabat terpilih")}{signer?.mandat_id ? " (a.n. " + (signer.nama_pejabat_yang_diatasnamakan || "Kepala Desa") + ")" : ""}</strong></span>
                        {signer?.mandat_id && <span>Dasar mandat: <strong>{signer.nomor_dasar || flow.nomor_dasar_pelimpahan || "Tercatat di sistem"}</strong></span>}
                        <span>Diajukan: <strong>{dateLabel(flow.diajukan_pada, true)}</strong></span>
                        {flow.catatan_pengajuan && <p>Catatan pengajuan: {String(flow.catatan_pengajuan)}</p>}
                        {flow.catatan_pemeriksaan && <p>Catatan pemeriksaan: {String(flow.catatan_pemeriksaan)}</p>}
                      </div>
                    )}
                    {!hasSourcePdf && canRequest && (
                      <div className="bj-signing-inline-warning">
                        <AlertCircle size={15} />
                        {letter.nomor_surat.startsWith("DRAFT-") ? (
                          <span>Draft belum memiliki nomor resmi dan PDF final. Buka editor, pilih pejabat, lalu teruskan. Sistem akan mengalokasikan nomor surat, membuat PDF final beserta hash SHA-256, dan mengirimkannya ke antrean pemeriksaan.</span>
                        ) : (
                          <span>Surat ini belum mempunyai PDF final atau hash SHA-256 yang valid. Pulihkan naskah final sebelum pengajuan penandatanganan.</span>
                        )}
                        {letter.nomor_surat.startsWith("DRAFT-") && canSubmit && (
                          <Link href={"/perangkat/surat-arsip/draft/" + encodeURIComponent(letter.id)}>Buka editor draft</Link>
                        )}
                      </div>
                    )}

                    {isReturned && canSubmit && !hasNewRevision && (
                      <div className="bj-signing-review">
                        <div><strong>Revisi naskah surat</strong><p>Surat dikembalikan oleh pemeriksa. Unggah PDF hasil perbaikan. Naskah lama akan tetap tersimpan sebagai versi sebelumnya.</p></div>
                        <label className="bj-signing-file"><Upload size={17} /><span>{revisionFiles[flow!.id]?.name ?? "Pilih PDF naskah revisi"}
                          <input type="file" accept="application/pdf,.pdf" onChange={(event) => setRevisionFiles((current) => ({ ...current, [flow!.id]: event.target.files?.[0] ?? null }))} />
                        </span></label>
                        {revisionFiles[flow!.id] && <small>{formatBytes(revisionFiles[flow!.id]!.size)} · Maksimal 15 MB</small>}
                        <label>Catatan perbaikan (opsional)
                          <textarea rows={2} value={revisionNotes[flow!.id] ?? ""} onChange={(event) => setRevisionNotes((current) => ({ ...current, [flow!.id]: event.target.value }))} placeholder="Jelaskan perubahan pada naskah revisi." />
                        </label>
                        <div className="bj-signing-actions">
                          <button type="button" className="bj-button bj-button--primary" disabled={busyId === flow!.id || !revisionFiles[flow!.id]} onClick={() => void submitRevision(letter, flow!)}>
                            {busyId === flow!.id ? <LoaderCircle className="bj-spin" size={15} /> : <Upload size={15} />} Simpan PDF revisi
                          </button>
                        </div>
                      </div>
                    )}

                    {isReturned && canSubmit && hasNewRevision && (
                      <div className="bj-signing-inline-warning"><CheckCircle2 size={15} /> PDF revisi sudah tersimpan. Hash naskah baru: {String(letter.hash_dokumen).slice(0, 12)}… Pilih pejabat di bawah untuk mengajukan ulang.</div>
                    )}

                    {canRequest && canSubmit && (
                      <div className="bj-signing-request-form">
                        {availableSigners.length ? (
                          <>
                            <label>Pejabat penandatangan
                              <select value={signerByLetter[letter.id] ?? preferredSigner(letter)} onChange={(event) => setSignerByLetter((current) => ({ ...current, [letter.id]: event.target.value }))}>
                                <option value="">Pilih pejabat / penerima mandat aktif</option>
                                {availableSigners.map((item) => <option key={signerOptionKey(item)} value={signerOptionKey(item)}>{item.nama_lengkap} · {item.nama_peran}{item.mandat_id ? " (a.n. " + (item.nama_pejabat_yang_diatasnamakan || "Kepala Desa") + ")" : ""}</option>)}
                              </select>
                            </label>
                            <label>{isReturned ? "Catatan pengajuan ulang (opsional)" : "Catatan pengajuan (opsional)"}
                              <textarea rows={2} value={noteByLetter[letter.id] ?? ""} onChange={(event) => setNoteByLetter((current) => ({ ...current, [letter.id]: event.target.value }))} placeholder={isReturned ? "Catatan setelah perbaikan naskah." : "Mohon pemeriksaan akhir sebelum ditandatangani."} />
                            </label>
                            {isReturned && <p>Pengajuan sebelumnya tetap tercatat. Pengajuan ini akan membuat antrean pemeriksaan baru dengan PDF revisi.</p>}
                            <button type="button" className="bj-button bj-button--primary" disabled={!hasSourcePdf || !wasPreviewed || busyId === letter.id || !(signerByLetter[letter.id] ?? preferredSigner(letter))} onClick={() => void submitForSignature(letter)}>
                              {busyId === letter.id ? <LoaderCircle className="bj-spin" size={15} /> : <Send size={15} />} {isReturned ? "Ajukan ulang penandatanganan" : "Ajukan penandatanganan"}
                            </button>
                          </>
                        ) : (
                          <div className="bj-signing-inline-warning"><LockKeyhole size={15} /> Belum ada pejabat atau penerima mandat yang aktif untuk template surat ini. Periksa status perangkat desa dan masa berlaku mandat. {roleCodes.includes("administrator_platform") && <Link href="/perangkat/hak-akses">Buka Pengguna & Hak Akses</Link>}</div>
                        )}
                      </div>
                    )}

                    {flow && isCurrentReviewer && (
                      <div className="bj-signing-review">
                        <label>Catatan pemeriksaan
                          <textarea rows={2} value={reviewNote[flow.id] ?? ""} onChange={(event) => setReviewNote((current) => ({ ...current, [flow.id]: event.target.value }))} placeholder="Isi catatan bila perlu mengembalikan atau menolak surat." />
                        </label>
                        <div className="bj-signing-actions">
                          <button type="button" className="bj-button bj-button--success" disabled={busyId === flow.id || !wasPreviewed} onClick={() => void reviewWorkflow(flow, "siap_ditandatangani")}><CheckCircle2 size={15} /> Setujui untuk tanda tangan</button>
                          <button type="button" className="bj-button bj-button--warning" disabled={busyId === flow.id || !wasPreviewed || !(reviewNote[flow.id] ?? "").trim()} onClick={() => void reviewWorkflow(flow, "perlu_perbaikan")}>Kembalikan</button>
                          <button type="button" className="bj-button bj-button--danger" disabled={busyId === flow.id || !wasPreviewed || !(reviewNote[flow.id] ?? "").trim()} onClick={() => void reviewWorkflow(flow, "ditolak")}>Tolak</button>
                        </div>
                      </div>
                    )}

                    {flow?.status === "siap_ditandatangani" && isAssignedSigner && (
                      <div className="bj-signing-signer">
                        <div className="bj-signing-signer__title"><FileSignature size={17} /><strong>Tindakan pejabat penandatangan</strong></div>
                        <p>Pastikan naskah asli telah diperiksa dan dicetak. Setelah tanda tangan fisik dibubuhkan, unggah hasil pemindaian sebagai PDF.</p>
                        <label className="bj-signing-file"><Upload size={17} /><span>{files[flow.id]?.name ?? "Pilih hasil scan surat bertanda tangan (PDF)"}
                          <input type="file" accept="application/pdf,.pdf" onChange={(event) => handleFileChange(flow.id, event)} />
                        </span></label>
                        {files[flow.id] && <small>{formatBytes(files[flow.id]!.size)} · Maksimal 15 MB</small>}
                        <div className="bj-signing-actions">
                          <button type="button" className="bj-button bj-button--success" disabled={busyId === flow.id || !wasPreviewed || !files[flow.id]} onClick={() => void signPhysical(flow)}>
                            {busyId === flow.id ? <LoaderCircle className="bj-spin" size={15} /> : <CheckCircle2 size={15} />} Simpan sebagai sudah ditandatangani
                          </button>
                          <button type="button" className="bj-button bj-button--outline" disabled title="Integrasi penyedia TTE tersertifikasi belum dikonfigurasi."><LockKeyhole size={15} /> TTE elektronik belum tersedia</button>
                        </div>
                      </div>
                    )}

                    {flow?.status === "ditandatangani_fisik" && flow.file_ttd_path && (
                      <div className="bj-signing-complete">
                        <CheckCircle2 size={17} />
                        <span><strong>Penandatanganan fisik tercatat</strong><small>Oleh {signer?.nama_lengkap ?? "pejabat yang ditugaskan"} · {dateLabel(flow.ditandatangani_pada, true)}</small></span>
                        <button type="button" className="bj-button bj-button--outline" disabled={busyId === "download-" + flow.file_ttd_path} onClick={() => void downloadPrivatePdf(flow.file_ttd_path!)}><ArrowDownToLine size={15} /> Unduh salinan</button>
                      </div>
                    )}

                    {flow?.status === "ditandatangani_elektronik" && (
                      <div className="bj-signing-inline-warning"><ShieldCheck size={15} /> Status TTE tercatat. Verifikasi provider dan artefak sertifikat harus tersedia sebelum jalur ini diaktifkan.</div>
                    )}

                    {flow && events.length > 0 && (
                      <details className="bj-signing-history">
                        <summary><History size={15} /> Riwayat proses ({events.length})</summary>
                        <div>{events.map((event) => (
                          <article key={event.id}><i /><span><strong>{event.tindakan === "revisi_naskah" ? "Naskah direvisi" : STATUS[String(event.status_baru ?? "")] ?? String(event.tindakan).replaceAll("_", " ")}</strong><small>{dateLabel(event.dilakukan_pada, true)}</small>{event.catatan && <p>{event.catatan}</p>}{event.tindakan === "revisi_naskah" && event.detail && <><p>Hash sebelumnya: {String(event.detail.previous_naskah_hash ?? "").slice(0, 12)}… · Hash revisi: {String(event.detail.new_naskah_hash ?? "").slice(0, 12)}…</p>{event.detail.previous_naskah_path && <button type="button" className="bj-button bj-button--outline" disabled={busyId === "download-" + String(event.detail.previous_naskah_path)} onClick={() => void downloadPrivatePdf(String(event.detail?.previous_naskah_path), "Surat-versi-sebelumnya.pdf")}><ArrowDownToLine size={13} /> Unduh naskah sebelumnya</button>}</>}</span></article>
                        ))}</div>
                      </details>
                    )}
                    </div>}
                  </div>
                  <div className="bj-signing-card__footer">
                    <a href={"/api/perangkat/surat-arsip/" + encodeURIComponent(letter.id) + "/download"} target="_blank" rel="noreferrer"><FileText size={14} /> Unduh naskah asli <ArrowRight size={13} /></a>
                    <span>Hash naskah: {hasSourcePdf ? String(letter.hash_dokumen).slice(0, 12) + "…" : "Belum tersedia"}</span>
                  </div>
                </article>
              );
            })}
          </div>
                </div>
              </aside>
            )}
          </div>
        )}
      {helpOpen && (
        <div className="bj-signing-help-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setHelpOpen(false);
        }}>
          <section className="bj-signing-help-dialog" role="dialog" aria-modal="true" aria-labelledby="bj-signing-help-title">
            <header>
              <div><span className="bj-eyebrow">PANDUAN SINGKAT</span><h2 id="bj-signing-help-title">Dokumen & Pengesahan</h2></div>
              <IconButton label="Tutup bantuan" variant="ghost" icon={<X size={16} />} onClick={() => setHelpOpen(false)} />
            </header>
            <div className="bj-signing-help-dialog__content">
              <section><h3>Alur kerja</h3>
                <ol>
                  <li>Ajukan surat yang PDF finalnya sudah tersedia.</li>
                  <li>Pemeriksa membuka dan menelaah PDF, lalu menyetujui, mengembalikan dengan catatan, atau menolak.</li>
                  <li>Petugas mengunggah PDF revisi bila diminta; versi lama tetap tercatat sebagai riwayat.</li>
                  <li>Pejabat yang ditugaskan mengunggah hasil pindai setelah tanda tangan fisik.</li>
                </ol>
              </section>
              <section><h3>Penyimpanan dan keutuhan dokumen</h3>
                <p>PDF naskah asli disimpan terpisah dari salinan bertanda tangan. Sistem mencatat hash SHA-256 dan metadata dokumen untuk menjaga jejak perubahan. Detail versi dan hash tersedia pada inspector surat terpilih.</p>
              </section>
              <section><h3>Tanda tangan elektronik</h3>
                <p>Integrasi TTE tersertifikasi dengan BSrE atau penyedia lain belum dikonfigurasi. Proses yang tersedia saat ini mencatat pemeriksaan dan tanda tangan fisik beserta hasil pindainya.</p>
              </section>
            </div>
            <footer><Button variant="secondary" size="small" onClick={() => setHelpOpen(false)}>Tutup</Button></footer>
          </section>
        </div>
      )}

      {pdfPreview && fullscreenPreview && (
        <div className="bj-pdf-preview-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) { setPdfPreview(null); setFullscreenPreview(false); }
        }}>
          <section className="bj-pdf-preview-modal is-fullscreen" role="dialog" aria-modal="true" aria-label="Pratinjau PDF surat">
            <header className="bj-pdf-preview-modal__header">
              <div>
                <span className="bj-eyebrow">PRATINJAU DOKUMEN RESMI</span>
                <h2>{pdfPreview.title}</h2>
                <p>{pdfPreview.subtitle}</p>
              </div>
              <div className="bj-pdf-preview-modal__header-actions"><Button variant="secondary" size="small" onClick={() => setFullscreenPreview(false)}><Minimize2 size={14} /> Keluar layar penuh</Button><button type="button" onClick={() => { setPdfPreview(null); setFullscreenPreview(false); }} aria-label="Tutup pratinjau"><X size={18} /></button></div>
            </header>
            <div className="bj-pdf-preview-modal__viewer">
              <iframe title={"Pratinjau PDF " + pdfPreview.title} src={pdfPreview.url + "#toolbar=1&navpanes=0&view=FitH"} />
            </div>
            <footer className="bj-pdf-preview-modal__footer">
              <span>Periksa seluruh halaman, nomor surat, nama penerima, isi, dan tata letak sebelum melanjutkan.</span>
              <div>
                <a href={pdfPreview.url} target="_blank" rel="noreferrer">Buka tab baru <ArrowRight size={14} /></a>
                <button type="button" onClick={() => { setPdfPreview(null); setFullscreenPreview(false); }}>Selesai membaca</button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
