/**
 * Definisi field penerima surat yang dapat dipakai bersama editor template,
 * form penerbitan, dan API PDF. Data ini disimpan pada konfigurasi versi template.
 */

import { formatFullAddress, formatRegionAddress, isCompleteRegionAddress, parseRegionAddress, type RegionAddress } from "./alamat-wilayah";

export type RecipientFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "time"
  | "address"
  | "scroll_select"
  | "checkbox_group"
  | "radio_check";

export type RecipientField = {
  id: string;
  key: string;
  label: string;
  category: string;
  type: RecipientFieldType;
  required: boolean;
  enabled: boolean;
  order: number;
  options: string[];
  help?: string;
  autoFrom?: string;
};

export type StandardResidentField = {
  key: string;
  label: string;
  category: string;
  type: RecipientFieldType;
  enabled: boolean;
  required: boolean;
  order: number;
  options: string[];
};

const RESIDENT_OPTIONS = {
  gender: ["Laki-laki", "Perempuan"],
  religion: ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu", "Kepercayaan terhadap Tuhan YME"],
  marital: ["Belum Kawin", "Kawin", "Cerai Hidup", "Cerai Mati"],
  citizenship: ["WNI", "WNA"],
  education: ["Tidak/Belum Sekolah", "Belum Tamat SD/Sederajat", "Tamat SD/Sederajat", "SLTP/Sederajat", "SLTA/Sederajat", "Diploma I/II", "Akademi/Diploma III/S. Muda", "Diploma IV/Strata I", "Strata II", "Strata III"],
  occupation: ["Belum/Tidak Bekerja", "Pelajar/Mahasiswa", "Mengurus Rumah Tangga", "Pegawai Negeri Sipil", "TNI", "Polri", "Karyawan Swasta", "Wiraswasta", "Petani/Pekebun", "Nelayan", "Buruh", "Guru/Dosen", "Tenaga Kesehatan", "Pensiunan", "Lainnya"],
} as const;

/** Katalog field baku yang berasal dari struktur master penduduk desa. */
export const STANDARD_RESIDENT_FIELDS: StandardResidentField[] = [
  { key: "nama_lengkap", label: "Nama lengkap", category: "Identitas utama", type: "text", enabled: true, required: true, order: 10, options: [] },
  { key: "nik", label: "NIK", category: "Identitas utama", type: "text", enabled: true, required: true, order: 20, options: [] },
  { key: "nomor_kartu_keluarga", label: "Nomor Kartu Keluarga", category: "Identitas utama", type: "text", enabled: false, required: false, order: 30, options: [] },
  { key: "tempat_lahir", label: "Tempat lahir", category: "Identitas utama", type: "text", enabled: false, required: false, order: 40, options: [] },
  { key: "tanggal_lahir", label: "Tanggal lahir", category: "Identitas utama", type: "date", enabled: true, required: true, order: 50, options: [] },
  { key: "jenis_kelamin", label: "Jenis kelamin", category: "Identitas utama", type: "scroll_select", enabled: true, required: false, order: 60, options: [...RESIDENT_OPTIONS.gender] },
  { key: "agama", label: "Agama / kepercayaan", category: "Data sosial", type: "scroll_select", enabled: false, required: false, order: 70, options: [...RESIDENT_OPTIONS.religion] },
  { key: "status_perkawinan", label: "Status perkawinan", category: "Data sosial", type: "scroll_select", enabled: false, required: false, order: 80, options: [...RESIDENT_OPTIONS.marital] },
  { key: "pekerjaan", label: "Pekerjaan", category: "Data sosial", type: "scroll_select", enabled: false, required: false, order: 90, options: [...RESIDENT_OPTIONS.occupation] },
  { key: "pendidikan_terakhir", label: "Pendidikan terakhir", category: "Data sosial", type: "scroll_select", enabled: false, required: false, order: 100, options: [...RESIDENT_OPTIONS.education] },
  { key: "kewarganegaraan", label: "Kewarganegaraan", category: "Data sosial", type: "scroll_select", enabled: false, required: false, order: 110, options: [...RESIDENT_OPTIONS.citizenship] },
  { key: "alamat_wilayah", label: "Provinsi, kabupaten/kota, kecamatan, desa/kelurahan", category: "Alamat", type: "address", enabled: true, required: false, order: 120, options: [] },
  { key: "alamat", label: "Alamat jalan / alamat lengkap", category: "Alamat", type: "textarea", enabled: false, required: false, order: 130, options: [] },
  { key: "rt", label: "RT", category: "Alamat", type: "text", enabled: false, required: false, order: 140, options: [] },
  { key: "rw", label: "RW", category: "Alamat", type: "text", enabled: false, required: false, order: 150, options: [] },
  { key: "dusun", label: "Dusun", category: "Alamat", type: "text", enabled: false, required: false, order: 160, options: [] },
  { key: "nomor_telepon", label: "Nomor telepon", category: "Informasi kontak", type: "text", enabled: false, required: false, order: 170, options: [] },
  { key: "email", label: "Alamat email", category: "Informasi kontak", type: "text", enabled: false, required: false, order: 180, options: [] },
  { key: "tanggal_pindah", label: "Tanggal pindah", category: "Riwayat kependudukan", type: "date", enabled: false, required: false, order: 190, options: [] },
  { key: "tanggal_meninggal", label: "Tanggal meninggal", category: "Riwayat kependudukan", type: "date", enabled: false, required: false, order: 200, options: [] },
];

