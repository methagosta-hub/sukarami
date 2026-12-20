import { NextResponse, type NextRequest } from "next/server";
import { createAuthAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
export async function POST(req: NextRequest) {
  const fail = () => NextResponse.json({error:"NIK atau password tidak sesuai, atau akun belum aktif."},{status:401});
  if (req.headers.get("origin") !== req.nextUrl.origin) return fail();
  const body = await req.json().catch(() => null);
  if (!body || typeof body.nik !== "string" || !/^\d{16}$/.test(body.nik) || typeof body.password !== "string" || body.password.length > 72) return fail();
  const db = createAuthAdmin();
  if (!db) return NextResponse.json({error:"Login NIK belum diaktifkan oleh administrator."},{status:503});
  const { data: villageId, error: villageError } = await db.rpc("budes_installation_desa");
  if (villageError || typeof villageId !== "string") return fail();
  const resident = await db.from("penduduk").select("id").eq("desa_id",villageId).eq("nik",body.nik).maybeSingle();
  const link = resident.data ? await db.from("pengaitan_akun_penduduk").select("auth_user_id").eq("penduduk_id",resident.data.id).eq("desa_id",villageId).eq("status_verifikasi","disetujui").maybeSingle() : null;
  const user = link?.data ? await db.auth.admin.getUserById(link.data.auth_user_id) : null;
  const account = user?.data.user;
  const email = account?.app_metadata.managed_resident === true && account.app_metadata.desa_id === villageId ? account.email : "unknown@warga.muara-teladan.invalid";
  const client = await createClient();
  const result = await client.auth.signInWithPassword({email:email || "unknown@warga.muara-teladan.invalid",password:body.password});
  if (result.error || !account || result.data.user?.id !== account.id) return fail();
  return NextResponse.json({ok:true});
}
