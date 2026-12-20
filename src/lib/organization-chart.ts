export type OrganizationChartCoordinate = {
  chartX?: number | null;
  chartY?: number | null;
};

export function defaultOrganizationChartPosition(index: number, total: number) {
  const columns = Math.max(1, Math.min(4, total));
  const rows = Math.max(1, Math.ceil(total / columns));
  const rowSpacing = rows === 2 ? 36 : rows === 3 ? 30 : rows === 4 ? 23 : 17;
  const firstRowY = (100 - (rows - 1) * rowSpacing) / 2;
  const column = index % columns;
  const row = Math.floor(index / columns);
  const x = columns === 1 ? 50 : 12 + (column * 76) / (columns - 1);
  const y = rows === 1 ? 50 : firstRowY + row * rowSpacing;
  return { x, y };
}

export function organizationChartPosition(
  member: OrganizationChartCoordinate,
  index: number,
  total: number,
) {
  const fallback = defaultOrganizationChartPosition(index, total);
  return {
    x: typeof member.chartX === "number" ? Math.min(96, Math.max(4, member.chartX)) : fallback.x,
    y: typeof member.chartY === "number" ? Math.min(92, Math.max(6, member.chartY)) : fallback.y,
  };
}