export function normalizeStandardResidentFields(value: unknown): StandardResidentField[] {
  const source = Array.isArray(value) ? value : STANDARD_RESIDENT_FIELDS;
  const defaults = new Map(STANDARD_RESIDENT_FIELDS.map((field) => [field.key, field]));
  const normalized = source.flatMap((item): StandardResidentField[] => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const raw = item as Record<string, unknown>;
    const key = typeof raw.key === "string" ? raw.key : "";
    const base = defaults.get(key);
    if (!base) return [];
    return [{
      ...base,
      label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 100) : base.label,
      enabled: raw.enabled === true,
      required: raw.required === true,
      order: Number.isFinite(Number(raw.order)) ? Math.max(0, Math.min(9999, Number(raw.order))) : base.order,
    }];
  });
  const byKey = new Map(normalized.map((field) => [field.key, field]));
  const result = STANDARD_RESIDENT_FIELDS.map((field) => byKey.get(field.key) ?? { ...field, enabled: false, required: false });
  const addressEnabled = result.some((field) => ["alamat_wilayah", "alamat", "rt", "rw", "dusun"].includes(field.key) && field.enabled);
  const addressOrder = Math.min(...result.filter((field) => ["alamat_wilayah", "alamat", "rt", "rw", "dusun"].includes(field.key)).map((field) => field.order));
  return result.map((field) => {
    if (!["alamat_wilayah", "alamat", "rt", "rw", "dusun"].includes(field.key)) return field;
    return {
      ...field,
      enabled: addressEnabled,
      required: field.key === "alamat_wilayah" ? field.required : false,
      order: addressOrder,
    };
  }).sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "id"));
}

const OPTIONS = {
  gender: ["Laki-laki", "Perempuan"],
  residentCategory: [
    "Penduduk Belum Terdaftar",
    "Penduduk Luar",
    "Bayi Baru Lahir",
  ],
  religion: ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu", "Kepercayaan terhadap Tuhan YME"],
  marital: ["Belum Kawin", "Kawin", "Cerai Hidup", "Cerai Mati"],
  citizenship: ["WNI", "WNA"],
  education: [
    "Tidak/Belum Sekolah",
    "Belum Tamat SD/Sederajat",
    "Tamat SD/Sederajat",
    "SLTP/Sederajat",
    "SLTA/Sederajat",
    "Diploma I/II",
    "Akademi/Diploma III/S. Muda",
    "Diploma IV/Strata I",
    "Strata II",
    "Strata III",
  ],
  occupation: [
    "Belum/Tidak Bekerja", "Pelajar/Mahasiswa", "Mengurus Rumah Tangga",
    "Pegawai Negeri Sipil", "TNI", "Polri", "Karyawan Swasta",
    "Wiraswasta", "Petani/Pekebun", "Nelayan", "Buruh", "Guru/Dosen",
    "Tenaga Kesehatan", "Pensiunan", "Lainnya",
  ],
} as const;

