import { getPerangkatContext } from "@/lib/perangkat";
import { createAuthAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function officeAddressForVillage(villageId: string) {
  const db = await createClient();
  const result = await db.from("desa").select("alamat")
    .eq("id", villageId).eq("aktif", true).maybeSingle();
  let village = result.data;
  if (!result.error && !village) {
    // The bootstrap SELECT policy exposes only Sukarami to the session client.
    const context = await getPerangkatContext();
    if (context?.statusAkun === "aktif" && context.desaId === villageId) {
      const admin = createAuthAdmin();
      const scoped = await admin?.from("desa").select("alamat")
        .eq("id", context.desaId).eq("aktif", true).maybeSingle();
      village = scoped?.data ?? null;
    }
  }
  if (!village) throw new Error("Profil desa aktif gagal dibaca.");
  const villageAddress = String(village.alamat ?? "").trim();
  return villageAddress || process.env.PDF_VILLAGE_OFFICE_ADDRESS?.trim() || "";
}
