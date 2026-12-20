"use client";

import { CircleAlert, RefreshCw } from "lucide-react";

export default function PublicError({ retry }: { retry: () => void }) {
  return (
    <main className="village-state container">
      <CircleAlert aria-hidden="true" size={32} />
      <h1>Halaman belum dapat dimuat</h1>
      <p>Coba muat kembali untuk membuka informasi desa.</p>
      <button className="village-action village-action--solid" type="button" onClick={retry}>
        <RefreshCw size={16} aria-hidden="true" /> Muat kembali
      </button>
    </main>
  );
}
