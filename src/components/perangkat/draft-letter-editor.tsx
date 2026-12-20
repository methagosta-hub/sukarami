"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Clock3, Download, FileCheck2, FileText,
  History, LoaderCircle, Save, Send, ShieldCheck,
} from "lucide-react";

type Letter = {
  id: string;
  nomor_surat: string;
  tanggal_surat: string;
  perihal: string | null;
  nama_penerima: string | null;
  isi_final: string | null;
  file_path: string | null;
  hash_dokumen: string | null;
  status_tanda_tangan: string;
};
type Signer = {
  pengguna_id: string;
  nama_lengkap: string;
  kode_peran: string;
  nama_peran: string;
  mandat_id?: string | null;
  nama_pejabat_yang_diatasnamakan?: string | null;
};
function signerOptionKey(signer: Signer) {
  return signer.mandat_id ? signer.pengguna_id + "::" + signer.mandat_id : signer.pengguna_id;
}
type Revision = {
  id: string;
  catatan: string | null;
  dilakukan_pada: string;
  hash_sebelumnya: string | null;
  hash_baru: string;
};
type Props = {
  letter: Letter;
  templateName: string;
  requestCode: string | null;
  signers: Signer[];
  revisionHistory: Revision[];
  latestFlowStatus: string | null;
  latestReviewNote: string | null;
  initialNotice?: "saved" | "submit_failed" | null;
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", {
      day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta",
    }).format(date);
}

function safeEditorHtml(source: string | null) {
  // Iframe dijalankan tanpa izin script. Sanitasi akhir dilakukan ulang di server.
  return source || "<!doctype html><html><head><meta charset='utf-8'></head><body><main><p>Isi draft belum tersedia.</p></main></body></html>";
}

