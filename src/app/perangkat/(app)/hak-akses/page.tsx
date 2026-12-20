import { notFound } from "next/navigation";
import { requirePerangkatContext } from "@/lib/perangkat";
import { HakAksesManager } from "@/components/perangkat/hak-akses-manager";

export default async function HakAksesPage() {
  const context = await requirePerangkatContext();
  if (!context.roles.some((role) => role.kode === "administrator_platform")) notFound();

  return (
    <div className="bj-page">
      <div className="bj-page-title">
        <div><span className="bj-eyebrow">KONFIGURASI PENGGUNA</span><h1>Pengguna & hak akses</h1><p>Kelola peran perangkat desa dan atur hak akses untuk setiap modul.</p></div>
        <span className="bj-page-title__badge">Mode uji coba</span>
      </div>
      <HakAksesManager desaId={context.desaId} />
    </div>
  );
}
