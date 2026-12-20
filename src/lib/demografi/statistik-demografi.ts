"use client";

export type DemographicBasis = "penduduk" | "kartu_keluarga" | "bangunan_rumah";
export type MetricKind = "number" | "text" | "choice" | "boolean" | "date";
export type DemographicMetric =
  | "umur" | "nik_terisi" | "nik_valid_format" | "nomor_kk_penduduk_terisi" | "nomor_kk_penduduk_valid_format" | "tempat_lahir" | "tanggal_lahir"
  | "jenis_kelamin" | "agama" | "status_perkawinan" | "pekerjaan" | "pendidikan_terakhir"
  | "kewarganegaraan" | "golongan_darah" | "status_penduduk" | "tanggal_pindah" | "tanggal_meninggal"
  | "alamat" | "rt" | "rw" | "dusun" | "punya_telepon" | "punya_email" | "nama_ayah_terisi"
  | "nama_ibu_terisi" | "hubungan_keluarga" | "status_anggota_kk" | "nomor_urut_anggota_kk"
  | "tanggal_mulai_keanggotaan_kk" | "tanggal_anggota_kk_dibuat" | "tanggal_pendataan" | "terakhir_diperbarui" | "jumlah_kk_terkait"
  | "nomor_kk_terisi" | "nomor_kk_valid_format" | "status_kk" | "tanggal_terbit_kk"
  | "perlu_verifikasi_kk" | "catatan_verifikasi_kk" | "wilayah_kk_tertaut" | "jumlah_anggota" | "jumlah_laki_laki"
  | "jumlah_perempuan" | "jumlah_anak" | "jumlah_lansia" | "jumlah_belum_kawin" | "jumlah_kawin"
  | "jumlah_cerai_hidup" | "jumlah_cerai_mati" | "jumlah_anggota_dengan_nik" | "jumlah_anggota_nik_valid" | "umur_kepala" | "tanggal_lahir_kepala"
  | "jenis_kelamin_kepala" | "agama_kepala" | "status_perkawinan_kepala"
  | "pekerjaan_kepala" | "pendidikan_kepala" | "status_penduduk_kepala"
  | "nik_kepala_terisi" | "alamat_kk"
  | "kode_bangunan" | "status_verifikasi_bangunan" | "alamat_bangunan" | "catatan_bangunan"
  | "ada_kk_tertaut" | "jumlah_kk" | "jumlah_penduduk" | "jumlah_kk_perlu_verifikasi";

export type DemographicOperator =
  | "kosong" | "tidak_kosong"
  | "sama_dengan" | "tidak_sama_dengan" | "salah_satu_dari"
  | "antara" | "lebih_besar" | "minimal" | "lebih_kecil" | "maksimal"
  | "mengandung" | "tidak_mengandung" | "diawali"
  | "sebelum" | "sebelum_atau_pada" | "sesudah" | "sesudah_atau_pada" | "rentang_tanggal";

