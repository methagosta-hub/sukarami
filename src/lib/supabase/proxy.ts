import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PERANGKAT_SESSION_COOKIE, sessionCookieOptions } from "./perangkat-session";

export async function updateSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const perangkatSession = request.cookies.get(PERANGKAT_SESSION_COOKIE)?.value === "1";

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, perangkatSession ? sessionCookieOptions(options) : options);
        });
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  // getClaims memvalidasi token dan membantu memperbarui sesi yang kedaluwarsa.
  const { data: authData, error: authError } = await supabase.auth.getClaims();
  const hasAuthCookie = request.cookies
    .getAll()
    .some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));

  console.info("[supabase-proxy-auth]", {
    path: request.nextUrl.pathname,
    host: request.nextUrl.host,
    hasAuthCookie,
    hasClaims: Boolean(authData?.claims?.sub),
    authErrorName: authError?.name ?? null,
    authErrorCode: "code" in (authError ?? {}) ? authError?.code : null,
  });

  return response;
}
