export const navigasiUtama = [
  { label: "Beranda", href: "/" },
  {
    label: "Profil",
    href: "/profil-desa",
    children: [
      { label: "Profil Desa", href: "/profil-desa" },
      { label: "Pemerintahan", href: "/pemerintahan" },
      { label: "Profil Tokoh", href: "/profil-tokoh" },
    ],
  },
  { label: "Berita", href: "/berita" },
  { label: "Informasi", href: "/informasi" },
  { label: "Layanan Online", href: "/pelayanan" },
] as const;
