import { notFound } from "next/navigation";
import { CentralWorkspace } from "@/components/perangkat/central-workspace";
import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
type QueryResult = { data: Row[] | null; error: { message: string } | null };
type Query = {
  eq: (column: string, value: string | boolean) => Query;
  order: (column: string, options: { ascending: boolean }) => Query;
  limit: (value: number) => Promise<QueryResult>;
  range: (from: number, to: number) => Promise<QueryResult>;
};
type ServerClient = {
  from: (table: string) => { select: (columns: string) => Query };
  rpc: (name: string, args: Row) => Promise<QueryResult>;
};

const ACCESS_ROLES = [
  "administrator_platform", "kepala_desa", "sekretaris_desa",
  "kasi_pemerintahan", "operator_desa", "petugas_pelayanan",
];

export default async function DashboardPerangkatPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [context, params] = await Promise.all([requirePerangkatContext(), searchParams]);
  const initialRequestId = typeof params.permohonan === "string" ? params.permohonan : null;
  const initialLetterId = typeof params.surat === "string" ? params.surat : null;
  const requestedTab = params.tab === "dokumen" || params.tab === "letters" || initialLetterId ? "letters" : "requests";
  const roleCodes = context.roles.map((role) => role.kode);
  const hasAccessRole = roleCodes.some((role) => ACCESS_ROLES.includes(role));

  const supabase = await createClient();
  const db = supabase as unknown as ServerClient;
  const readAll = async (createQuery: () => Query): Promise<QueryResult> => {
    const rows: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const result = await createQuery().order("id", { ascending: true }).range(from, from + 999);
      if (result.error) return { data: null, error: result.error };
      const batch = result.data ?? [];
      rows.push(...batch);
      if (batch.length < 1000) break;
    }
    return { data: rows, error: null };
  };
  const [
    requestResult,
    letterResult,
    flowResult,
    historyResult,
    templateResult,
    signerResult,
    delegatedSignerResult,
    mandateRecipientResult,
  ] = await Promise.all([
    readAll(() => db.from("permohonan_layanan")
      .select("id,kode_permohonan,status_permohonan,tanggal_pengajuan,jenis_layanan(nama_layanan)")
      .eq("desa_id", context.desaId)
      .order("tanggal_pengajuan", { ascending: false })),
    readAll(() => db.from("surat_terbit")
      .select("id,desa_id,permohonan_id,templat_surat_id,nomor_surat,tanggal_surat,perihal,nama_penerima,file_path,hash_dokumen,isi_final,status_tanda_tangan,dibuat_pada")
      .eq("desa_id", context.desaId)
      .order("dibuat_pada", { ascending: false })),
    readAll(() => db.from("alur_penandatanganan_surat")
      .select("id,desa_id,surat_terbit_id,status,pejabat_penandatangan_id,mandat_penandatangan_id,pejabat_yang_diatasnamakan_id,jenis_pelimpahan,nomor_dasar_pelimpahan,diajukan_oleh,diajukan_pada,catatan_pengajuan,diperiksa_oleh,diperiksa_pada,catatan_pemeriksaan,naskah_path,naskah_hash,metode_tanda_tangan,ditandatangani_oleh,ditandatangani_pada,file_ttd_path,hash_file_ttd,provider_tte,referensi_tte,dibuat_pada,diperbarui_pada")
      .eq("desa_id", context.desaId)
      .order("dibuat_pada", { ascending: false })),
    readAll(() => db.from("riwayat_penandatanganan_surat")
      .select("id,alur_penandatanganan_id,surat_terbit_id,tindakan,status_sebelumnya,status_baru,dilakukan_oleh,catatan,detail,dilakukan_pada")
      .eq("desa_id", context.desaId)
      .order("dilakukan_pada", { ascending: false })),
    readAll(() => db.from("templat_surat")
      .select("id,nama_templat")
      .eq("desa_id", context.desaId)),
    db.rpc("daftar_pejabat_penandatangan", { p_desa_id: context.desaId }),
    db.rpc("daftar_pejabat_pengganti_penandatangan", {
      p_desa_id: context.desaId,
      p_templat_surat_id: null,
    }),
    db.rpc("daftar_penerima_mandat_penandatangan", { p_desa_id: context.desaId }),
  ]);

  const delegatedSigners = delegatedSignerResult.data ?? [];
  const hasActiveDelegation = delegatedSigners.some((row) =>
    String(row.pengguna_id) === context.penggunaId,
  );
  if (!hasAccessRole && !hasActiveDelegation) notFound();
  const initialTab = requestedTab === "letters" || !hasAccessRole ? "letters" : "requests";

  const templates = new Map((templateResult.data ?? []).map((row) => [
    String(row.id), String(row.nama_templat ?? "Surat"),
  ]));
  const letters = (letterResult.data ?? []).map((row) => ({
    ...row,
    nama_templat: templates.get(String(row.templat_surat_id ?? "")) ?? "Surat umum",
  }));
  const openRequests = (requestResult.data ?? []).filter((row) =>
    !["selesai", "ditolak", "dibatalkan"].includes(String(row.status_permohonan)),
  );
  const pendingFlows = (flowResult.data ?? []).filter((row) =>
    ["diajukan", "siap_ditandatangani", "perlu_perbaikan"].includes(String(row.status)),
  );
  const signedCount = (flowResult.data ?? []).filter((row) =>
    ["ditandatangani_fisik", "ditandatangani_elektronik"].includes(String(row.status)),
  ).length;
  const loadError = requestResult.error ?? letterResult.error ?? flowResult.error
    ?? historyResult.error ?? templateResult.error ?? signerResult.error
    ?? delegatedSignerResult.error ?? mandateRecipientResult.error;

  const canManageTemplates = roleCodes.some((role) =>
    ["administrator_platform", "sekretaris_desa", "kasi_pemerintahan"].includes(role),
  );
  const canUseLetters = hasAccessRole || hasActiveDelegation;
  const signers = [
    ...(signerResult.data ?? []).map((row) => ({
      ...row,
      mandat_id: null,
      seluruh_template: true,
      templat_surat_ids: [],
    })),
    ...delegatedSigners,
  ];

  return (
    <div className="bj-page bj-page--command">
      <CentralWorkspace
        key={(initialRequestId ?? "") + "|" + (initialLetterId ?? "") + "|" + initialTab}
        desaId={context.desaId}
        authUserId={context.authUserId}
        penggunaId={context.penggunaId}
        roleCodes={roleCodes}
        userName={context.nama}
        roleNames={context.roles.map((role) => role.nama)}
        initialRequestId={initialRequestId}
        initialLetterId={initialLetterId}
        initialTab={initialTab}
        canUseRequests={hasAccessRole}
        letters={letters as unknown as Parameters<typeof CentralWorkspace>[0]["letters"]}
        workflows={(flowResult.data ?? []) as unknown as Parameters<typeof CentralWorkspace>[0]["workflows"]}
        history={(historyResult.data ?? []) as unknown as Parameters<typeof CentralWorkspace>[0]["history"]}
        signers={signers as unknown as Parameters<typeof CentralWorkspace>[0]["signers"]}
        mandateRecipients={(mandateRecipientResult.data ?? []) as unknown as Parameters<typeof CentralWorkspace>[0]["mandateRecipients"]}
        templateOptions={(templateResult.data ?? []) as unknown as Parameters<typeof CentralWorkspace>[0]["templateOptions"]}
        loadError={loadError?.message ?? null}
        requestCount={openRequests.length}
        letterCount={letters.length}
        signingCount={pendingFlows.length}
        signedCount={signedCount}
        canManageTemplates={canManageTemplates}
        canUseLetters={canUseLetters}
      />
    </div>
  );
}
