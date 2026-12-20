import { bindDraftOfficeAddress } from "@/lib/perangkat/draft-office-address";
import { officeAddressForVillage } from "@/lib/perangkat/office-address";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import { DraftLetterEditor } from "@/components/perangkat/draft-letter-editor";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
type Result<T> = { data: T | null; error: { message: string } | null };
type QueryResult<T> = { data: T[] | null; error: { message: string } | null };
type QueryBuilder = {
  select: (columns: string) => QueryBuilder;
  eq: (column: string, value: string | boolean) => QueryBuilder;
  order: (column: string, options: { ascending: boolean }) => QueryBuilder;
  limit: (value: number) => Promise<QueryResult<Row>>;
  maybeSingle: () => Promise<Result<Row>>;
};
type ServerClient = {
  from: (table: string) => QueryBuilder;
  rpc: (name: string, args: Record<string, unknown>) => Promise<QueryResult<Row>>;
};

const EDIT_ROLES = [
  "administrator_platform",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
];

export default async function DraftLetterPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}>) {
  const [{ id }, context, query] = await Promise.all([params, requirePerangkatContext(), searchParams]);
  const initialNotice = query.notice === "saved" || query.notice === "submit_failed" ? query.notice : null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!context.roles.some((role) => EDIT_ROLES.includes(role.kode))) {
    return <div className="bj-page"><section className="bj-module-error">
      <FileCheck2 size={24} />
      <strong>Akun Anda tidak memiliki hak mengedit draft surat.</strong>
      <p>Draft disiapkan oleh petugas yang berwenang. Pejabat penandatangan dapat melanjutkan tugas setelah surat diajukan.</p>
      <Link className="bj-button bj-button--primary" href="/perangkat/dashboard">Kembali ke Pusat Tugas</Link>
    </section></div>;
  }

  const supabase = await createClient();
  const db = supabase as unknown as ServerClient;

  const { data: letter, error: letterError } = await db.from("surat_terbit")
    .select("id,desa_id,permohonan_id,templat_surat_id,versi_templat_id,nomor_surat,tanggal_surat,perihal,nama_penerima,isi_final,file_path,hash_dokumen,status_tanda_tangan")
    .eq("id", id)
    .eq("desa_id", context.desaId)
    .maybeSingle();

  if (letterError || !letter) return <div className="bj-page"><section className="bj-module-error">
    <strong>Draft tidak dapat dibuka.</strong><p>Surat tidak tersedia untuk akun atau desa Anda, atau terjadi gangguan saat mengambil data.</p>
    <Link className="bj-button bj-button--primary" href="/perangkat/dashboard">Kembali ke Pusat Tugas</Link>
  </section></div>;

  const [registerResult, templateResult, signerResult, delegatedSignerResult, historyResult, flowResult, requestResult] = await Promise.all([
    db.from("surat_keluar").select("id,status")
      .eq("desa_id", context.desaId).eq("surat_terbit_id", id)
      .order("dibuat_pada", { ascending: false }).limit(1),
    letter.templat_surat_id
      ? db.from("templat_surat").select("id,nama_templat,kode_templat")
        .eq("desa_id", context.desaId).eq("id", String(letter.templat_surat_id)).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    db.rpc("daftar_pejabat_penandatangan", { p_desa_id: context.desaId }),
    db.rpc("daftar_pejabat_pengganti_penandatangan", {
      p_desa_id: context.desaId,
      p_templat_surat_id: letter.templat_surat_id,
    }),
    db.from("riwayat_revisi_draft_surat")
      .select("id,catatan,dilakukan_pada,hash_sebelumnya,hash_baru")
      .eq("desa_id", context.desaId).eq("surat_terbit_id", id)
      .order("dilakukan_pada", { ascending: false }).limit(50),
    db.from("alur_penandatanganan_surat")
      .select("id,status,catatan_pemeriksaan,diajukan_pada")
      .eq("desa_id", context.desaId).eq("surat_terbit_id", id)
      .order("dibuat_pada", { ascending: false }).limit(1),
    letter.permohonan_id
      ? db.from("permohonan_layanan").select("id,kode_permohonan")
        .eq("desa_id", context.desaId).eq("id", String(letter.permohonan_id)).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const register = registerResult.data?.[0];
  if (!register) return <div className="bj-page"><section className="bj-module-error">
    <strong>Register draft belum tersedia untuk akun ini.</strong><p>Hubungi petugas pengelola surat untuk memeriksa register sebelum melanjutkan.</p>
    <Link className="bj-button bj-button--primary" href="/perangkat/dashboard">Kembali ke Pusat Tugas</Link>
  </section></div>;

  if (register.status !== "konsep" || letter.status_tanda_tangan !== "belum_ditandatangani") {
    return (
      <div className="bj-page">
        <section className="bj-module-error">
          <FileCheck2 size={24} />
          <strong>Draft ini sudah diteruskan ke proses berikutnya.</strong>
          <p>Status register saat ini: {String(register.status).replaceAll("_", " ")}. Naskah terkunci agar tidak berubah ketika sedang diperiksa atau ditandatangani.</p>
          <Link className="bj-button bj-button--primary" href={"/perangkat/dashboard?surat=" + encodeURIComponent(id)}>Buka tugas di Pusat Komando</Link>
          <Link className="bj-button bj-button--outline" href="/perangkat/surat-arsip"><ArrowLeft size={15} /> Kembali ke Surat & Arsip</Link>
        </section>
      </div>
    );
  }


  const latestFlow = flowResult.data?.[0] as Row | undefined;
  const template = templateResult.data as Row | null;
  const request = requestResult.data as Row | null;
  const pageLetter = {
    id: String(letter.id),
    nomor_surat: String(letter.nomor_surat ?? ""),
    tanggal_surat: String(letter.tanggal_surat ?? ""),
    perihal: letter.perihal ? String(letter.perihal) : null,
    nama_penerima: letter.nama_penerima ? String(letter.nama_penerima) : null,
    isi_final: letter.isi_final ? bindDraftOfficeAddress(String(letter.isi_final), await officeAddressForVillage(context.desaId)) : null,
    file_path: letter.file_path ? String(letter.file_path) : null,
    hash_dokumen: letter.hash_dokumen ? String(letter.hash_dokumen) : null,
    status_tanda_tangan: String(letter.status_tanda_tangan),
  };

  const signers = [
    ...(signerResult.data ?? []).map((row) => ({ ...row, mandat_id: null })),
    ...(delegatedSignerResult.data ?? []),
  ] as Array<{
    pengguna_id: string; nama_lengkap: string; kode_peran: string; nama_peran: string;
    mandat_id?: string | null; nama_pejabat_yang_diatasnamakan?: string | null;
  }>;
  const history = (historyResult.data ?? []) as Array<{
    id: string; catatan: string | null; dilakukan_pada: string;
    hash_sebelumnya: string | null; hash_baru: string;
  }>;

  return (
    <div className="bj-page">
      <DraftLetterEditor
        key={pageLetter.hash_dokumen ?? "draft-belum-dirender"}
        letter={pageLetter}
        templateName={String(template?.nama_templat ?? "Surat umum")}
        requestCode={request?.kode_permohonan ? String(request.kode_permohonan) : null}
        signers={signers}
        revisionHistory={history}
        latestFlowStatus={latestFlow?.status ? String(latestFlow.status) : null}
        latestReviewNote={latestFlow?.catatan_pemeriksaan ? String(latestFlow.catatan_pemeriksaan) : null}
        initialNotice={initialNotice}
      />
    </div>
  );
}
