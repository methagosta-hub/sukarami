import { redirect } from "next/navigation";

export default async function LegacyPenandatangananPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const letterId = typeof params.surat === "string" ? params.surat : null;
  redirect("/perangkat/dashboard" + (letterId ? "?surat=" + encodeURIComponent(letterId) : "?tab=dokumen"));
}
