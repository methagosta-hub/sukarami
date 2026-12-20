import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { PERANGKAT_SESSION_COOKIE, sessionCookieOptions } from "./perangkat-session";

export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error("Konfigurasi Supabase belum lengkap.");
  }

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        const perangkatSession = cookieStore.get(PERANGKAT_SESSION_COOKIE)?.value === "1";
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, perangkatSession ? sessionCookieOptions(options) : options);
          });
        } catch {
          // Komponen server tidak dapat menulis cookie; proxy menangani refresh sesi.
        }
      },
    },
  });
}
