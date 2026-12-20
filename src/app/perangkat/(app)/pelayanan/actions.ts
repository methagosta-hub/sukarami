"use server";

import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { getServiceReadiness } from "@/lib/perangkat/service-readiness";

type JsonRecord = Record<string, unknown>;
type WriteResult = { error: { message: string } | null; data?: { id: string } | null };
type FindResult = { data: Record<string, unknown>[] | null; error: { message: string } | null };
type GuardQuery = {
  eq: (column: string, value: string) => GuardQuery;
  ilike: (column: string, pattern: string) => GuardQuery;
  not: (column: string, operator: string, value: string) => GuardQuery;
  limit: (count: number) => Promise<FindResult>;
};
type ServerDb = {
  from: (table: string) => {
    select: (columns: string) => GuardQuery;
    insert: (values: JsonRecord) => Promise<WriteResult>;
    update: (values: JsonRecord) => { eq: (column: string, value: string) => { eq: (column: string, value: string) => Promise<WriteResult> } };
  };
};

const EDITOR_ROLES = new Set(["administrator_platform", "sekretaris_desa", "kasi_pemerintahan"]);
const INPUT_TYPES = new Set(["teks", "area_teks", "angka", "tanggal", "time", "pilihan", "centang", "alamat", "unggah"]);
const ALLOWED_EXTENSIONS = new Set(["pdf", "jpg", "jpeg", "png"]);

async function getEditorDb() {
  const context = await requirePerangkatContext();
  if (!context.roles.some((role) => EDITOR_ROLES.has(role.kode))) {
    throw new Error("Perubahan konfigurasi pelayanan memerlukan peran administrator platform, sekretaris desa, atau kasi pemerintahan.");
  }
  return { context, db: await createClient() as unknown as ServerDb };
}

function text(value: unknown, label: string, max: number) {
  if (typeof value !== "string") throw new Error(`${label} wajib diisi.`);
  const result = value.trim();
  if (!result || result.length > max) throw new Error(`${label} harus berisi 1–${max} karakter.`);
  return result;
}

function integer(value: unknown, label: string, min: number, max: number) {
  const result = Number(value);
  if (!Number.isInteger(result) || result < min || result > max) throw new Error(`${label} harus antara ${min} dan ${max}.`);
  return result;
}

async function ensureService(db: ServerDb, desaId: string, serviceId: string) {
  const result = await db.from("jenis_layanan").select("id").eq("desa_id", desaId).eq("id", serviceId).limit(1);
  if (result.error || !result.data?.length) throw new Error(result.error?.message ?? "Pelayanan tidak ditemukan atau akses tidak diizinkan.");
}

