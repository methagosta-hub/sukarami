"use client";

import Link from "next/link";
import { useEffect } from "react";
import { INTERNAL_UI_MODE_KEY } from "@/lib/ui-preferences";

export default function PerangkatError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error("[perangkat-error-boundary] Terjadi kegagalan pada workspace."); }, []);
  return <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#eef2f7", color: "#17243d", fontFamily: "Arial, sans-serif" }}>
    <section style={{ width: "min(520px,100%)", padding: 28, border: "1px solid #d2dbea", borderRadius: 12, background: "white", boxShadow: "0 18px 55px #1021431a" }}>
      <p style={{ margin: 0, color: "#557399", fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>RECOVERY MODE</p>
      <h1 style={{ margin: "10px 0", fontSize: 24 }}>Workspace mengalami kendala</h1>
      <p style={{ color: "#667085", lineHeight: 1.6 }}>Coba muat ulang halaman atau buka Classic Mode untuk melanjutkan pekerjaan. Data dan sesi tidak direset.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 20 }}>
        <button type="button" onClick={() => retry()} style={{ padding: "10px 14px", border: 0, borderRadius: 7, background: "#0968ed", color: "white", fontWeight: 700, cursor: "pointer" }}>Coba lagi</button>
        <Link href="/perangkat/dashboard?ui_mode=classic" onClick={() => { try { localStorage.setItem(INTERNAL_UI_MODE_KEY, "classic"); } catch { /* query parameter remains as fallback */ } }} style={{ display: "inline-flex", alignItems: "center", padding: "10px 14px", border: "1px solid #cdd7e4", borderRadius: 7, color: "#263b5a", fontWeight: 700, textDecoration: "none" }}>Buka Classic Mode</Link>
      </div>
      <p style={{ margin: "18px 0 0", color: "#98a2b3", fontSize: 11 }}>Mode darurat: tambahkan <code>?ui_mode=classic</code> pada URL atau atur <code>NEXT_PUBLIC_INTERNAL_UI_MODE=classic</code> lalu jalankan ulang server lokal.</p>
    </section>
  </main>;
}
