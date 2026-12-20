export type ServiceCategory = {
  id: string; nama: string; prefix: string; ikon: string; warna: string;
  urutan: number; aktif: boolean; nomor_terakhir: number;
};

const connectors = new Set(["di", "ke", "dari", "dan", "atau", "untuk", "yang", "dengan", "pada"]);

export function serviceInitials(name: string) {
  return (name.normalize("NFKD").toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter(word => !connectors.has(word)).map(word => word[0]).join("").toUpperCase().slice(0, 24);
}
