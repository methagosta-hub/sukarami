import { notFound } from "next/navigation";
import { DemographicStatisticsManager } from "@/components/perangkat/demographic-statistics-manager";
import { requirePerangkatContext } from "@/lib/perangkat";

const VIEW_ROLES = [
  "administrator_platform",
  "kepala_desa",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
];

export default async function StatistikDemografiPage() {
  const context = await requirePerangkatContext();
  const roles = context.roles.map((role) => role.kode);
  if (!roles.some((role) => VIEW_ROLES.includes(role))) notFound();

  return (
    <DemographicStatisticsManager
      desaId={context.desaId}
      penggunaId={context.penggunaId}
      canManage={roles.includes("administrator_platform")}
    />
  );
}