export const RESERVED_RECIPIENT_KEYS = new Set([
  "nomor_surat", "tanggal_surat", "tahun_peraturan", "qr_verifikasi",
  "nama_kepala_desa", "nomor_kk", "tempat_lahir_tanggal_lahir", "nama_penduduk",
  "nama_lengkap", "alamat_lengkap", "rt_rw", "dusun",
  "nomor_kartu_keluarga", "tempat_lahir", "tanggal_lahir", "jenis_kelamin",
  "agama", "status_perkawinan", "pekerjaan", "pendidikan_terakhir",
  "kewarganegaraan", "alamat", "alamat_wilayah", "rt", "rw",
  "nomor_telepon", "email", "tanggal_pindah", "tanggal_meninggal",
]);

/**
 * Hilangkan baris kategori penerima dari HTML surat lama maupun baru.
 * Kategori tetap divalidasi dan disimpan sebagai metadata arsip Non-NIK,
 * tetapi bukan bagian dari identitas yang dicetak pada naskah.
 */
export function stripInternalRecipientMetadataRows(html: string): string {
  return html.replace(
    /<tr\b[^>]*>\s*<th\b[^>]*>\s*Kategori\s+Status\s+Penerima\s*<\/th>[\s\S]*?<\/tr>/gi,
    "",
  );
}

/**
 * Template lama dapat menyimpan alamat sebagai beberapa baris identitas.
 * Keluaran transaksi dan PDF selalu diringkas menjadi satu baris alamat lengkap.
 */
export function collapseLegacyAddressRows(html: string): string {
  let addressRowInserted = false;
  const standardAddressLabel = /^(?:provinsi(?: sampai desa\s*\/\s*kelurahan)?|kabupaten(?:\s*\/\s*kota|\s+kota)?|kecamatan|desa(?:\s*\/\s*kelurahan)?|kelurahan|nama jalan(?:\s*\/\s*alamat lengkap(?:\s+keluarga)?)?|alamat jalan(?:\s*\/\s*alamat lengkap(?:\s+keluarga)?)?|alamat(?:\s+lengkap(?:\s+keluarga)?)?|rt\s*\/\s*rw(?:\s*\/\s*dusun)?|rt|rw|dusun)$/i;

  return html.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (row) => {
    const header = row.match(/<th\b[^>]*>([\s\S]*?)<\/th>/i);
    if (!header) return row;
    const label = header[1]
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/\s+/g, " ")
      .trim();
    // Identitas multipihak memakai token alamat terpisah, bukan alamat pemohon.
    if (/\{\{party_[a-z0-9]+_alamat_lengkap\}\}/i.test(row) || /data-party-address/.test(row)) return row;
    if (!standardAddressLabel.test(label)) return row;
    if (addressRowInserted) return "";
    addressRowInserted = true;
    return '<tr><th scope="row">Alamat lengkap</th><td>:</td><td>{{alamat_lengkap}}</td></tr>';
  });
}

