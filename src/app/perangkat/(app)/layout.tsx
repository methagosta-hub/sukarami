import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import { requirePerangkatContext } from "@/lib/perangkat";
import { DashboardShell } from "@/components/perangkat/dashboard-shell";
import { PerangkatTabSession } from "@/components/perangkat/tab-session";
import { createClient } from "@/lib/supabase/server";

const COMMAND_CENTER_ROLES = [
  "administrator_platform",
  "kepala_desa",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
];

export default async function PerangkatAppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const context = await requirePerangkatContext();
  const hasCommandRole = context.roles.some((role) => COMMAND_CENTER_ROLES.includes(role.kode));
  let hasSigningMandate = false;

  if (!hasCommandRole) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("daftar_pejabat_pengganti_penandatangan", {
      p_desa_id: context.desaId,
      p_templat_surat_id: null,
    });
    if (error) {
      console.error("[perangkat-layout] Gagal membaca akses mandat penandatangan:", {
        code: error.code,
        message: error.message,
      });
    } else {
      hasSigningMandate = (data ?? []).some((row: { pengguna_id?: string }) =>
        String(row.pengguna_id ?? "") === context.penggunaId,
      );
    }
  }

  return (
    <PerangkatTabSession userId={context.authUserId}>
      <DashboardShell
        context={context}
        canUseCommandCenter={hasCommandRole || hasSigningMandate}
      >
        {children}
      </DashboardShell>
    </PerangkatTabSession>
  );
}