export type MetricDefinition = { value: DemographicMetric; label: string; kind: MetricKind; source: string };
export const DEMOGRAPHIC_METRICS: Record<DemographicBasis, MetricDefinition[]> = {
  penduduk: [
    { value: "nik_terisi", label: "NIK tersedia", kind: "boolean", source: "penduduk.nik" },
    { value: "nik_valid_format", label: "Format NIK valid (16 digit)", kind: "boolean", source: "penduduk.nik" },
    { value: "nomor_kk_penduduk_terisi", label: "Nomor KK pada data penduduk tersedia", kind: "boolean", source: "penduduk.nomor_kartu_keluarga" },
    { value: "nomor_kk_penduduk_valid_format", label: "Nomor KK pada data penduduk valid (16 digit)", kind: "boolean", source: "penduduk.nomor_kartu_keluarga" },
    { value: "umur", label: "Umur saat ini (tahun)", kind: "number", source: "tanggal_lahir" },
    { value: "tanggal_lahir", label: "Tanggal lahir", kind: "date", source: "penduduk.tanggal_lahir" },
    { value: "tempat_lahir", label: "Tempat lahir", kind: "text", source: "penduduk.tempat_lahir" },
    { value: "jenis_kelamin", label: "Jenis kelamin", kind: "choice", source: "penduduk.jenis_kelamin" },
    { value: "agama", label: "Agama", kind: "choice", source: "penduduk.agama" },
    { value: "status_perkawinan", label: "Status perkawinan", kind: "choice", source: "penduduk.status_perkawinan" },
    { value: "pekerjaan", label: "Pekerjaan", kind: "choice", source: "penduduk.pekerjaan" },
    { value: "pendidikan_terakhir", label: "Pendidikan terakhir", kind: "choice", source: "penduduk.pendidikan_terakhir" },
    { value: "kewarganegaraan", label: "Kewarganegaraan", kind: "choice", source: "penduduk.kewarganegaraan" },
    { value: "golongan_darah", label: "Golongan darah", kind: "choice", source: "penduduk.golongan_darah" },
    { value: "status_penduduk", label: "Status penduduk", kind: "choice", source: "penduduk.status_penduduk" },
    { value: "tanggal_pindah", label: "Tanggal pindah", kind: "date", source: "penduduk.tanggal_pindah" },
    { value: "tanggal_meninggal", label: "Tanggal meninggal", kind: "date", source: "penduduk.tanggal_meninggal" },
    { value: "alamat", label: "Alamat jalan", kind: "text", source: "penduduk.alamat" },
    { value: "rt", label: "RT", kind: "choice", source: "penduduk.rt" },
    { value: "rw", label: "RW", kind: "choice", source: "penduduk.rw" },
    { value: "dusun", label: "Dusun", kind: "choice", source: "penduduk.dusun" },
    { value: "punya_telepon", label: "Nomor telepon tersedia", kind: "boolean", source: "penduduk.nomor_telepon" },
    { value: "punya_email", label: "Email tersedia", kind: "boolean", source: "penduduk.email" },
    { value: "nama_ayah_terisi", label: "Nama ayah tersedia", kind: "boolean", source: "penduduk.nama_ayah" },
    { value: "nama_ibu_terisi", label: "Nama ibu tersedia", kind: "boolean", source: "penduduk.nama_ibu" },
    { value: "hubungan_keluarga", label: "Hubungan dalam KK aktif", kind: "choice", source: "anggota_keluarga.hubungan_keluarga" },
    { value: "status_anggota_kk", label: "Status keanggotaan KK", kind: "choice", source: "anggota_keluarga.status_anggota" },
    { value: "nomor_urut_anggota_kk", label: "Nomor urut anggota KK", kind: "number", source: "anggota_keluarga.nomor_urut" },
    { value: "tanggal_mulai_keanggotaan_kk", label: "Tanggal mulai keanggotaan KK", kind: "date", source: "anggota_keluarga.tanggal_mulai" },
    { value: "tanggal_anggota_kk_dibuat", label: "Tanggal relasi anggota KK dibuat", kind: "date", source: "anggota_keluarga.dibuat_pada" },
    { value: "tanggal_pendataan", label: "Tanggal data penduduk dibuat", kind: "date", source: "penduduk.dibuat_pada" },
    { value: "terakhir_diperbarui", label: "Terakhir diperbarui", kind: "date", source: "penduduk.diperbarui_pada" },
    { value: "jumlah_kk_terkait", label: "Jumlah KK aktif yang tertaut", kind: "number", source: "anggota_keluarga" },
  ],
  kartu_keluarga: [
    { value: "nomor_kk_terisi", label: "Nomor KK tersedia", kind: "boolean", source: "kartu_keluarga.nomor_kk" },
    { value: "nomor_kk_valid_format", label: "Format nomor KK valid (16 digit)", kind: "boolean", source: "kartu_keluarga.nomor_kk" },
    { value: "status_kk", label: "Status KK", kind: "choice", source: "kartu_keluarga.status_kk" },
    { value: "tanggal_terbit_kk", label: "Tanggal terbit KK", kind: "date", source: "kartu_keluarga.tanggal_terbit" },
    { value: "perlu_verifikasi_kk", label: "KK memerlukan verifikasi", kind: "boolean", source: "kartu_keluarga.perlu_verifikasi" },
    { value: "wilayah_kk_tertaut", label: "KK tertaut ke wilayah internal", kind: "boolean", source: "kartu_keluarga.wilayah_id" },
    { value: "tanggal_pendataan", label: "Tanggal data KK dibuat", kind: "date", source: "kartu_keluarga.dibuat_pada" },
    { value: "terakhir_diperbarui", label: "Terakhir diperbarui", kind: "date", source: "kartu_keluarga.diperbarui_pada" },
    { value: "catatan_verifikasi_kk", label: "Catatan verifikasi KK", kind: "text", source: "kartu_keluarga.catatan_verifikasi" },
    { value: "alamat_kk", label: "Alamat KK", kind: "text", source: "kartu_keluarga.alamat" },
    { value: "rt", label: "RT", kind: "choice", source: "kartu_keluarga.rt" },
    { value: "rw", label: "RW", kind: "choice", source: "kartu_keluarga.rw" },
    { value: "dusun", label: "Dusun", kind: "choice", source: "kartu_keluarga.dusun" },
    { value: "jumlah_anggota", label: "Jumlah anggota keluarga", kind: "number", source: "anggota_keluarga + kepala_keluarga_id" },
    { value: "jumlah_laki_laki", label: "Jumlah anggota laki-laki", kind: "number", source: "penduduk.jenis_kelamin" },
    { value: "jumlah_perempuan", label: "Jumlah anggota perempuan", kind: "number", source: "penduduk.jenis_kelamin" },
    { value: "jumlah_anak", label: "Jumlah anggota di bawah 18 tahun", kind: "number", source: "penduduk.tanggal_lahir" },
    { value: "jumlah_lansia", label: "Jumlah anggota usia 60 tahun ke atas", kind: "number", source: "penduduk.tanggal_lahir" },
    { value: "jumlah_belum_kawin", label: "Jumlah anggota belum kawin", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_kawin", label: "Jumlah anggota kawin", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_cerai_hidup", label: "Jumlah anggota cerai hidup", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_cerai_mati", label: "Jumlah anggota cerai mati", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_anggota_dengan_nik", label: "Jumlah anggota dengan NIK", kind: "number", source: "penduduk.nik" },
    { value: "jumlah_anggota_nik_valid", label: "Jumlah anggota dengan NIK valid", kind: "number", source: "penduduk.nik" },
    { value: "umur_kepala", label: "Umur kepala keluarga (tahun)", kind: "number", source: "penduduk.tanggal_lahir" },
    { value: "tanggal_lahir_kepala", label: "Tanggal lahir kepala keluarga", kind: "date", source: "penduduk.tanggal_lahir" },
    { value: "jenis_kelamin_kepala", label: "Jenis kelamin kepala keluarga", kind: "choice", source: "penduduk.jenis_kelamin" },
    { value: "agama_kepala", label: "Agama kepala keluarga", kind: "choice", source: "penduduk.agama" },
    { value: "status_perkawinan_kepala", label: "Status perkawinan kepala keluarga", kind: "choice", source: "penduduk.status_perkawinan" },
    { value: "pekerjaan_kepala", label: "Pekerjaan kepala keluarga", kind: "choice", source: "penduduk.pekerjaan" },
    { value: "pendidikan_kepala", label: "Pendidikan kepala keluarga", kind: "choice", source: "penduduk.pendidikan_terakhir" },
    { value: "status_penduduk_kepala", label: "Status penduduk kepala keluarga", kind: "choice", source: "penduduk.status_penduduk" },
    { value: "nik_kepala_terisi", label: "NIK kepala keluarga tersedia", kind: "boolean", source: "penduduk.nik" },
  ],
  bangunan_rumah: [
    { value: "kode_bangunan", label: "Kode bangunan", kind: "text", source: "bangunan_rumah.kode_bangunan" },
    { value: "status_verifikasi_bangunan", label: "Status verifikasi bangunan", kind: "choice", source: "bangunan_rumah.status_verifikasi" },
    { value: "catatan_bangunan", label: "Catatan bangunan", kind: "text", source: "bangunan_rumah.catatan" },
    { value: "tanggal_pendataan", label: "Tanggal bangunan dibuat", kind: "date", source: "bangunan_rumah.dibuat_pada" },
    { value: "terakhir_diperbarui", label: "Terakhir diperbarui", kind: "date", source: "bangunan_rumah.diperbarui_pada" },
    { value: "alamat_bangunan", label: "Alamat bangunan", kind: "text", source: "bangunan_rumah.alamat" },
    { value: "rt", label: "RT", kind: "choice", source: "bangunan_rumah.rt" },
    { value: "rw", label: "RW", kind: "choice", source: "bangunan_rumah.rw" },
    { value: "dusun", label: "Dusun", kind: "choice", source: "bangunan_rumah.dusun" },
    { value: "ada_kk_tertaut", label: "Memiliki KK tertaut", kind: "boolean", source: "bangunan_rumah_kartu_keluarga" },
    { value: "jumlah_kk", label: "Jumlah KK tertaut", kind: "number", source: "bangunan_rumah_kartu_keluarga" },
    { value: "jumlah_penduduk", label: "Jumlah penduduk dalam bangunan", kind: "number", source: "anggota_keluarga + penduduk" },
    { value: "jumlah_laki_laki", label: "Jumlah penduduk laki-laki", kind: "number", source: "penduduk.jenis_kelamin" },
    { value: "jumlah_perempuan", label: "Jumlah penduduk perempuan", kind: "number", source: "penduduk.jenis_kelamin" },
    { value: "jumlah_anak", label: "Jumlah penduduk di bawah 18 tahun", kind: "number", source: "penduduk.tanggal_lahir" },
    { value: "jumlah_lansia", label: "Jumlah penduduk usia 60 tahun ke atas", kind: "number", source: "penduduk.tanggal_lahir" },
    { value: "jumlah_belum_kawin", label: "Jumlah penduduk belum kawin", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_kawin", label: "Jumlah penduduk kawin", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_cerai_hidup", label: "Jumlah penduduk cerai hidup", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_cerai_mati", label: "Jumlah penduduk cerai mati", kind: "number", source: "penduduk.status_perkawinan" },
    { value: "jumlah_kk_perlu_verifikasi", label: "Jumlah KK perlu verifikasi", kind: "number", source: "kartu_keluarga.perlu_verifikasi" },
  ],
};

export type DemographicRule = {
  field: DemographicMetric;
  operator: DemographicOperator;
  value: string | number | boolean | string[];
  value_to?: string | number;
};
export type DemographicGroup = {
  id: string;
  nama: string;
  warna: string;
  urutan: number;
  aturan: { logika: "semua" | "salah_satu"; aturan: DemographicRule[] };
};
export type DemographicStatistic = {
  id: string;
  nama: string;
  basis_entitas: DemographicBasis;
  warna_tidak_terklasifikasi: string;
};
export type DemographicResident = {
  id: string;
  nik: string | null;
  nomor_kartu_keluarga: string | null;
  dibuat_pada: string;
  diperbarui_pada: string;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: string | null;
  agama: string | null;
  status_perkawinan: string | null;
  pekerjaan: string | null;
  pendidikan_terakhir: string | null;
  kewarganegaraan: string;
  golongan_darah: string | null;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  nomor_telepon: string | null;
  email: string | null;
  status_penduduk: string;
  tanggal_pindah: string | null;
  tanggal_meninggal: string | null;
  nama_ayah: string | null;
  nama_ibu: string | null;
};
export type DemographicHousehold = {
  id: string;
  nomor_kk: string;
  wilayah_id: string | null;
  dibuat_pada: string;
  diperbarui_pada: string;
  kepala_keluarga_id: string | null;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  tanggal_terbit: string | null;
  perlu_verifikasi: boolean;
  catatan_verifikasi: string | null;
  status_kk: string;
};
export type DemographicMember = {
  penduduk_id: string;
  kartu_keluarga_id: string;
  hubungan_keluarga: string;
  nomor_urut: number | null;
  tanggal_mulai: string | null;
  tanggal_akhir: string | null;
  status_anggota: string;
  dibuat_pada: string;
};
export type DemographicBuilding = {
  id: string;
  kode_bangunan: string;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  status_verifikasi: string;
  catatan: string | null;
  dibuat_pada: string;
  diperbarui_pada: string;
};
export type DemographicBuildingLink = { bangunan_id: string; kartu_keluarga_id: string };

export type DemographicCalculation = {
  buildingColors: Record<string, string>;
  groupCounts: Record<string, number>;
  unclassifiedCount: number;
  totalEntities: number;
};

export function residentAge(dateValue: string | null | undefined): number | null {
  if (!dateValue) return null;
  const date = new Date(dateValue + "T00:00:00");
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  if (now.getMonth() < date.getMonth() || (now.getMonth() === date.getMonth() && now.getDate() < date.getDate())) age -= 1;
  return age >= 0 ? age : null;
}
function normalize(value: unknown) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
}
function hasValue(value: unknown) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}
function validNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function evaluateRule(actual: unknown, rule: DemographicRule): boolean {
  if (rule.operator === "kosong") return !hasValue(actual);
  if (rule.operator === "tidak_kosong") return hasValue(actual);
  if (!hasValue(actual)) return false;

  if (rule.operator === "salah_satu_dari") {
    const acceptedValues = Array.isArray(rule.value) ? rule.value : [rule.value];
    return acceptedValues.some((value) => normalize(actual) === normalize(value));
  }
  if (rule.operator === "antara") {
    const left = validNumber(actual);
    const low = validNumber(rule.value);
    const high = validNumber(rule.value_to);
    return left !== null && low !== null && high !== null && left >= low && left <= high;
  }
  if (["lebih_besar", "minimal", "lebih_kecil", "maksimal"].includes(rule.operator)) {
    const left = validNumber(actual);
    const right = validNumber(rule.value);
    if (left === null || right === null) return false;
    if (rule.operator === "lebih_besar") return left > right;
    if (rule.operator === "minimal") return left >= right;
    if (rule.operator === "lebih_kecil") return left < right;
    return left <= right;
  }
  if (rule.operator === "rentang_tanggal") {
    const left = String(actual).slice(0, 10);
    const low = String(rule.value).slice(0, 10);
    const high = String(rule.value_to ?? "").slice(0, 10);
    return Boolean(low && high) && left >= low && left <= high;
  }
  if (["sebelum", "sebelum_atau_pada", "sesudah", "sesudah_atau_pada"].includes(rule.operator)) {
    const left = String(actual).slice(0, 10);
    const right = String(rule.value).slice(0, 10);
    if (!right) return false;
    if (rule.operator === "sebelum") return left < right;
    if (rule.operator === "sebelum_atau_pada") return left <= right;
    if (rule.operator === "sesudah") return left > right;
    return left >= right;
  }
  if (typeof actual === "boolean" || typeof rule.value === "boolean") {
    return rule.operator === "tidak_sama_dengan" ? actual !== rule.value : actual === rule.value;
  }
  if (rule.operator === "mengandung") return normalize(actual).includes(normalize(rule.value));
  if (rule.operator === "tidak_mengandung") return !normalize(actual).includes(normalize(rule.value));
  if (rule.operator === "diawali") return normalize(actual).startsWith(normalize(rule.value));
  if (rule.operator === "tidak_sama_dengan") return normalize(actual) !== normalize(rule.value);
  return normalize(actual) === normalize(rule.value);
}

