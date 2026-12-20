export function gabungKelas(...kelas: Array<string | false | null | undefined>) {
  return kelas.filter(Boolean).join(" ");
}

export function potongTeks(teks: string, batas: number) {
  if (teks.length <= batas) return teks;
  return `${teks.slice(0, batas).trimEnd()}…`;
}
