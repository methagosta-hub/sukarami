import type { LucideIcon } from "lucide-react";
import {
  FileText,
  MessageCircle,
  SearchCheck,
  BookOpen,
} from "lucide-react";

export type LayananRingkas = {
  nomor: string;
  judul: string;
  deskripsi: string;
  labelTautan: string;
  ikon: LucideIcon;
  tujuan: string;
};

export const daftarLayanan: LayananRingkas[] = [
  {
    nomor: "01",
    judul: "Permohonan Surat",
    deskripsi:
      "Pelajari alur dan persyaratan surat keterangan serta administrasi yang dilayani oleh pemerintah desa.",
    labelTautan: "Lihat panduan",
    ikon: FileText,
    tujuan: "/pelayanan",
  },
  {
    nomor: "02",
    judul: "Informasi Kependudukan",
    deskripsi:
      "Temukan informasi layanan administrasi kependudukan dan jalur pengajuan melalui instansi berwenang.",
    labelTautan: "Pelajari layanan",
    ikon: SearchCheck,
    tujuan: "/pelayanan",
  },
  {
    nomor: "03",
    judul: "Pengaduan Warga",
    deskripsi:
      "Sampaikan aspirasi, pertanyaan, atau laporan untuk menjadi perhatian pemerintah desa.",
    labelTautan: "Sampaikan aspirasi",
    ikon: MessageCircle,
    tujuan: "/#kontak",
  },
  {
    nomor: "04",
    judul: "Informasi Publik",
    deskripsi:
      "Akses informasi, dokumen publik, peraturan, dan pengumuman resmi yang telah dipublikasikan.",
    labelTautan: "Jelajahi informasi",
    ikon: BookOpen,
    tujuan: "/#dokumen",
  },
];
