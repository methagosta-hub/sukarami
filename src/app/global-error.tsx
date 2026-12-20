"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error("[global-error-boundary] Aplikasi gagal dirender."); }, []);
  return <html lang="id"><body style={{ minHeight: "100vh", display: "grid", placeItems: "center", margin: 0, padding: 24, background: "#eef2f7", color: "#17243d", fontFamily: "Arial, sans-serif" }}>
    <main style={{ width: "min(520px,100%)", padding: 28, border: "1px solid #d2dbea", borderRadius: 12, background: "white", boxShadow: "0 18px 55px #1021431a" }}>
      <p style={{ margin: 0, color: "#557399", fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>GLOBAL RECOVERY</p>
      <h1 style={{ margin: "10px 0", fontSize: 24 }}>Aplikasi belum dapat ditampilkan</h1>
      <p style={{ color: "#667085", lineHeight: 1.6 }}>Coba Classic Mode untuk membuka workspace dengan layout sederhana. Sesi dan data lokal tidak direset.</p>
      <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
        <button type="button" onClick={() => retry()} style={{ padding: "10px 14px", border: 0, borderRadius: 7, background: "#0968ed", color: "white", fontWeight: 700, cursor: "pointer" }}>Coba lagi</button>
        <Link href="/perangkat/dashboard?ui_mode=classic" style={{ display: "inline-flex", alignItems: "center", padding: "10px 14px", border: "1px solid #cdd7e4", borderRadius: 7, color: "#263b5a", fontWeight: 700, textDecoration: "none" }}>Buka Classic Mode</Link>
      </div>
      <p style={{ margin: "18px 0 0", color: "#98a2b3", fontSize: 11 }}>Atau buka kembali lewat runtime lokal dengan <code>NEXT_PUBLIC_INTERNAL_UI_MODE=classic</code>.</p>
    </main>
  </body></html>;
}