export const STANDARD_NON_NIK_FIELDS: RecipientField[] = [
  { id: "std-nama-penduduk", key: "nama_penduduk", label: "Nama Lengkap", category: "Identitas Dasar", type: "text", required: true, enabled: true, order: 10, options: [] },
  { id: "std-kategori-penduduk", key: "kategori_penduduk", label: "Kategori Status Penerima", category: "Identitas Dasar", type: "scroll_select", required: true, enabled: true, order: 20, options: [...OPTIONS.residentCategory] },
  { id: "std-nik", key: "nik", label: "NIK / Nomor Identitas", category: "Identitas Dasar", type: "text", required: false, enabled: true, order: 30, options: [] },
  { id: "std-identitas-sementara", key: "nomor_identitas_sementara", label: "Nomor Identitas Sementara / Surat Keterangan Lahir", category: "Identitas Dasar", type: "text", required: false, enabled: false, order: 40, options: [] },
  { id: "std-jenis-kelamin", key: "jenis_kelamin", label: "Jenis Kelamin", category: "Identitas Dasar", type: "radio_check", required: false, enabled: true, order: 50, options: [...OPTIONS.gender] },
  { id: "std-tempat-lahir", key: "tempat_lahir", label: "Tempat Lahir", category: "Identitas Dasar", type: "text", required: false, enabled: true, order: 60, options: [] },
  { id: "std-tanggal-lahir", key: "tanggal_lahir", label: "Tanggal Lahir", category: "Identitas Dasar", type: "date", required: false, enabled: true, order: 70, options: [] },
  { id: "std-usia", key: "usia", label: "Usia (otomatis dari tanggal lahir)", category: "Identitas Dasar", type: "text", required: false, enabled: false, order: 80, options: [], autoFrom: "tanggal_lahir" },

  { id: "std-alamat", key: "alamat", label: "Nama Jalan / Alamat Lengkap", category: "Kependudukan & Asal", type: "textarea", required: false, enabled: true, order: 100, options: [] },
  { id: "std-alamat-wilayah", key: "alamat_wilayah", label: "Provinsi sampai Desa/Kelurahan", category: "Kependudukan & Asal", type: "address", required: false, enabled: true, order: 105, options: [] },
  { id: "std-alamat-asal", key: "alamat_asal", label: "Alamat Asal", category: "Kependudukan & Asal", type: "textarea", required: false, enabled: false, order: 110, options: [] },
  { id: "std-rt", key: "rt", label: "RT", category: "Kependudukan & Asal", type: "text", required: false, enabled: false, order: 120, options: [] },
  { id: "std-rw", key: "rw", label: "RW", category: "Kependudukan & Asal", type: "text", required: false, enabled: false, order: 130, options: [] },
  { id: "std-desa", key: "desa_kelurahan", label: "Desa / Kelurahan", category: "Kependudukan & Asal", type: "text", required: false, enabled: false, order: 140, options: [] },
  { id: "std-kecamatan", key: "kecamatan", label: "Kecamatan", category: "Kependudukan & Asal", type: "text", required: false, enabled: false, order: 150, options: [] },
  { id: "std-kabupaten", key: "kabupaten_kota", label: "Kabupaten / Kota", category: "Kependudukan & Asal", type: "text", required: false, enabled: false, order: 160, options: [] },
  { id: "std-provinsi", key: "provinsi", label: "Provinsi", category: "Kependudukan & Asal", type: "text", required: false, enabled: false, order: 170, options: [] },

  { id: "std-agama", key: "agama", label: "Agama / Kepercayaan", category: "Data Sosial & Keluarga", type: "scroll_select", required: false, enabled: false, order: 200, options: [...OPTIONS.religion] },
  { id: "std-status-kawin", key: "status_perkawinan", label: "Status Perkawinan", category: "Data Sosial & Keluarga", type: "scroll_select", required: false, enabled: false, order: 210, options: [...OPTIONS.marital] },
  { id: "std-pekerjaan", key: "pekerjaan", label: "Pekerjaan", category: "Data Sosial & Keluarga", type: "scroll_select", required: false, enabled: false, order: 220, options: [...OPTIONS.occupation] },
  { id: "std-pendidikan", key: "pendidikan_terakhir", label: "Pendidikan Terakhir", category: "Data Sosial & Keluarga", type: "radio_check", required: false, enabled: false, order: 230, options: [...OPTIONS.education] },
  { id: "std-wn", key: "kewarganegaraan", label: "Kewarganegaraan", category: "Data Sosial & Keluarga", type: "scroll_select", required: false, enabled: false, order: 240, options: [...OPTIONS.citizenship] },
  { id: "std-ayah", key: "nama_ayah", label: "Nama Ayah", category: "Data Sosial & Keluarga", type: "text", required: false, enabled: true, order: 250, options: [] },
  { id: "std-ibu", key: "nama_ibu", label: "Nama Ibu", category: "Data Sosial & Keluarga", type: "text", required: false, enabled: true, order: 260, options: [] },
  { id: "std-wali", key: "nama_wali", label: "Nama Wali", category: "Data Sosial & Keluarga", type: "text", required: false, enabled: false, order: 270, options: [] },

  { id: "std-tanggal-kejadian", key: "tanggal_kejadian", label: "Tanggal Kejadian", category: "Konteks Surat", type: "date", required: false, enabled: false, order: 310, options: [] },
  { id: "std-keperluan", key: "keperluan", label: "Keperluan", category: "Konteks Surat", type: "textarea", required: false, enabled: false, order: 320, options: [] },
  { id: "std-keterangan", key: "keterangan_tambahan", label: "Keterangan Tambahan", category: "Konteks Surat", type: "textarea", required: false, enabled: false, order: 330, options: [] },
];

