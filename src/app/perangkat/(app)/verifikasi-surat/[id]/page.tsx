import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock3, FileCheck2, FileText, History, ShieldCheck } from "lucide-react";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
type QueryResult = { data: Row[] | null; error: { message: string } | null };
type SingleResult = { data: Row | null; error: { message: string } | null };
type Query = {
  eq: (column: string, value: string) => Query;
  order: (column: string, options: { ascending: boolean }) => Query;
  limit: (value: number) => Promise<QueryResult>;
  maybeSingle: () => Promise<SingleResult>;
};
type ServerClient = { from: (table: string) => { select: (columns: string) => Query } };

const ACCESS_ROLES = new Set([
  "administrator_platform", "kepala_desa", "sekretaris_desa",
  "kasi_pemerintahan", "operator_desa", "petugas_pelayanan",
]);

const STATUS: Record<string, { label: string; detail: string }> = {
  diajukan: { label: "Menunggu pemeriksaan", detail: "Naskah telah diajukan dan menunggu pemeriksaan pejabat yang berwenang." },
  siap_ditandatangani: { label: "Siap ditandatangani", detail: "Pemeriksaan telah selesai dan surat menunggu tanda tangan pejabat yang ditunjuk." },
  perlu_perbaikan: { label: "Perlu perbaikan", detail: "Naskah dikembalikan kepada petugas untuk diperbaiki sebelum diajukan kembali." },
  ditolak: { label: "Ditolak", detail: "Pengajuan penandatanganan ditolak. Periksa catatan keputusan pada riwayat proses." },
  ditandatangani_fisik: { label: "Ditandatangani secara fisik", detail: "Tanda tangan fisik telah dicatat dan salinan hasil pemindaian tersimpan." },
  ditandatangani_elektronik: { label: "Ditandatangani elektronik", detail: "Status tanda tangan elektronik tercatat pada alur surat." },
  dibatalkan: { label: "Dibatalkan", detail: "Proses penandatanganan surat telah dibatalkan." },
};

