export type StatusPublikasi =
  | "draf"
  | "menunggu_verifikasi"
  | "terbit"
  | "ditarik"
  | "diarsipkan";

export type RuangLingkupData =
  | "publik"
  | "internal"
  | "rahasia";

export type MetadataKonten = {
  id: string;
  judul: string;
  slug: string;
  status: StatusPublikasi;
  dibuatPada: string;
  diperbaruiPada?: string;
};
