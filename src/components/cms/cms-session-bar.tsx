"use client";

import { useState } from "react";
import { LogOut, ShieldCheck, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function CmsSessionBar() {
  const [loading, setLoading] = useState(false);

  async function logout() {
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      setLoading(false);
      return;
    }

    // Navigasi penuh memastikan cookie sesi yang dihapus tidak dipakai kembali.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/admin-login");
  }

  return (
    <div className="cms-session-bar">
      <div className="cms-session-bar__inner">
        <span>
          <ShieldCheck size={15} />
          Akses Administrator System terverifikasi
        </span>
        <button type="button" onClick={logout} disabled={loading}>
          {loading ? <LoaderCircle className="bj-spin" size={15} /> : <LogOut size={15} />}
          {loading ? "Keluar..." : "Keluar CMS"}
        </button>
      </div>
    </div>
  );
}
