import { notFound, redirect } from "next/navigation";
import { requirePerangkatContext } from "@/lib/perangkat";

const ACCOUNT_MANAGER_ROLES = new Set([
  "administrator_platform",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
  "kepala_desa",
]);

export default async function ResidentAccountsPage() {
  const context = await requirePerangkatContext();
  if (!context.roles.some((role) => ACCOUNT_MANAGER_ROLES.has(role.kode))) notFound();
  redirect("/perangkat/kependudukan#akses-portal-warga");
}
