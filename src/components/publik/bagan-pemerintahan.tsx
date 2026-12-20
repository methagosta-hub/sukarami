import { sanityImage } from "@/lib/sanity";
import { organizationChartPosition } from "@/lib/organization-chart";
import type { OrganizationMember } from "@/types/sanity";

export function BaganPemerintahan({ members }: { members: OrganizationMember[] }) {
  const nodes = members.filter((member) => member.isActive !== false && member.showInChart !== false);
  if (!nodes.length) {
    return (
      <div className="village-government-empty">
        <strong>Struktur pemerintahan belum dipublikasikan.</strong>
        <p>Data akan tampil setelah diperbarui melalui Dashboard CMS.</p>
      </div>
    );
  }

  const positioned = nodes.map((member, index) => ({
    member,
    ...organizationChartPosition(member, index, nodes.length),
  }));
  const positionById = new Map(positioned.map((node) => [node.member._id, node]));
  const chartHeight = Math.max(560, Math.ceil(Math.max(1, positioned.length) / 4) * 190);

  return (
    <div className="bj-org-chart-scroll" tabIndex={0} role="region" aria-label="Bagan struktur pemerintahan">
      <div className="bj-org-chart-board" style={{ height: chartHeight }}>
        <svg className="bj-org-chart-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <marker id="bj-org-chart-arrow" markerWidth="3" markerHeight="3" refX="2.4" refY="1.5" orient="auto">
              <path d="M0,0 L3,1.5 L0,3" fill="none" stroke="var(--tema-utama)" strokeWidth=".35" />
            </marker>
          </defs>
          {positioned.map(({ member, x, y }) => {
            const parent = member.reportsToId ? positionById.get(member.reportsToId) : undefined;
            if (!parent) return null;
            const startY = parent.y + 9;
            const endY = y - 9;
            const middleY = (startY + endY) / 2;
            return (
              <path
                key={member._id}
                d={`M ${parent.x} ${startY} C ${parent.x} ${middleY}, ${x} ${middleY}, ${x} ${endY}`}
                fill="none"
                stroke="var(--tema-utama)"
                strokeWidth=".34"
                strokeOpacity=".58"
                strokeLinecap="round"
                markerEnd="url(#bj-org-chart-arrow)"
              />
            );
          })}
        </svg>

        {positioned.map(({ member, x, y }) => {
          const image = member.photo ? sanityImage(member.photo, 180) : "";
          return (
            <article
              className="bj-org-chart-node"
              data-root={!member.reportsToId}
              key={member._id}
              style={{ left: x + "%", top: y + "%" }}
            >
              <div className="bj-org-chart-node__top">
                <span>{member.organizationUnit || "Pemerintahan Desa"}</span>
                {image
                  ? <img src={image} alt={member.photoAlt || member.fullName} />
                  : <span className="bj-org-chart-node__initial">{member.fullName.slice(0, 1).toUpperCase()}</span>}
              </div>
              <strong>{member.position}</strong>
              <h3>{member.fullName}</h3>
            </article>
          );
        })}

      </div>
    </div>
  );
}