/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase query builder is narrowed at this boundary; readiness inputs are normalized below. */
async function assertPublicationReady(context: { desaId: string }, db: ServerDb, serviceId: string) {
  const readDb = db as unknown as { from: (table: string) => { select: (columns: string) => any } };
  const queries = [
    readDb.from("jenis_layanan").select("id,kode_layanan,nama_layanan,kelompok_layanan,deskripsi,estimasi_hari_kerja,gunakan_template_surat,templat_surat_id").eq("desa_id", context.desaId).eq("id", serviceId).limit(1),
    readDb.from("kolom_formulir_layanan").select("jenis_layanan_id,aktif,sumber_template_surat,template_token").eq("desa_id", context.desaId),
    readDb.from("persyaratan_layanan").select("jenis_layanan_id,aktif,wajib").eq("desa_id", context.desaId),
    readDb.from("layanan_template_surat").select("jenis_layanan_id,templat_surat_id,aktif").eq("desa_id", context.desaId),
    readDb.from("templat_surat").select("id,kode_templat,nama_templat,aktif,diarsipkan_pada").eq("desa_id", context.desaId),
    readDb.from("versi_templat_surat").select("templat_surat_id,nomor_versi,berlaku_mulai,diterbitkan,konfigurasi_tampilan,isi_templat").eq("desa_id", context.desaId),
  ];
  const results = await Promise.all(queries);
  if (results.some(result => result.error)) throw new Error("Kesiapan publikasi tidak dapat diverifikasi dari data server. Pelayanan tetap nonaktif dan tersembunyi.");
  const service = results[0].data?.[0];
  if (!service) throw new Error("Pelayanan tidak ditemukan pada desa ini.");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const versions = (results[5].data ?? []).filter((row: any) => row.diterbitkan === true && String(row.berlaku_mulai ?? "") <= today).sort((a: any, b: any) => Number(b.nomor_versi ?? 0) - Number(a.nomor_versi ?? 0));
  const latest = new Map<string, any>();
  for (const version of versions) if (!latest.has(String(version.templat_surat_id))) latest.set(String(version.templat_surat_id), version);
  const templates = (results[4].data ?? []).filter((row: any) => row.aktif === true && !row.diarsipkan_pada && latest.has(String(row.id))).map((row: any) => {
    const version = latest.get(String(row.id));
    const config = version.konfigurasi_tampilan;
    const tokens = config?.schemaVersion === 2 ? (config.studio?.fields ?? []).filter((field: any) => field.enabled !== false).map((field: any) => String(field.key ?? "")).filter(Boolean) : Array.from(String(version.isi_templat ?? "").matchAll(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/gi), (match) => match[1]);
    return { id: String(row.id), expectedTokens: [...new Set(tokens)] };
  });
  const checks = getServiceReadiness({ service, fields: results[1].data ?? [], requirements: results[2].data ?? [], links: results[3].data ?? [], templates });
  const failure = checks.find(check => check.state === "BLOCKED" || check.state === "NOT VERIFIED");
  if (failure) throw new Error(`Aktivasi/visibilitas dibatalkan: ${failure.label} — ${failure.detail}`);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function updateServiceRecord(input: {
  id: string; kategori_id: string; nama_layanan: string;
  deskripsi: string; estimasi_hari_kerja: number; urutan: number;
  perlu_verifikasi_rt_rw: boolean; dapat_diajukan_daring: boolean; tampil_di_masyarakat: boolean; aktif: boolean;
}) {
  const { context, db } = await getEditorDb();
  await ensureService(db, context.desaId, input.id);
  const existing = await db.from("jenis_layanan").select("aktif,tampil_di_masyarakat").eq("desa_id", context.desaId).eq("id", input.id).limit(1);
  if (existing.error || !existing.data?.length) throw new Error("Status pelayanan tidak dapat diverifikasi.");
  const was = existing.data[0];
  if ((input.aktif && was.aktif !== true) || (input.tampil_di_masyarakat && was.tampil_di_masyarakat !== true)) await assertPublicationReady(context, db, input.id);
  const result = await db.from("jenis_layanan").update({
    kategori_id: input.kategori_id || null,
    nama_layanan: text(input.nama_layanan, "Nama pelayanan", 160),
    deskripsi: input.deskripsi.trim() || null,
    estimasi_hari_kerja: integer(input.estimasi_hari_kerja, "Estimasi hari kerja", 1, 365),
    urutan: integer(input.urutan, "Urutan tampilan", 0, 9999),
    perlu_verifikasi_rt_rw: input.perlu_verifikasi_rt_rw === true,
    dapat_diajukan_daring: input.dapat_diajukan_daring === true,
    tampil_di_masyarakat: input.tampil_di_masyarakat === true,
    aktif: input.aktif === true,
  }).eq("desa_id", context.desaId).eq("id", input.id);
  if (result.error) {
    if ("code" in result.error && result.error.code === "23505") throw new Error("Kode pelayanan sudah digunakan pada desa ini.");
    throw new Error(result.error.message);
  }
  return { ok: true as const };
}

export async function createServiceRecord(input: {
  judul_singkat: string; kategori_id: string; nama_layanan: string; deskripsi: string;
  estimasi_hari_kerja: number; urutan: number;
}) {
  const { context, db } = await getEditorDb();
  const createDb = db as unknown as {
    from: (table: string) => {
      insert: (values: JsonRecord) => {
        select: (columns: string) => { single: () => Promise<{ data: { id: string } | null; error: { message: string; code?: string } | null }> };
      };
    };
  };
  const result = await createDb.from("jenis_layanan").insert({
    desa_id: context.desaId,
    kategori_id: text(input.kategori_id, "Kategori", 36),
    judul_singkat: text(input.judul_singkat, "Judul singkat", 24),
    nama_layanan: text(input.nama_layanan, "Nama pelayanan", 160),
    deskripsi: input.deskripsi.trim() || null,
    estimasi_hari_kerja: integer(input.estimasi_hari_kerja, "Estimasi hari kerja", 1, 365),
    urutan: integer(input.urutan, "Urutan tampilan", 0, 9999),
    perlu_verifikasi_rt_rw: false,
    dapat_diajukan_daring: false,
    tampil_di_masyarakat: false,
    aktif: false,
  }).select("id").single();
  if (result.error) {
    if (result.error.code === "23505") throw new Error("Kode pelayanan sudah digunakan pada desa ini.");
    throw new Error(result.error.message);
  }
  if (!result.data?.id) throw new Error("Pelayanan dibuat tetapi ID hasil simpan tidak diterima.");
  return { ok: true as const, id: result.data.id };
}

async function ensureEditableRecord(db: ServerDb, table: string, id: string, serviceId: string, column: "sumber_template_surat" | null = null) {
  const result = await db.from(table).select(column ? `id,${column}` : "id").eq("id", id).eq("jenis_layanan_id", serviceId).limit(1);
  if (result.error || !result.data?.length) throw new Error(result.error?.message ?? "Rekaman tidak ditemukan pada pelayanan terpilih.");
  if (column && result.data[0][column] === true) throw new Error("Field dari Master Template terkunci. Ubah konfigurasi dari editor master terkait.");
}

async function ensureNoOpenRequests(db: ServerDb, desaId: string, serviceId: string) {
  const query = db.from("permohonan_layanan").select("id").eq("desa_id", desaId).eq("jenis_layanan_id", serviceId)
    .not("status_permohonan", "in", "(selesai,ditolak,dibatalkan)");
  const result = await query.limit(1);
  if (result.error) throw new Error("Status permohonan berjalan tidak dapat diverifikasi. Perubahan persyaratan dibatalkan untuk melindungi permohonan warga.");
  if (result.data?.length) throw new Error("Pengaturan persyaratan dikunci karena masih ada permohonan yang berjalan. Tunggu permohonan selesai sebelum mengubah persyaratan.");
}

export async function saveManualServiceField(input: {
  id?: string; serviceId: string; nama_kolom: string; label_kolom: string; tipe_input: string;
  pilihan: string[]; wajib_diisi: boolean; petunjuk: string; urutan: number; aktif: boolean;
}) {
  const { context, db } = await getEditorDb();
  await ensureService(db, context.desaId, input.serviceId);
  if (input.id) await ensureEditableRecord(db, "kolom_formulir_layanan", input.id, input.serviceId, "sumber_template_surat");
  const token = text(input.nama_kolom, "Nama field", 64).toLowerCase();
  if (!/^[a-z][a-z0-9_]*$/.test(token)) throw new Error("Nama field harus memakai huruf kecil, angka, atau garis bawah dan diawali huruf.");
  if (!INPUT_TYPES.has(input.tipe_input)) throw new Error("Jenis input tidak dikenal.");
  const previous=input.id?await db.from("kolom_formulir_layanan").select("aturan_validasi").eq("id",input.id).eq("jenis_layanan_id",input.serviceId).limit(1):null;
  if(previous?.error)throw new Error(previous.error.message);
  const rules={...(previous?.data?.[0]?.aturan_validasi as JsonRecord??{})};
  if(input.tipe_input==="time") rules.template_type="time";
  else if(rules.template_type==="time") delete rules.template_type;
  const choices = input.pilihan.map((item) => item.trim()).filter(Boolean);
  if (input.tipe_input === "pilihan" && !choices.length) throw new Error("Tambahkan setidaknya satu opsi untuk jenis pilihan.");
  const payload: JsonRecord = {
    desa_id: context.desaId, jenis_layanan_id: input.serviceId, versi_jenis_layanan_id: null,
    nama_kolom: token, label_kolom: text(input.label_kolom, "Label pertanyaan", 120),
    tipe_input: input.tipe_input==="time"?"teks":input.tipe_input, aturan_validasi:rules, pilihan: choices, wajib_diisi: input.wajib_diisi === true,
    petunjuk: input.petunjuk.trim() || null, urutan: integer(input.urutan, "Urutan", 0, 9999),
    aktif: input.aktif === true, sumber_template_surat: false, template_token: null,
  };
  const result = input.id
    ? await db.from("kolom_formulir_layanan").update(payload).eq("id", input.id).eq("jenis_layanan_id", input.serviceId)
    : await db.from("kolom_formulir_layanan").insert(payload);
  if (result.error) throw new Error(result.error.message);
  return { ok: true as const };
}

export async function saveServiceRequirement(input: {
  id?: string; serviceId: string; nama_persyaratan: string; uraian: string; wajib: boolean;
  format_diizinkan: string[]; ukuran_maksimum_mb: number; urutan: number; aktif: boolean;
}) {
  const { context, db } = await getEditorDb();
  await ensureService(db, context.desaId, input.serviceId);
  await ensureNoOpenRequests(db, context.desaId, input.serviceId);
  if (input.id) await ensureEditableRecord(db, "persyaratan_layanan", input.id, input.serviceId);
  const formats = [...new Set(input.format_diizinkan.map((item) => item.trim().toLowerCase()).filter(Boolean))];
  if (!formats.length || formats.some((item) => !ALLOWED_EXTENSIONS.has(item))) {
    throw new Error("Format yang didukung portal saat ini hanya PDF, JPG, JPEG, dan PNG.");
  }
  const payload: JsonRecord = {
    desa_id: context.desaId, jenis_layanan_id: input.serviceId, versi_jenis_layanan_id: null,
    nama_persyaratan: text(input.nama_persyaratan, "Nama persyaratan", 160),
    uraian: input.uraian.trim() || null, wajib: input.wajib === true,
    format_diizinkan: formats, ukuran_maksimum_mb: integer(input.ukuran_maksimum_mb, "Ukuran maksimum", 1, 10),
    urutan: integer(input.urutan, "Urutan", 0, 9999), aktif: input.aktif === true,
  };
  const result = input.id
    ? await db.from("persyaratan_layanan").update(payload).eq("id", input.id).eq("jenis_layanan_id", input.serviceId)
    : await db.from("persyaratan_layanan").insert(payload);
  if (result.error) throw new Error(result.error.message);
  return { ok: true as const };
}

export async function saveServiceCategory(id: string, data: FormData) {
  const { context } = await getEditorDb();
  if (!context.roles.some(role => role.kode === "administrator_platform")) throw new Error("Diperlukan akses Administrator Sistem.");
  const db = await createClient();
  const values = {
    nama: text(data.get("nama"), "Nama kategori", 80),
    prefix: text(data.get("prefix"), "Prefix", 12).toUpperCase(),
    urutan: integer(data.get("urutan"), "Urutan", 0, 2147483647),
    ikon: text(data.get("ikon"), "Ikon", 8),
    warna: text(data.get("warna"), "Warna", 7),
    aktif: data.has("aktif"),
  };
  const query = db.from("kategori_pelayanan");
  const result = await (id ? query.update(values).eq("desa_id", context.desaId).eq("id", id) : query.insert({ ...values, desa_id: context.desaId })).select("id").single();
  if (result.error) {
    return { error: result.error.code === "23505" ? "Nama atau prefix sudah digunakan di desa ini." : "Kategori gagal disimpan. Periksa data lalu coba lagi." };
  }
  return { id: result.data.id };
}
