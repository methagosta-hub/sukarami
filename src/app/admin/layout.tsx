import { redirect } from "next/navigation";
import { CmsSessionBar } from "@/components/cms/cms-session-bar";
import { getCmsAuthState } from "@/lib/cms-auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const auth = await getCmsAuthState();

  if (!auth.authenticated) {
    redirect("/admin-login");
  }

  if (!auth.authorized) {
    redirect(
      auth.verificationFailed
        ? "/admin-login?error=verification"
        : "/admin-login?error=forbidden",
    );
  }

  return (
    <div className="cms-route-shell">
      <CmsSessionBar />
      {children}
    </div>
  );
}