type EntityContext = {
  head?: DemographicResident;
  member?: DemographicMember;
  members: DemographicResident[];
  households: DemographicHousehold[];
};

function readMetric(
  basis: DemographicBasis,
  field: DemographicMetric,
  entity: DemographicResident | DemographicHousehold | DemographicBuilding,
  context: EntityContext,
): unknown {
  if (basis === "penduduk") {
    const person = entity as DemographicResident;
    const relatedHouseholds = context.households;
    const member = context.member;
    switch (field) {
      case "nik_terisi": return hasValue(person.nik);
      case "nik_valid_format": return /^\d{16}$/.test(person.nik ?? "");
      case "nomor_kk_penduduk_terisi": return hasValue(person.nomor_kartu_keluarga);
      case "nomor_kk_penduduk_valid_format": return /^\d{16}$/.test(person.nomor_kartu_keluarga ?? "");
      case "umur": return residentAge(person.tanggal_lahir);
      case "tanggal_lahir": return person.tanggal_lahir;
      case "tempat_lahir": return person.tempat_lahir;
      case "jenis_kelamin": return person.jenis_kelamin;
      case "agama": return person.agama;
      case "status_perkawinan": return person.status_perkawinan;
      case "pekerjaan": return person.pekerjaan;
      case "pendidikan_terakhir": return person.pendidikan_terakhir;
      case "kewarganegaraan": return person.kewarganegaraan;
      case "golongan_darah": return person.golongan_darah;
      case "status_penduduk": return person.status_penduduk;
      case "tanggal_pindah": return person.tanggal_pindah;
      case "tanggal_meninggal": return person.tanggal_meninggal;
      case "alamat": return person.alamat;
      case "rt": return person.rt;
      case "rw": return person.rw;
      case "dusun": return person.dusun;
      case "punya_telepon": return hasValue(person.nomor_telepon);
      case "punya_email": return hasValue(person.email);
      case "nama_ayah_terisi": return hasValue(person.nama_ayah);
      case "nama_ibu_terisi": return hasValue(person.nama_ibu);
      case "hubungan_keluarga": return member?.hubungan_keluarga ?? (relatedHouseholds.some((household) => household.kepala_keluarga_id === person.id) ? "Kepala Keluarga" : null);
      case "status_anggota_kk": return member?.status_anggota ?? (relatedHouseholds.length > 0 ? "aktif" : null);
      case "nomor_urut_anggota_kk": return member?.nomor_urut ?? null;
      case "tanggal_mulai_keanggotaan_kk": return member?.tanggal_mulai ?? null;
      case "tanggal_anggota_kk_dibuat": return member?.dibuat_pada ?? null;
      case "tanggal_pendataan": return person.dibuat_pada;
      case "terakhir_diperbarui": return person.diperbarui_pada;
      case "jumlah_kk_terkait": return relatedHouseholds.length;
      default: return null;
    }
  }

  if (basis === "kartu_keluarga") {
    const household = entity as DemographicHousehold;
    const head = context.head;
    const members = context.members;
    const headAge = residentAge(head?.tanggal_lahir);
    const ages = members.map((person) => residentAge(person.tanggal_lahir));
    const allPeople = members;
    switch (field) {
      case "nomor_kk_terisi": return hasValue(household.nomor_kk);
      case "nomor_kk_valid_format": return /^\d{16}$/.test(household.nomor_kk ?? "");
      case "status_kk": return household.status_kk;
      case "tanggal_terbit_kk": return household.tanggal_terbit;
      case "perlu_verifikasi_kk": return household.perlu_verifikasi;
      case "catatan_verifikasi_kk": return household.catatan_verifikasi;
      case "wilayah_kk_tertaut": return hasValue(household.wilayah_id);
      case "tanggal_pendataan": return household.dibuat_pada;
      case "terakhir_diperbarui": return household.diperbarui_pada;
      case "alamat_kk": return household.alamat;
      case "rt": return household.rt;
      case "rw": return household.rw;
      case "dusun": return household.dusun;
      case "jumlah_anggota": return allPeople.length;
      case "jumlah_laki_laki": return allPeople.filter((person) => normalize(person.jenis_kelamin) === "laki_laki").length;
      case "jumlah_perempuan": return allPeople.filter((person) => normalize(person.jenis_kelamin) === "perempuan").length;
      case "jumlah_anak": return ages.filter((age) => age !== null && age < 18).length;
      case "jumlah_lansia": return ages.filter((age) => age !== null && age >= 60).length;
      case "jumlah_belum_kawin": return allPeople.filter((person) => normalize(person.status_perkawinan) === "belum_kawin").length;
      case "jumlah_kawin": return allPeople.filter((person) => normalize(person.status_perkawinan) === "kawin").length;
      case "jumlah_cerai_hidup": return allPeople.filter((person) => normalize(person.status_perkawinan) === "cerai_hidup").length;
      case "jumlah_cerai_mati": return allPeople.filter((person) => normalize(person.status_perkawinan) === "cerai_mati").length;
      case "jumlah_anggota_dengan_nik": return allPeople.filter((person) => hasValue(person.nik)).length;
      case "jumlah_anggota_nik_valid": return allPeople.filter((person) => /^\d{16}$/.test(person.nik ?? "")).length;
      case "umur_kepala": return headAge;
      case "tanggal_lahir_kepala": return head?.tanggal_lahir ?? null;
      case "jenis_kelamin_kepala": return head?.jenis_kelamin ?? null;
      case "agama_kepala": return head?.agama ?? null;
      case "status_perkawinan_kepala": return head?.status_perkawinan ?? null;
      case "pekerjaan_kepala": return head?.pekerjaan ?? null;
      case "pendidikan_kepala": return head?.pendidikan_terakhir ?? null;
      case "status_penduduk_kepala": return head?.status_penduduk ?? null;
      case "nik_kepala_terisi": return hasValue(head?.nik);
      default: return null;
    }
  }

  const building = entity as DemographicBuilding;
  const households = context.households;
  const residents = context.members;
  const ages = residents.map((person) => residentAge(person.tanggal_lahir));
  switch (field) {
    case "kode_bangunan": return building.kode_bangunan;
    case "status_verifikasi_bangunan": return building.status_verifikasi;
    case "catatan_bangunan": return building.catatan;
    case "tanggal_pendataan": return building.dibuat_pada;
    case "terakhir_diperbarui": return building.diperbarui_pada;
    case "alamat_bangunan": return building.alamat;
    case "rt": return building.rt;
    case "rw": return building.rw;
    case "dusun": return building.dusun;
    case "ada_kk_tertaut": return households.length > 0;
    case "jumlah_kk": return households.length;
    case "jumlah_penduduk": return residents.length;
    case "jumlah_laki_laki": return residents.filter((person) => normalize(person.jenis_kelamin) === "laki_laki").length;
    case "jumlah_perempuan": return residents.filter((person) => normalize(person.jenis_kelamin) === "perempuan").length;
    case "jumlah_anak": return ages.filter((age) => age !== null && age < 18).length;
    case "jumlah_lansia": return ages.filter((age) => age !== null && age >= 60).length;
    case "jumlah_belum_kawin": return residents.filter((person) => normalize(person.status_perkawinan) === "belum_kawin").length;
    case "jumlah_kawin": return residents.filter((person) => normalize(person.status_perkawinan) === "kawin").length;
    case "jumlah_cerai_hidup": return residents.filter((person) => normalize(person.status_perkawinan) === "cerai_hidup").length;
    case "jumlah_cerai_mati": return residents.filter((person) => normalize(person.status_perkawinan) === "cerai_mati").length;
    case "jumlah_kk_perlu_verifikasi": return households.filter((household) => household.perlu_verifikasi).length;
    default: return null;
  }
}

