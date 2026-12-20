import { redirect } from "next/navigation";

export default async function LegacyPusatKomandoPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (typeof params.permohonan === "string") query.set("permohonan", params.permohonan);
  if (typeof params.surat === "string") query.set("surat", params.surat);
  if (params.tab === "dokumen" || params.tab === "letters") query.set("tab", "dokumen");
  const queryString = query.toString();
  redirect("/perangkat/dashboard" + (queryString ? "?" + queryString : ""));
}
