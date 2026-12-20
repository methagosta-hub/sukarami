"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { loadGoogleMaps } from "@/lib/maps/google-maps-loader";
import type { GeoJSONStoreFeatures } from "terra-draw";

type SourceType = "bpn_kml" | "survei_gps" | "geojson";
type CategoryType = "persil" | "bangunan" | "lainnya";
type PolygonGeometry = { type: "Polygon"; coordinates: number[][][] };
type PolygonFeature = {
  type: "Feature";
  id: string;
  properties: {
    name: string;
    source: SourceType;
    sourceFile: string;
    category: CategoryType;
    mode: "static";
  };
  geometry: PolygonGeometry;
};
type StoredGeometry = {
  id: string;
  kode_objek: string;
  nama: string;
  kategori: CategoryType;
  sumber_data: SourceType;
  file_sumber: string | null;
  bentuk_geojson: unknown;
  dibuat_pada: string;
};

type Props = {
  desaId: string;
  penggunaId: string;
  canEdit: boolean;
};

const INITIAL_CENTER = { lat: -2.73075, lng: 103.85822 };

function closeRing(input: unknown): number[][] | null {
  if (!Array.isArray(input)) return null;
  const points = input.filter((point): point is number[] =>
    Array.isArray(point) &&
    point.length >= 2 &&
    Number.isFinite(Number(point[0])) &&
    Number.isFinite(Number(point[1]))
  ).map((point) => [Number(point[0]), Number(point[1])]);

  if (points.length < 3) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;

  const unique = new Set(points.map((point) => point.join(",")));
  if (unique.size < 3) return null;

  if (first[0] !== last[0] || first[1] !== last[1]) {
    points.push([...first]);
  }

  return points.length >= 4 ? points : null;
}

function safeText(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 240)
    : fallback;
}

function extractPolygonFeatures(
  input: unknown,
  source: SourceType,
  sourceFile: string,
  category: CategoryType
): PolygonFeature[] {
  if (!input || typeof input !== "object") {
    throw new Error("Struktur file tidak dikenali sebagai GeoJSON.");
  }

  const root = input as Record<string, unknown>;
  const rawFeatures = root.type === "FeatureCollection" && Array.isArray(root.features)
    ? root.features
    : [root.type === "Feature" ? root : { type: "Feature", properties: {}, geometry: root }];

  const output: PolygonFeature[] = [];

  rawFeatures.forEach((rawFeature, featureIndex) => {
    if (!rawFeature || typeof rawFeature !== "object") return;
    const feature = rawFeature as Record<string, unknown>;
    const properties = feature.properties && typeof feature.properties === "object"
      ? feature.properties as Record<string, unknown>
      : {};
    const geometry = feature.geometry && typeof feature.geometry === "object"
      ? feature.geometry as Record<string, unknown>
      : null;

    if (!geometry) return;
    const name = safeText(
      properties.name ?? properties.Name ?? properties.nama ?? properties.NAMA,
      "Objek " + (featureIndex + 1)
    );

    const addPolygon = (rawCoordinates: unknown, partIndex: number) => {
      if (!Array.isArray(rawCoordinates)) return;
      const rings = rawCoordinates
        .map((ring) => closeRing(ring))
        .filter((ring): ring is number[][] => ring !== null);
      if (!rings.length) return;

      output.push({
        type: "Feature",
        id: crypto.randomUUID(),
        properties: {
          name: partIndex > 0 ? name + " - bagian " + (partIndex + 1) : name,
          source,
          sourceFile,
          category,
          mode: "static",
        },
        geometry: { type: "Polygon", coordinates: rings },
      });
    };

    if (geometry.type === "Polygon") {
      addPolygon(geometry.coordinates, 0);
    } else if (geometry.type === "MultiPolygon" && Array.isArray(geometry.coordinates)) {
      (geometry.coordinates as unknown[]).forEach((coordinates, partIndex) => {
        addPolygon(coordinates, partIndex);
      });
    }
  });

  if (!output.length) {
    throw new Error("Tidak ditemukan geometri Polygon atau MultiPolygon yang valid dalam file.");
  }

  return output;
}

