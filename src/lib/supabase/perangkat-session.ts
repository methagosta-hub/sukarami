import type { CookieOptions } from "@supabase/ssr";

export const PERANGKAT_SESSION_COOKIE = "bj-perangkat-session";
export const PERANGKAT_TAB_SESSION = "bj-perangkat-tab";

export function sessionCookieOptions(options: CookieOptions): CookieOptions {
  // Supabase uses Max-Age=0 to remove old chunks and clear a signed-out session.
  if (options.maxAge === 0) return options;
  return { ...options, maxAge: undefined, expires: undefined };
}
