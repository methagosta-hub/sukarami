"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export const temaSitus = [
  { id: "forest", nama: "Forest Emerald", deskripsi: "Hijau resmi dan natural", warna: ["#173f35", "#d7e6a3", "#f7f8f4"] },
  { id: "ocean", nama: "Ocean Blue", deskripsi: "Biru tepercaya dan segar", warna: ["#173d63", "#a9d7e8", "#f3f8fb"] },
  { id: "terracotta", nama: "Terracotta", deskripsi: "Hangat, bumi, dan bersahaja", warna: ["#824b37", "#e9b99a", "#fbf5ef"] },
  { id: "teal", nama: "Coastal Teal", deskripsi: "Toska pesisir yang tenang", warna: ["#155b5b", "#a9d9c9", "#f1f8f5"] },
  { id: "royal", nama: "Royal Plum", deskripsi: "Ungu elegan dan berwibawa", warna: ["#50345f", "#d8b9e5", "#f8f4fa"] },
  { id: "sand", nama: "Warm Sand", deskripsi: "Netral hangat dan minimalis", warna: ["#66513b", "#dfc99e", "#faf7ef"] },
  { id: "midnight", nama: "Midnight", deskripsi: "Gelap modern dengan aksen mint", warna: ["#172b3b", "#8ed7c5", "#eaf0f4"] },
] as const;

export type TemaId = (typeof temaSitus)[number]["id"];
type TemaContextType = { tema: TemaId; setTema: (tema: TemaId) => void };
const TemaContext = createContext<TemaContextType | null>(null);

export function useTema() {
  const context = useContext(TemaContext);
  if (!context) throw new Error("useTema harus digunakan di dalam ThemeProvider");
  return context;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [tema, setTemaState] = useState<TemaId>("forest");

  useEffect(() => {
    const tersimpan = window.localStorage.getItem("bandar-jaya-theme") as TemaId | null;
    // Memulihkan preferensi setelah hydration agar server dan HTML awal tetap konsisten.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (tersimpan && temaSitus.some((item) => item.id === tersimpan)) setTemaState(tersimpan);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    window.localStorage.setItem("bandar-jaya-theme", tema);
  }, [tema]);

  const value = useMemo(() => ({ tema, setTema: setTemaState }), [tema]);
  return <TemaContext.Provider value={value}>{children}</TemaContext.Provider>;
}