function dateLabel(value: unknown, withTime = false) {
  if (!value) return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", withTime
    ? { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }
    : { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(date);
}
function humanize(value: unknown) {
  return String(value ?? "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default async function VerifikasiSuratPage({ params }: { params: Promise<{ id: string }> }) {
  const [context, routeParams] = await Promise.all([requirePerangkatContext(), params]);
  if (!context.roles.some((role) => ACCESS_ROLES.has(role.kode))) notFound();
  if (!/^[0-9a-f-]{36}$/i.test(routeParams.id)) notFound();

  const supabase = await createClient();
  const db = supabase as unknown as ServerClient;
  const [letterResult, flowResult, historyResult] = await Promise.all([
    db.from("surat_terbit").select(
      "id,desa_id,nomor_surat,tanggal_surat,perihal,nama_penerima,templat_surat_id,file_path,hash_dokumen,status_tanda_tangan,dibuat_pada,ditandatangani_pada"
    ).eq("desa_id", context.desaId).eq("id", routeParams.id).maybeSingle(),
    db.from("alur_penandatanganan_surat").select(
      "id,surat_terbit_id,status,pejabat_penandatangan_id,diajukan_pada,diperbarui_pada,ditandatangani_pada,catatan_pengajuan,catatan_pemeriksaan"
    ).eq("desa_id", context.desaId).eq("surat_terbit_id", routeParams.id)
      .order("dibuat_pada", { ascending: false }).limit(20),
    db.from("riwayat_penandatanganan_surat").select(
      "id,surat_terbit_id,tindakan,status_sebelumnya,status_baru,catatan,dilakukan_pada"
    ).eq("desa_id", context.desaId).eq("surat_terbit_id", routeParams.id)
      .order("dilakukan_pada", { ascending: false }).limit(100),
  ]);

  if (letterResult.error || !letterResult.data) notFound();
  const letter = letterResult.data;
  const latestFlow = flowResult.data?.[0] ?? null;
  const history = historyResult.data ?? [];
  const flowStatus = String(latestFlow?.status ?? "");
  const completedLegacy = String(letter.status_tanda_tangan ?? "") === "ditandatangani";
  const currentStatus = flowStatus
    ? STATUS[flowStatus] ?? { label: humanize(flowStatus), detail: "Status proses terakhir tercatat pada sistem." }
    : completedLegacy
      ? { label: "Sudah ditandatangani", detail: "Dokumen memiliki status tanda tangan selesai." }
      : { label: "Belum diajukan untuk pemeriksaan", detail: "PDF telah dibuat dan masuk arsip, tetapi belum diajukan ke antrean pemeriksaan dan penandatanganan." };

  const templateResult = await db.from("templat_surat").select("nama_templat")
    .eq("desa_id", context.desaId).eq("id", String(letter.templat_surat_id ?? "")).maybeSingle();
  const signerResult = latestFlow?.pejabat_penandatangan_id
    ? await db.from("pengguna").select("nama_lengkap")
      .eq("desa_id", context.desaId).eq("id", String(latestFlow.pejabat_penandatangan_id)).maybeSingle()
    : { data: null, error: null };
  const signerName = String(signerResult.data?.nama_lengkap ?? "");
  const latestHistory = history[0];
  const lastUpdated = latestFlow?.diperbarui_pada ?? latestFlow?.diajukan_pada ?? latestFlow?.ditandatangani_pada ?? letter.dibuat_pada;

  return (
    <div className="bj-letter-verification">
      <header className="bj-letter-verification__header">
        <div>
          <span className="bj-eyebrow">PEMERIKSAAN DOKUMEN RESMI</span>
          <h1>Verifikasi surat</h1>
          <p>Identitas dan perkembangan proses dokumen berdasarkan data arsip Desa Sukarami.</p>
        </div>
        <Link className="bj-button bj-button--outline" href="/perangkat/penandatanganan"><ArrowLeft size={15} /> Kembali ke antrean</Link>
      </header>

      <section className="bj-letter-verification__status">
        <span><ShieldCheck size={20} /></span>
        <div><small>STATUS TERKINI</small><h2>{currentStatus.label}</h2><p>{currentStatus.detail}</p></div>
      </section>

      <section className="bj-letter-verification__panel">
        <div className="bj-letter-verification__panel-head"><FileCheck2 size={18} /><strong>Identitas dokumen</strong></div>
        <dl>
          <div><dt>Nomor surat</dt><dd>{String(letter.nomor_surat ?? "—")}</dd></div>
          <div><dt>Nama dokumen</dt><dd>{String(templateResult.data?.nama_templat ?? "Surat Desa")}</dd></div>
          <div><dt>Perihal</dt><dd>{String(letter.perihal ?? "—")}</dd></div>
          <div><dt>Penerima / pihak terkait</dt><dd>{String(letter.nama_penerima ?? "—")}</dd></div>
          <div><dt>Tanggal surat</dt><dd>{dateLabel(letter.tanggal_surat)}</dd></div>
          <div><dt>Dibuat pada</dt><dd>{dateLabel(letter.dibuat_pada, true)}</dd></div>
        </dl>
      </section>

      <section className="bj-letter-verification__panel">
        <div className="bj-letter-verification__panel-head"><Clock3 size={18} /><strong>Informasi proses</strong></div>
        <dl>
          <div><dt>Pejabat penandatangan</dt><dd>{signerName || "Belum ditetapkan"}</dd></div>
          <div><dt>Pengajuan pemeriksaan</dt><dd>{dateLabel(latestFlow?.diajukan_pada, true)}</dd></div>
          <div><dt>Terakhir diperbarui</dt><dd>{dateLabel(lastUpdated, true)}</dd></div>
          <div><dt>Catatan pengajuan</dt><dd>{String(latestFlow?.catatan_pengajuan ?? "—")}</dd></div>
          <div><dt>Catatan pemeriksaan</dt><dd>{String(latestFlow?.catatan_pemeriksaan ?? "—")}</dd></div>
          <div><dt>Aktivitas terakhir</dt><dd>{latestHistory ? humanize(latestHistory.tindakan) : "Belum ada riwayat penandatanganan"}</dd></div>
        </dl>
      </section>

      <section className="bj-letter-verification__panel">
        <div className="bj-letter-verification__panel-head"><History size={18} /><strong>Riwayat perjalanan surat</strong><span>{history.length} aktivitas</span></div>
        {history.length ? (
          <ol className="bj-letter-verification__timeline">
            {history.map((event) => (
              <li key={String(event.id)}>
                <span className="bj-letter-verification__timeline-dot" />
                <div><strong>{humanize(event.tindakan)}</strong><time>{dateLabel(event.dilakukan_pada, true)}</time>
                  <small>Status: {event.status_baru ? humanize(event.status_baru) : "—"}</small>
                  {Boolean(event.catatan) && <p>{String(event.catatan)}</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="bj-letter-verification__empty">Belum ada aktivitas pada alur pemeriksaan dan penandatanganan. Surat masih berada pada tahap arsip awal.</p>
        )}
      </section>

      <section className="bj-letter-verification__integrity">
        <div><CheckCircle2 size={18} /><span><strong>Identitas arsip cocok dengan data desa</strong><small>QR ini terhubung ke satu ID dokumen di arsip privat. QR tidak memberikan akses langsung ke file PDF.</small></span></div>
        <small>Hash dokumen: {String(letter.hash_dokumen ?? "Belum tersedia").slice(0, 24)}{letter.hash_dokumen ? "…" : ""}</small>
      </section>

      <div className="bj-letter-verification__actions">
        <Link className="bj-button bj-button--primary" href={"/perangkat/dashboard?surat=" + encodeURIComponent(routeParams.id)}>
          Buka tugas di Pusat Komando
        </Link>
        {Boolean(letter.file_path) && <a className="bj-button bj-button--outline" href={"/api/perangkat/surat-arsip/" + encodeURIComponent(routeParams.id) + "/download"}><FileText size={15} /> Unduh PDF privat</a>}
      </div>
    </div>
  );
}
