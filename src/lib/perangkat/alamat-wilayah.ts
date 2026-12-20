export type RegionAddress = {
  province_code: string;
  province_name: string;
  regency_code: string;
  regency_name: string;
  district_code: string;
  district_name: string;
  village_code: string;
  village_name: string;
  postal_code: string;
  source: "emsifa";
  source_updated_at: string;
};

export function parseRegionAddress(value: unknown): RegionAddress | null {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try { parsed = JSON.parse(value); } catch { return null; }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const item = parsed as Partial<RegionAddress>;
  if (!item.province_code && !item.regency_code && !item.district_code && !item.village_code) return null;
  return {
    province_code: String(item.province_code ?? ""),
    province_name: String(item.province_name ?? ""),
    regency_code: String(item.regency_code ?? ""),
    regency_name: String(item.regency_name ?? ""),
    district_code: String(item.district_code ?? ""),
    district_name: String(item.district_name ?? ""),
    village_code: String(item.village_code ?? ""),
    village_name: String(item.village_name ?? ""),
    postal_code: String(item.postal_code ?? ""),
    source: "emsifa",
    source_updated_at: String(item.source_updated_at ?? ""),
  };
}

export function serializeRegionAddress(value: RegionAddress | null | undefined): string {
  return value ? JSON.stringify(value) : "";
}

export function isCompleteRegionAddress(value: unknown): boolean {
  const item = parseRegionAddress(value);
  return Boolean(item?.province_code && item.regency_code && item.district_code && item.village_code);
}

export function formatRegionAddress(value: unknown): string {
  const item = parseRegionAddress(value);
  if (!item) return "";
  return [
    item.village_name,
    item.district_name,
    item.regency_name,
    item.province_name,
    item.postal_code ? "Kode Pos " + item.postal_code : "",
  ].filter(Boolean).join(", ");
}

type FullAddressInput = {
  alamat?: unknown;
  street?: unknown;
  jalan?: unknown;
  rt?: unknown;
  rw?: unknown;
  dusun?: unknown;
  alamat_wilayah?: unknown;
  region?: unknown;
};

/** Satu susunan teks alamat untuk formulir, identitas penduduk, dan semua keluaran surat. */
export function formatFullAddress(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return formatRegionAddress(value);

  const parts = value as FullAddressInput & Partial<RegionAddress>;
  const region = parseRegionAddress(parts.alamat_wilayah ?? parts.region ?? value);
  const chunks: string[] = [];

  const street = String(parts.alamat ?? parts.street ?? parts.jalan ?? "").trim().replace(/\s+/g, " ");
  if (street) {
    const normalizedStreet = street
      .replace(/^(?:jl\.?|jln\.?)\s*/i, "Jalan ")
      .replace(/^(?:gg\.?)\s*/i, "Gang ");
    chunks.push(/^(jalan|gang|lorong)\b/i.test(normalizedStreet) ? normalizedStreet : "Jalan " + normalizedStreet);
  }

  const rt = String(parts.rt ?? "").trim().replace(/^rt\s*/i, "").trim();
  const rw = String(parts.rw ?? "").trim().replace(/^rw\s*/i, "").trim();
  if (rt || rw) {
    chunks.push([
      rt ? "RT " + rt : "",
      rw ? "RW " + rw : "",
    ].filter(Boolean).join(" "));
  }

  const dusun = String(parts.dusun ?? "").trim();
  if (dusun) chunks.push(/^dusun\b/i.test(dusun) ? dusun : "Dusun " + dusun);

  if (region?.village_name) {
    const village = region.village_name.trim();
    chunks.push(/^(desa|kelurahan)\b/i.test(village) ? village : "Desa " + village);
  }
  if (region?.district_name) {
    const district = region.district_name.trim();
    chunks.push(/^kecamatan\b/i.test(district) ? district : "Kecamatan " + district);
  }
  if (region?.regency_name) chunks.push(region.regency_name.trim());
  if (region?.province_name) {
    const province = region.province_name.trim();
    chunks.push(/^provinsi\b/i.test(province) ? province : "Provinsi " + province);
  }
  if (region?.postal_code) chunks.push("Kode Pos " + region.postal_code.trim());

  return chunks.filter(Boolean).join(", ");
}

export function hasAnyRegionAddress(value: unknown): boolean {
  const item = parseRegionAddress(value);
  return Boolean(item && (item.province_code || item.regency_code || item.district_code || item.village_code));
}

/** Dipertahankan hanya untuk kompatibilitas data legacy; tidak boleh dipakai sebagai nilai awal formulir. */
export const DEFAULT_BANDAR_JAYA_ADDRESS: RegionAddress = {
  province_code: "16",
  province_name: "Sumatera Selatan",
  regency_code: "16.06",
  regency_name: "Kabupaten Musi Banyuasin",
  district_code: "16.06.01",
  district_name: "Sekayu",
  village_code: "16.06.01.2005",
  village_name: "Sukarami",
  postal_code: "30711",
  source: "emsifa",
  source_updated_at: "2026-11-29",
};

/** Enam digit wilayah (provinsi + kabupaten + kecamatan) untuk NIK yang diterbitkan di Sekayu. */
export const DEFAULT_BANDAR_JAYA_NIK_PREFIX = "160601";