const ALLOWED_TYPES = new Set<RecipientFieldType>([
  "text", "textarea", "number", "date", "time", "address", "scroll_select", "checkbox_group", "radio_check",
]);

function cleanOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 120))
    .filter(Boolean)
    .filter((item, index, list) => list.indexOf(item) === index)
    .slice(0, 100);
}

/** Mengubah label menjadi key placeholder yang aman, misalnya "Berat Badan Bayi" -> "berat_badan_bayi". */
export function recipientFieldKeyFromLabel(label: string): string {
  const normalized = label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const key = normalized.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 54);
  return /^[a-z]/.test(key) ? key : key ? "field_" + key : "";
}

/** Baca konfigurasi lama/baru tanpa merusak versi template yang belum memiliki definisi field. */
export function normalizeRecipientFields(value: unknown): RecipientField[] {
  const source = Array.isArray(value) ? value : STANDARD_NON_NIK_FIELDS;
  const normalized = source.flatMap((item, index): RecipientField[] => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const raw = item as Record<string, unknown>;
    const key = typeof raw.key === "string" ? raw.key.trim().toLowerCase() : "";
    const label = typeof raw.label === "string" ? raw.label.trim().slice(0, 100) : "";
    const category = typeof raw.category === "string" ? raw.category.trim().slice(0, 60) : "Data Tambahan";
    const type = typeof raw.type === "string" && ALLOWED_TYPES.has(raw.type as RecipientFieldType)
      ? raw.type as RecipientFieldType
      : "text";
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(key) || !label || RESERVED_RECIPIENT_KEYS.has(key)) return [];
    return [{
      id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 80) : "field-" + key,
      key,
      label,
      category: category || "Data Tambahan",
      type,
      required: raw.required === true,
      enabled: raw.enabled === true,
      order: Number.isFinite(Number(raw.order)) ? Math.max(0, Math.min(9999, Number(raw.order))) : index + 1,
      options: cleanOptions(raw.options),
      ...(typeof raw.help === "string" && raw.help.trim() ? { help: raw.help.trim().slice(0, 500) } : {}),
      ...(typeof raw.autoFrom === "string" ? { autoFrom: raw.autoFrom.slice(0, 64) } : {}),
    }];
  });
  const seen = new Set<string>();
  return normalized
    .filter((field) => {
      if (seen.has(field.key)) return false;
      seen.add(field.key);
      return true;
    })
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "id"));
}

export function isChoiceRecipientField(field: RecipientField): boolean {
  return field.type === "scroll_select" || field.type === "checkbox_group" || field.type === "radio_check";
}

/** Format tanggal ISO ke bahasa Indonesia tanpa menggeser hari akibat zona waktu. */
export function formatRecipientDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit", month: "long", year: "numeric", timeZone: "UTC",
  }).format(date);
}

export function calculateAge(value: string, now = new Date()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  const jakartaParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const current = Object.fromEntries(jakartaParts.map((part) => [part.type, Number(part.value)]));
  let age = current.year - year;
  if (current.month < month || (current.month === month && current.day < day)) age -= 1;
  return age >= 0 && age <= 150 ? String(age) + " tahun" : "";
}

