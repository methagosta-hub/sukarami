import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requestedNext = request.nextUrl.searchParams.get("next") || "/pelayanan";
  const next = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/pelayanan";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const failed = new URL("/pelayanan", request.url);
      failed.searchParams.set("masuk", "gagal");
      return NextResponse.redirect(failed);
    }
  }
  return NextResponse.redirect(new URL(next, request.url));
}
