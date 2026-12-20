import { notFound } from "next/navigation";
import { AdministrasiTerpadu } from "@/components/perangkat/administrasi-terpadu";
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
  "kepala_desa",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
];

export default async function AdministrasiTerpaduPage() {
  const context = await requirePerangkatContext();
  const roles = context.roles.map((role) => role.kode);
  if (!roles.some((role) => VIEW_ROLES.includes(role))) notFound();

  return (
    <AdministrasiTerpadu
      desaId={context.desaId}
      penggunaId={context.penggunaId}
      canManageCategories={roles.includes("administrator_platform")}
      canEditRecords={roles.some((role) => EDIT_ROLES.includes(role))}
    />
  );
}