export function DraftLetterEditor({
  letter, templateName, requestCode, signers, revisionHistory,
  latestFlowStatus, latestReviewNote, initialNotice,
}: Props) {
  const router = useRouter();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [dirty, setDirty] = useState(false);
  const [perihal, setPerihal] = useState(letter.perihal ?? "");
  const [signerChoice, setSignerChoice] = useState(() => {
    const delegated = signers.filter(item => item.mandat_id);
    const preferred = signers.find(item => !item.mandat_id && item.kode_peran === "kepala_desa") ?? (delegated.length === 1 ? delegated[0] : undefined);
    return preferred ? signerOptionKey(preferred) : "";
  });
  const [note, setNote] = useState("");
  const [savingAction, setSavingAction] = useState<"save" | "submit" | null>(null);
  const [requiresReload, setRequiresReload] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(() =>
    initialNotice === "saved"
      ? { kind: "success", text: "Draft dan PDF berhasil disimpan. Versi sebelumnya tetap tercatat." }
      : initialNotice === "submit_failed"
        ? { kind: "error", text: "Draft tersimpan, tetapi belum masuk antrean pemeriksaan. Periksa kembali pejabat penandatangan lalu teruskan kembali." }
        : null,
  );

  const srcDoc = useMemo(() => safeEditorHtml(letter.isi_final), [letter.isi_final]);
  const hasPdf = Boolean(letter.file_path && letter.hash_dokumen);
  const needsOfficialNumber = letter.nomor_surat.startsWith("DRAFT-");
  const isReturned = latestFlowStatus === "perlu_perbaikan";

  function enableDocumentEditing() {
    const documentFrame = frameRef.current?.contentDocument;
    if (!documentFrame) return;

    const editableRoot = documentFrame.querySelector<HTMLElement>(
      ".letter-sheet-content, .letter-page, main, body",
    ) ?? documentFrame.body;
    if (!editableRoot) return;

    editableRoot.setAttribute("contenteditable", "true");
    editableRoot.setAttribute("spellcheck", "true");
    editableRoot.setAttribute("data-draft-editor-root", "true");

    const style = documentFrame.createElement("style");
    style.dataset.draftEditorStyle = "true";
    style.textContent = [
      "[data-draft-editor-root]{outline:none!important;cursor:text!important;}",
      "[data-draft-editor-root]:focus{outline:2px dashed #8ca58e!important;outline-offset:5px;}",
      "[data-draft-editor-root] *{cursor:text!important;}",
      "[data-draft-editor-root] img{cursor:default!important;}",
      "[data-draft-editor-root] [contenteditable=false]{cursor:default!important;}",
    ].join("");
    documentFrame.head?.appendChild(style);

    editableRoot.addEventListener("input", () => {
      setDirty(true);
      setFeedback(null);
    });
  }

  function readEditedHtml() {
    const documentFrame = frameRef.current?.contentDocument;
    if (!documentFrame) throw new Error("Dokumen editor belum siap. Muat ulang halaman.");

    const clone = documentFrame.documentElement.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("style[data-draft-editor-style='true']").forEach((element) => element.remove());
    clone.querySelectorAll("[contenteditable],[spellcheck],[data-draft-editor-root]")
      .forEach((element) => {
        element.removeAttribute("contenteditable");
        element.removeAttribute("spellcheck");
        element.removeAttribute("data-draft-editor-root");
      });
    clone.querySelectorAll("script,iframe,object,embed").forEach((element) => element.remove());
    clone.querySelectorAll("*").forEach((element) => {
      for (const attribute of Array.from(element.attributes)) {
        if (attribute.name.toLowerCase().startsWith("on")) element.removeAttribute(attribute.name);
      }
    });
    return "<!doctype html>" + clone.outerHTML;
  }

  async function saveDraft(action: "save" | "submit") {
    if (savingAction) return;
    const selectedSigner = signers.find((item) => signerOptionKey(item) === signerChoice);
    if (action === "submit" && !selectedSigner) {
      setFeedback({ kind: "error", text: "Pilih pejabat penandatangan atau penerima mandat terlebih dahulu." });
      return;
    }

    setSavingAction(action);
    setFeedback(null);
    try {
      const html = readEditedHtml();
      if (action === "submit" && !window.confirm(
        dirty
          ? "Perubahan naskah akan disimpan sebagai versi revisi dan surat diteruskan ke pemeriksaan pejabat. Lanjutkan?"
          : "Naskah tidak berubah. Teruskan draft yang sudah ada ke antrean pemeriksaan pejabat?"
      )) return;

      const response = await fetch(
        "/api/perangkat/surat-arsip/" + encodeURIComponent(letter.id) + "/finalisasi-draft",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            html,
            hasChanges: dirty,
            perihal,
            signerId: action === "submit" ? selectedSigner?.pengguna_id : null,
            mandateId: action === "submit" ? selectedSigner?.mandat_id ?? null : null,
            note: note.trim(),
          }),
        },
      );
      const result = await response.json() as { ok?: boolean; error?: string; warning?: string; message?: string; submitted?: boolean };
      if (!response.ok || !result.ok) throw new Error(result.error || "Draft surat belum berhasil disimpan.");

      setDirty(false);
      setNote("");
      if (action === "submit" && result.submitted === false) {
        setRequiresReload(true);
        setFeedback({
          kind: "error",
          text: result.warning || "Draft berhasil disimpan, tetapi belum masuk antrean pemeriksaan. Muat ulang draft sebelum mencoba lagi.",
        });
        return;
      }
      if (action === "submit") {
        router.push("/perangkat/dashboard?surat=" + encodeURIComponent(letter.id));
        router.refresh();
        return;
      }

      router.replace("/perangkat/surat-arsip/draft/" + encodeURIComponent(letter.id) + "?notice=saved");
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        text: error instanceof Error ? error.message : "Terjadi kesalahan saat menyimpan draft.",
      });
    } finally {
      setSavingAction(null);
    }
  }

  return (
    <div className="bj-draft-editor">
      <header className="bj-draft-editor__header">
        <div className="bj-draft-editor__backline">
          <Link href="/perangkat/surat-arsip"><ArrowLeft size={15} /> Kembali ke Surat & Arsip</Link>
          <span className="bj-draft-editor__status"><i /> {isReturned ? "Dikembalikan untuk revisi" : "Menunggu pemeriksaan petugas"}</span>
        </div>
        <div className="bj-draft-editor__heading">
          <div>
            <span className="bj-eyebrow">EDITOR NASKAH SURAT</span>
            <h1>{letter.perihal || "Draft Surat"}</h1>
            <p>{templateName} · Penerima: {letter.nama_penerima || "Belum tercatat"}</p>
          </div>
          <div className="bj-draft-editor__header-actions">
            {letter.file_path && <a className="bj-button bj-button--outline" href={"/api/perangkat/surat-arsip/" + encodeURIComponent(letter.id) + "/download"}><Download size={15} /> PDF terakhir</a>}
            <Link className="bj-button bj-button--outline" href={"/perangkat/dashboard?surat=" + encodeURIComponent(letter.id)}><FileCheck2 size={15} /> Pusat Komando</Link>
          </div>
        </div>
      </header>

      <section className="bj-draft-editor__meta bj-panel">
        <article><small>Nomor surat</small><strong>{letter.nomor_surat}</strong>{needsOfficialNumber && <em>Nomor final dibuat saat diajukan</em>}</article>
        <article><small>Tanggal surat</small><strong>{formatDate(letter.tanggal_surat)}</strong></article>
        <article><small>Permohonan warga</small><strong>{requestCode || "Draft internal"}</strong></article>
        <article><small>Status tanda tangan</small><strong>Belum ditandatangani</strong></article>
      </section>

      <section className="bj-draft-editor__workflow-guide">
        <strong>Alur menyelesaikan surat dari permohonan warga</strong>
        <ol>
          <li><b>Periksa naskah</b> dan koreksi langsung pada lembar A4 bila diperlukan.</li>
          <li><b>Simpan draft</b> bila ingin menyimpan hasil koreksi tanpa mengirim surat. Sistem menyimpan versi draft dan PDF kerja; nomor pada tahap ini masih sementara.</li>
          <li><b>Pilih pejabat lalu teruskan</b> saat naskah siap. Sistem menyiapkan PDF final dan hash SHA-256; nomor resmi dikunci bersama pencatatan arsip dalam satu transaksi. Jika render, unggah, atau pencatatan gagal, nomor urut tidak bertambah.</li>
        </ol>
        <p>{needsOfficialNumber
          ? "Nomor masih sementara. Pilih pejabat lalu teruskan untuk menyiapkan PDF final. Nomor resmi baru dikonsumsi setelah PDF berhasil dicatat pada arsip desa."
          : hasPdf
            ? "PDF final dan hash sudah tersedia. Anda dapat meneruskan surat setelah memilih pejabat."
            : "PDF final belum tersedia. Simpan draft untuk menyimpan versi kerja, atau teruskan langsung bila naskah sudah siap."}</p>
      </section>

      {latestReviewNote && isReturned && (
        <section className="bj-draft-editor__review-note">
          <div><Clock3 size={17} /><strong>Catatan pemeriksa</strong></div>
          <p>{latestReviewNote}</p>
          <small>Periksa catatan ini sebelum melakukan perbaikan.</small>
        </section>
      )}

      <section className="bj-draft-editor__workarea bj-panel">
        <div className="bj-draft-editor__toolbar">
          <div>
            <span><FileText size={16} /> Naskah A4 yang dapat diedit</span>
            <small>Klik langsung pada teks di dalam dokumen. Area kerja diperluas agar surat panjang mudah diperiksa dan direvisi.</small>
          </div>
          <span className={dirty ? "is-dirty" : "is-clean"}>{dirty ? "Ada perubahan belum disimpan" : "Belum ada perubahan"}</span>
        </div>
        <div className="bj-draft-editor__canvas">
          <iframe
            ref={frameRef}
            title="Editor isi draft surat"
            srcDoc={srcDoc}
            sandbox="allow-same-origin"
            onLoad={enableDocumentEditing}
          />
        </div>
        <div className="bj-draft-editor__edit-tip"><ShieldCheck size={16} /> Isi dokumen dapat diedit langsung seperti dokumen kerja. Periksa kembali nama, nomor identitas, tujuan, tanggal, dan redaksi sebelum diteruskan.</div>
      </section>

      <section className="bj-draft-editor__actions bj-panel">
        <div className="bj-draft-editor__actions-copy">
          <span className="bj-eyebrow">TINDAKAN PETUGAS</span>
          <h2>{dirty ? "Simpan revisi atau teruskan naskah" : "Naskah siap diperiksa?"}</h2>
          <p>{dirty
            ? "Simpan perubahan sebagai versi baru agar naskah lama tetap dapat ditelusuri, atau simpan sekaligus kirim ke pemeriksa."
            : "Apabila tidak ada perubahan, teruskan draft ini tanpa perlu mengetik ulang. Sistem akan menggunakan PDF yang sudah tersimpan atau membuat PDF final bila belum tersedia."}</p>
        </div>
        <div className="bj-draft-editor__submission">
          <label>Perihal surat
            <input value={perihal} maxLength={500} onChange={(event) => { setPerihal(event.target.value); setDirty(true); }} />
          </label>
          {signers.length > 0 ? (
            <label>Pejabat pemeriksa / penandatangan
              <select value={signerChoice} onChange={(event) => setSignerChoice(event.target.value)}>
                <option value="">Pilih pejabat / penerima mandat aktif</option>
                {signers.map((signer) => (
                  <option key={signerOptionKey(signer)} value={signerOptionKey(signer)}>
                    {signer.nama_lengkap} · {signer.nama_peran}{signer.mandat_id ? " (a.n. " + (signer.nama_pejabat_yang_diatasnamakan || "Kepala Desa") + ")" : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="bj-draft-editor__no-signers">
              <strong>Belum ada pejabat penandatangan aktif.</strong>
              <p>Draft tetap dapat disimpan. Untuk meneruskannya, aktifkan peran Kepala Desa atau Sekretaris Desa pada Pengguna & Hak Akses.</p>
              <Link href="/perangkat/hak-akses">Atur Pengguna & Hak Akses</Link>
            </div>
          )}
          <label>Catatan untuk pemeriksa (opsional)
            <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Tambahkan keterangan singkat untuk pejabat pemeriksa..." />
          </label>
          <div className="bj-draft-editor__buttons">
            <button type="button" className="bj-button bj-button--outline" onClick={() => void saveDraft("save")} disabled={savingAction !== null || requiresReload || (!dirty && hasPdf)}>
              {savingAction === "save" ? <LoaderCircle className="bj-spin" size={15} /> : <Save size={15} />} Simpan draft
            </button>
            <button type="button" className="bj-button bj-button--primary" onClick={() => void saveDraft("submit")} disabled={savingAction !== null || requiresReload || !signerChoice || signers.length === 0} title={signers.length === 0 ? "Aktifkan pejabat penandatangan terlebih dahulu." : undefined}>
              {savingAction === "submit" ? <LoaderCircle className="bj-spin" size={15} /> : <Send size={15} />}
              {dirty ? "Simpan revisi & teruskan" : "Teruskan tanpa perubahan"}
            </button>
          </div>
        </div>
        {feedback && <div className={"bj-form-message " + (feedback.kind === "success" ? "bj-form-message--success" : "bj-form-message--error")}>
          {feedback.text}
          {requiresReload && <button type="button" className="bj-text-button" onClick={() => window.location.reload()}>Muat ulang draft</button>}
        </div>}
      </section>

      {revisionHistory.length > 0 && (
        <section className="bj-draft-editor__history bj-panel">
          <div><span className="bj-eyebrow">JEJAK PERUBAHAN</span><h2>Riwayat revisi naskah</h2></div>
          {revisionHistory.map((revision) => (
            <article key={revision.id}>
              <span><History size={15} /></span>
              <div><strong>{formatDate(revision.dilakukan_pada)}</strong><p>{revision.catatan || "Naskah direvisi dan versi sebelumnya tetap disimpan."}</p><small>Hash: {revision.hash_baru.slice(0, 18)}…</small></div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
