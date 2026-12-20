import { redirect } from "next/navigation";

export default async function LegacyPermohonanPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const requestId = typeof params.permohonan === "string" ? params.permohonan : null;
  redirect("/perangkat/dashboard" + (requestId ? "?permohonan=" + encodeURIComponent(requestId) : ""));
}