function toPolygonFeatures(row: StoredGeometry): PolygonFeature[] {
  const geometry = row.bentuk_geojson as Record<string, unknown> | null;
  if (!geometry) return [];

  const base = {
    name: row.nama,
    source: row.sumber_data,
    sourceFile: row.file_sumber ?? "",
    category: row.kategori,
    mode: "static" as const,
  };

  if (geometry.type === "Polygon") {
    return [{
      type: "Feature",
      id: row.id,
      properties: base,
      geometry: geometry as unknown as PolygonGeometry,
    }];
  }

  if (geometry.type === "MultiPolygon" && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as number[][][][]).map((coordinates, index) => ({
      type: "Feature" as const,
      id: row.id + "-" + index,
      properties: { ...base, name: base.name + " - bagian " + (index + 1) },
      geometry: { type: "Polygon" as const, coordinates },
    }));
  }

  return [];
}

export default function GoogleGeospatialWorkspace({
  desaId,
  penggunaId,
  canEdit,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const drawInstanceRef = useRef<import("terra-draw").TerraDraw | null>(null);
  const [drawReady, setDrawReady] = useState(false);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState("");
  const [savedRows, setSavedRows] = useState<StoredGeometry[]>([]);
  const [pendingFeatures, setPendingFeatures] = useState<PolygonFeature[]>([]);
  const [sourceType, setSourceType] = useState<SourceType>("bpn_kml");
  const [category, setCategory] = useState<CategoryType>("persil");
  const [sourceFile, setSourceFile] = useState("");
  const [gpsCoordinates, setGpsCoordinates] = useState("");
  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dbError, setDbError] = useState("");
  const [notice, setNotice] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);

  const fetchSavedData = useCallback(async () => {
    const { data, error } = await supabase
      .from("peta_google_geometri")
      .select("id,kode_objek,nama,kategori,sumber_data,file_sumber,bentuk_geojson,dibuat_pada")
      .eq("desa_id", desaId)
      .order("dibuat_pada", { ascending: false })
      .limit(5000);
    return { data: (data ?? []) as StoredGeometry[], error: error?.message ?? "" };
  }, [desaId, supabase]);

  useEffect(() => {
    let active = true;
    void fetchSavedData().then((result) => {
      if (!active) return;
      if (result.error) {
        setDbError(
          "Tabel penyimpanan peta Google belum tersedia atau akses belum aktif. Siapkan migrasi lokal peta Google terlebih dahulu. Detail: " +
          result.error
        );
        setSavedRows([]);
      } else {
        setDbError("");
        setSavedRows(result.data);
      }
      setLoadingData(false);
    });
    return () => { active = false; };
  }, [fetchSavedData]);

  useEffect(() => {
    let cancelled = false;
    let projectionListener: google.maps.MapsEventListener | null = null;
    let map: google.maps.Map | null = null;
    let draw: import("terra-draw").TerraDraw | null = null;

    async function initialize() {
      const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
      if (!apiKey) {
        setMapError("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY belum tersedia pada .env.local.");
        setMapLoading(false);
        return;
      }

      try {
        const mapsLibrary = await loadGoogleMaps(apiKey);
        if (cancelled || !mapElementRef.current) return;

        map = new mapsLibrary.Map(mapElementRef.current, {
          center: INITIAL_CENTER,
          zoom: 18,
          mapTypeId: mapsLibrary.MapTypeId.SATELLITE,
          mapTypeControl: true,
          mapTypeControlOptions: {
            mapTypeIds: [
              mapsLibrary.MapTypeId.SATELLITE,
              mapsLibrary.MapTypeId.HYBRID,
              mapsLibrary.MapTypeId.ROADMAP,
            ],
          },
          streetViewControl: false,
          fullscreenControl: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: "greedy",
          tilt: 0,
        });
        mapInstanceRef.current = map;
        setMapLoading(false);

        let terraDrawInitStarted = false;
        const setupTerraDraw = async () => {
          if (cancelled || draw || terraDrawInitStarted) return;
          terraDrawInitStarted = true;
          try {
            const [terraModule, adapterModule] = await Promise.all([
              import("terra-draw"),
              import("terra-draw-google-maps-adapter"),
            ]);
            if (cancelled || !map) return;

            draw = new terraModule.TerraDraw({
              adapter: new adapterModule.TerraDrawGoogleMapsAdapter({
                map,
                lib: google.maps,
                coordinatePrecision: 9,
              }),
              // Display externally sourced geometries; do not digitize from Google imagery.
              modes: [
                new terraModule.TerraDrawRenderMode({
                  modeName: "static",
                  styles: {
                    polygonFillColor: "#0f766e",
                    polygonFillOpacity: 0.22,
                    polygonOutlineColor: "#0b4f4a",
                    polygonOutlineWidth: 2,
                  },
                }),
              ],
            });

            draw.on("ready", () => {
              if (cancelled || !draw) return;
              draw.setMode("static");
              drawInstanceRef.current = draw;
              setDrawReady(true);
            });
            draw.start();
          } catch (cause) {
            terraDrawInitStarted = false;
            if (!cancelled) {
              setMapError(cause instanceof Error ? cause.message : "Terra Draw gagal diinisialisasi.");
            }
          }
        };

        projectionListener = map.addListener("projection_changed", () => {
          void setupTerraDraw();
        });
        if (map.getProjection()) void setupTerraDraw();
      } catch (cause) {
        if (!cancelled) {
          setMapError(cause instanceof Error ? cause.message : "Google Maps gagal dimuat.");
          setMapLoading(false);
        }
      }
    }

    void initialize();

    return () => {
      cancelled = true;
      setDrawReady(false);
      if (projectionListener) google.maps.event.removeListener(projectionListener);
      if (draw) {
        draw.stop();
        drawInstanceRef.current = null;
      }
      if (map) google.maps.event.clearInstanceListeners(map);
      mapInstanceRef.current = null;
    };
  }, []);

  const visibleFeatures = useMemo(() => {
    const stored = savedRows.flatMap((row) => toPolygonFeatures(row));
    return [...stored, ...pendingFeatures];
  }, [pendingFeatures, savedRows]);

  useEffect(() => {
    const draw = drawInstanceRef.current;
    if (!draw || !drawReady) return;

    draw.clear();
    if (visibleFeatures.length) {
      const results = draw.addFeatures(visibleFeatures as unknown as GeoJSONStoreFeatures[]);
      const invalid = results.filter((result) => !result.valid);
      if (invalid.length) {
        setNotice(invalid.length + " geometri tidak dapat ditampilkan karena format koordinatnya tidak valid.");
      }
    }
  }, [drawReady, visibleFeatures]);

  async function handleFileImport(file: File | null) {
    if (!file) return;
    setNotice("");
    setMapError("");

    if (file.size > 50 * 1024 * 1024) {
      setNotice("Ukuran file melebihi batas 50 MB. Pecah file menjadi beberapa bagian.");
      return;
    }

    const extension = file.name.toLowerCase().split(".").pop();
    try {
      let parsed: unknown;
      const nextSource = sourceType;

      if (extension === "kml") {
        const text = await file.text();
        const xml = new DOMParser().parseFromString(text, "text/xml");
        if (xml.querySelector("parsererror")) {
          throw new Error("Struktur KML tidak valid atau file rusak.");
        }
        const converter = await import("@tmcw/togeojson");
        parsed = converter.kml(xml);
      } else if (extension === "geojson" || extension === "json") {
        parsed = JSON.parse(await file.text());
      } else {
        throw new Error("Format file belum didukung. Gunakan .kml, .geojson, atau .json.");
      }

      const features = extractPolygonFeatures(parsed, nextSource, file.name, category);
      setSourceType(nextSource);
      setSourceFile(file.name);
      setPendingFeatures((current) => [...current, ...features]);
      setNotice(features.length + " polygon berhasil dibaca. Tinjau layer, lalu simpan ke database.");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "File gagal diproses.");
    } finally {
      setFileInputKey((value) => value + 1);
    }
  }

  function addGpsPolygon() {
    const points = gpsCoordinates
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(/[;,\s]+/).map(Number));

    if (points.length < 3 || points.some((point) => point.length < 2)) {
      setNotice("Masukkan minimal tiga titik GPS. Satu baris berisi longitude,latitude.");
      return;
    }

    const ring = closeRing(points);
    if (!ring) {
      setNotice("Koordinat tidak valid. Periksa minimal tiga titik yang berbeda.");
      return;
    }

    const outsideIndonesia = ring.some(([lng, lat]) =>
      lng < 94 || lng > 142 || lat < -12 || lat > 7
    );
    if (outsideIndonesia) {
      setNotice("Koordinat berada di luar rentang pemeriksaan wilayah Indonesia. Pastikan urutannya longitude,latitude.");
      return;
    }

    const feature: PolygonFeature = {
      type: "Feature",
      id: crypto.randomUUID(),
      properties: {
        name: "Polygon survei GPS " + (pendingFeatures.length + 1),
        source: "survei_gps",
        sourceFile: "Input koordinat GPS",
        category,
        mode: "static",
      },
      geometry: { type: "Polygon", coordinates: [ring] },
    };

    setSourceType("survei_gps");
    setSourceFile("Input koordinat GPS");
    setPendingFeatures((current) => [...current, feature]);
    setGpsCoordinates("");
    setNotice("Polygon dari koordinat GPS siap ditinjau dan disimpan.");
  }

  async function savePendingFeatures() {
    if (!canEdit) {
      setNotice("Akun ini hanya memiliki akses untuk melihat data peta.");
      return;
    }
    if (!pendingFeatures.length) {
      setNotice("Belum ada geometri baru untuk disimpan.");
      return;
    }

    setSaving(true);
    setNotice("");
    const payload = pendingFeatures.map((feature) => ({
      desa_id: desaId,
      kode_objek: "PG-" + crypto.randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase(),
      nama: feature.properties.name,
      kategori: feature.properties.category,
      sumber_data: feature.properties.source,
      file_sumber: feature.properties.sourceFile || sourceFile || null,
      atribut_sumber: {
        imported_from: feature.properties.sourceFile || sourceFile || null,
        source_type: feature.properties.source,
      },
      bentuk_geojson: feature.geometry,
      dibuat_oleh: penggunaId,
      diperbarui_oleh: penggunaId,
    }));

    const { error } = await supabase.from("peta_google_geometri").insert(payload);
    if (error) {
      setNotice("Belum berhasil disimpan. Periksa apakah migrasi peta Google sudah diterapkan dan hak akses akun sesuai. Detail: " + error.message);
      setSaving(false);
      return;
    }

    setPendingFeatures([]);
    const refreshed = await fetchSavedData();
    setSavedRows(refreshed.data);
    setDbError(refreshed.error);
    setLoadingData(false);
    setNotice(payload.length + " polygon berhasil disimpan ke workspace Peta Google.");
    setSaving(false);
  }

  async function deleteSavedFeature(id: string) {
    if (!canEdit || !window.confirm("Hapus geometri ini dari workspace Peta Google?")) return;
    const { error } = await supabase
      .from("peta_google_geometri")
      .delete()
      .eq("desa_id", desaId)
      .eq("id", id);

    if (error) {
      setNotice("Geometri gagal dihapus: " + error.message);
    } else {
      setSavedRows((current) => current.filter((row) => row.id !== id));
      setNotice("Geometri berhasil dihapus dari workspace Peta Google.");
    }
  }

  const pendingCount = pendingFeatures.length;
  const savedCount = savedRows.reduce((count, row) => {
    const geometry = row.bentuk_geojson as { type?: string; coordinates?: unknown[] } | null;
    return count + (geometry?.type === "MultiPolygon" ? geometry.coordinates?.length ?? 1 : 1);
  }, 0);

  return (
    <main className="bj-google-workspace">
      <header className="bj-google-workspace__header">
        <div>
          <span className="bj-google-workspace__eyebrow">WORKSPACE SPASIAL TERPISAH</span>
          <h1>Peta Google & Data Persil</h1>
          <p>Google Satellite untuk konteks visual, dengan overlay geometri dari KML BPN dan survei GPS.</p>
        </div>
        <div className="bj-google-workspace__counts">
          <span><strong>{savedCount.toLocaleString("id-ID")}</strong> tersimpan</span>
          <span><strong>{pendingCount.toLocaleString("id-ID")}</strong> belum disimpan</span>
        </div>
      </header>

      <div className="bj-google-workspace__notice">
        <strong>Aturan sumber geometri:</strong> gunakan polygon dari data BPN, KML/GeoJSON independen, atau koordinat hasil survei GPS. Jangan menelusuri atau mendigitasi bangunan/persil dari citra satelit Google.
      </div>

      {mapError && <div className="bj-google-workspace__message is-error">{mapError}</div>}
      {notice && <div className="bj-google-workspace__message">{notice}</div>}
      {dbError && <div className="bj-google-workspace__message is-warning">{dbError}</div>}

      <div className="bj-google-workspace__grid">
        <section className="bj-google-workspace__map-panel">
          <div className="bj-google-workspace__map-toolbar">
            <strong>Google Satellite · Desa Sukarami</strong>
            <span>{mapLoading ? "Memuat peta..." : drawReady ? "Overlay Terra Draw siap" : "Menyiapkan overlay..."}</span>
          </div>
          <div className="bj-google-workspace__map-shell">
            {mapLoading && <div className="bj-google-workspace__map-loading">Memuat Google Satellite...</div>}
            <div ref={mapElementRef} className="bj-google-workspace__map" />
          </div>
          <p className="bj-google-workspace__hint">
            Gunakan kontrol peta untuk zoom 18–21 dan berpindah ke Hybrid bila membutuhkan label jalan. Polygon yang tampil berasal dari sumber geospasial independen.
          </p>
        </section>

        <aside className="bj-google-workspace__side">
          <section className="bj-google-workspace__card">
            <h2>Impor data spasial</h2>
            <p>Masukkan KML BPN atau GeoJSON dari pengukuran/sumber independen. Geometri dipreview sebelum disimpan.</p>
            <label className="bj-google-workspace__field">
              Kategori objek
              <select value={category} onChange={(event) => setCategory(event.target.value as CategoryType)}>
                <option value="persil">Bidang tanah / persil</option>
                <option value="bangunan">Bangunan hasil survei GPS</option>
                <option value="lainnya">Objek lainnya</option>
              </select>
            </label>
            <label className="bj-google-workspace__field">
              Sumber data geometri
              <select value={sourceType} onChange={(event) => setSourceType(event.target.value as SourceType)}>
                <option value="bpn_kml">Data BPN</option>
                <option value="survei_gps">Survei GPS</option>
                <option value="geojson">GeoJSON independen lainnya</option>
              </select>
            </label>
            <label className="bj-google-workspace__upload">
              <input
                key={fileInputKey}
                type="file"
                accept=".kml,.geojson,.json,application/vnd.google-earth.kml+xml,application/geo+json,application/json"
                disabled={!canEdit}
                onChange={(event) => void handleFileImport(event.target.files?.[0] ?? null)}
              />
              <span>+ Pilih file KML / GeoJSON</span>
            </label>
            {!canEdit && <small className="bj-google-workspace__muted">Akun Anda hanya dapat melihat data.</small>}
          </section>

          <section className="bj-google-workspace__card">
            <h2>Masukkan titik survei GPS</h2>
            <p>Gunakan koordinat hasil pengukuran lapangan. Format setiap baris: longitude,latitude.</p>
            <textarea
              value={gpsCoordinates}
              onChange={(event) => setGpsCoordinates(event.target.value)}
              placeholder={"103.85810,-2.73070\n103.85820,-2.73070\n103.85820,-2.73080"}
              rows={5}
              disabled={!canEdit}
            />
            <button type="button" onClick={addGpsPolygon} disabled={!canEdit || !gpsCoordinates.trim()}>
              Siapkan polygon GPS
            </button>
          </section>

          <section className="bj-google-workspace__card">
            <div className="bj-google-workspace__card-heading">
              <h2>Geometri workspace</h2>
              <span>{loadingData ? "Memuat..." : savedRows.length + " record"}</span>
            </div>
            <div className="bj-google-workspace__feature-list">
              {pendingFeatures.map((feature) => (
                <article key={feature.id} className="bj-google-workspace__feature is-pending">
                  <div>
                    <strong>{feature.properties.name}</strong>
                    <small>{feature.properties.source === "bpn_kml" ? "BPN / KML" : feature.properties.source === "survei_gps" ? "Survei GPS" : "GeoJSON"} · Belum disimpan</small>
                  </div>
                  {canEdit && (
                    <button type="button" className="is-quiet" onClick={() => setPendingFeatures((current) => current.filter((item) => item.id !== feature.id))}>Hapus</button>
                  )}
                </article>
              ))}
              {savedRows.map((row) => (
                <article key={row.id} className="bj-google-workspace__feature">
                  <div>
                    <strong>{row.nama}</strong>
                    <small>{row.kategori} · {row.sumber_data === "bpn_kml" ? "BPN / KML" : row.sumber_data === "survei_gps" ? "Survei GPS" : "GeoJSON"}</small>
                  </div>
                  {canEdit && (
                    <button type="button" className="is-quiet is-danger" onClick={() => void deleteSavedFeature(row.id)}>Hapus</button>
                  )}
                </article>
              ))}
              {!loadingData && !savedRows.length && !pendingFeatures.length && (
                <p className="bj-google-workspace__empty">Belum ada polygon pada workspace baru.</p>
              )}
            </div>
            <button
              type="button"
              className="bj-google-workspace__save"
              onClick={() => void savePendingFeatures()}
              disabled={!canEdit || saving || !pendingCount}
            >
              {saving ? "Menyimpan..." : "Simpan geometri ke Supabase"}
            </button>
          </section>
        </aside>
      </div>

      <style jsx>{`
        .bj-google-workspace { display: grid; gap: 16px; padding: 22px; color: #172b24; }
        .bj-google-workspace__header { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; flex-wrap: wrap; }
        .bj-google-workspace__eyebrow { color: #64748b; font-size: 11px; font-weight: 800; letter-spacing: .09em; }
        .bj-google-workspace h1 { margin: 5px 0 6px; font-size: clamp(22px, 2vw, 30px); letter-spacing: -.03em; }
        .bj-google-workspace__header p, .bj-google-workspace__card p { margin: 0; color: #64748b; font-size: 13px; line-height: 1.55; }
        .bj-google-workspace__counts { display: flex; gap: 8px; flex-wrap: wrap; }
        .bj-google-workspace__counts span { padding: 8px 11px; border: 1px solid #dce5e1; border-radius: 10px; background: #fff; color: #64748b; font-size: 12px; }
        .bj-google-workspace__counts strong { color: #0f766e; font-size: 15px; }
        .bj-google-workspace__notice { padding: 11px 13px; border: 1px solid #dbeafe; border-radius: 10px; background: #eff6ff; color: #1e40af; font-size: 12px; line-height: 1.55; }
        .bj-google-workspace__message { padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; background: #f8fafc; color: #334155; font-size: 12px; overflow-wrap: anywhere; }
        .bj-google-workspace__message.is-error { border-color: #fecaca; background: #fef2f2; color: #991b1b; }
        .bj-google-workspace__message.is-warning { border-color: #fde68a; background: #fffbeb; color: #92400e; }
        .bj-google-workspace__grid { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(320px, .9fr); gap: 16px; align-items: start; }
        .bj-google-workspace__map-panel, .bj-google-workspace__card { min-width: 0; border: 1px solid #e2e8f0; border-radius: 14px; background: #fff; box-shadow: 0 8px 26px rgba(15,23,42,.04); }
        .bj-google-workspace__map-panel { overflow: hidden; }
        .bj-google-workspace__map-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border-bottom: 1px solid #e2e8f0; }
        .bj-google-workspace__map-toolbar strong { font-size: 13px; }
        .bj-google-workspace__map-toolbar span { color: #64748b; font-size: 11px; }
        .bj-google-workspace__map-shell { position: relative; height: min(72vh, 780px); min-height: 540px; background: #e2e8f0; }
        .bj-google-workspace__map { width: 100%; height: 100%; }
        .bj-google-workspace__map-loading { position: absolute; z-index: 1; top: 14px; left: 50%; transform: translateX(-50%); padding: 9px 13px; border-radius: 999px; background: rgba(255,255,255,.96); color: #334155; font-size: 12px; box-shadow: 0 2px 12px rgba(15,23,42,.12); }
        .bj-google-workspace__hint { margin: 0; padding: 10px 13px; color: #64748b; font-size: 11px; line-height: 1.5; }
        .bj-google-workspace__side { display: grid; gap: 12px; }
        .bj-google-workspace__card { display: grid; gap: 10px; padding: 14px; }
        .bj-google-workspace__card h2 { margin: 0; font-size: 14px; }
        .bj-google-workspace__field { display: grid; gap: 5px; color: #475569; font-size: 11px; font-weight: 700; }
        .bj-google-workspace__field select, .bj-google-workspace textarea { width: 100%; min-width: 0; border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 10px; background: #fff; color: #0f172a; font: inherit; font-size: 12px; }
        .bj-google-workspace textarea { resize: vertical; line-height: 1.5; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
        .bj-google-workspace__upload { display: block; }
        .bj-google-workspace__upload input { display: none; }
        .bj-google-workspace__upload span { display: block; padding: 11px; border: 1px dashed #94a3b8; border-radius: 9px; background: #f8fafc; color: #0f766e; text-align: center; font-size: 12px; font-weight: 700; cursor: pointer; }
        .bj-google-workspace button { min-height: 37px; padding: 8px 11px; border: 1px solid #0f766e; border-radius: 8px; background: #0f766e; color: #fff; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
        .bj-google-workspace button:disabled { opacity: .45; cursor: not-allowed; }
        .bj-google-workspace__card-heading { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
        .bj-google-workspace__card-heading span, .bj-google-workspace__muted { color: #64748b; font-size: 11px; }
        .bj-google-workspace__feature-list { display: grid; gap: 7px; max-height: 260px; overflow: auto; }
        .bj-google-workspace__feature { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px; border: 1px solid #e2e8f0; border-radius: 9px; background: #fff; }
        .bj-google-workspace__feature.is-pending { border-color: #99f6e4; background: #f0fdfa; }
        .bj-google-workspace__feature div { display: grid; gap: 3px; min-width: 0; }
        .bj-google-workspace__feature strong { overflow: hidden; color: #1e293b; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
        .bj-google-workspace__feature small { color: #64748b; font-size: 10px; }
        .bj-google-workspace button.is-quiet { min-height: auto; padding: 4px 7px; border-color: transparent; background: transparent; color: #475569; font-size: 10px; }
        .bj-google-workspace button.is-danger { color: #b91c1c; }
        .bj-google-workspace__empty { margin: 0; padding: 14px 8px; color: #94a3b8; text-align: center; font-size: 12px; }
        .bj-google-workspace button.bj-google-workspace__save { width: 100%; min-height: 42px; }
        @media (max-width: 1050px) { .bj-google-workspace__grid { grid-template-columns: 1fr; } .bj-google-workspace__side { grid-template-columns: repeat(2, minmax(0,1fr)); } .bj-google-workspace__side > :last-child { grid-column: 1 / -1; } }
        @media (max-width: 640px) { .bj-google-workspace { padding: 14px; } .bj-google-workspace__side { grid-template-columns: 1fr; } .bj-google-workspace__side > :last-child { grid-column: auto; } .bj-google-workspace__map-shell { min-height: 480px; height: 65vh; } .bj-google-workspace__map-toolbar { align-items: flex-start; flex-direction: column; } }
      `}</style>
    </main>
  );
}
