import { notFound, redirect } from "next/navigation";

export default async function PortalRedirectPage({
  params,
}: {
  params: Promise<{ audience: string }>;
}) {
  const { audience } = await params;

  if (audience === "perangkat") redirect("/perangkat/login");
  if (audience === "masyarakat") redirect("/pelayanan");
  notFound();
}