export type NonNikRecipientValue = string | string[] | RegionAddress | null;

export function nonNikValuesToTokens(
  rawValues: Record<string, NonNikRecipientValue>,
  fields: RecipientField[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of fields.filter((item) => item.enabled)) {
    const raw = rawValues[field.key];
    if (field.autoFrom === "tanggal_lahir" || field.key === "usia") {
      result[field.key] = calculateAge(String(rawValues.tanggal_lahir ?? ""));
    } else if (field.type === "address") {
      result[field.key] = formatRegionAddress(raw);
    } else if (Array.isArray(raw)) {
      result[field.key] = raw.join(", ");
    } else {
      const value = typeof raw === "string" ? raw.trim() : "";
      result[field.key] = field.type === "date" ? formatRecipientDate(value) : value;
    }
  }
  // Alias agar placeholder lama tetap bekerja pada template yang menerima input Non-NIK.
  if (result.nama_penduduk) result.nama_lengkap = result.nama_penduduk;
  if (result.tempat_lahir || result.tanggal_lahir) {
    result.tempat_lahir_tanggal_lahir = [result.tempat_lahir, result.tanggal_lahir].filter(Boolean).join(", ");
  }
  const fullAddress = formatFullAddress({
    alamat: rawValues.alamat,
    alamat_wilayah: rawValues.alamat_wilayah,
    rt: rawValues.rt,
    rw: rawValues.rw,
    dusun: rawValues.dusun,
  });
  result.alamat_lengkap = fullAddress;
  // Placeholder alamat lama tetap kompatibel, tetapi semuanya menghasilkan
  // satu susunan teks yang sama agar tidak ada format administratif terpisah.
  for (const key of [
    "alamat", "alamat_wilayah", "rt_rw", "rt", "rw", "dusun",
    "desa_kelurahan", "kecamatan", "kabupaten_kota", "provinsi",
  ]) {
    result[key] = fullAddress;
  }
  return result;
}

export type NonNikValidationResult =
  | { ok: true; values: Record<string, NonNikRecipientValue>; tokens: Record<string, string>; categoryCode: string; categoryLabel: string; recipientName: string; identifier: string }
  | { ok: false; error: string };

