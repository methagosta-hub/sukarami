"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { archiveMasterTemplate } from "@/app/perangkat/(app)/templat-surat/studio/actions";

export function TemplateArchiveButton({ id, name, code }: { id: string; name: string; code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function archive() {
    const reason = window.prompt(`Alasan mengarsipkan ${name} (${code}):`, "Template percobaan tidak lagi digunakan.");
    if (reason === null) return;
    if (!reason.trim()) {
      setMessage("Alasan pengarsipan wajib diisi.");
      return;
    }
    if (!window.confirm(`Arsipkan “${name}”?

Template tidak dapat dipakai untuk surat baru. Versi, arsip surat, PDF, dan riwayat tanda tangan tetap disimpan serta dapat dipulihkan melalui Arsip.`)) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await archiveMasterTemplate(id, reason);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(result.warningServices.length
        ? `Template diarsipkan. Layanan ${result.warningServices.join(", ")} perlu segera menerbitkan dan menghubungkan format surat baru. Versi dan arsip lama tetap tersimpan.`
        : "Template berhasil diarsipkan; versi dan arsip surat tetap tersimpan.");
      router.refresh();
    } catch {
      setMessage("Template belum dapat diarsipkan. Periksa kembali status master.");
    } finally {
      setBusy(false);
    }
  }

  return <span style={{ display: "inline-flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
    <button type="button" className="bj-button" disabled={busy} onClick={() => void archive()}>{busy ? "Mengarsipkan…" : "Hapus (arsipkan)"}</button>
    {message && <small role="status">{message}</small>}
  </span>;
}