function matchesGroup(
  basis: DemographicBasis,
  group: DemographicGroup,
  entity: DemographicResident | DemographicHousehold | DemographicBuilding,
  context: EntityContext,
) {
  const rules = group.aturan?.aturan ?? [];
  if (!rules.length) return false;
  const outcomes = rules.map((rule) => evaluateRule(readMetric(basis, rule.field, entity, context), rule));
  return group.aturan.logika === "salah_satu" ? outcomes.some(Boolean) : outcomes.every(Boolean);
}

function uniqueResidentsForHousehold(
  household: DemographicHousehold,
  membersByHousehold: Map<string, DemographicMember[]>,
  peopleById: Map<string, DemographicResident>,
): DemographicResident[] {
  const memberRows = membersByHousehold.get(household.id) ?? [];
  const ids = new Set(memberRows.map((row) => row.penduduk_id));
  if (household.kepala_keluarga_id) ids.add(household.kepala_keluarga_id);
  return [...ids].map((id) => peopleById.get(id)).filter((person): person is DemographicResident => Boolean(person));
}

export function calculateDemographicMap(
  statistic: DemographicStatistic,
  groups: DemographicGroup[],
  residents: DemographicResident[],
  households: DemographicHousehold[],
  members: DemographicMember[],
  buildingLinks: DemographicBuildingLink[],
  buildings: DemographicBuilding[],
): DemographicCalculation {
  const orderedGroups = [...groups].sort((a, b) => a.urutan - b.urutan);
  const peopleById = new Map(residents.map((person) => [person.id, person]));
  const householdsById = new Map(households.map((household) => [household.id, household]));
  const membersByHousehold = new Map<string, DemographicMember[]>();
  const householdsByPerson = new Map<string, DemographicHousehold[]>();
  const memberByPerson = new Map<string, DemographicMember>();
  const orderedMemberships = [...members].sort((a, b) => {
    const aActive = normalize(a.status_anggota) === "aktif" && !a.tanggal_akhir;
    const bActive = normalize(b.status_anggota) === "aktif" && !b.tanggal_akhir;
    if (aActive !== bActive) return aActive ? -1 : 1;
    return String(b.tanggal_mulai ?? "").localeCompare(String(a.tanggal_mulai ?? ""));
  });
  for (const member of orderedMemberships) {
    if (!memberByPerson.has(member.penduduk_id)) memberByPerson.set(member.penduduk_id, member);
    const isActiveMembership = normalize(member.status_anggota) === "aktif" && !member.tanggal_akhir;
    if (!isActiveMembership) continue;
    const rows = membersByHousehold.get(member.kartu_keluarga_id) ?? [];
    rows.push(member);
    membersByHousehold.set(member.kartu_keluarga_id, rows);
    const household = householdsById.get(member.kartu_keluarga_id);
    if (household) {
      const linked = householdsByPerson.get(member.penduduk_id) ?? [];
      if (!linked.some((item) => item.id === household.id)) linked.push(household);
      householdsByPerson.set(member.penduduk_id, linked);
    }
  }
  // Include each household head in the resident-to-household relation even when
  // a legacy import has no corresponding anggota_keluarga row.
  for (const household of households) {
    if (!household.kepala_keluarga_id) continue;
    const linked = householdsByPerson.get(household.kepala_keluarga_id) ?? [];
    if (!linked.some((item) => item.id === household.id)) linked.push(household);
    householdsByPerson.set(household.kepala_keluarga_id, linked);
  }

  const householdPeople = new Map<string, DemographicResident[]>();
  for (const household of households) {
    householdPeople.set(household.id, uniqueResidentsForHousehold(household, membersByHousehold, peopleById));
  }

  const buildingHouseholds = new Map<string, DemographicHousehold[]>();
  for (const link of buildingLinks) {
    const household = householdsById.get(link.kartu_keluarga_id);
    if (!household) continue;
    const rows = buildingHouseholds.get(link.bangunan_id) ?? [];
    rows.push(household);
    buildingHouseholds.set(link.bangunan_id, rows);
  }

  const groupCounts: Record<string, number> = Object.fromEntries(orderedGroups.map((group) => [group.id, 0]));
  const entityGroup = new Map<string, string>();
  let totalEntities = 0;

  const assign = (
    entityId: string,
    basis: DemographicBasis,
    entity: DemographicResident | DemographicHousehold | DemographicBuilding,
    context: EntityContext,
  ) => {
    for (const group of orderedGroups) {
      if (matchesGroup(basis, group, entity, context)) {
        entityGroup.set(entityId, group.id);
        groupCounts[group.id] += 1;
        break;
      }
    }
  };

  if (statistic.basis_entitas === "penduduk") {
    totalEntities = residents.length;
    for (const person of residents) {
      assign(person.id, "penduduk", person, {
        member: memberByPerson.get(person.id),
        members: [person],
        households: householdsByPerson.get(person.id) ?? [],
      });
    }
  } else if (statistic.basis_entitas === "kartu_keluarga") {
    totalEntities = households.length;
    for (const household of households) {
      const membersOfHousehold = householdPeople.get(household.id) ?? [];
      const head = household.kepala_keluarga_id ? peopleById.get(household.kepala_keluarga_id) : undefined;
      assign(household.id, "kartu_keluarga", household, {
        head,
        members: membersOfHousehold,
        households: [household],
      });
    }
  } else {
    totalEntities = buildings.length;
    for (const building of buildings) {
      const linkedHouseholds = buildingHouseholds.get(building.id) ?? [];
      const people = new Map<string, DemographicResident>();
      for (const household of linkedHouseholds) {
        for (const person of householdPeople.get(household.id) ?? []) people.set(person.id, person);
      }
      assign(building.id, "bangunan_rumah", building, {
        members: [...people.values()],
        households: linkedHouseholds,
      });
    }
  }

  const groupIndex = new Map(orderedGroups.map((group, index) => [group.id, index]));
  const groupColor = new Map(orderedGroups.map((group) => [group.id, group.warna]));
  const matchedGroupByBuilding = new Map<string, string>();

  if (statistic.basis_entitas === "bangunan_rumah") {
    for (const [buildingId, groupId] of entityGroup) matchedGroupByBuilding.set(buildingId, groupId);
  } else {
    for (const relation of buildingLinks) {
      const household = householdsById.get(relation.kartu_keluarga_id);
      if (!household) continue;
      const candidateIds = statistic.basis_entitas === "kartu_keluarga"
        ? [household.id]
        : (householdPeople.get(household.id) ?? []).map((person) => person.id);
      for (const entityId of candidateIds) {
        const groupId = entityGroup.get(entityId);
        if (!groupId) continue;
        const current = matchedGroupByBuilding.get(relation.bangunan_id);
        if (!current || (groupIndex.get(groupId) ?? Infinity) < (groupIndex.get(current) ?? Infinity)) {
          matchedGroupByBuilding.set(relation.bangunan_id, groupId);
        }
      }
    }
  }

  const buildingColors: Record<string, string> = {};
  for (const [buildingId, groupId] of matchedGroupByBuilding) {
    buildingColors[buildingId] = groupColor.get(groupId) ?? statistic.warna_tidak_terklasifikasi;
  }
  return {
    buildingColors,
    groupCounts,
    unclassifiedCount: Math.max(0, totalEntities - entityGroup.size),
    totalEntities,
  };
}
