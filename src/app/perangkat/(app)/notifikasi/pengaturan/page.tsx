import { notFound } from "next/navigation";
import { requirePerangkatContext } from "@/lib/perangkat";
import { NotificationSettingsManager } from "@/components/perangkat/notification-settings-manager";

export default async function NotificationSettingsPage() {
  const context = await requirePerangkatContext();
  if (!context.roles.some((role) => role.kode === "administrator_platform")) notFound();

  return (
    <div className="bj-page">
      <div className="bj-page-title">
        <div>
          <span className="bj-eyebrow">PENGATURAN SISTEM</span>
          <h1>Pengaturan notifikasi</h1>
          <p>Kelola jenis aktivitas, penerima, prioritas, dan teks suara di Dashboard Perangkat.</p>
        </div>
        <span className="bj-page-title__badge">Administrator System</span>
      </div>
      <NotificationSettingsManager desaId={context.desaId} />
    </div>
  );
}
