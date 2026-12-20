import { createBrowserClient } from "@supabase/ssr";
import { PERANGKAT_SESSION_COOKIE, sessionCookieOptions } from "./perangkat-session";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error("Konfigurasi Supabase belum lengkap. Periksa NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }

  return createBrowserClient(url, key, {
    cookies: {
      getAll() {
        if (typeof document === "undefined") return [];
        return document.cookie.split(/;\s*/).filter(Boolean).map((entry) => {
          const separator = entry.indexOf("=");
          // Supabase SSR stores cookie values using its base64url encoding.
          return { name: entry.slice(0, separator), value: entry.slice(separator + 1) };
        });
      },
      setAll(cookies) {
        if (typeof document === "undefined") return;
        const perangkatSession = document.cookie.split(/;\s*/).includes(`${PERANGKAT_SESSION_COOKIE}=1`);
        for (const { name, value, options } of cookies) {
          const attributes = perangkatSession ? sessionCookieOptions(options) : options;
          const parts = [`${name}=${value}`, `Path=${attributes.path ?? "/"}`, "SameSite=Lax"];
          if (attributes.maxAge !== undefined) parts.push(`Max-Age=${attributes.maxAge}`);
          if (window.location.protocol === "https:") parts.push("Secure");
          document.cookie = parts.join("; ");
        }
      },
    },
  });
}
