import { NextResponse, type NextRequest } from "next/server";
import { getPerangkatContext } from "@/lib/perangkat";
import { createAuthAdmin } from "@/lib/supabase/admin";

const VIEW_ROLES = ["administrator_platform", "kepala_desa", "sekretaris_desa", "kasi_pemerintahan", "operator_desa", "petugas_pelayanan"];
const EDIT_ROLES = ["administrator_platform", "kepala_desa", "sekretaris_desa", "kasi_pemerintahan", "operator_desa"];
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

async function authorize(edit = false) {
  const actor = await getPerangkatContext();
  const allowed = edit ? EDIT_ROLES : VIEW_ROLES;
  return actor && actor.statusAkun === "aktif" && actor.roles.some((role) => allowed.includes(role.kode)) ? actor : null;
}

export async function GET() {
  const actor = await authorize();
  if (!actor) return fail("Akses pengaturan lokasi tidak diizinkan.", 403);
  const db = createAuthAdmin();
  if (!db) return fail("SUPABASE_SECRET_KEY belum diatur pada konfigurasi server Sukarami. Tambahkan kunci server untuk proyek Supabase Sukarami ke .env.local, lalu restart aplikasi.", 503);
  const { data, error } = await db.from("desa").select("konfigurasi").eq("id", actor.desaId).maybeSingle();
  if (error || !data) return fail(error?.message ?? "Konfigurasi desa tidak ditemukan.", 500);
  const config = data.konfigurasi && typeof data.konfigurasi === "object" ? data.konfigurasi as Record<string, unknown> : {};
  const mapConfig = config.peta && typeof config.peta === "object" ? config.peta as Record<string, unknown> : {};
  const location = mapConfig.lokasi_desa && typeof mapConfig.lokasi_desa === "object" ? mapConfig.lokasi_desa as Record<string, unknown> : null;
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);
  return NextResponse.json({ latitude: Number.isFinite(latitude) ? latitude : null, longitude: Number.isFinite(longitude) ? longitude : null });
}

export async function PUT(request: NextRequest) {
  const actor = await authorize(true);
  if (!actor) return fail("Peran Anda tidak diizinkan mengubah lokasi desa.", 403);
  const body = await request.json().catch(() => null);
  const latitude = Number(body?.latitude);
  const longitude = Number(body?.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return fail("Koordinat tidak valid. Latitude harus -90–90 dan longitude -180–180.");
  const db = createAuthAdmin();
  if (!db) return fail("SUPABASE_SECRET_KEY belum diatur pada konfigurasi server Sukarami. Tambahkan kunci server untuk proyek Supabase Sukarami ke .env.local, lalu restart aplikasi.", 503);
  const current = await db.from("desa").select("konfigurasi").eq("id", actor.desaId).maybeSingle();
  if (current.error || !current.data) return fail(current.error?.message ?? "Konfigurasi desa tidak ditemukan.", 500);
  const config = current.data.konfigurasi && typeof current.data.konfigurasi === "object" ? current.data.konfigurasi as Record<string, unknown> : {};
  const mapConfig = config.peta && typeof config.peta === "object" ? config.peta as Record<string, unknown> : {};
  const nextConfig = { ...config, peta: { ...mapConfig, lokasi_desa: { latitude, longitude } } };
  const { error } = await db.from("desa").update({ konfigurasi: nextConfig }).eq("id", actor.desaId);
  if (error?.message.toLowerCase().includes("permission denied for table desa")) return fail("Izin simpan lokasi belum diterapkan pada database. Jalankan GRANT UPDATE (konfigurasi) ON TABLE public.desa TO service_role; sekali pada SQL Editor proyek ini.", 503);
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true, latitude, longitude });
}
