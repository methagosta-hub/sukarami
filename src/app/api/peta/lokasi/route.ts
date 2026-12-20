import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Place = { place_id: number; display_name: string; lat: string; lon: string; type?: string };
const cache = new Map<string, { expires: number; results: Place[] }>();
let lastRequestAt = 0;

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
  if (query.length < 2 || query.length > 120) return NextResponse.json({ error: "Masukkan nama lokasi minimal 2 karakter." }, { status: 400 });
  const key = query.toLocaleLowerCase("id-ID");
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return NextResponse.json({ results: cached.results, attribution: "© OpenStreetMap contributors" });
  const wait = 1000 - (Date.now() - lastRequestAt);
  if (wait > 0) return NextResponse.json({ error: "Tunggu sebentar sebelum mencari lokasi lagi." }, { status: 429, headers: { "Retry-After": "1" } });
  lastRequestAt = Date.now();

  const base = (process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org").replace(/\/+$/, "");
  const url = new URL(base + "/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("accept-language", "id,en");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "DesaDigitalManager/1.0 (location search)" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return NextResponse.json({ error: "Layanan pencarian lokasi sedang tidak tersedia." }, { status: 502 });
    const data = await response.json() as Place[];
    const results = Array.isArray(data) ? data.filter((place) => place?.place_id && place.display_name && Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lon))).slice(0, 5) : [];
    cache.set(key, { expires: Date.now() + 6 * 60 * 60 * 1000, results });
    if (cache.size > 200) for (const [cacheKey, item] of cache) if (item.expires <= Date.now() || cache.size > 200) cache.delete(cacheKey);
    return NextResponse.json({ results, attribution: "© OpenStreetMap contributors" });
  } catch {
    return NextResponse.json({ error: "Pencarian lokasi gagal. Periksa koneksi internet lalu coba lagi." }, { status: 502 });
  }
}
