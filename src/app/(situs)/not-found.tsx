import Link from "next/link";
import { ArrowLeft, FileSearch } from "lucide-react";

export default function PublicNotFound() {
  return (
    <main className="village-state container">
      <FileSearch aria-hidden="true" size={32} />
      <h1>Halaman tidak ditemukan</h1>
      <p>Informasi yang Anda cari mungkin telah dipindahkan atau belum diterbitkan.</p>
      <Link className="village-action village-action--solid" href="/">
        <ArrowLeft size={16} aria-hidden="true" /> Kembali ke beranda
      </Link>
    </main>
  );
}
