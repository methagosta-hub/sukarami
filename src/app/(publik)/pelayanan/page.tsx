import type { Metadata } from "next";
import { PortalPelayanan } from "@/components/pelayanan/portal-pelayanan";

export const metadata: Metadata = {
  title: "Portal Pelayanan Masyarakat",
  description: "Portal pengajuan layanan administrasi dan pelacakan permohonan pribadi warga Desa Sukarami.",
};

export default function PelayananPage() {
  return <PortalPelayanan />;
}
