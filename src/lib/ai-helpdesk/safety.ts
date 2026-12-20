/** Block common personal identifiers, contact numbers, and labeled credentials before AI provider use. */
export function containsPersonalIdentifier(message: string) {
  return /\b\d{16}\b/.test(message)
    || /\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}/.test(message)
    || /(?<!\d)(?:\+?62|0)8\d{8,11}(?!\d)/.test(message)
    || /\b(?:NIK|No\.?\s*KK|Nomor\s*KK|Nama\s+(?:lengkap\s+)?warga|Alamat\s+(?:warga|lengkap)|Nomor\s+telepon|No\.?\s*HP|Password|Kata\s+sandi|Token|API\s+key)\s*[:=]\s*\S+/i.test(message);
}

export const HELPDESK_ALLOWED_ROLES = [
  "administrator_platform",
  "kepala_desa",
  "sekretaris_desa",
  "kasi_pemerintahan",
  "operator_desa",
  "petugas_pelayanan",
] as const;

export function hasAllowedHelpdeskRole(roleCodes: string[]) {
  return roleCodes.some((code) => HELPDESK_ALLOWED_ROLES.includes(code as typeof HELPDESK_ALLOWED_ROLES[number]));
}
