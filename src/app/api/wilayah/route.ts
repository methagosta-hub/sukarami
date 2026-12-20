import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 2592000;

const BASE_URL = "https://www.emsifa.com/api-wilayah-indonesia/v2";
const CODE_PATTERN = /^\d{2}(?:\.\d{2}){0,2}$/;

type RegionLevel = "province" | "regency" | "district" | "village";

function endpointFor(level: RegionLevel, parent: string) {
  if (level === "province") return "provinces.json";
  if (!CODE_PATTERN.test(parent)) return null;
  if (level === "regency" && /^\d{2}$/.test(parent)) return "regencies/" + parent + ".json";
  if (level === "district" && /^\d{2}\.\d{2}$/.test(parent)) return "districts/" + parent + ".json";
  if (level === "village" && /^\d{2}\.\d{2}\.\d{2}$/.test(parent)) return "villages/" + parent + ".json";
  return null;
}

export async function GET(request: NextRequest) {
  const level = request.nextUrl.searchParams.get("level") as RegionLevel | null;
  const parent = request.nextUrl.searchParams.get("parent") ?? "";

  if (!level || !["province", "regency", "district", "village"].includes(level)) {
    return NextResponse.json({ error: "Tingkat wilayah tidak dikenal." }, { status: 400 });
  }

  const path = endpointFor(level, parent);
  if (!path) {
    return NextResponse.json({ error: "Kode wilayah induk tidak valid untuk tingkat yang diminta." }, { status: 400 });
  }

  try {
    const response = await fetch(BASE_URL + "/" + path, {
      headers: { Accept: "application/json" },
      next: { revalidate: 2592000 },
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: "Sumber referensi wilayah sedang tidak tersedia.", status: response.status },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body: unknown = await response.json();
    if (!body || typeof body !== "object" || !("data" in body) || !Array.isArray((body as { data?: unknown }).data)) {
      return NextResponse.json({ error: "Format data wilayah dari sumber tidak sesuai." }, { status: 502 });
    }

    const payload = body as { data: unknown[]; meta?: { updated_at?: string; generated_at?: string; level?: number } };
    return NextResponse.json(
      { data: payload.data, meta: payload.meta ?? {} },
      {
        headers: {
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
          "X-Wilayah-Source": "emsifa/api-wilayah-indonesia",
        },
      },
    );
  } catch (error) {
    console.error("[api-wilayah]", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Referensi wilayah tidak dapat dijangkau. Cache pada perangkat tetap dapat digunakan." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
