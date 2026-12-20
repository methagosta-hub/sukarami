import { normalizeService } from "@/lib/service-contract";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("portal_katalog_layanan");
    if (error) {
      console.error("[portal-katalog]", error.message);
      return NextResponse.json({ error: "Katalog layanan belum dapat dimuat." }, { status: 503 });
    }
    return NextResponse.json({ layanan: Array.isArray(data) ? data.map(normalizeService) : [] }, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    console.error("[portal-katalog]", error);
    return NextResponse.json({ error: "Layanan sedang tidak tersedia." }, { status: 503 });
  }
}