/** Validasi ulang di server berdasarkan field yang benar-benar diterbitkan pada versi template. */
export function validateNonNikRecipientValues(
  rawValues: unknown,
  fields: RecipientField[],
): NonNikValidationResult {
  if (!rawValues || typeof rawValues !== "object" || Array.isArray(rawValues)) {
    return { ok: false, error: "Data penerima Non-NIK tidak berbentuk objek yang valid." };
  }
  const input = rawValues as Record<string, unknown>;
  const enabledFields = normalizeRecipientFields(fields).filter((field) => field.enabled);
  if (enabledFields.length === 0) return { ok: false, error: "Template belum mengaktifkan field penerima Non-NIK." };

  const values: Record<string, NonNikRecipientValue> = {};
  for (const field of enabledFields) {
    if (field.key === "usia" || field.autoFrom === "tanggal_lahir") continue;
    const raw = input[field.key];
    if (field.type === "address") {
      const region = parseRegionAddress(raw);
      if (!region) {
        if (raw !== undefined && raw !== null && raw !== "") {
          return { ok: false, error: "Format wilayah pada field " + field.label + " tidak valid." };
        }
        values[field.key] = null;
        continue;
      }
      if (!isCompleteRegionAddress(region)) {
        return { ok: false, error: "Lengkapi provinsi, kabupaten/kota, kecamatan, dan desa/kelurahan pada field " + field.label + "." };
      }
      values[field.key] = region;
      continue;
    }
    if (field.type === "checkbox_group") {
      if (raw === undefined || raw === null || raw === "") {
        values[field.key] = [];
        continue;
      }
      if (!Array.isArray(raw)) return { ok: false, error: "Field " + field.label + " harus berupa pilihan centang." };
      const selected = raw.filter((item): item is string => typeof item === "string").map((item) => item.trim());
      if (selected.length !== raw.length || selected.some((item) => !field.options.includes(item))) {
        return { ok: false, error: "Pilihan pada field " + field.label + " tidak dikenali." };
      }
      values[field.key] = Array.from(new Set(selected));
      continue;
    }
    if (Array.isArray(raw) || (raw !== undefined && raw !== null && typeof raw !== "string" && typeof raw !== "number")) {
      return { ok: false, error: "Format nilai pada field " + field.label + " tidak valid." };
    }
    const value = raw === undefined || raw === null ? "" : String(raw).trim().slice(0, field.type === "textarea" ? 4000 : 500);
    if (field.type === "scroll_select" || field.type === "radio_check") {
      if (value && !field.options.includes(value)) return { ok: false, error: "Pilihan pada field " + field.label + " tidak tersedia dalam template." };
    }
    if (field.type === "date" && value) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      if (!match) return { ok: false, error: "Tanggal pada field " + field.label + " harus menggunakan format YYYY-MM-DD." };
      const [, year, month, day] = match.map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        return { ok: false, error: "Tanggal pada field " + field.label + " tidak valid." };
      }
    }
    if (field.type === "time" && value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
      return { ok: false, error: "Waktu pada field " + field.label + " harus menggunakan format 24 jam HH:mm (00:00–23:59)." };
    }
    if (field.type === "number" && value && !/^-?\d+(\.\d+)?$/.test(value)) {
      return { ok: false, error: "Field " + field.label + " harus berisi angka yang valid." };
    }
    values[field.key] = value;
  }

  for (const field of enabledFields.filter((item) => item.required)) {
    if (field.key === "usia" || field.autoFrom === "tanggal_lahir") {
      if (!calculateAge(String(values.tanggal_lahir ?? ""))) return { ok: false, error: "Tanggal lahir wajib diisi agar usia dapat dihitung." };
      continue;
    }
    const value = values[field.key];
    const missing = field.type === "address"
      ? !isCompleteRegionAddress(value)
      : Array.isArray(value) ? value.length === 0 : !String(value ?? "").trim();
    if (missing) return { ok: false, error: "Field wajib belum diisi: " + field.label + "." };
  }

  const recipientName = String(values.nama_penduduk ?? "").trim();
  if (!recipientName) return { ok: false, error: "Nama lengkap penerima wajib diisi." };
  const categoryLabel = String(values.kategori_penduduk ?? "").trim();
  const categories: Record<string, string> = {
    "Penduduk Belum Terdaftar": "belum_ber_nik",
    "Penduduk Luar": "penduduk_luar",
    "Bayi Baru Lahir": "bayi_baru_lahir",
  };
  const categoryCode = categories[categoryLabel];
  if (!categoryCode) return { ok: false, error: "Pilih kategori penerima: belum terdaftar, penduduk luar, atau bayi baru lahir." };

  const tokens = nonNikValuesToTokens(values, enabledFields);
  values.alamat_lengkap = tokens.alamat_lengkap ?? "";
  return {
    ok: true,
    values,
    tokens,
    categoryCode,
    categoryLabel,
    recipientName,
    identifier: String(values.nik || values.nomor_identitas_sementara || "").trim(),
  };
}

export function sampleRecipientValue(field: RecipientField): string {
  if (field.type === "address") return "Jalan Masjid Jami' Darussalam, RT 001 RW 002, Dusun II, Desa Sukarami, Kecamatan Sekayu, Kabupaten Musi Banyuasin, Provinsi Sumatera Selatan, Kode Pos 30711";
  if (field.key === "nama_penduduk") return "Nama Penerima Contoh";
  if (field.key === "kategori_penduduk") return "Penduduk Belum Terdaftar";
  if (field.key === "nik") return "";
  if (field.key === "jenis_kelamin") return "Laki-laki";
  if (field.type === "date") return "12 Januari 1990";
  if (field.type === "time") return "08:00";
  if (field.type === "number") return "12";
  if (field.type === "checkbox_group") return field.options.slice(0, 2).join(", ");
  if (field.options.length) return field.options[0];
  return "Contoh " + field.label;
}
