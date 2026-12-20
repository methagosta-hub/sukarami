import { notFound } from "next/navigation";
import { CheckCircle2, Clock3, FileCheck2, History, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type VerificationEvent = {
  action?: string | null;
  status?: string | null;
  at?: string | null;
};
type VerificationRecord = {
  nomor_surat?: string | null;
  tanggal_surat?: string | null;
  perihal?: string | null;
  nama_templat?: string | null;
  status?: string | null;
  status_diperbarui_pada?: string | null;
  dibuat_pada?: string | null;
  riwayat?: VerificationEvent[] | null;
};
type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) => Promise<{
    data: unknown;
    error: { message: string } | null;
  }>;
};

const STATUS: Record<string, { label: string; detail: string }> = {
  belum_diajukan: {
    label: "Belum diajukan untuk pemeriksaan",
    detail: "Surat telah tercatat dalam arsip desa dan belum masuk antrean pemeriksaan penandatanganan.",
  },
  diajukan: {
    label: "Menunggu pemeriksaan",
    detail: "Naskah telah diajukan dan sedang menunggu pemeriksaan pejabat yang berwenang.",
  },
  siap_ditandatangani: {
    label: "Siap ditandatangani",
    detail: "Pemeriksaan telah selesai. Surat menunggu tanda tangan pejabat yang ditunjuk.",
  },
  perlu_perbaikan: {
    label: "Perlu perbaikan",
    detail: "Naskah dikembalikan kepada petugas untuk diperbaiki sebelum diajukan kembali.",
  },
  ditolak: {
    label: "Pengajuan ditolak",
    detail: "Pengajuan penandatanganan tidak disetujui.",
  },
  ditandatangani_fisik: {
    label: "Telah ditandatangani",
    detail: "Penandatanganan fisik telah dicatat pada sistem.",
  },
  ditandatangani_elektronik: {
    label: "Telah ditandatangani secara elektronik",
    detail: "Status tanda tangan elektronik tercatat pada sistem.",
  },
  dibatalkan: {
    label: "Proses dibatalkan",
    detail: "Proses penandatanganan surat telah dibatalkan.",
  },
};

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}
function dateLabel(value: unknown, withTime = false) {
  const raw = text(value);
  if (!raw) return "—";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", withTime
    ? { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }
    : { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(date);
}
function humanize(value: unknown) {
  return text(value).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default async function PublicLetterVerificationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const db = supabase as unknown as RpcClient;
  const result = await db.rpc("verifikasi_surat_qr", { p_surat_id: id });
  if (result.error || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) notFound();

  const record = result.data as VerificationRecord;
  const statusCode = text(record.status) || "belum_diajukan";
  const status = STATUS[statusCode] ?? { label: humanize(statusCode), detail: "Status dokumen tercatat pada sistem administrasi desa." };
  const history = Array.isArray(record.riwayat) ? record.riwayat : [];

  return (
    <main className="bj-letter-verification">
      <header className="bj-letter-verification__header">
        <div>
          <span className="bj-eyebrow">LAYANAN VERIFIKASI DOKUMEN</span>
          <h1>Verifikasi surat resmi</h1>
          <p>Halaman ini menampilkan identitas dan perkembangan proses surat yang tercatat pada sistem Pemerintah Desa Sukarami.</p>
        </div>
      </header>

      <section className="bj-letter-verification__status">
        <span><ShieldCheck size={20} /></span>
        <div><small>STATUS TERKINI</small><h2>{status.label}</h2><p>{status.detail}</p></div>
      </section>

      <section className="bj-letter-verification__panel">
        <div className="bj-letter-verification__panel-head"><FileCheck2 size={18} /><strong>Identitas dokumen</strong></div>
        <dl>
          <div><dt>Nomor surat</dt><dd>{text(record.nomor_surat) || "—"}</dd></div>
          <div><dt>Jenis dokumen</dt><dd>{text(record.nama_templat) || "Surat Desa"}</dd></div>
          <div><dt>Perihal</dt><dd>{text(record.perihal) || "—"}</dd></div>
          <div><dt>Tanggal surat</dt><dd>{dateLabel(record.tanggal_surat)}</dd></div>
          <div><dt>Tanggal dibuat</dt><dd>{dateLabel(record.dibuat_pada, true)}</dd></div>
          <div><dt>Pembaruan status terakhir</dt><dd>{dateLabel(record.status_diperbarui_pada, true)}</dd></div>
        </dl>
      </section>

      <section className="bj-letter-verification__panel">
        <div className="bj-letter-verification__panel-head"><History size={18} /><strong>Riwayat proses</strong><span>{history.length} aktivitas</span></div>
        {history.length ? (
          <ol className="bj-letter-verification__timeline">
            {history.map((event, index) => (
              <li key={String(event.at ?? index) + "-" + String(event.action ?? "aktivitas")}>
                <span className="bj-letter-verification__timeline-dot" />
                <div>
                  <strong>{humanize(event.action) || "Pembaruan proses"}</strong>
                  <time>{dateLabel(event.at, true)}</time>
                  {event.status && <small>Status: {humanize(event.status)}</small>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="bj-letter-verification__empty">Belum ada aktivitas pemeriksaan atau penandatanganan. Surat masih berada pada tahap arsip awal.</p>
        )}
      </section>

      <section className="bj-letter-verification__integrity">
        <div><CheckCircle2 size={18} /><span><strong>Terdaftar pada arsip Desa Sukarami</strong><small>Data diambil langsung dari catatan verifikasi surat. Halaman ini tidak menyediakan akses ke PDF atau identitas pribadi penerima.</small></span></div>
        <span><Clock3 size={15} /> Status diperbarui otomatis saat halaman dibuka</span>
      </section>

      <footer className="bj-letter-verification__public-footer">
        Pemerintah Desa Sukarami · Kecamatan Sekayu · Kabupaten Musi Banyuasin
      </footer>
    </main>
  );
}
