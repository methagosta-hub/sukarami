import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/perangkat/:path*",
    "/admin/:path*",
    "/admin-login",
    "/api/cms",
    "/api/cms/:path*",
    "/api/perangkat/:path*",
  ],
};
