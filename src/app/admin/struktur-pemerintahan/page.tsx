import type { Metadata } from "next";
import Link from "next/link";
import { OrganizationChartManager } from "@/components/perangkat/organization-chart-manager";
import { sanityClient } from "@/lib/sanity";
import type { OrganizationMember } from "@/types/sanity";

export const metadata: Metadata = {
  title: "Bagan Pemerintahan | CMS Sukarami",
};

export const dynamic = "force-dynamic";

export default async function OrganizationChartAdminPage() {
  const members = await sanityClient.fetch<OrganizationMember[]>(
    `*[_type == "organizationMember"] | order(order asc,fullName asc){
      _id,fullName,position,organizationUnit,reportsToId,chartX,chartY,showInChart,
      shortBio,order,isActive
    }`,
  );

  return (
    <main className="cms-dashboard cms-module-page">
      <div className="cms-dashboard__topline">
        <div className="cms-dashboard__topline-inner">
          <span><span className="cms-dashboard__live-dot" /> BAGAN PEMERINTAHAN DESA</span>
          <Link href="/admin">Kembali ke dashboard CMS</Link>
        </div>
      </div>
      <div className="cms-dashboard__container">
        <OrganizationChartManager initialMembers={members ?? []} />
        <footer className="cms-dashboard__footer">
          <span>© Pemerintah Desa Sukarami</span>
          <span>EDITOR BAGAN ORGANISASI</span>
        </footer>
      </div>
    </main>
  );
}
