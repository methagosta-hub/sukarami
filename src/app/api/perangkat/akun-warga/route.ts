import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getPerangkatContext } from "@/lib/perangkat";
import { createAuthAdmin } from "@/lib/supabase/admin";

const roles = ["administrator_platform", "sekretaris_desa", "kasi_pemerintahan", "operator_desa", "petugas_pelayanan", "kepala_desa"];
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const digestAccessCode = (code: string) => createHash("sha256").update(`bandar-jaya:resident-access-code:v1:${code}`, "utf8").digest("hex");
const newAccessCode = () => randomBytes(24).toString("base64url");

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.origin) return fail("Permintaan tidak valid.", 403);
  const actor = await getPerangkatContext();
  if (!actor || actor.statusAkun !== "aktif" || !actor.roles.some((role) => roles.includes(role.kode))) return fail("Tidak berwenang.", 403);

  const db = createAuthAdmin();
  if (!db) return fail("Manajemen akun belum dikonfigurasi oleh administrator sistem.", 503);
  const body = await req.json().catch(() => null);
  if (!body || typeof body.nik !== "string" || !/^\d{16}$/.test(body.nik)) return fail("Masukkan NIK 16 digit.");

  const { data: resident, error: residentError } = await db.from("penduduk").select("id,nama_lengkap,status_penduduk").eq("desa_id", actor.desaId).eq("nik", body.nik).maybeSingle();
  if (residentError || !resident) return fail("Data penduduk tidak ditemukan di desa ini.", 404);
  const { data: link, error: linkError } = await db.from("pengaitan_akun_penduduk").select("id,auth_user_id,status_verifikasi").eq("desa_id", actor.desaId).eq("penduduk_id", resident.id).maybeSingle();
  if (linkError) return fail("Gagal memeriksa pengaitan.", 500);
  if (body.action === "lookup") return NextResponse.json({ name: resident.nama_lengkap, status: link?.status_verifikasi ?? "belum_aktif" });
  if (!["activate", "reset", "disable"].includes(body.action) || body.confirmed !== true) return fail("Konfirmasi pemeriksaan identitas diperlukan.");

  const verified = { diverifikasi_oleh: actor.penggunaId, diverifikasi_pada: new Date().toISOString() };
  if (body.action === "disable") {
    if (!link?.auth_user_id) return fail("Akun warga belum dibuat.");
    const accountResult = await db.auth.admin.getUserById(link.auth_user_id);
    const account = accountResult.data.user;
    if (accountResult.error || !account || account.app_metadata.managed_resident !== true || account.app_metadata.desa_id !== actor.desaId) return fail("Akun warga tidak dapat dikelola melalui jalur ini.", 409);
    const staff = await db.from("pengguna").select("id").eq("auth_user_id", account.id).limit(1);
    if (staff.error || staff.data?.length) return fail("Akun perangkat tidak dapat dikelola di sini.", 403);
    const { error: linkUpdateError } = await db.from("pengaitan_akun_penduduk").update({ status_verifikasi: "dicabut", ...verified }).eq("id", link.id).eq("desa_id", actor.desaId);
    if (linkUpdateError) return fail("Gagal mencabut akses warga.", 500);
    const { error: revokeError } = await db.rpc("portal_warga_sessions_revoke", { p_auth_user_id: account.id });
    const { error: banError } = await db.auth.admin.updateUserById(account.id, { ban_duration: "876000h" });
    if (revokeError || banError) return fail("Akses warga dicabut, tetapi pemutusan semua sesi belum terkonfirmasi. Ulangi tindakan pencabutan.", 500);
    return NextResponse.json({ ok: true });
  }

  if (resident.status_penduduk !== "aktif") return fail("Kode hanya dapat diterbitkan untuk penduduk berstatus aktif.", 409);
  if (body.action === "reset" && (!link || link.status_verifikasi !== "disetujui")) return fail("Akun warga belum aktif.");
  if (body.action === "activate" && link?.status_verifikasi === "disetujui") return fail("Akun warga sudah aktif. Gunakan ganti kode akses.");

  const current = link ? await db.auth.admin.getUserById(link.auth_user_id) : null;
  const account = current?.data.user ?? null;
  if (link && (current?.error || !account || (account.app_metadata.desa_id && account.app_metadata.desa_id !== actor.desaId))) return fail("Akun warga tidak dapat dikelola melalui jalur ini.", 409);
  if (account) {
    const staff = await db.from("pengguna").select("id").eq("auth_user_id", account.id).limit(1);
    if (staff.error || staff.data?.length) return fail("Akun perangkat tidak dapat dikelola di sini.", 403);
  }

  const accessCode = newAccessCode();
  let authUserId = link?.auth_user_id ?? null;
  if (!link) {
    const alias = `${randomBytes(18).toString("hex")}@warga.muara-teladan.invalid`;
    const created = await db.auth.admin.createUser({
      email: alias,
      password: accessCode,
      email_confirm: true,
      app_metadata: { managed_resident: true, desa_id: actor.desaId },
      user_metadata: { full_name: resident.nama_lengkap },
    });
    if (created.error || !created.data.user) return fail("Pembuatan akun warga gagal.", 500);
    authUserId = created.data.user.id;
    const { error: insertError } = await db.from("pengaitan_akun_penduduk").insert({
      desa_id: actor.desaId,
      penduduk_id: resident.id,
      auth_user_id: authUserId,
      hubungan_pemohon: "diri_sendiri",
      status_verifikasi: "disetujui",
      ...verified,
    });
    if (insertError) {
      await db.auth.admin.deleteUser(authUserId);
      return fail("Pengaitan akun warga gagal; akun baru dibatalkan.", 500);
    }
  } else if (body.action === "activate") {
    const { error } = await db.from("pengaitan_akun_penduduk").update({ status_verifikasi: "disetujui", ...verified }).eq("id", link.id).eq("desa_id", actor.desaId);
    if (error) return fail("Pengaktifan akun warga gagal.", 500);
  }

  if (!authUserId) return fail("Akun warga tidak ditemukan.", 500);
  const { data: generation, error: storeError } = await db.rpc("portal_warga_kode_store", {
    p_auth_user_id: authUserId,
    p_penduduk_id: resident.id,
    p_desa_id: actor.desaId,
    p_kode_hash: digestAccessCode(accessCode),
  });
  const nextGeneration = Number(generation);
  if (storeError || !Number.isSafeInteger(nextGeneration) || nextGeneration < 1) return fail("Penyimpanan kode akses gagal. Silakan ulangi penerbitan.", 500);

  const update = await db.auth.admin.updateUserById(authUserId, {
    password: accessCode,
    ...(body.action === "activate" ? { ban_duration: "none" } : {}),
    app_metadata: {
      ...(account?.app_metadata ?? {}),
      managed_resident: true,
      desa_id: actor.desaId,
      portal_access_generation: nextGeneration,
    },
  });
  if (update.error) {
    await db.rpc("portal_warga_kode_revoke", { p_auth_user_id: authUserId });
    return fail("Kode tersimpan tetapi pembaruan akun gagal. Terbitkan kode baru untuk memulihkan akses.", 500);
  }

  const { error: revokeError } = await db.rpc("portal_warga_sessions_revoke", { p_auth_user_id: authUserId });
  if (revokeError) return fail("Kode diperbarui, tetapi pemutusan sesi lama belum terkonfirmasi. Ulangi ganti kode sebelum menyerahkan kode baru.", 500);

  return NextResponse.json({ ok: true, accessCode });
}
