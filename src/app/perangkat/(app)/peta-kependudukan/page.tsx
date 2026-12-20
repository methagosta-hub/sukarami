import { notFound } from "next/navigation";
import { PopulationMap } from "@/components/perangkat/population-map";
import { requirePerangkatContext } from "@/lib/perangkat";

const VIEW_ROLES = [
  "administrator_platform",
  "kepala_desa",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
];
const EDIT_ROLES = [
  "administrator_platform",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
];

export default async function PetaKependudukanPage() {
  const context = await requirePerangkatContext();
  const roles = context.roles.map((role) => role.kode);
  if (!roles.some((role) => VIEW_ROLES.includes(role))) notFound();

  return (
    <PopulationMap
      desaId={context.desaId}
      penggunaId={context.penggunaId}
      userName={context.nama}
      canEdit={roles.some((role) => EDIT_ROLES.includes(role))}
      initialCenter={[-2.7552249160475473, 103.83019139996985]}
    />
  );
}
