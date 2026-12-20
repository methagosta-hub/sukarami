import "server-only";
import { createClient } from "@/lib/supabase/server";

export type InstallationBrand = {
  name: string;
  musiBanyuasin: boolean;
};

export async function getInstallationBrand(): Promise<InstallationBrand | undefined> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("budes_public_village_profile");
    if (error || !data || typeof data.name !== "string" || !data.name.trim()) return;

    const regency = typeof data.regency === "string"
      ? data.regency.trim().replace(/^(?:kabupaten|kab\.?)\s+/i, "").replace(/\s+/g, " ").toLowerCase()
      : "";
    return { name: data.name.trim(), musiBanyuasin: regency === "musi banyuasin" };
  } catch {
    return;
  }
}
