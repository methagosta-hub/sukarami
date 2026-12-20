import { notFound } from "next/navigation";
import GoogleGeospatialWorkspace from "@/components/maps/google-geospatial-workspace";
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

export const metadata = {
  title: "Peta Google & Data Persil | Desa Sukarami",
};

export default async function PetaGooglePage() {
  const context = await requirePerangkatContext();
  const roles = context.roles.map((role) => role.kode);
  if (!roles.some((role) => VIEW_ROLES.includes(role))) notFound();

  return (
    <GoogleGeospatialWorkspace
      desaId={context.desaId}
      penggunaId={context.penggunaId}
      canEdit={roles.some((role) => EDIT_ROLES.includes(role))}
    />
  );
}
