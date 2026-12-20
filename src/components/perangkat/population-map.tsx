"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle, ArrowUpRight, Building2, Check, CheckCircle2, ChevronDown,
  House, Layers3, LoaderCircle, MapPin, Pencil, Plus, Save, Undo2, Square,
  RefreshCw, Search, ShieldCheck, Trash2, Users, X, Eye, EyeOff, LocateFixed,
  Maximize2, Minimize2, PanelRightClose, PanelRightOpen, SlidersHorizontal, Waves, MousePointer2,
  MapPinned, GripVertical, UserRound, ChevronRight, Lock, Unlock, ClipboardCheck, ChartNoAxesCombined, Route, GitBranch, Upload, Wrench, ArrowRightLeft, Scissors, Ruler,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tab, TabList } from "@/components/ui/tabs";
import { formatFullAddress } from "@/lib/perangkat/alamat-wilayah";
import { createParallelRoadPair, createRoadCorridor, roundPolygonCornersAtPoints, roundRoadCenterline, sliceRoadCenterlineBetweenPoints, splitRoadCenterlineAtPoint } from "@/lib/perangkat/jalan-paralel";
import type { JunctionFlare } from "@/lib/perangkat/jalan-paralel";
import { area as turfArea } from "@turf/area";
import { length as turfLength } from "@turf/length";
import type { FeatureCollection, LineString, MultiLineString, Polygon, MultiPolygon } from "geojson";
import {
  calculateDemographicMap,
  type DemographicGroup,
  type DemographicStatistic,
  type DemographicResident,
  type DemographicHousehold,
  type DemographicMember,
  type DemographicBuildingLink,
  type DemographicBuilding,
} from "@/lib/demografi/statistik-demografi";
import "./administration-map-layer.css";
import type {
  BuildingGeometry,
  ElementVisibility,
  FeatureDrawConfig,
  MapLayer,
  MapElement,
  MapElementGeometry,
  MapElementKind,
  MapDrawingConstraint,
  MapDrawingMeasurement,
  PolygonGeometry,
  RoadNetworkNode,
} from "./population-map-canvas";

type GeometryStatsElement = Pick<MapElement, "id" | "layer_id" | "jenis_fitur" | "bentuk_geojson" | "centerline_geojson">;
type RoadMaintenanceStatus = "direncanakan" | "dalam_pengerjaan" | "selesai";
type RoadMaintenanceKind = "pemeliharaan" | "pembangunan";
type RoadMaintenancePriority = "rendah" | "sedang" | "tinggi";
type RoadMaintenanceRecord = {
  id: string;
  ruas_id: string;
  jenis_kebutuhan: RoadMaintenanceKind;
  status: RoadMaintenanceStatus;
  prioritas: RoadMaintenancePriority;
  garis_geojson: { type: "LineString"; coordinates: number[][] };
  panjang_meter: number | string;
  keterangan: string | null;
  warna?: string | null;
  dibuat_pada: string;
};
type LocationSearchPlace = { place_id: number; display_name: string; lat: string; lon: string; type?: string };

function formatRoadLength(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return "Belum terukur";
  return meters >= 1000
    ? (meters / 1000).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " km"
    : meters.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " m";
}

function formatGeometryArea(squareMeters: number): string {
  if (!Number.isFinite(squareMeters) || squareMeters < 0) return "Tidak terukur";
  return squareMeters.toLocaleString("id-ID", { maximumFractionDigits: 2 }) + " m²";
}

function formatAreaHectares(squareMeters: number): string {
  return (squareMeters / 10_000).toLocaleString("id-ID", { maximumFractionDigits: 4 }) + " ha";
}

function formatAreaSquareKilometers(squareMeters: number): string {
  return (squareMeters / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 6 }) + " km²";
}

function measurePolygonArea(geometry: unknown): number | null {
  if (!geometry || typeof geometry !== "object") return null;
  const type = (geometry as { type?: string }).type;
  if (type !== "Polygon" && type !== "MultiPolygon") return null;
  try {
    return turfArea({
      type: "Feature",
      properties: {},
      geometry: geometry as Polygon | MultiPolygon,
    });
  } catch {
    return null;
  }
}

function measureLineLength(geometry: unknown): number | null {
  if (!geometry || typeof geometry !== "object") return null;
  const type = (geometry as { type?: string }).type;
  if (type !== "LineString" && type !== "MultiLineString") return null;
  try {
    return turfLength({
      type: "Feature",
      properties: {},
      geometry: geometry as LineString | MultiLineString,
    }, { units: "kilometers" }) * 1000;
  } catch {
    return null;
  }
}

type PolygonalGeoJSON =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

function extractPolygonalGeometry(value: unknown): PolygonalGeoJSON | null {
  if (!value || typeof value !== "object") return null;
  const geometry = value as { type?: unknown; coordinates?: unknown; geometries?: unknown };
  const polygons: number[][][][] = [];

  const collect = (item: unknown): boolean => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as { type?: unknown; coordinates?: unknown; geometries?: unknown };
    if (candidate.type === "Polygon" && Array.isArray(candidate.coordinates)) {
      polygons.push(candidate.coordinates as number[][][]);
      return true;
    }
    if (candidate.type === "MultiPolygon" && Array.isArray(candidate.coordinates)) {
      polygons.push(...(candidate.coordinates as number[][][][]));
      return true;
    }
    if (candidate.type === "GeometryCollection" && Array.isArray(candidate.geometries) && candidate.geometries.length) {
      return candidate.geometries.every(collect);
    }
    return false;
  };

  if (!collect(geometry) || !polygons.length) return null;
  return polygons.length === 1
    ? { type: "Polygon", coordinates: polygons[0] }
    : { type: "MultiPolygon", coordinates: polygons };
}

function createPolygonFingerprint(value: unknown): string | null {
  const geometry = extractPolygonalGeometry(value);
  if (!geometry) return null;

  const normalizeRing = (ring: unknown): string | null => {
    if (!Array.isArray(ring)) return null;
    const points = ring.map((position: unknown) => {
      if (!Array.isArray(position) || position.length < 2) return null;
      const longitude = Number(position[0]);
      const latitude = Number(position[1]);
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
      const rounded = (coordinate: number) => {
        const value = Math.round(coordinate * 1_000_000) / 1_000_000;
        return (Object.is(value, -0) ? 0 : value).toFixed(6);
      };
      return rounded(longitude) + "," + rounded(latitude);
    });
    if (points.some((point) => point === null)) return null;
    const normalizedPoints = points as string[];
    if (normalizedPoints.length > 1 && normalizedPoints[0] === normalizedPoints[normalizedPoints.length - 1]) {
      normalizedPoints.pop();
    }
    if (normalizedPoints.length < 3) return null;

    const minimumPoint = normalizedPoints.reduce((minimum, point) => point < minimum ? point : minimum);
    const starts = normalizedPoints.map((point, index) => point === minimumPoint ? index : -1).filter((index) => index >= 0);
    let best: string | null = null;
    for (const start of starts) {
      for (const direction of [1, -1]) {
        const candidate = Array.from({ length: normalizedPoints.length }, (_, index) =>
          normalizedPoints[(start + direction * index + normalizedPoints.length) % normalizedPoints.length],
        ).join(";");
        if (best === null || candidate < best) best = candidate;
      }
    }
    return best;
  };

  const polygonCoordinates = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const polygonFingerprints = polygonCoordinates.map((polygon) => {
    if (!Array.isArray(polygon) || !polygon.length) return null;
    const rings = polygon.map(normalizeRing);
    if (rings.some((ring) => ring === null)) return null;
    return (rings as string[]).sort().join("|");
  });
  if (polygonFingerprints.some((fingerprint) => fingerprint === null)) return null;
  return (polygonFingerprints as string[]).sort().join("||");
}

type Building = {
  id: string;
  kode_bangunan: string;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  bentuk_geojson: BuildingGeometry;
  status_verifikasi: string;
  catatan: string | null;
  layer_id: string | null;
  blok_id?: string | null;
  warna_garis: string | null;
  warna_area: string | null;
  ketebalan_garis: number | null;
  opasitas_area: number | null;
  jenis_bangunan: string;
  nama_bangunan: string | null;
  fungsi_bangunan: string | null;
  pemilik_nama: string | null;
  kapasitas_nilai: number | null;
  kapasitas_satuan: string | null;
  detail_bangunan: Record<string, unknown> | null;
  riwayat_kepemilikan: Array<{ keterangan?: string; tanggal?: string; pemilik?: string }> | null;
  dibuat_pada: string;
  diperbarui_pada: string;
};
type BuildingBlock = {
  id: string;
  nama: string;
  urutan: number;
  terlihat: boolean;
  bawaan: boolean;
  warna_garis?: string | null;
  warna_area?: string | null;
  ketebalan_garis?: number | null;
  opasitas_area?: number | null;
  kapasitas_default?: number | null;
  kapasitas_satuan_default?: string | null;
};
function isRenderableBuildingGeometry(value: BuildingGeometry | null | undefined): boolean {
  if (!value || (value.type !== "Polygon" && value.type !== "MultiPolygon")) return false;
  const polygons = value.type === "Polygon" ? [value.coordinates] : value.coordinates;
  if (!Array.isArray(polygons) || polygons.length === 0) return false;

  for (const polygon of polygons) {
    if (!Array.isArray(polygon) || polygon.length === 0) return false;
    for (const ring of polygon) {
      if (!Array.isArray(ring) || ring.length < 4) return false;
      let previousLongitude: number | null = null;
      for (const position of ring) {
        if (!Array.isArray(position) || position.length < 2) return false;
        const longitude = Number(position[0]);
        const latitude = Number(position[1]);
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return false;
        if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) return false;
        // A local building footprint must not contain an edge that wraps across
        // the antimeridian. Such a ring can otherwise fill the entire world map.
        if (previousLongitude !== null && Math.abs(longitude - previousLongitude) >= 180) return false;
        previousLongitude = longitude;
      }
    }
  }
  return true;
}

type ResidentProfile = {
  id: string;
  nik: string | null;
  nama_lengkap: string;
  jenis_kelamin: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  agama: string | null;
  status_perkawinan: string | null;
  pekerjaan: string | null;
  pendidikan_terakhir: string | null;
  kewarganegaraan: string | null;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  nomor_telepon: string | null;
  email: string | null;
  status_penduduk: string | null;
};
type FamilyMember = {
  id: string;
  hubungan_keluarga: string;
  nomor_urut: number | null;
  status_anggota: string;
  penduduk: ResidentProfile | null;
};
type Household = {
  id: string;
  nomor_kk: string;
  alamat_wilayah: Record<string, unknown> | null;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  tanggal_terbit: string | null;
  kepala_keluarga: ResidentProfile | null;
  anggota_keluarga: FamilyMember[];
};
type HouseholdDragOption = {
  id: string;
  nama_lengkap: string;
  household_id: string;
  nomor_kk: string;
  kepala_keluarga: string | null;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  tertaut_bangunan_id: string | null;
};
type HouseholdLink = { id: string; kartu_keluarga_id: string };
type AdministrationMapRule = { operator: string; value: unknown; label: string; color: string };
type AdministrationMapCategory = {
  id: string;
  kode: string;
  nama: string;
  basis_entitas: "kartu_keluarga" | "anggota_keluarga" | "bangunan_rumah_tertaut_kk" | "bangunan_rumah_semua";
  berkala: boolean;
  konfigurasi_peta: { enabled?: boolean; field_key?: string | null; rules?: AdministrationMapRule[]; fallback_color?: string; not_recorded_color?: string };
};
type ResidentSearchSuggestion = {
  id: string;
  nama_lengkap: string;
  dusun: string | null;
  rt: string | null;
  rw: string | null;
};
type HouseholdTerritory = {
  dusun: string | null;
  rt: string | null;
  rw: string | null;
};
type HouseholdOption = {
  id: string;
  nomor_kk: string;
  alamat: string | null;
  kepala_keluarga: { nama_lengkap: string; nik: string | null } | null;
};
type PendingRoadPart = {
  polygon: MapElementGeometry;
  centerline: { type: "LineString"; coordinates: number[][] };
  leftBoundary: MapElementGeometry;
  rightBoundary: MapElementGeometry;
  lengthMeters: number;
  areaSquareMeters: number;
  widthMeters: number;
  edgeColor: string;
  fillColor: string;
  edgeWidth: number;
  centerlineColor: string;
  centerlineWidth: number;
  centerlinePattern: string;
  lineCap: "bulat" | "datar";
  junctionFlare?: JunctionFlare;
  capacitySmpHour: number | null;
};
type PendingRoadData = PendingRoadPart & {
  guideCenterline?: { type: "LineString"; coordinates: number[][] };
  returnRoad?: PendingRoadPart;
  gapMeters?: number;
};
type BulkDeleteTarget = { kind: "building" | "element"; id: string };
type PendingRoadCutPreview = {
  roadId: string;
  roadName: string | null;
  widthMeters: number;
  split: ReturnType<typeof splitRoadCenterlineAtPoint>;
  firstCorridor: ReturnType<typeof createRoadCorridor>;
  secondCorridor: ReturnType<typeof createRoadCorridor>;
};
type MapPageResult<T> = { data: T[] | null; error: { message: string } | null };
async function readMapPages<T>(
  build: (from: number, to: number) => PromiseLike<MapPageResult<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const result = await build(from, from + 999);
    if (result.error) throw new Error(result.error.message);
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
type FamilyMemberCandidate = Pick<
  ResidentProfile,
  "id" | "nik" | "nama_lengkap" | "jenis_kelamin" | "tanggal_lahir" | "alamat" | "rt" | "rw" | "dusun"
> & {
  membershipStatus: "available" | "same" | "other";
};
type Props = {
  desaId: string;
  penggunaId: string;
  userName: string;
  canEdit: boolean;
  initialCenter: [number, number];
};

const MapCanvas = dynamic(
  () => import("./population-map-canvas").then((module) => module.PopulationMapCanvas),
  { ssr: false, loading: () => <div className="bj-popmap-loading"><LoaderCircle className="bj-popmap-spin" size={22} /> Menyiapkan peta interaktif...</div> },
);

const roleLabels: Record<string, string> = {
  kepala_keluarga: "Kepala keluarga",
  "kepala keluarga": "Kepala keluarga",
  "belum diverifikasi": "Belum diverifikasi",
  istri: "Istri",
  suami: "Suami",
  anak: "Anak",
  menantu: "Menantu",
  cucu: "Cucu",
  orang_tua: "Orang tua",
  mertua: "Mertua",
  famili_lain: "Famili lain",
  lainnya: "Lainnya",
};

function formatAddress(building: Pick<Building, "alamat" | "rt" | "rw" | "dusun">) {
  return [
    building.alamat,
    building.rt ? "RT " + building.rt : null,
    building.rw ? "RW " + building.rw : null,
    building.dusun ? "Dusun " + building.dusun : null,
    "Sukarami",
  ].filter(Boolean).join(", ");
}

type RiverBoundaryLine = Extract<MapElementGeometry, { type: "LineString" }>;

function createRiverPolygonFromBanks(
  firstBoundary: RiverBoundaryLine,
  secondBoundary: RiverBoundaryLine,
): MapElementGeometry {
  const first = firstBoundary.coordinates;
  const second = secondBoundary.coordinates;
  if (first.length < 2 || second.length < 2) {
    throw new Error("Setiap garis tepi sungai minimal memiliki dua titik.");
  }

  const firstStart = first[0];
  const firstEnd = first[first.length - 1];
  const secondStart = second[0];
  const secondEnd = second[second.length - 1];
  const distance = (a: number[], b: number[]) => Math.hypot(
    (a[0] ?? 0) - (b[0] ?? 0),
    (a[1] ?? 0) - (b[1] ?? 0),
  );
  const reverseSecondCost = distance(firstEnd, secondEnd) + distance(firstStart, secondStart);
  const forwardSecondCost = distance(firstEnd, secondStart) + distance(firstStart, secondEnd);
  const alignedSecond = reverseSecondCost <= forwardSecondCost
    ? [...second].reverse()
    : [...second];

  const ring = [...first, ...alignedSecond, [...firstStart]];
  const compactRing = ring.filter((point, index) => {
    if (index === 0 || index === ring.length - 1) return true;
    const previous = ring[index - 1];
    return distance(point, previous) > 1e-10;
  });
  if (compactRing.length < 4) {
    throw new Error("Dua garis tepi terlalu pendek atau berimpit untuk membentuk bidang sungai.");
  }
  const lastPoint = compactRing[compactRing.length - 1];
  if (distance(compactRing[0], lastPoint) > 1e-10) compactRing.push([...compactRing[0]]);
  else compactRing[compactRing.length - 1] = [...compactRing[0]];

  return { type: "Polygon", coordinates: [compactRing] };
}

function maskNik(value: string | null | undefined) {
  if (!value) return "Belum diisi";
  return value.slice(0, 4) + "••••••••" + value.slice(-4);
}

function currentLocalDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function normalizeTerritoryValue(value: string | null | undefined) {
  return (value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
}

function compareDusunNames(left: string, right: string) {
  const romanOrder: Record<string, number> = {
    I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10,
  };
  const leftRoman = left.trim().split(/\s+/).at(-1)?.toUpperCase() ?? "";
  const rightRoman = right.trim().split(/\s+/).at(-1)?.toUpperCase() ?? "";
  const leftRank = romanOrder[leftRoman];
  const rightRank = romanOrder[rightRoman];
  if (leftRank !== undefined && rightRank !== undefined && leftRank !== rightRank) {
    return leftRank - rightRank;
  }
  return left.localeCompare(right, "id-ID", { numeric: true, sensitivity: "base" });
}

function calculateResidentAge(value: string | null | undefined): number | null {
  if (!value) return null;
  const birthDate = new Date(value + "T00:00:00");
  if (Number.isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  if (
    today.getMonth() < birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())
  ) age -= 1;
  return age >= 0 ? age : null;
}

function formatResidentDate(value: string | null | undefined) {
  if (!value) return "Belum diisi";
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function formatGender(value: string | null | undefined) {
  if (value === "laki_laki") return "Laki-laki";
  if (value === "perempuan") return "Perempuan";
  return value || "Belum diisi";
}

function curvePath(points: number[][], closed: boolean, samples = 5): number[][] {
  const validPoints = points.filter((point) =>
    Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1])
  );
  if (validPoints.length !== points.length || validPoints.length < 3) return points;

  // Work in a local metric plane: spline interpolation directly in longitude/
  // latitude distorts curves because one longitude degree shrinks with latitude.
  const originLongitude = validPoints[0][0];
  const referenceLatitude = validPoints.reduce((sum, point) => sum + point[1], 0) / validPoints.length;
  const originLatitude = referenceLatitude;
  const metersPerDegreeLongitude = 111320 * Math.max(0.01, Math.cos(referenceLatitude * Math.PI / 180));
  const metersPerDegreeLatitude = 110574;
  const projected = validPoints.map((point) => [
    (point[0] - originLongitude) * metersPerDegreeLongitude,
    (point[1] - originLatitude) * metersPerDegreeLatitude,
    ...point.slice(2),
  ]);
  const distance = (left: number[], right: number[]) => Math.hypot(right[0] - left[0], right[1] - left[1]);
  const source = projected.filter((point, index) => index === 0 || distance(projected[index - 1], point) > 0.001);
  if (closed && source.length > 1 && distance(source[0], source[source.length - 1]) <= 0.001) source.pop();
  if (source.length < 3) return points;

  const output: number[][] = [];
  const count = closed ? source.length : source.length - 1;
  const at = (index: number) => {
    if (closed) return source[(index + source.length) % source.length];
    if (index < 0) return source[0].map((value, axis) => 2 * value - (source[1][axis] ?? value));
    if (index >= source.length) {
      const last = source[source.length - 1];
      const previous = source[source.length - 2];
      return last.map((value, axis) => 2 * value - (previous[axis] ?? value));
    }
    return source[index];
  };
  const interval = (left: number[], right: number[]) => Math.max(Math.sqrt(distance(left, right)), 0.001);
  const mix = (left: number[], right: number[], start: number, end: number, time: number, axis: number) => {
    const a = left[axis] ?? left[0];
    const b = right[axis] ?? right[0];
    const ratio = (time - start) / Math.max(end - start, 0.000001);
    return a + (b - a) * ratio;
  };
  const sampleCount = Math.max(2, Math.round(samples));

  for (let index = 0; index < count; index += 1) {
    const p0 = at(index - 1);
    const p1 = at(index);
    const p2 = at(index + 1);
    const p3 = at(index + 2);
    const t0 = 0;
    const t1 = t0 + interval(p0, p1);
    const t2 = t1 + interval(p1, p2);
    const t3 = t2 + interval(p2, p3);

    for (let step = 0; step < sampleCount; step += 1) {
      const u = step / sampleCount;
      const time = t1 + (t2 - t1) * u;
      const dimensions = Math.max(p0.length, p1.length, p2.length, p3.length);
      output.push(Array.from({ length: dimensions }, (_, axis) => {
        const a1 = mix(p0, p1, t0, t1, time, axis);
        const a2 = mix(p1, p2, t1, t2, time, axis);
        const a3 = mix(p2, p3, t2, t3, time, axis);
        const b1 = mix([a1], [a2], t0, t2, time, 0);
        const b2 = mix([a2], [a3], t1, t3, time, 0);
        return mix([b1], [b2], t1, t2, time, 0);
      }));
    }
  }

  if (!closed) output.push([...source[source.length - 1]]);
  const unprojected = output.map((point) => [
    point[0] / metersPerDegreeLongitude + originLongitude,
    point[1] / metersPerDegreeLatitude + originLatitude,
    ...point.slice(2),
  ]);
  if (closed && unprojected.length) unprojected.push([...unprojected[0]]);
  return unprojected;
}

function curveElementGeometry(geometry: MapElementGeometry, samples = 10): MapElementGeometry {
  if (geometry.type === "LineString") {
    return { ...geometry, coordinates: curvePath(geometry.coordinates, false, samples) };
  }
  if (geometry.type === "MultiLineString") {
    return { ...geometry, coordinates: geometry.coordinates.map((line) => curvePath(line, false, samples)) };
  }
  if (geometry.type === "Polygon") {
    return { ...geometry, coordinates: geometry.coordinates.map((ring) => curvePath(ring, true, samples)) };
  }
  if (geometry.type === "MultiPolygon") {
    return { ...geometry, coordinates: geometry.coordinates.map((polygon) => polygon.map((ring) => curvePath(ring, true, samples))) };
  }
  return geometry;
}

export function PopulationMap({ desaId, penggunaId, userName, canEdit, initialCenter }: Props) {
  const [mapCenter, setMapCenter] = useState<[number, number]>(initialCenter);
  const [showMapLocationPanel, setShowMapLocationPanel] = useState(false);
  const [mapLatitude, setMapLatitude] = useState(String(initialCenter[0]));
  const [mapLongitude, setMapLongitude] = useState(String(initialCenter[1]));
  const [mapLocationSaving, setMapLocationSaving] = useState(false);
  const [mapLocationMessage, setMapLocationMessage] = useState("");
  const [mapLocationError, setMapLocationError] = useState("");
  const [locationPickerMode, setLocationPickerMode] = useState(false);
  const [locationPickerPoint, setLocationPickerPoint] = useState<[number, number] | null>(null);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState<LocationSearchPlace[]>([]);
  const [locationSearchBusy, setLocationSearchBusy] = useState(false);
  const [locationSearchError, setLocationSearchError] = useState("");
  const supabase = useMemo(() => createClient(), []);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [administrationMapCategories, setAdministrationMapCategories] = useState<AdministrationMapCategory[]>([]);
  const [selectedAdministrationCategoryId, setSelectedAdministrationCategoryId] = useState("");
  const [administrationBuildingColors, setAdministrationBuildingColors] = useState<Record<string, string>>({});
  const [administrationLayerLoading, setAdministrationLayerLoading] = useState(false);
  const [administrationLayerError, setAdministrationLayerError] = useState("");
  const [showAdministrationLayerPanel, setShowAdministrationLayerPanel] = useState(false);
  const [demographicStatistics, setDemographicStatistics] = useState<DemographicStatistic[]>([]);
  const [selectedDemographicStatisticId, setSelectedDemographicStatisticId] = useState("");
  const [demographicBuildingColors, setDemographicBuildingColors] = useState<Record<string, string>>({});
  const [demographicMapGroups, setDemographicMapGroups] = useState<DemographicGroup[]>([]);
  const [demographicGroupCounts, setDemographicGroupCounts] = useState<Record<string, number>>({});
  const [demographicUnclassifiedCount, setDemographicUnclassifiedCount] = useState(0);
  const [demographicTotalEntities, setDemographicTotalEntities] = useState(0);
  const [demographicLayerLoading, setDemographicLayerLoading] = useState(false);
  const [demographicLayerError, setDemographicLayerError] = useState("");
  const [showDemographicLayerPanel, setShowDemographicLayerPanel] = useState(false);
  const [administrationLayerPeriod, setAdministrationLayerPeriod] = useState(String(new Date().getFullYear()));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [showSidePanel, setShowSidePanel] = useState(false);
  const [showMapSearchPanel, setShowMapSearchPanel] = useState(false);
  const [showLayerTools, setShowLayerTools] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [movingBuildingId, setMovingBuildingId] = useState<string | null>(null);
  const [baseLayer, setBaseLayer] = useState<"satellite" | "streets" | "mapbox-satellite">("satellite");
  const mapboxSatelliteAvailable = Boolean(process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim());
  const isMapboxReferenceMode = baseLayer === "mapbox-satellite";
  const [search, setSearch] = useState("");
  const [residentNameSearch, setResidentNameSearch] = useState("");
  const [residentNameSuggestions, setResidentNameSuggestions] = useState<ResidentSearchSuggestion[]>([]);
  const [residentNameSearching, setResidentNameSearching] = useState(false);
  const [residentNameSearchError, setResidentNameSearchError] = useState("");
  const [residentMatchedBuildingIds, setResidentMatchedBuildingIds] = useState<string[] | null>(null);
  const [residentNameFilterLoading, setResidentNameFilterLoading] = useState(false);
  const [mapFocusSignal, setMapFocusSignal] = useState(0);
  const [residentHeadAgeMin, setResidentHeadAgeMin] = useState("");
  const [residentHeadAgeMax, setResidentHeadAgeMax] = useState("");
  const [headAgeMatchedBuildingIds, setHeadAgeMatchedBuildingIds] = useState<string[] | null>(null);
  const [headAgeFilterLoading, setHeadAgeFilterLoading] = useState(false);
  const [headAgeSearchError, setHeadAgeSearchError] = useState("");
  const [filterDusun, setFilterDusun] = useState("");
  const [filterRTs, setFilterRTs] = useState<string[]>([]);
  const [filterRw, setFilterRw] = useState("");
  const [drawSignal, setDrawSignal] = useState(0);
  const [rectangleDrawSignal, setRectangleDrawSignal] = useState(0);
  const [drawingTool, setDrawingTool] = useState<"Polygon" | "Rectangle" | null>(null);
  const drawingToolRef = useRef<"Polygon" | "Rectangle" | null>(null);
  const [cancelSignal, setCancelSignal] = useState(0);
  const [undoSignal, setUndoSignal] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawShape, setDrawShape] = useState<string | null>(null);
  const [drawVertexCount, setDrawVertexCount] = useState(0);
  const drawVertexCountRef = useRef(0);
  const drawDistanceDisplayRef = useRef<HTMLElement | null>(null);
  const drawAngleDisplayRef = useRef<HTMLElement | null>(null);
  const drawSuggestionDisplayRef = useRef<HTMLElement | null>(null);
  const [drawConstraint, setDrawConstraint] = useState<MapDrawingConstraint | null>(null);
  const [drawDistanceInput, setDrawDistanceInput] = useState("");
  const [drawAngleInput, setDrawAngleInput] = useState("");
  const [drawConstraintDirection, setDrawConstraintDirection] = useState<1 | -1>(1);
  const [drawConstraintError, setDrawConstraintError] = useState("");
  const [smoothCurves, setSmoothCurves] = useState(false);
  const [curveSamples, setCurveSamples] = useState(10);
  const [featureSnapEnabled, setFeatureSnapEnabled] = useState(true);
  const [featureSnapDistancePx, setFeatureSnapDistancePx] = useState(24);
  const [elements, setElements] = useState<MapElement[]>([]);
  const [layers, setLayers] = useState<MapLayer[]>([]);
  const [buildingBlocks, setBuildingBlocks] = useState<BuildingBlock[]>([]);
  const [buildingBlocksSchemaAvailable, setBuildingBlocksSchemaAvailable] = useState(false);
  const [buildingBlockStyleSchemaAvailable, setBuildingBlockStyleSchemaAvailable] = useState(false);
  const [selectedBuildingBlockId, setSelectedBuildingBlockId] = useState("");
  const [showBuildingBlocksPanel, setShowBuildingBlocksPanel] = useState(false);
  const [newBuildingBlockName, setNewBuildingBlockName] = useState("");
  const [buildingBlockStyleDraft, setBuildingBlockStyleDraft] = useState({ warna_garis: "#263238", warna_area: "#36a77a", ketebalan_garis: "2.5", opasitas_area: "18", kapasitas_default: "", kapasitas_satuan_default: "" });
  const [layerVisibility, setLayerVisibility] = useState<Record<string, boolean>>({});
  const [lockedLayerIds, setLockedLayerIds] = useState<string[]>([]);
  const [layerLockPreferencesLoadedFor, setLayerLockPreferencesLoadedFor] = useState<string | null>(null);
  const [showLayerVisibilityPanel, setShowLayerVisibilityPanel] = useState(false);
  const [layerGroupFilterId, setLayerGroupFilterId] = useState("");
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`bj-popmap-locked-layers:${desaId}`);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      setLockedLayerIds(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : []);
    } catch {
      setLockedLayerIds([]);
    }
    setLayerLockPreferencesLoadedFor(desaId);
  }, [desaId]);
  useEffect(() => {
    if (layerLockPreferencesLoadedFor !== desaId) return;
    try {
      window.localStorage.setItem(`bj-popmap-locked-layers:${desaId}`, JSON.stringify(lockedLayerIds));
    } catch {
      // Keep the current-page lock state if browser storage is unavailable.
    }
  }, [desaId, layerLockPreferencesLoadedFor, lockedLayerIds]);
  const [showBhumiParcelPanel, setShowBhumiParcelPanel] = useState(false);
  const [bhumiParcelVisible, setBhumiParcelVisible] = useState(false);
  const [bhumiParcelOpacity, setBhumiParcelOpacity] = useState(80);
  const [bhumiParcelStatus, setBhumiParcelStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [bigAdminBoundariesVisible, setBigAdminBoundariesVisible] = useState(false);
  const [bigAdminBoundariesOpacity, setBigAdminBoundariesOpacity] = useState(85);
  const [bigAdminBoundariesStatus, setBigAdminBoundariesStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [geometryEditorMode, setGeometryEditorMode] = useState(false);
  const [mergePreviewGeometry, setMergePreviewGeometry] = useState<BuildingGeometry | null>(null);
  const [pendingBuildingDeleteId, setPendingBuildingDeleteId] = useState<string | null>(null);
  const [elementsSchemaMissing, setElementsSchemaMissing] = useState(false);
  const [layerLoadError, setLayerLoadError] = useState("");
  const [textLayerSchemaAvailable, setTextLayerSchemaAvailable] = useState(false);
  const [layerFormOpen, setLayerFormOpen] = useState(false);
  const [newLayerName, setNewLayerName] = useState("");
  const [newLayerParentId, setNewLayerParentId] = useState("");
  const [newLayerGeometryType, setNewLayerGeometryType] = useState<"LineString" | "Polygon" | "Point" | "Text">("Polygon");
  const [newLayerStroke, setNewLayerStroke] = useState("#263238");
  const [newLayerFill, setNewLayerFill] = useState("#60a5fa");
  const [newLayerTextSize, setNewLayerTextSize] = useState(13);
  const [newLayerTextBold, setNewLayerTextBold] = useState(false);
  const [drawStrokeColor, setDrawStrokeColor] = useState("#172b24");
  const [drawFillColor, setDrawFillColor] = useState("#60a5fa");
  const [drawStrokeWidth, setDrawStrokeWidth] = useState(4);
  const [drawFillOpacity, setDrawFillOpacity] = useState(0.28);
  const [featureLinePattern, setFeatureLinePattern] = useState("menerus");
  const [featureLineCap, setFeatureLineCap] = useState<"bulat" | "datar">("bulat");
  const [featureCategory, setFeatureCategory] = useState("tanah");
  const [featureOwner, setFeatureOwner] = useState("");
  const [featureIdentifier, setFeatureIdentifier] = useState("");
  const [featureHistory, setFeatureHistory] = useState("");
  const [featureCapacity, setFeatureCapacity] = useState("");
  const [featureCapacityUnit, setFeatureCapacityUnit] = useState("");
  const [customBuildingStyle, setCustomBuildingStyle] = useState(false);
  const [editingHouseLayerStyle, setEditingHouseLayerStyle] = useState(false);
  const [buildingStrokeColor, setBuildingStrokeColor] = useState("#263238");
  const [buildingFillColor, setBuildingFillColor] = useState("#36a77a");
  const [buildingStrokeWidth, setBuildingStrokeWidth] = useState(3);
  const [buildingFillOpacity, setBuildingFillOpacity] = useState(0.16);
  const [hideHouseIcons, setHideHouseIcons] = useState(false);
  const [elementVisibility, setElementVisibility] = useState<ElementVisibility>({
    jalan: true, sungai: true, perkebunan: true, batas_tanah: true, titik_lokasi: true, lainnya: true,
  });
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [elementSelectionMode, setElementSelectionMode] = useState(false);
  const [mergeElementSelection, setMergeElementSelection] = useState<string[]>([]);
  const [quickPropertiesEnabled, setQuickPropertiesEnabled] = useState(true);
  const [quickPropertiesOpen, setQuickPropertiesOpen] = useState(false);
  const [quickPropertiesPosition, setQuickPropertiesPosition] = useState({ x: 14, y: 78 });
  const [quickPropertiesName, setQuickPropertiesName] = useState("");
  const [quickPropertiesStrokeColor, setQuickPropertiesStrokeColor] = useState("#263238");
  const [quickPropertiesFillColor, setQuickPropertiesFillColor] = useState("#60a5fa");
  const [quickPropertiesStrokeWidth, setQuickPropertiesStrokeWidth] = useState(3);
  const [quickPropertiesFillOpacity, setQuickPropertiesFillOpacity] = useState(28);
  const [quickPropertiesLinePattern, setQuickPropertiesLinePattern] = useState("menerus");
  const [quickPropertiesLineCap, setQuickPropertiesLineCap] = useState<"bulat" | "datar">("bulat");
  const [quickPropertiesCenterlineColor, setQuickPropertiesCenterlineColor] = useState("#ffffff");
  const [quickPropertiesCenterlineWidth, setQuickPropertiesCenterlineWidth] = useState(1.5);
  const [quickPropertiesCenterlinePattern, setQuickPropertiesCenterlinePattern] = useState("putus_putus");
  const [quickPropertiesSaving, setQuickPropertiesSaving] = useState(false);
  const [quickPropertiesMessage, setQuickPropertiesMessage] = useState("");
  const quickPropertiesRef = useRef<HTMLElement | null>(null);
  const quickPropertiesDragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const [bulkDeleteMode, setBulkDeleteMode] = useState(false);
  const [bulkDeleteSelection, setBulkDeleteSelection] = useState<BulkDeleteTarget[]>([]);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [bulkDeleteRunning, setBulkDeleteRunning] = useState(false);
  const [mergingElements, setMergingElements] = useState(false);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [editedFeatureGeometry, setEditedFeatureGeometry] = useState<MapElementGeometry | null>(null);
  const [featureDrawSignal, setFeatureDrawSignal] = useState(0);
  const [featureDrawConfig, setFeatureDrawConfig] = useState<FeatureDrawConfig | null>(null);
  const [toolbarDrawLayerId, setToolbarDrawLayerId] = useState("");
  const [pendingFeatureGeometry, setPendingFeatureGeometry] = useState<MapElementGeometry | null>(null);
  const [roadLayerSchemaAvailable, setRoadLayerSchemaAvailable] = useState(false);
  const [roadElementSchemaAvailable, setRoadElementSchemaAvailable] = useState(false);
  const roadSchemaAvailable = roadLayerSchemaAvailable && roadElementSchemaAvailable;
  const [roadBuilderOpen, setRoadBuilderOpen] = useState(false);
  const [riverBuilderOpen, setRiverBuilderOpen] = useState(false);
  const [riverBuilderLayerId, setRiverBuilderLayerId] = useState("");
  const [riverDrawingStage, setRiverDrawingStage] = useState<"first" | "second" | null>(null);
  const riverDrawingStageRef = useRef<"first" | "second" | null>(null);
  const firstRiverBoundaryRef = useRef<RiverBoundaryLine | null>(null);
  const [roadBuilderLayerId, setRoadBuilderLayerId] = useState("");
  const [roadBuilderWidthM, setRoadBuilderWidthM] = useState(4);
  const [roadBuilderCurveEnabled, setRoadBuilderCurveEnabled] = useState(false);
  const [roadBuilderCurveDiameterM, setRoadBuilderCurveDiameterM] = useState(12);
  const [roadBuilderCurveSide, setRoadBuilderCurveSide] = useState<"semua" | "kiri" | "kanan">("semua");
  const [roadJunctionCurveSide, setRoadJunctionCurveSide] = useState<"none" | "kiri" | "kanan" | "keduanya">("none");
  const [roadJunctionCurveDiameterM, setRoadJunctionCurveDiameterM] = useState(12);
  const [roadJunctionCurveEnd, setRoadJunctionCurveEnd] = useState<"awal" | "akhir">("akhir");
  const [junctionCornerPickMode, setJunctionCornerPickMode] = useState(false);
  const [junctionCornerDiameterM, setJunctionCornerDiameterM] = useState(12);
  const [junctionCornerCount, setJunctionCornerCount] = useState<1 | 2>(2);
  const [junctionCornerPicks, setJunctionCornerPicks] = useState<number[][]>([]);
  const [junctionCornerSaving, setJunctionCornerSaving] = useState(false);
  const [junctionFlarePickMode, setJunctionFlarePickMode] = useState(false);
  const [junctionFlarePickPoint, setJunctionFlarePickPoint] = useState<[number, number] | null>(null);
  const [roadBuilderDualEnabled, setRoadBuilderDualEnabled] = useState(false);
  const [roadBuilderGapM, setRoadBuilderGapM] = useState(2);
  const [roadBuilderEdgeColor, setRoadBuilderEdgeColor] = useState("#384b3d");
  const [roadBuilderFillColor, setRoadBuilderFillColor] = useState("#657d69");
  const [roadBuilderEdgeWidth, setRoadBuilderEdgeWidth] = useState(2.4);
  const [roadBuilderCenterlineColor, setRoadBuilderCenterlineColor] = useState("#ffffff");
  const [roadBuilderCenterlineWidth, setRoadBuilderCenterlineWidth] = useState(1.4);
  const [roadBuilderLinePattern, setRoadBuilderLinePattern] = useState("putus_putus");
  const [roadBuilderLineCap, setRoadBuilderLineCap] = useState<"bulat" | "datar">("datar");
  const [roadBuilderCapacity, setRoadBuilderCapacity] = useState("");
  const [roadSnapEnabled, setRoadSnapEnabled] = useState(true);
  const [roadSnapDistancePx, setRoadSnapDistancePx] = useState(24);
  const [roadSnapToleranceM, setRoadSnapToleranceM] = useState(1.5);
  const [roadNetworkNodes, setRoadNetworkNodes] = useState<RoadNetworkNode[]>([]);
  const [roadNetworkSchemaAvailable, setRoadNetworkSchemaAvailable] = useState(false);
  const [roadBuilderDrawing, setRoadBuilderDrawing] = useState(false);
  const [showRoadStatistics, setShowRoadStatistics] = useState(false);
  const [showGeometryStatistics, setShowGeometryStatistics] = useState(false);
  const [geometryStatisticsElements, setGeometryStatisticsElements] = useState<GeometryStatsElement[]>([]);
  const [geometryStatisticsLoading, setGeometryStatisticsLoading] = useState(false);
  const [geometryStatisticsError, setGeometryStatisticsError] = useState("");
  const [roadCutTargetId, setRoadCutTargetId] = useState<string | null>(null);
  const [pendingRoadSplit, setPendingRoadSplit] = useState<PendingRoadCutPreview | null>(null);
  const [roadCutSaving, setRoadCutSaving] = useState(false);
  const roadCutSavingRef = useRef(false);
  const [showKmlImportPanel, setShowKmlImportPanel] = useState(false);
  const [kmlTargetLayerId, setKmlTargetLayerId] = useState("");
  const [kmlImporting, setKmlImporting] = useState(false);
  const [kmlImportMessage, setKmlImportMessage] = useState("");
  const kmlFileInputRef = useRef<HTMLInputElement | null>(null);
  const [roadMaintenanceRecords, setRoadMaintenanceRecords] = useState<RoadMaintenanceRecord[]>([]);
  const [roadMaintenanceSchemaAvailable, setRoadMaintenanceSchemaAvailable] = useState(false);
  const [roadMaintenanceColorSchemaAvailable, setRoadMaintenanceColorSchemaAvailable] = useState(false);
  const [maintenanceRoadId, setMaintenanceRoadId] = useState<string | null>(null);
  const [maintenanceEditingRecordId, setMaintenanceEditingRecordId] = useState<string | null>(null);
  const [maintenanceDrawing, setMaintenanceDrawing] = useState(false);
  const maintenanceDrawingRef = useRef(false);
  const [pendingMaintenanceGeometry, setPendingMaintenanceGeometry] = useState<Extract<MapElementGeometry, { type: "LineString" }> | null>(null);
  const [maintenanceKind, setMaintenanceKind] = useState<RoadMaintenanceKind>("pemeliharaan");
  const [maintenancePriority, setMaintenancePriority] = useState<RoadMaintenancePriority>("sedang");
  const [maintenanceDescription, setMaintenanceDescription] = useState("");
  const [maintenanceColor, setMaintenanceColor] = useState("#f59e0b");
  const [maintenanceSaving, setMaintenanceSaving] = useState(false);
  const [maintenanceDeletingId, setMaintenanceDeletingId] = useState<string | null>(null);
  const [pendingRoadData, setPendingRoadData] = useState<PendingRoadData | null>(null);
  const [pendingRoadWidthInput, setPendingRoadWidthInput] = useState("4");
  const [pendingRoadGapInput, setPendingRoadGapInput] = useState("2");
  const [roadEditWidthInput, setRoadEditWidthInput] = useState("4");
  const [newBuildingType, setNewBuildingType] = useState("rumah_tinggal");
  const [newBuildingName, setNewBuildingName] = useState("");
  const [newBuildingFunction, setNewBuildingFunction] = useState("");
  const [newBuildingOwner, setNewBuildingOwner] = useState("");
  const [newBuildingCapacity, setNewBuildingCapacity] = useState("");
  const [newBuildingCapacityUnit, setNewBuildingCapacityUnit] = useState("");
  const [newBuildingNote, setNewBuildingNote] = useState("");
  const [buildingTypeEdit, setBuildingTypeEdit] = useState("rumah_tinggal");
  const [buildingNameEdit, setBuildingNameEdit] = useState("");
  const [buildingFunctionEdit, setBuildingFunctionEdit] = useState("");
  const [buildingOwnerEdit, setBuildingOwnerEdit] = useState("");
  const [buildingCapacityEdit, setBuildingCapacityEdit] = useState("");
  const [buildingCapacityUnitEdit, setBuildingCapacityUnitEdit] = useState("");
  const [buildingNoteEdit, setBuildingNoteEdit] = useState("");
  const [roadSubLayerFormOpen, setRoadSubLayerFormOpen] = useState(false);
  const [newRoadSubLayerName, setNewRoadSubLayerName] = useState("");
  const [moveLayerOpen, setMoveLayerOpen] = useState(false);
  const [moveLayerTargetId, setMoveLayerTargetId] = useState("");
  const [moveLayerParentId, setMoveLayerParentId] = useState("");
  const [moveLayerCreateNew, setMoveLayerCreateNew] = useState(false);
  const [moveLayerNewName, setMoveLayerNewName] = useState("");
  const [moveLayerSaving, setMoveLayerSaving] = useState(false);
  const [pendingFeatureKind, setPendingFeatureKind] = useState<MapElementKind | null>(null);
  const [pendingFeatureLayerId, setPendingFeatureLayerId] = useState<string | null>(null);
  const [pendingBuildingBlockId, setPendingBuildingBlockId] = useState<string | null>(null);
  const [customFeatureStyle, setCustomFeatureStyle] = useState(false);
  const [featureName, setFeatureName] = useState("");
  const [featureDescription, setFeatureDescription] = useState("");
  const [featureEditorId, setFeatureEditorId] = useState<string | null>(null);
  const [elementDeleteConfirmOpen, setElementDeleteConfirmOpen] = useState(false);
  const [coordinateLat, setCoordinateLat] = useState("");
  const [coordinateLon, setCoordinateLon] = useState("");
  const [coordinateName, setCoordinateName] = useState("");
  const [coordinateDescription, setCoordinateDescription] = useState("");
  const [coordinateOpen, setCoordinateOpen] = useState(false);
  const [mergeSelection, setMergeSelection] = useState<string[]>([]);
  const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);
  const [merging, setMerging] = useState(false);
  const [pendingGeometry, setPendingGeometry] = useState<PolygonGeometry | null>(null);
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(null);
  const [editedGeometry, setEditedGeometry] = useState<BuildingGeometry | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formRt, setFormRt] = useState("");
  const [formRw, setFormRw] = useState("");
  const [formDusun, setFormDusun] = useState("");
  const [householdLinks, setHouseholdLinks] = useState<HouseholdLink[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [showNik, setShowNik] = useState(false);
  const [householdsLoading, setHouseholdsLoading] = useState(false);
  const [householdError, setHouseholdError] = useState("");
  const [kkSearch, setKkSearch] = useState("");
  const [kkResults, setKkResults] = useState<HouseholdOption[]>([]);
  const [kkSearching, setKkSearching] = useState(false);
  const [kkSavingId, setKkSavingId] = useState<string | null>(null);
  const [addressEditorOpen, setAddressEditorOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingBuilding, setDeletingBuilding] = useState(false);
  const [replacingLinkId, setReplacingLinkId] = useState<string | null>(null);
  const [relationDeleteConfirmId, setRelationDeleteConfirmId] = useState<string | null>(null);
  const [buildingHouseholdHeads, setBuildingHouseholdHeads] = useState<Record<string, string[]>>({});
  const [buildingHouseholdTerritories, setBuildingHouseholdTerritories] = useState<Record<string, HouseholdTerritory[]>>({});
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const [residentSearch, setResidentSearch] = useState("");
  const [residentResults, setResidentResults] = useState<HouseholdDragOption[]>([]);
  const [residentSearching, setResidentSearching] = useState(false);
  const [residentSearchError, setResidentSearchError] = useState("");
  const [assignmentDusunFilter, setAssignmentDusunFilter] = useState("");
  const [assignmentRwFilter, setAssignmentRwFilter] = useState("");
  const [assignmentRtFilter, setAssignmentRtFilter] = useState("");
  const [assignmentMessage, setAssignmentMessage] = useState("");
  const [draggingHouseholdId, setDraggingHouseholdId] = useState<string | null>(null);
  const [familyPopupOpen, setFamilyPopupOpen] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<ResidentProfile | null>(null);  const [familyMemberPanelKkId, setFamilyMemberPanelKkId] = useState<string | null>(null);
  const [familyMemberMode, setFamilyMemberMode] = useState<"search" | "new">("search");
  const [familyMemberSearch, setFamilyMemberSearch] = useState("");
  const [familyMemberResults, setFamilyMemberResults] = useState<FamilyMemberCandidate[]>([]);
  const [familyMemberSearching, setFamilyMemberSearching] = useState(false);
  const [familyMemberSaving, setFamilyMemberSaving] = useState(false);
  const [familyMemberRelationship, setFamilyMemberRelationship] = useState("Anak");
  const [familyMemberError, setFamilyMemberError] = useState("");
  const [newFamilyMemberName, setNewFamilyMemberName] = useState("");
  const [newFamilyMemberNik, setNewFamilyMemberNik] = useState("");
  const [newFamilyMemberGender, setNewFamilyMemberGender] = useState("");
  const [newFamilyMemberBirthPlace, setNewFamilyMemberBirthPlace] = useState("");
  const [newFamilyMemberBirthDate, setNewFamilyMemberBirthDate] = useState("");
  const [newFamilyMemberJob, setNewFamilyMemberJob] = useState("");
  const [editingHouseholdMasterId, setEditingHouseholdMasterId] = useState<string | null>(null);
  const [householdMasterForm, setHouseholdMasterForm] = useState({ nomor_kk: "", alamat: "", rt: "", rw: "", dusun: "", tanggal_terbit: "" });
  const [householdMasterSaving, setHouseholdMasterSaving] = useState(false);
  const [householdMasterError, setHouseholdMasterError] = useState("");
  const [editingFamilyMemberId, setEditingFamilyMemberId] = useState<string | null>(null);
  const [editingFamilyMemberRelationship, setEditingFamilyMemberRelationship] = useState("Anak");
  const [editingFamilyMemberOrder, setEditingFamilyMemberOrder] = useState("1");
  const [familyMemberActionSaving, setFamilyMemberActionSaving] = useState(false);
  const [familyMemberActionError, setFamilyMemberActionError] = useState("");
  const [familyMemberRemoveConfirmId, setFamilyMemberRemoveConfirmId] = useState<string | null>(null);

  const selectedBuilding = buildings.find((item) => item.id === selectedBuildingId) ?? null;
  const selectedElement = elements.find((item) => item.id === selectedElementId) ?? null;
  const roadStatistics = useMemo(() => {
    const roads = elements.filter((element) => element.jenis_fitur === "jalan");
    const roadDetails = roads.map((road) => {
      const centerline = road.centerline_geojson;
      const lengthMeters = centerline && (centerline.type === "LineString" || centerline.type === "MultiLineString")
        ? turfLength({
          type: "Feature",
          properties: {},
          geometry: centerline as LineString | MultiLineString,
        }, { units: "kilometers" }) * 1000
        : null;
      const layer = layers.find((item) => item.id === road.layer_id);
      const widthMeters = road.lebar_jalan_m ?? layer?.lebar_jalan_m ?? null;
      return { ...road, layerName: layer?.nama ?? "Tanpa layer", lengthMeters, widthMeters };
    }).sort((a, b) => (b.lengthMeters ?? -1) - (a.lengthMeters ?? -1));
    const byLayer = Array.from(roadDetails.reduce((groups, road) => {
      const current = groups.get(road.layerName) ?? { name: road.layerName, count: 0, lengthMeters: 0, missingLength: 0 };
      current.count += 1;
      if (road.lengthMeters === null) current.missingLength += 1;
      else current.lengthMeters += road.lengthMeters;
      groups.set(road.layerName, current);
      return groups;
    }, new Map<string, { name: string; count: number; lengthMeters: number; missingLength: number }>()).values())
      .sort((a, b) => b.lengthMeters - a.lengthMeters);
    const totalLengthMeters = roadDetails.reduce((sum, road) => sum + (road.lengthMeters ?? 0), 0);
    const maintenanceLengthMeters = roadMaintenanceRecords.reduce((sum, item) => sum + Number(item.panjang_meter || 0), 0);
    return {
      roads: roadDetails,
      byLayer,
      count: roads.length,
      totalLengthMeters,
      missingCenterlineCount: roadDetails.filter((road) => road.lengthMeters === null).length,
      maintenanceCount: roadMaintenanceRecords.length,
      maintenanceLengthMeters,
      unfinishedMaintenanceCount: roadMaintenanceRecords.filter((item) => item.status !== "selesai").length,
    };
  }, [elements, layers, roadMaintenanceRecords]);
  const geometryStatistics = useMemo(() => {
    const grouped = new Map<string, {
      key: string;
      layerName: string;
      metric: "area" | "length";
      count: number;
      value: number;
    }>();
    let totalAreaM2 = 0;
    let totalLengthMeters = 0;
    let polygonCount = 0;
    let lineCount = 0;
    let unmeasuredCount = 0;

    const addMeasurement = (layerName: string, metric: "area" | "length", value: number) => {
      const key = layerName + "::" + metric;
      const row = grouped.get(key) ?? { key, layerName, metric, count: 0, value: 0 };
      row.count += 1;
      row.value += value;
      grouped.set(key, row);
      if (metric === "area") {
        totalAreaM2 += value;
        polygonCount += 1;
      } else {
        totalLengthMeters += value;
        lineCount += 1;
      }
    };

    const houseLayerName = layers.find((layer) => layer.jenis_fitur === "rumah")?.nama ?? "Rumah / Bangunan";
    buildings.forEach((building) => {
      const value = measurePolygonArea(building.bentuk_geojson);
      if (value === null) unmeasuredCount += 1;
      else addMeasurement(houseLayerName, "area", value);
    });

    geometryStatisticsElements.forEach((element) => {
      const layerName = layers.find((layer) => layer.id === element.layer_id)?.nama
        ?? element.jenis_fitur.replaceAll("_", " ");
      if (element.jenis_fitur === "jalan") {
        const lengthMeters = measureLineLength(element.centerline_geojson);
        if (lengthMeters === null) unmeasuredCount += 1;
        else addMeasurement(layerName, "length", lengthMeters);
        return;
      }

      const areaM2 = measurePolygonArea(element.bentuk_geojson);
      if (areaM2 !== null) {
        addMeasurement(layerName, "area", areaM2);
        return;
      }

      const lengthMeters = measureLineLength(element.bentuk_geojson);
      if (lengthMeters !== null) {
        addMeasurement(layerName, "length", lengthMeters);
      } else if (element.bentuk_geojson.type === "Polygon"
        || element.bentuk_geojson.type === "MultiPolygon"
        || element.bentuk_geojson.type === "LineString"
        || element.bentuk_geojson.type === "MultiLineString") {
        unmeasuredCount += 1;
      }
    });

    const rows = Array.from(grouped.values()).sort((a, b) =>
      a.layerName.localeCompare(b.layerName, "id")
      || b.value - a.value
    );
    return { totalAreaM2, totalLengthMeters, polygonCount, lineCount, unmeasuredCount, rows };
  }, [buildings, geometryStatisticsElements, layers]);

  const selectedRoadMaintenance = selectedElement?.jenis_fitur === "jalan"
    ? roadMaintenanceRecords.filter((item) => item.ruas_id === selectedElement.id)
    : [];
  const houseLayer = layers.find((item) => item.jenis_fitur === "rumah") ?? null;
  const locationPickerBlocked = isDrawing || Boolean(drawingTool) || Boolean(featureDrawConfig) || roadBuilderDrawing || Boolean(riverDrawingStage) || maintenanceDrawing;

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/perangkat/peta-lokasi", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return null;
      return await response.json() as { latitude?: number | null; longitude?: number | null };
    }).then((location) => {
      if (cancelled || !location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) return;
      setMapCenter([location.latitude as number, location.longitude as number]);
      setMapLatitude(String(location.latitude));
      setMapLongitude(String(location.longitude));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [desaId]);

  async function saveMapLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMapLocationError("");
    setMapLocationMessage("");
    const latitude = Number(mapLatitude);
    const longitude = Number(mapLongitude);
    if (!mapLatitude.trim() || !mapLongitude.trim() || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setMapLocationError("Koordinat tidak valid. Latitude harus -90 sampai 90 dan longitude -180 sampai 180.");
      return;
    }
    setMapLocationSaving(true);
    try {
      const response = await fetch("/api/perangkat/peta-lokasi", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ latitude, longitude }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Lokasi desa gagal disimpan.");
      setMapCenter([latitude, longitude]);
      setLocationPickerPoint([latitude, longitude]);
      setLocationPickerMode(false);
      setMapLatitude(String(latitude));
      setMapLongitude(String(longitude));
      setMapLocationMessage("Lokasi tersimpan. Peta akan memakai titik ini saat dibuka kembali.");
    } catch (error) {
      setMapLocationError(error instanceof Error ? error.message : "Lokasi desa gagal disimpan.");
    } finally {
      setMapLocationSaving(false);
    }
  }

  async function searchMapLocations(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = locationQuery.trim();
    if (query.length < 2) { setLocationSearchError("Ketik minimal 2 karakter untuk mencari lokasi."); return; }
    setLocationSearchBusy(true);
    setLocationSearchError("");
    setLocationResults([]);
    try {
      const response = await fetch("/api/peta/lokasi?q=" + encodeURIComponent(query), { cache: "no-store" });
      const data = await response.json().catch(() => ({})) as { results?: LocationSearchPlace[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Pencarian lokasi gagal.");
      setLocationResults(data.results ?? []);
      if (!data.results?.length) setLocationSearchError("Lokasi tidak ditemukan. Coba nama kecamatan, kota, atau patokan lain.");
    } catch (error) {
      setLocationSearchError(error instanceof Error ? error.message : "Pencarian lokasi gagal.");
    } finally {
      setLocationSearchBusy(false);
    }
  }

  useEffect(() => {
    if (!quickPropertiesOpen) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (quickPropertiesRef.current && !quickPropertiesRef.current.contains(event.target as Node)) {
        setQuickPropertiesOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer);
  }, [quickPropertiesOpen]);

  const assignmentDusunOptions = useMemo(
    () => [...new Set(residentResults.map((row) => row.dusun?.trim()).filter((value): value is string => Boolean(value)))]
      .sort((a, b) => a.localeCompare(b, "id", { numeric: true })),
    [residentResults],
  );
  const assignmentRwOptions = useMemo(
    () => [...new Set(residentResults
      .filter((row) => !assignmentDusunFilter || (row.dusun ?? "").trim().toLowerCase() === assignmentDusunFilter.toLowerCase())
      .map((row) => row.rw?.trim())
      .filter((value): value is string => Boolean(value)))]
      .sort((a, b) => a.localeCompare(b, "id", { numeric: true })),
    [assignmentDusunFilter, residentResults],
  );
  const assignmentRtOptions = useMemo(
    () => [...new Set(residentResults
      .filter((row) => !assignmentDusunFilter || (row.dusun ?? "").trim().toLowerCase() === assignmentDusunFilter.toLowerCase())
      .filter((row) => !assignmentRwFilter || (row.rw ?? "").trim().toLowerCase() === assignmentRwFilter.toLowerCase())
      .map((row) => row.rt?.trim())
      .filter((value): value is string => Boolean(value)))]
      .sort((a, b) => a.localeCompare(b, "id", { numeric: true })),
    [assignmentDusunFilter, assignmentRwFilter, residentResults],
  );
  const visibleAssignmentKks = useMemo(() => {
    const term = residentSearch.trim().toLowerCase();
    return residentResults.filter((row) => {
      if (assignmentDusunFilter && (row.dusun ?? "").trim().toLowerCase() !== assignmentDusunFilter.toLowerCase()) return false;
      if (assignmentRwFilter && (row.rw ?? "").trim().toLowerCase() !== assignmentRwFilter.toLowerCase()) return false;
      if (assignmentRtFilter && (row.rt ?? "").trim().toLowerCase() !== assignmentRtFilter.toLowerCase()) return false;
      if (!term) return true;
      return [row.nomor_kk, row.nama_lengkap, row.alamat, row.dusun, row.rw, row.rt]
        .some((value) => (value ?? "").toLowerCase().includes(term));
    });
  }, [assignmentDusunFilter, assignmentRtFilter, assignmentRwFilter, residentResults, residentSearch]);

  useEffect(() => {
    if (!assignmentOpen || !canEdit) return;
    let active = true;
    async function loadAssignmentKks() {
      setResidentSearching(true);
      setResidentSearchError("");
      const rows: HouseholdDragOption[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("kartu_keluarga")
          .select("id,nomor_kk,alamat,rt,rw,dusun,kepala_keluarga:penduduk!kartu_keluarga_kepala_keluarga_id_fkey(nama_lengkap)")
          .eq("desa_id", desaId)
          .eq("status_kk", "aktif")
          .order("nomor_kk", { ascending: true })
          .range(from, from + 499);
        if (error) {
          if (active) {
            setResidentSearchError(error.message);
            setResidentResults([]);
            setResidentSearching(false);
          }
          return;
        }
        const page = (data ?? []) as unknown as Array<{
          id: string;
          nomor_kk: string;
          alamat: string | null;
          rt: string | null;
          rw: string | null;
          dusun: string | null;
          kepala_keluarga: { nama_lengkap?: string } | null;
        }>;
        rows.push(...page.map((row) => ({
          id: String(row.id),
          household_id: String(row.id),
          nomor_kk: String(row.nomor_kk),
          nama_lengkap: row.kepala_keluarga?.nama_lengkap ?? "Kepala keluarga belum ditentukan",
          kepala_keluarga: row.kepala_keluarga?.nama_lengkap ?? null,
          alamat: row.alamat,
          rt: row.rt,
          rw: row.rw,
          dusun: row.dusun,
          tertaut_bangunan_id: null,
        })));
        if (page.length < 500) break;
      }

      const activeLinks = new Map<string, string>();
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("bangunan_rumah_kartu_keluarga")
          .select("kartu_keluarga_id,bangunan_id")
          .eq("desa_id", desaId)
          .is("berlaku_sampai", null)
          .range(from, from + 499);
        if (error) {
          if (active) {
            setResidentSearchError("Status tautan KK ke rumah tidak dapat diperiksa: " + error.message);
            setResidentResults([]);
            setResidentSearching(false);
          }
          return;
        }
        (data ?? []).forEach((link) => {
          const householdId = String(link.kartu_keluarga_id);
          if (!activeLinks.has(householdId)) activeLinks.set(householdId, String(link.bangunan_id));
        });
        if ((data ?? []).length < 500) break;
      }
      rows.forEach((row) => {
        row.tertaut_bangunan_id = activeLinks.get(row.household_id) ?? null;
      });

      if (active) {
        setResidentResults(rows);
        setResidentSearching(false);
      }
    }
    void loadAssignmentKks();
    return () => { active = false; };
  }, [assignmentOpen, canEdit, desaId, supabase]);

  useEffect(() => {
    if (!isFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [isFullscreen]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active || !selectedBuilding) return;
      setCustomBuildingStyle(Boolean(
        selectedBuilding.warna_garis || selectedBuilding.warna_area ||
        selectedBuilding.ketebalan_garis !== null || selectedBuilding.opasitas_area !== null
      ));
      setEditingHouseLayerStyle(false);
      setBuildingStrokeColor(selectedBuilding.warna_garis ?? houseLayer?.warna_garis ?? "#263238");
      setBuildingFillColor(selectedBuilding.warna_area ?? houseLayer?.warna_area ?? "#36a77a");
      setBuildingStrokeWidth(selectedBuilding.ketebalan_garis ?? houseLayer?.ketebalan_garis ?? 3);
      setBuildingFillOpacity(selectedBuilding.opasitas_area ?? houseLayer?.opasitas_area ?? 0.16);
    });
    return () => { active = false; };
  }, [selectedBuilding, houseLayer]);

  const residentNameTerms = useMemo(
    () => residentNameSearch.split(",").map((term) => term.trim()).filter((term) => term.length >= 2),
    [residentNameSearch],
  );
  const activeResidentNameTerm = residentNameSearch.split(",").at(-1)?.trim() ?? "";
  const minimumHeadAge = residentHeadAgeMin.trim() === "" ? null : Number(residentHeadAgeMin);
  const maximumHeadAge = residentHeadAgeMax.trim() === "" ? null : Number(residentHeadAgeMax);
  const hasHeadAgeFilter = minimumHeadAge !== null || maximumHeadAge !== null;
  const headAgeRangeValid = [minimumHeadAge, maximumHeadAge].every((age) =>
    age === null || (Number.isInteger(age) && age >= 0 && age <= 120),
  ) && (minimumHeadAge === null || maximumHeadAge === null || minimumHeadAge <= maximumHeadAge);

  const updateHeadAgeFilter = useCallback((minimum: string, maximum: string) => {
    const minValue = minimum.trim() === "" ? null : Number(minimum);
    const maxValue = maximum.trim() === "" ? null : Number(maximum);
    const activeFilter = minValue !== null || maxValue !== null;
    const validRange = [minValue, maxValue].every((age) =>
      age === null || (Number.isInteger(age) && age >= 0 && age <= 120),
    ) && (minValue === null || maxValue === null || minValue <= maxValue);

    setResidentHeadAgeMin(minimum);
    setResidentHeadAgeMax(maximum);
    setHeadAgeSearchError("");
    setHeadAgeMatchedBuildingIds(activeFilter && validRange ? [] : null);
    setHeadAgeFilterLoading(activeFilter && validRange);
  }, []);

  const resetMapSearch = useCallback(() => {
    setSearch("");
    setResidentNameSearch("");
    setResidentNameSuggestions([]);
    setResidentNameSearching(false);
    setResidentNameSearchError("");
    setResidentMatchedBuildingIds(null);
    setResidentNameFilterLoading(false);
    updateHeadAgeFilter("", "");
    setFilterDusun("");
    setFilterRTs([]);
    setFilterRw("");
  }, [updateHeadAgeFilter]);

  useEffect(() => {
    let active = true;
    if (activeResidentNameTerm.length < 2) return () => { active = false; };
    const timer = window.setTimeout(async () => {
      const { data, error } = await supabase
        .from("penduduk")
        .select("id,nama_lengkap,dusun,rt,rw")
        .eq("desa_id", desaId)
        .ilike("nama_lengkap", "%" + activeResidentNameTerm + "%")
        .order("nama_lengkap", { ascending: true })
        .limit(15);

      if (!active) return;
      if (error) {
        setResidentNameSuggestions([]);
        setResidentNameSearchError("Saran nama dari database tidak dapat dimuat: " + error.message);
      } else {
        setResidentNameSuggestions((data ?? []) as ResidentSearchSuggestion[]);
      }
      setResidentNameSearching(false);
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeResidentNameTerm, desaId, supabase]);

  useEffect(() => {
    let active = true;
    if (residentNameTerms.length === 0) return () => { active = false; };
    const timer = window.setTimeout(async () => {
      const residentPages = await Promise.all(residentNameTerms.map(async (term) => {
        const rows: { id: string }[] = [];
        for (let from = 0; ; from += 1000) {
          const result = await supabase
            .from("penduduk")
            .select("id")
            .eq("desa_id", desaId)
            .ilike("nama_lengkap", "%" + term + "%")
            .order("id", { ascending: true })
            .range(from, from + 999);
          if (result.error) return { data: null, error: result.error };
          const batch = (result.data ?? []) as { id: string }[];
          rows.push(...batch);
          if (batch.length < 1000) break;
        }
        return { data: rows, error: null };
      }));
      if (!active) return;

      const failedResidentQuery = residentPages.find((result) => result.error);
      if (failedResidentQuery?.error) {
        setResidentMatchedBuildingIds([]);
        setResidentNameSearchError("Pencarian nama di database gagal: " + failedResidentQuery.error.message);
        setResidentNameFilterLoading(false);
        return;
      }

      const residentIds = Array.from(new Set(residentPages.flatMap((result) =>
        (result.data ?? []).map((resident) => String(resident.id))
      )));
      if (residentIds.length === 0) {
        setResidentMatchedBuildingIds([]);
        setResidentNameFilterLoading(false);
        return;
      }

      const memberHouseholdIds = new Set<string>();
      const headedHouseholdIds = new Set<string>();
      let relationError = "";
      for (let index = 0; index < residentIds.length && !relationError; index += 500) {
        const batchIds = residentIds.slice(index, index + 500);
        for (let from = 0; ; from += 1000) {
          const [memberLinks, headedHouseholds] = await Promise.all([
            supabase.from("anggota_keluarga")
              .select("kartu_keluarga_id")
              .eq("desa_id", desaId)
              .eq("status_anggota", "aktif")
              .in("penduduk_id", batchIds)
              .order("id", { ascending: true })
              .range(from, from + 999),
            supabase.from("kartu_keluarga")
              .select("id")
              .eq("desa_id", desaId)
              .eq("status_kk", "aktif")
              .in("kepala_keluarga_id", batchIds)
              .order("id", { ascending: true })
              .range(from, from + 999),
          ]);
          if (memberLinks.error || headedHouseholds.error) {
            relationError = memberLinks.error?.message ?? headedHouseholds.error?.message ?? "Kesalahan data";
            break;
          }
          const memberBatch = memberLinks.data ?? [];
          const headBatch = headedHouseholds.data ?? [];
          memberBatch.forEach((row) => {
            if (row.kartu_keluarga_id) memberHouseholdIds.add(String(row.kartu_keluarga_id));
          });
          headBatch.forEach((row) => {
            if (row.id) headedHouseholdIds.add(String(row.id));
          });
          if (memberBatch.length < 1000 && headBatch.length < 1000) break;
        }
      }
      if (!active) return;

      if (relationError) {
        setResidentMatchedBuildingIds([]);
        setResidentNameSearchError("Relasi penduduk dengan Kartu Keluarga tidak dapat dibaca: " + relationError);
        setResidentNameFilterLoading(false);
        return;
      }

      const householdIds = Array.from(new Set([...memberHouseholdIds, ...headedHouseholdIds]));
      if (householdIds.length === 0) {
        setResidentMatchedBuildingIds([]);
        setResidentNameFilterLoading(false);
        return;
      }

      const matchedBuildingIds = new Set<string>();
      let buildingRelationError = "";
      for (let index = 0; index < householdIds.length && !buildingRelationError; index += 500) {
        const householdBatch = householdIds.slice(index, index + 500);
        for (let from = 0; ; from += 1000) {
          const activeRelations = await supabase
            .from("bangunan_rumah_kartu_keluarga")
            .select("bangunan_id")
            .eq("desa_id", desaId)
            .is("berlaku_sampai", null)
            .in("kartu_keluarga_id", householdBatch)
            .order("id", { ascending: true })
            .range(from, from + 999);
          if (activeRelations.error) {
            buildingRelationError = activeRelations.error.message;
            break;
          }
          const batch = activeRelations.data ?? [];
          batch.forEach((row) => {
            if (row.bangunan_id) matchedBuildingIds.add(String(row.bangunan_id));
          });
          if (batch.length < 1000) break;
        }
      }
      if (!active) return;

      if (buildingRelationError) {
        setResidentMatchedBuildingIds([]);
        setResidentNameSearchError("Lokasi rumah dari relasi KK tidak dapat dibaca: " + buildingRelationError);
      } else {
        setResidentMatchedBuildingIds(Array.from(matchedBuildingIds));
        setResidentNameSearchError("");
      }
      setResidentNameFilterLoading(false);
    }, 260);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [desaId, residentNameTerms, supabase]);

  useEffect(() => {
    let active = true;
    if (!hasHeadAgeFilter || !headAgeRangeValid) return () => { active = false; };

    const timer = window.setTimeout(async () => {
      const matchingHouseholdIds: string[] = [];

      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("kartu_keluarga")
          .select("id,kepala_keluarga:penduduk!kartu_keluarga_kepala_keluarga_id_fkey(tanggal_lahir)")
          .eq("desa_id", desaId)
          .eq("status_kk", "aktif")
          .order("nomor_kk", { ascending: true })
          .range(from, from + 499);

        if (!active) return;
        if (error) {
          setHeadAgeSearchError("Data usia kepala keluarga tidak dapat dibaca: " + error.message);
          setHeadAgeMatchedBuildingIds([]);
          setHeadAgeFilterLoading(false);
          return;
        }

        const page = (data ?? []) as unknown as Array<{
          id: string;
          kepala_keluarga:
            | { tanggal_lahir: string | null }
            | Array<{ tanggal_lahir: string | null }>
            | null;
        }>;
        page.forEach((row) => {
          const head = Array.isArray(row.kepala_keluarga)
            ? row.kepala_keluarga[0]
            : row.kepala_keluarga;
          const age = calculateResidentAge(head?.tanggal_lahir);
          if (
            age !== null &&
            (minimumHeadAge === null || age >= minimumHeadAge) &&
            (maximumHeadAge === null || age <= maximumHeadAge)
          ) matchingHouseholdIds.push(String(row.id));
        });
        if (page.length < 500) break;
      }

      if (!active) return;
      if (matchingHouseholdIds.length === 0) {
        setHeadAgeMatchedBuildingIds([]);
        setHeadAgeSearchError("");
        setHeadAgeFilterLoading(false);
        return;
      }

      const matchedBuildingIds = new Set<string>();
      for (let offset = 0; offset < matchingHouseholdIds.length; offset += 100) {
        const householdBatch = matchingHouseholdIds.slice(offset, offset + 100);
        for (let from = 0; ; from += 500) {
          const { data, error } = await supabase
            .from("bangunan_rumah_kartu_keluarga")
            .select("bangunan_id")
            .eq("desa_id", desaId)
            .is("berlaku_sampai", null)
            .in("kartu_keluarga_id", householdBatch)
            .range(from, from + 499);

          if (!active) return;
          if (error) {
            setHeadAgeSearchError("Lokasi rumah berdasarkan usia KK tidak dapat dibaca: " + error.message);
            setHeadAgeMatchedBuildingIds([]);
            setHeadAgeFilterLoading(false);
            return;
          }

          (data ?? []).forEach((row) => matchedBuildingIds.add(String(row.bangunan_id)));
          if ((data ?? []).length < 500) break;
        }
      }

      if (active) {
        setHeadAgeMatchedBuildingIds(Array.from(matchedBuildingIds));
        setHeadAgeSearchError("");
        setHeadAgeFilterLoading(false);
      }
    }, 260);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [desaId, hasHeadAgeFilter, headAgeRangeValid, maximumHeadAge, minimumHeadAge, supabase]);

  const visibleElements = useMemo(() => {
    const layerById = new Map(layers.map((layer) => [layer.id, layer]));
    return elements.filter((item) => {
      if (!item.layer_id) return elementVisibility[item.jenis_fitur];
      const layer = layerById.get(item.layer_id);
      if (layerVisibility[item.layer_id] === false) return false;
      if (layer?.parent_layer_id && layerVisibility[layer.parent_layer_id] === false) return false;
      return true;
    });
  }, [elements, elementVisibility, layerVisibility, layers]);

  const loadAdministrationMapCategories = useCallback(async () => {
    const { data, error } = await supabase
      .from("kategori_administrasi")
      .select("id,kode,nama,basis_entitas,berkala,konfigurasi_peta")
      .eq("desa_id", desaId)
      .eq("aktif", true)
      .eq("tampil_di_peta", true)
      .order("urutan", { ascending: true });
    if (error) {
      setAdministrationMapCategories([]);
      setAdministrationLayerError("Parameter administrasi tidak dapat dimuat: " + error.message);
      return;
    }

    const categoryRows = (data ?? []) as unknown as AdministrationMapCategory[];
    const buildingCategories = categoryRows.filter((category) =>
      category.basis_entitas === "bangunan_rumah_tertaut_kk"
      || category.basis_entitas === "bangunan_rumah_semua"
    );
    let rows = categoryRows;

    // House-based categories must be available to the map even when the category
    // was created before GIS was configured. Infer a safe default from its active
    // field so direct bangunan_id records can be visualized without manual SQL.
    if (buildingCategories.length > 0) {
      const { data: fieldData, error: fieldError } = await supabase
        .from("field_kategori_administrasi")
        .select("kategori_id,kunci,label,jenis_data,pilihan")
        .eq("desa_id", desaId)
        .eq("aktif", true)
        .in("kategori_id", buildingCategories.map((category) => category.id))
        .order("urutan", { ascending: true });
      if (fieldError) {
        setAdministrationLayerError("Field kategori berbasis rumah tidak dapat dimuat: " + fieldError.message);
        return;
      }

      const fieldsByCategory = new Map<string, Array<{
        kategori_id: string;
        kunci: string;
        label: string;
        jenis_data: string;
        pilihan: unknown[] | null;
      }>>();
      (fieldData ?? []).forEach((field) => {
        const item = field as {
          kategori_id: string;
          kunci: string;
          label: string;
          jenis_data: string;
          pilihan: unknown[] | null;
        };
        const existing = fieldsByCategory.get(item.kategori_id) ?? [];
        existing.push(item);
        fieldsByCategory.set(item.kategori_id, existing);
      });

      const palette = ["#16a34a", "#2563eb", "#d97706", "#7c3aed", "#0891b2", "#db2777"];
      rows = categoryRows.map((category) => {
        if (
          category.basis_entitas !== "bangunan_rumah_tertaut_kk"
          && category.basis_entitas !== "bangunan_rumah_semua"
        ) return category;

        const config = category.konfigurasi_peta ?? {};
        const availableFields = fieldsByCategory.get(category.id) ?? [];
        const chosenField = availableFields.find((field) => field.kunci === config.field_key)
          ?? availableFields.find((field) => field.jenis_data === "checkbox")
          ?? availableFields[0];
        if (!chosenField) return category;

        let rules = Array.isArray(config.rules) ? config.rules : [];
        if (chosenField.jenis_data === "checkbox") {
          // A checkbox has exactly two states. Preserve configured colors,
          // but map missing records/unchecked values to false, never a third state.
          const isPbbChecklist = category.kode === "pembayaran_pbb";
          const trueRule = rules.find((rule) => rule.value === true);
          const falseRule = rules.find((rule) => rule.value === false);
          rules = [
            {
              operator: "equals",
              value: true,
              label: isPbbChecklist ? "Sudah membayar" : trueRule?.label ?? "Ya",
              color: trueRule?.color ?? "#16a34a",
            },
            {
              operator: "equals",
              value: false,
              label: isPbbChecklist ? "Belum membayar" : falseRule?.label ?? "Tidak",
              color: falseRule?.color ?? "#dc2626",
            },
          ];
        } else if (rules.length === 0 && Array.isArray(chosenField.pilihan) && chosenField.pilihan.length > 0) {
          rules = chosenField.pilihan.map((value, index) => ({
            operator: "equals",
            value,
            label: String(value),
            color: palette[index % palette.length],
          }));
        }

        return {
          ...category,
          konfigurasi_peta: {
            ...config,
            enabled: true,
            field_key: config.field_key || chosenField.kunci,
            rules,
            fallback_color: config.fallback_color ?? "#94a3b8",
            ...(chosenField.jenis_data === "checkbox"
              ? { not_recorded_color: undefined }
              : {}),
          },
        };
      });
    }

    setAdministrationMapCategories(rows);
    setSelectedAdministrationCategoryId((current) =>
      rows.some((category) => category.id === current) ? current : "",
    );
    setAdministrationLayerError("");
  }, [desaId, supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => { void loadAdministrationMapCategories(); });
  }, [loadAdministrationMapCategories]);

  useEffect(() => {
    if (!selectedAdministrationCategoryId) {
      void Promise.resolve().then(() => {
        setAdministrationBuildingColors({});
        setAdministrationLayerLoading(false);
      });
      return;
    }

    let active = true;
    const loadStyles = async () => {
      const category = administrationMapCategories.find((item) => item.id === selectedAdministrationCategoryId);
      if (!category) return;
      setAdministrationLayerLoading(true);
      setAdministrationLayerError("");
      try {
        const config = category.konfigurasi_peta ?? {};
        const fieldKey = config.field_key ?? "";
        const rules = Array.isArray(config.rules) ? config.rules : [];
        const fallbackColor = config.fallback_color ?? "#94a3b8";
        const notRecordedColor = config.not_recorded_color ?? "#94a3b8";
        const valuesByHousehold = new Map<string, unknown[]>();
        const recordedHouseholdIds = new Set<string>();
        const valuesByBuilding = new Map<string, unknown[]>();
        const recordedBuildingIds = new Set<string>();
        const isBuildingBasis = category.basis_entitas === "bangunan_rumah_tertaut_kk" || category.basis_entitas === "bangunan_rumah_semua";
        let isCheckboxField = false;

        const addHouseholdValue = (householdId: string, value: unknown) => {
          if (value === null || value === undefined || value === "") return;
          const values = valuesByHousehold.get(householdId) ?? [];
          values.push(value);
          valuesByHousehold.set(householdId, values);
        };

        if (category.kode === "pbb") {
          const { data, error } = await supabase
            .from("rekap_pbb")
            .select("kartu_keluarga_id,status_pembayaran,sisa_tunggakan")
            .eq("desa_id", desaId)
            .eq("tahun_pajak", Number(administrationLayerPeriod));
          if (error) throw new Error(error.message);
          (data ?? []).forEach((row) => {
            addHouseholdValue(String(row.kartu_keluarga_id), row.status_pembayaran);
          });
        } else {
          let query = supabase
            .from("data_administrasi")
            .select("kartu_keluarga_id,penduduk_id,bangunan_id,periode,nilai,status_verifikasi")
            .eq("desa_id", desaId)
            .eq("kategori_id", category.id)
            .neq("status_verifikasi", "diarsipkan");
          if (category.berkala) query = query.eq("periode", administrationLayerPeriod);
          const { data, error } = await query;
          if (error) throw new Error(error.message);
          const fieldResult = fieldKey
            ? await supabase.from("field_kategori_administrasi")
              .select("jenis_data")
              .eq("desa_id", desaId)
              .eq("kategori_id", category.id)
              .eq("kunci", fieldKey)
              .maybeSingle()
            : { data: null, error: null };
          if (fieldResult.error) throw new Error(fieldResult.error.message);
          isCheckboxField = fieldResult.data?.jenis_data === "checkbox";

          if (isBuildingBasis) {
            (data ?? []).forEach((row) => {
              if (!row.bangunan_id || !fieldKey) return;
              const buildingId = String(row.bangunan_id);
              const value = (row.nilai as Record<string, unknown> | null)?.[fieldKey];
              if (isCheckboxField) {
                if (typeof value !== "boolean") return;
                recordedBuildingIds.add(buildingId);
              } else if (value === null || value === undefined || value === "") {
                return;
              }
              const current = valuesByBuilding.get(buildingId) ?? [];
              if (value !== null && value !== undefined && value !== "") current.push(value);
              valuesByBuilding.set(buildingId, current);
            });
          } else if (category.basis_entitas === "kartu_keluarga") {
            (data ?? []).forEach((row) => {
              if (!row.kartu_keluarga_id || !fieldKey) return;
              const householdId = String(row.kartu_keluarga_id);
              const value = (row.nilai as Record<string, unknown> | null)?.[fieldKey];
              if (isCheckboxField) {
                if (typeof value !== "boolean") return;
                recordedHouseholdIds.add(householdId);
              }
              addHouseholdValue(householdId, value);
            });
          } else {
            const valuesByResident = new Map<string, unknown[]>();
            const recordedResidentIds = new Set<string>();
            (data ?? []).forEach((row) => {
              if (!row.penduduk_id || !fieldKey) return;
              const value = (row.nilai as Record<string, unknown> | null)?.[fieldKey];
              if (isCheckboxField) {
                if (typeof value !== "boolean") return;
                recordedResidentIds.add(String(row.penduduk_id));
              } else if (value === null || value === undefined || value === "") {
                return;
              }
              const key = String(row.penduduk_id);
              const values = valuesByResident.get(key) ?? [];
              values.push(value);
              valuesByResident.set(key, values);
            });
            const residentIds = [...valuesByResident.keys()];
            if (residentIds.length) {
              const [memberResult, headResult] = await Promise.all([
                supabase.from("anggota_keluarga")
                  .select("penduduk_id,kartu_keluarga_id")
                  .eq("desa_id", desaId)
                  .eq("status_anggota", "aktif")
                  .is("tanggal_akhir", null)
                  .in("penduduk_id", residentIds),
                supabase.from("kartu_keluarga")
                  .select("id,kepala_keluarga_id")
                  .eq("desa_id", desaId)
                  .eq("status_kk", "aktif")
                  .in("kepala_keluarga_id", residentIds),
              ]);
              if (memberResult.error) throw new Error(memberResult.error.message);
              if (headResult.error) throw new Error(headResult.error.message);
              (memberResult.data ?? []).forEach((link) => {
                const residentId = String(link.penduduk_id);
                const householdId = String(link.kartu_keluarga_id);
                const values = valuesByResident.get(residentId) ?? [];
                values.forEach((value) => addHouseholdValue(householdId, value));
                if (recordedResidentIds.has(residentId)) recordedHouseholdIds.add(householdId);
              });
              (headResult.data ?? []).forEach((household) => {
                const residentId = String(household.kepala_keluarga_id);
                const values = valuesByResident.get(residentId) ?? [];
                values.forEach((value) => addHouseholdValue(String(household.id), value));
                if (recordedResidentIds.has(residentId)) recordedHouseholdIds.add(String(household.id));
              });
            }
          }
        }

        const [{ data: relations, error: relationError }, activeHouseholdRows] = await Promise.all([
          supabase.from("bangunan_rumah_kartu_keluarga")
            .select("bangunan_id,kartu_keluarga_id")
            .eq("desa_id", desaId)
            .is("berlaku_sampai", null)
            .limit(8000),
          readMapPages<{ id: string }>((from, to) => supabase.from("kartu_keluarga")
            .select("id")
            .eq("desa_id", desaId)
            .eq("status_kk", "aktif")
            .order("id", { ascending: true })
            .range(from, to) as unknown as PromiseLike<MapPageResult<{ id: string }>>),
        ]);
        if (relationError) throw new Error(relationError.message);

        const activeHouseholdIds = new Set(activeHouseholdRows.map((row) => row.id));
        const activeLinkedBuildingIds = new Set<string>();
        const buildingValues = new Map<string, unknown[]>(valuesByBuilding);
        const buildingsWithRecordedValue = new Set<string>(recordedBuildingIds);
        if (!isBuildingBasis) {
          (relations ?? []).forEach((relation) => {
            const householdId = String(relation.kartu_keluarga_id);
            const key = String(relation.bangunan_id);
            if (!activeHouseholdIds.has(householdId)) return;
            activeLinkedBuildingIds.add(key);
            if (recordedHouseholdIds.has(householdId)) buildingsWithRecordedValue.add(key);
            const householdValues = valuesByHousehold.get(householdId) ?? [];
            if (!householdValues.length) return;
            const current = buildingValues.get(key) ?? [];
            current.push(...householdValues);
            buildingValues.set(key, current);
          });
        } else {
          (relations ?? []).forEach((relation) => {
            if (activeHouseholdIds.has(String(relation.kartu_keluarga_id))) activeLinkedBuildingIds.add(String(relation.bangunan_id));
          });
          if (category.basis_entitas === "bangunan_rumah_tertaut_kk") {
            for (const buildingId of Array.from(buildingValues.keys())) {
              if (!activeLinkedBuildingIds.has(buildingId)) {
                buildingValues.delete(buildingId);
                buildingsWithRecordedValue.delete(buildingId);
              }
            }
          }
        }

        const sameValue = (left: unknown, right: unknown) => {
          if (typeof left === "boolean" || typeof right === "boolean") return left === right;
          return String(left) === String(right);
        };
        const rankedRules = category.kode === "pbb"
          ? [...rules].sort((left, right) => {
            const rank = (value: unknown) => value === "belum_bayar" ? 3 : value === "sebagian" ? 2 : value === "lunas" ? 1 : 0;
            return rank(right.value) - rank(left.value);
          })
          : rules;
        const nextColors: Record<string, string> = {};
        buildings.forEach((building) => {
          if (category.basis_entitas === "bangunan_rumah_tertaut_kk" && !activeLinkedBuildingIds.has(building.id)) return;
          const values = buildingValues.get(building.id) ?? [];
          if (isBuildingBasis && isCheckboxField) {
            // Checkbox semantics are binary across every eligible house:
            // true = checked, false = unchecked or no saved record yet.
            const checkboxValue = values.some((value) => value === true);
            const matchedRule = rankedRules.find((rule) => sameValue(checkboxValue, rule.value));
            nextColors[building.id] = matchedRule?.color ?? fallbackColor;
            return;
          }
          const matchedRule = rankedRules.find((rule) => values.some((value) => sameValue(value, rule.value)));
          const hasRecordedCheckbox = buildingsWithRecordedValue.has(building.id);
          nextColors[building.id] = matchedRule?.color
            ?? (isCheckboxField && !hasRecordedCheckbox ? notRecordedColor : fallbackColor);
        });

        if (active) setAdministrationBuildingColors(nextColors);
      } catch (loadError) {
        if (active) {
          setAdministrationBuildingColors({});
          setAdministrationLayerError(loadError instanceof Error ? loadError.message : "Layer administrasi gagal dimuat.");
        }
      } finally {
        if (active) setAdministrationLayerLoading(false);
      }
    };

    void Promise.resolve().then(() => { void loadStyles(); });
    return () => { active = false; };
  }, [selectedAdministrationCategoryId, administrationMapCategories, administrationLayerPeriod, desaId, supabase, buildings]);

  const loadDemographicStatistics = useCallback(async () => {
    const { data, error } = await supabase
      .from("statistik_demografi")
      .select("id,nama,basis_entitas,warna_tidak_terklasifikasi")
      .eq("desa_id", desaId)
      .eq("aktif", true)
      .eq("tampil_di_peta", true)
      .order("urutan", { ascending: true });
    if (error) {
      setDemographicStatistics([]);
      setSelectedDemographicStatisticId("");
      setDemographicLayerError(
        error.code === "42P01" || error.code === "PGRST205"
          ? "Tabel statistik demografi belum tersedia. Terapkan migrasi statistik demografi pada Supabase terlebih dahulu."
          : "Daftar statistik demografi tidak dapat dimuat: " + error.message
      );
      return;
    }
    const rows = (data ?? []) as unknown as DemographicStatistic[];
    setDemographicStatistics(rows);
    setSelectedDemographicStatisticId((current) => rows.some((item) => item.id === current) ? current : "");
    setDemographicLayerError("");
  }, [desaId, supabase]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) void loadDemographicStatistics(); });
    return () => { active = false; };
  }, [loadDemographicStatistics]);

  useEffect(() => {
    if (!selectedDemographicStatisticId) {
      let active = true;
      void Promise.resolve().then(() => {
        if (!active) return;
        setDemographicBuildingColors({});
        setDemographicMapGroups([]);
        setDemographicGroupCounts({});
        setDemographicUnclassifiedCount(0);
        setDemographicTotalEntities(0);
        setDemographicLayerLoading(false);
      });
      return () => { active = false; };
    }
    let active = true;
    const loadDemographicStyles = async () => {
      const statistic = demographicStatistics.find((item) => item.id === selectedDemographicStatisticId);
      if (!statistic) return;
      setDemographicLayerLoading(true);
      setDemographicLayerError("");
      try {
        const { data: groupData, error: groupError } = await supabase
          .from("statistik_demografi_kategori")
          .select("id,nama,warna,urutan,aturan")
          .eq("desa_id", desaId)
          .eq("statistik_id", statistic.id)
          .order("urutan", { ascending: true });
        if (groupError) throw new Error(groupError.message);
        const groups = (groupData ?? []) as unknown as DemographicGroup[];

        const [residentRows, householdRows, memberRows, buildingLinks] = await Promise.all([
          readMapPages<DemographicResident>((from, to) => supabase
            .from("penduduk")
            .select("id,nik,nomor_kartu_keluarga,dibuat_pada,diperbarui_pada,tempat_lahir,tanggal_lahir,jenis_kelamin,agama,status_perkawinan,pekerjaan,pendidikan_terakhir,kewarganegaraan,golongan_darah,alamat,rt,rw,dusun,nomor_telepon,email,status_penduduk,tanggal_pindah,tanggal_meninggal,nama_ayah,nama_ibu")
            .eq("desa_id", desaId)
            .range(from, to) as unknown as PromiseLike<MapPageResult<DemographicResident>>),
          readMapPages<DemographicHousehold>((from, to) => supabase
            .from("kartu_keluarga")
            .select("id,nomor_kk,wilayah_id,dibuat_pada,diperbarui_pada,kepala_keluarga_id,alamat,rt,rw,dusun,tanggal_terbit,perlu_verifikasi,catatan_verifikasi,status_kk")
            .eq("desa_id", desaId)
            .range(from, to) as unknown as PromiseLike<MapPageResult<DemographicHousehold>>),
          readMapPages<DemographicMember>((from, to) => supabase
            .from("anggota_keluarga")
            .select("penduduk_id,kartu_keluarga_id,hubungan_keluarga,nomor_urut,tanggal_mulai,tanggal_akhir,status_anggota,dibuat_pada")
            .eq("desa_id", desaId)
            .range(from, to) as unknown as PromiseLike<MapPageResult<DemographicMember>>),
          readMapPages<DemographicBuildingLink>((from, to) => supabase
            .from("bangunan_rumah_kartu_keluarga")
            .select("bangunan_id,kartu_keluarga_id")
            .eq("desa_id", desaId)
            .is("berlaku_sampai", null)
            .range(from, to) as unknown as PromiseLike<MapPageResult<DemographicBuildingLink>>),
        ]);

        const result = calculateDemographicMap(
          statistic,
          groups,
          residentRows,
          householdRows,
          memberRows,
          buildingLinks,
          buildings as DemographicBuilding[],
        );
        const colors = { ...result.buildingColors };
        buildings.forEach((building) => {
          if (!colors[building.id]) colors[building.id] = statistic.warna_tidak_terklasifikasi;
        });
        if (active) {
          setDemographicBuildingColors(colors);
          setDemographicMapGroups(groups);
          setDemographicGroupCounts(result.groupCounts);
          setDemographicUnclassifiedCount(result.unclassifiedCount);
          setDemographicTotalEntities(result.totalEntities);
        }
      } catch (loadError) {
        if (active) {
          setDemographicBuildingColors({});
          setDemographicLayerError(loadError instanceof Error ? loadError.message : "Perhitungan statistik demografi gagal.");
        }
      } finally {
        if (active) setDemographicLayerLoading(false);
      }
    };
    void loadDemographicStyles();
    return () => { active = false; };
  }, [selectedDemographicStatisticId, demographicStatistics, desaId, supabase, buildings]);

  const loadLayers = useCallback(async () => {
    const legacyColumns = "id,kode_layer,nama,jenis_fitur,tipe_geometri,warna_garis,warna_area,ketebalan_garis,opasitas_area,urutan,terlihat,bawaan";
    const roadColumns = legacyColumns + ",parent_layer_id,lebar_jalan_m,warna_garis_tengah,ketebalan_garis_tengah,jenis_garis_tengah,kapasitas_smp_jam";
    const styleColumns = roadColumns + ",jenis_garis,ujung_garis,kapasitas_nilai,kapasitas_satuan";
    const extendedColumns = styleColumns + ",ukuran_teks,tebal_teks";
    let rawData: unknown = null;
    let queryError: { code?: string; message: string } | null = null;
    const readLayerRows = async (columns: string) => {
      const rows: MapLayer[] = [];
      for (let from = 0; ; from += 1000) {
        const result = await supabase
          .from("peta_layer")
          .select(columns)
          .eq("desa_id", desaId)
          .order("urutan", { ascending: false })
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (result.error) return { data: null as MapLayer[] | null, error: result.error };
        const batch = (result.data ?? []) as unknown as MapLayer[];
        rows.push(...batch);
        if (batch.length < 1000) break;
      }
      return { data: rows, error: null };
    };

    const extendedResult = await readLayerRows(extendedColumns);
    rawData = extendedResult.data;
    queryError = extendedResult.error;

    if (queryError && /ukuran_teks|tebal_teks/i.test(queryError.message)) {
      setTextLayerSchemaAvailable(false);
      const fallback = await readLayerRows(styleColumns);
      rawData = fallback.data;
      queryError = fallback.error;
      if (queryError && /(jenis_garis|ujung_garis|kapasitas_nilai|kapasitas_satuan)/i.test(queryError.message)) {
        const legacyFallback = await readLayerRows(roadColumns);
        rawData = legacyFallback.data;
        queryError = legacyFallback.error;
      }
    } else if (!queryError) {
      setTextLayerSchemaAvailable(true);
    }

    if (queryError && /(parent_layer_id|lebar_jalan_m|warna_garis_tengah|ketebalan_garis_tengah|jenis_garis_tengah|kapasitas_smp_jam)/i.test(queryError.message)) {
      setRoadLayerSchemaAvailable(false);
      const fallback = await readLayerRows(legacyColumns);
      rawData = fallback.data;
      queryError = fallback.error;
    } else if (!queryError) {
      setRoadLayerSchemaAvailable(true);
    }

    if (queryError) {
      setLayers([]);
      setLayerVisibility({});
      setLayerLoadError(queryError.message);
      setElementsSchemaMissing(queryError.code === "42P01" || queryError.code === "PGRST205" || /peta_layer.*(not exist|schema cache)/i.test(queryError.message));
      return;
    }

    const rows = ((rawData ?? []) as MapLayer[]).map((row) => ({
      ...row,
      parent_layer_id: row.parent_layer_id ?? null,
      lebar_jalan_m: Number(row.lebar_jalan_m ?? 4),
      warna_garis_tengah: row.warna_garis_tengah ?? "#ffffff",
      ketebalan_garis_tengah: Number(row.ketebalan_garis_tengah ?? 1.5),
      jenis_garis_tengah: row.jenis_garis_tengah ?? "putus_putus",
      jenis_garis: row.jenis_garis ?? "menerus",
      ujung_garis: row.ujung_garis ?? "bulat",
      kapasitas_nilai: row.kapasitas_nilai ?? null,
      kapasitas_satuan: row.kapasitas_satuan ?? null,
      kapasitas_smp_jam: row.kapasitas_smp_jam ?? null,
      ukuran_teks: row.ukuran_teks ?? 13,
      tebal_teks: row.tebal_teks ?? false,
    }));
    setLayers(rows);
    setLayerVisibility(Object.fromEntries(rows.map((row) => [row.id, row.terlihat])));
    setLayerLoadError("");
    setElementsSchemaMissing(false);
  }, [desaId, supabase]);

  const loadBuildingBlocks = useCallback(async () => {
    const styled = await supabase
      .from("bangunan_blok")
      .select("id,nama,urutan,terlihat,bawaan,warna_garis,warna_area,ketebalan_garis,opasitas_area,kapasitas_default,kapasitas_satuan_default")
      .eq("desa_id", desaId)
      .order("urutan", { ascending: true })
      .order("nama", { ascending: true });
    let data = styled.data as unknown as BuildingBlock[] | null;
    let error = styled.error;
    let styleAvailable = !error;
    if (error && /(warna_garis|warna_area|ketebalan_garis|opasitas_area|kapasitas_default|kapasitas_satuan_default)/i.test(error.message)) {
      const base = await supabase.from("bangunan_blok")
        .select("id,nama,urutan,terlihat,bawaan")
        .eq("desa_id", desaId)
        .order("urutan", { ascending: true })
        .order("nama", { ascending: true });
      data = base.data as unknown as BuildingBlock[] | null;
      error = base.error;
      styleAvailable = false;
    }
    if (error) {
      setBuildingBlocksSchemaAvailable(false);
      setBuildingBlockStyleSchemaAvailable(false);
      setBuildingBlocks([]);
      setSelectedBuildingBlockId("");
      return;
    }
    const rows = data ?? [];
    setBuildingBlocks(rows);
    setBuildingBlocksSchemaAvailable(true);
    setBuildingBlockStyleSchemaAvailable(styleAvailable);
    setSelectedBuildingBlockId((current) => rows.some((block) => block.id === current && block.terlihat)
      ? current
      : rows.find((block) => block.bawaan && block.terlihat)?.id ?? rows.find((block) => block.terlihat)?.id ?? "");
  }, [desaId, supabase]);

  useEffect(() => {
    const block = buildingBlocks.find((item) => item.id === selectedBuildingBlockId);
    if (!block) return;
    setBuildingBlockStyleDraft({
      warna_garis: block.warna_garis ?? "#263238",
      warna_area: block.warna_area ?? "#36a77a",
      ketebalan_garis: String(block.ketebalan_garis ?? 2.5),
      opasitas_area: String(Math.round((block.opasitas_area ?? 0.18) * 100)),
      kapasitas_default: block.kapasitas_default == null ? "" : String(block.kapasitas_default),
      kapasitas_satuan_default: block.kapasitas_satuan_default ?? "",
    });
  }, [buildingBlocks, selectedBuildingBlockId]);

  const loadElements = useCallback(async () => {
    const fullColumns = "id,layer_id,jenis_fitur,nama,keterangan,bentuk_geojson,warna_garis,warna_area,ketebalan_garis,opasitas_area,centerline_geojson,lebar_jalan_m,warna_garis_tengah,ketebalan_garis_tengah,jenis_garis_tengah,kapasitas_smp_jam,jenis_garis,ujung_garis,kategori_bidang,nomor_bidang,pemilik_nama,riwayat_kepemilikan,atribut_bidang,kapasitas_nilai,kapasitas_satuan";
    const roadColumns = "id,layer_id,jenis_fitur,nama,keterangan,bentuk_geojson,warna_garis,warna_area,ketebalan_garis,opasitas_area,centerline_geojson,lebar_jalan_m,warna_garis_tengah,ketebalan_garis_tengah,jenis_garis_tengah,kapasitas_smp_jam";
    const legacyColumns = "id,layer_id,jenis_fitur,nama,keterangan,bentuk_geojson,warna_garis,warna_area,ketebalan_garis,opasitas_area";
    const fullResult = await supabase.from("peta_elemen")
      .select(fullColumns)
      .eq("desa_id", desaId)
      .order("dibuat_pada", { ascending: false })
      .limit(3000);
    const needsStyleFallback = Boolean(fullResult.error && /(jenis_garis|ujung_garis|kategori_bidang|nomor_bidang|pemilik_nama|riwayat_kepemilikan|atribut_bidang|kapasitas_nilai|kapasitas_satuan)/i.test(fullResult.error.message));
    if (needsStyleFallback) {
      const roadResult = await supabase.from("peta_elemen")
        .select(roadColumns)
        .eq("desa_id", desaId)
        .order("dibuat_pada", { ascending: false })
        .limit(3000);
      if (!roadResult.error) {
        setRoadElementSchemaAvailable(true);
        setElements((roadResult.data ?? []) as unknown as MapElement[]);
        setElementsSchemaMissing(false);
        return;
      }
    }
    const needsRoadFallback = Boolean(fullResult.error && /(centerline_geojson|lebar_jalan_m|warna_garis_tengah|ketebalan_garis_tengah|jenis_garis_tengah|kapasitas_smp_jam)/i.test(fullResult.error.message));
    if (needsRoadFallback || needsStyleFallback) {
      setRoadElementSchemaAvailable(false);
      const legacyResult = await supabase.from("peta_elemen")
        .select(legacyColumns)
        .eq("desa_id", desaId)
        .order("dibuat_pada", { ascending: false })
        .limit(3000);
      if (legacyResult.error) {
        const missing = legacyResult.error.code === "42P01" || legacyResult.error.code === "PGRST205" || /peta_elemen.*(not exist|schema cache)/i.test(legacyResult.error.message);
        setElementsSchemaMissing(missing);
        setElements([]);
        return;
      }
      setElements((legacyResult.data ?? []) as unknown as MapElement[]);
      setElementsSchemaMissing(false);
      return;
    }
    if (fullResult.error) {
      const missing = fullResult.error.code === "42P01" || fullResult.error.code === "PGRST205" || /peta_elemen.*(not exist|schema cache)/i.test(fullResult.error.message);
      setElementsSchemaMissing(missing);
      setElements([]);
      return;
    }
    setRoadElementSchemaAvailable(true);
    setElements((fullResult.data ?? []) as unknown as MapElement[]);
    setElementsSchemaMissing(false);
  }, [desaId, supabase]);

  const loadGeometryStatistics = useCallback(async () => {
    setGeometryStatisticsLoading(true);
    setGeometryStatisticsError("");
    try {
      const rows = await readMapPages<GeometryStatsElement>((from, to) => supabase
        .from("peta_elemen")
        .select("id,layer_id,jenis_fitur,bentuk_geojson,centerline_geojson")
        .eq("desa_id", desaId)
        .order("id", { ascending: true })
        .range(from, to) as unknown as PromiseLike<MapPageResult<GeometryStatsElement>>);
      setGeometryStatisticsElements(rows);
    } catch (error) {
      setGeometryStatisticsError(error instanceof Error ? error.message : "Data geometri tidak berhasil dimuat.");
    } finally {
      setGeometryStatisticsLoading(false);
    }
  }, [desaId, supabase]);


  const loadRoadMaintenance = useCallback(async () => {
    const baseSelection = "id,ruas_id,jenis_kebutuhan,status,prioritas,garis_geojson,panjang_meter,keterangan,dibuat_pada";
    const withColor = await supabase
      .from("peta_jalan_kebutuhan")
      .select(baseSelection + ",warna")
      .eq("desa_id", desaId)
      .order("dibuat_pada", { ascending: false })
      .limit(3000);

    if (withColor.error && /warna|column/i.test(withColor.error.message)) {
      const legacy = await supabase
        .from("peta_jalan_kebutuhan")
        .select(baseSelection)
        .eq("desa_id", desaId)
        .order("dibuat_pada", { ascending: false })
        .limit(3000);
      if (legacy.error) {
        setRoadMaintenanceSchemaAvailable(false);
        setRoadMaintenanceColorSchemaAvailable(false);
        setRoadMaintenanceRecords([]);
        return;
      }
      setRoadMaintenanceSchemaAvailable(true);
      setRoadMaintenanceColorSchemaAvailable(false);
      setRoadMaintenanceRecords((legacy.data ?? []) as unknown as RoadMaintenanceRecord[]);
      return;
    }

    if (withColor.error) {
      setRoadMaintenanceSchemaAvailable(false);
      setRoadMaintenanceColorSchemaAvailable(false);
      setRoadMaintenanceRecords([]);
      return;
    }
    setRoadMaintenanceSchemaAvailable(true);
    setRoadMaintenanceColorSchemaAvailable(true);
    setRoadMaintenanceRecords((withColor.data ?? []) as unknown as RoadMaintenanceRecord[]);
  }, [desaId, supabase]);


  const loadRoadNetworkNodes = useCallback(async () => {
    const { data, error } = await supabase
      .from("peta_jalan_node")
      .select("id,posisi_geojson,jenis_node,jumlah_ruas")
      .eq("desa_id", desaId);
    if (error) {
      setRoadNetworkSchemaAvailable(false);
      setRoadNetworkNodes([]);
      return;
    }
    setRoadNetworkSchemaAvailable(true);
    setRoadNetworkNodes((data ?? []) as unknown as RoadNetworkNode[]);
  }, [desaId, supabase]);

  const loadBuildings = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setLoadError("");
    setSchemaMissing(false);
    const columns = "id,kode_bangunan,alamat,rt,rw,dusun,bentuk_geojson,status_verifikasi,catatan,layer_id,blok_id,warna_garis,warna_area,ketebalan_garis,opasitas_area,jenis_bangunan,nama_bangunan,fungsi_bangunan,pemilik_nama,kapasitas_nilai,kapasitas_satuan,detail_bangunan,riwayat_kepemilikan,dibuat_pada,diperbarui_pada";
    const initialResult = await supabase
      .from("bangunan_rumah")
      .select(columns)
      .eq("desa_id", desaId)
      .order("dibuat_pada", { ascending: false })
      .limit(1500);
    let buildingRows = initialResult.data as unknown as Building[] | null;
    let buildingLoadError = initialResult.error;
    if (buildingLoadError && /blok_id/i.test(buildingLoadError.message)) {
      const legacy = await supabase.from("bangunan_rumah")
        .select(columns.replace(",blok_id", ""))
        .eq("desa_id", desaId)
        .order("dibuat_pada", { ascending: false })
        .limit(1500);
      buildingRows = legacy.data as unknown as Building[] | null;
      buildingLoadError = legacy.error;
    }
    if (buildingLoadError) {
      const missing = buildingLoadError.code === "42P01" || buildingLoadError.code === "PGRST205" || /bangunan_rumah.*(not exist|schema cache)/i.test(buildingLoadError.message);
      setSchemaMissing(missing);
      setLoadError(buildingLoadError.message);
      setBuildings([]);
    } else {
      setBuildings(buildingRows ?? []);
    }
    setLoading(false);
    setRefreshing(false);
  }, [desaId, supabase]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadLayers();
        void loadBuildingBlocks();
        void loadElements();
        void loadRoadNetworkNodes();
      }
    });
    return () => { active = false; };
  }, [loadBuildingBlocks, loadElements, loadLayers, loadRoadNetworkNodes]);

  useEffect(() => { void loadBuildings(); }, [loadBuildings]);

  const loadHouseholds = useCallback(async (buildingId: string) => {
    setHouseholdsLoading(true);
    setHouseholdError("");
    const relationResult = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .select("id,kartu_keluarga_id")
      .eq("desa_id", desaId)
      .eq("bangunan_id", buildingId)
      .is("berlaku_sampai", null);
    if (relationResult.error) {
      setHouseholdError(relationResult.error.message);
      setHouseholdLinks([]);
      setHouseholds([]);
      setHouseholdsLoading(false);
      return;
    }
    const links = (relationResult.data ?? []) as HouseholdLink[];
    setHouseholdLinks(links);
    if (links.length === 0) {
      setHouseholds([]);
      setHouseholdsLoading(false);
      return;
    }
    const ids = links.map((link) => link.kartu_keluarga_id);
    const familyResult = await supabase
      .from("kartu_keluarga")
      .select("id,nomor_kk,alamat_wilayah,alamat,rt,rw,dusun,tanggal_terbit,kepala_keluarga:penduduk!kartu_keluarga_kepala_keluarga_id_fkey(id,nik,nama_lengkap,jenis_kelamin,tempat_lahir,tanggal_lahir,agama,status_perkawinan,pekerjaan,pendidikan_terakhir,kewarganegaraan,alamat,rt,rw,dusun,nomor_telepon,email,status_penduduk),anggota_keluarga(id,hubungan_keluarga,nomor_urut,status_anggota,penduduk(id,nik,nama_lengkap,jenis_kelamin,tempat_lahir,tanggal_lahir,agama,status_perkawinan,pekerjaan,pendidikan_terakhir,kewarganegaraan,alamat,rt,rw,dusun,nomor_telepon,email,status_penduduk))")
      .eq("desa_id", desaId)
      .in("id", ids)
      .eq("anggota_keluarga.status_anggota", "aktif")
      .is("anggota_keluarga.tanggal_akhir", null);
    if (familyResult.error) {
      setHouseholdError(familyResult.error.message);
      setHouseholds([]);
    } else {
      const nextHouseholds = (familyResult.data ?? []) as unknown as Household[];
      setHouseholds(nextHouseholds);
      setSelectedProfile((current) => {
        if (!current) return current;
        for (const household of nextHouseholds) {
          if (household.kepala_keluarga?.id === current.id) {
            return household.kepala_keluarga;
          }
          const member = household.anggota_keluarga.find(
            (item) => item.penduduk?.id === current.id,
          )?.penduduk;
          if (member) return member;
        }
        return current;
      });
    }
    setHouseholdsLoading(false);
  }, [desaId, supabase]);

  const loadBuildingHouseholdHeads = useCallback(async () => {
    const { data: activeLinks, error: linkError } = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .select("bangunan_id,kartu_keluarga_id")
      .eq("desa_id", desaId)
      .is("berlaku_sampai", null)
      .limit(6000);
    if (linkError || !activeLinks?.length) {
      setBuildingHouseholdHeads({});
      setBuildingHouseholdTerritories({});
      return;
    }
    const householdIds = [...new Set(activeLinks.map((item) => String(item.kartu_keluarga_id)))];
    const { data: rows, error } = await supabase
      .from("kartu_keluarga")
      .select("id,rt,rw,dusun,kepala_keluarga:penduduk!kartu_keluarga_kepala_keluarga_id_fkey(nama_lengkap,dusun,rt,rw)")
      .eq("desa_id", desaId)
      .eq("status_kk", "aktif")
      .in("id", householdIds);
    if (error) return;
    const names = new Map<string, string>();
    const territories = new Map<string, HouseholdTerritory>();
    (rows ?? []).forEach((row) => {
      const head = row.kepala_keluarga as unknown as {
        nama_lengkap?: string;
        dusun?: string | null;
        rt?: string | null;
        rw?: string | null;
      } | null;
      names.set(String(row.id), head?.nama_lengkap ?? "Kepala keluarga belum ditentukan");
      territories.set(String(row.id), {
        dusun: row.dusun?.trim() || head?.dusun?.trim() || null,
        rt: row.rt?.trim() || head?.rt?.trim() || null,
        rw: row.rw?.trim() || head?.rw?.trim() || null,
      });
    });
    const next: Record<string, string[]> = {};
    const nextTerritories: Record<string, HouseholdTerritory[]> = {};
    activeLinks.forEach((link) => {
      const householdId = String(link.kartu_keluarga_id);
      const name = names.get(householdId);
      const key = String(link.bangunan_id);
      if (name) {
        if (!next[key]) next[key] = [];
        if (!next[key].includes(name)) next[key].push(name);
      }
      const territory = territories.get(householdId);
      if (territory && (territory.dusun || territory.rt || territory.rw)) {
        if (!nextTerritories[key]) nextTerritories[key] = [];
        if (!nextTerritories[key].some((item) =>
          item.dusun === territory.dusun && item.rt === territory.rt && item.rw === territory.rw
        )) nextTerritories[key].push(territory);
      }
    });
    setBuildingHouseholdHeads(next);
    setBuildingHouseholdTerritories(nextTerritories);
  }, [desaId, supabase]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadRoadMaintenance();
    });
    return () => { active = false; };
  }, [loadRoadMaintenance]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadBuildingHouseholdHeads();
    });
    return () => { active = false; };
  }, [loadBuildingHouseholdHeads]);

  useEffect(() => {
    if (!selectedBuildingId) return;
    const selected = buildings.find((item) => item.id === selectedBuildingId);
    if (selected?.jenis_bangunan !== "rumah_tinggal") return;
    const buildingId = selectedBuildingId;
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      await loadHouseholds(buildingId);
    });
    return () => { active = false; };
  }, [buildings, loadHouseholds, selectedBuildingId]);

  useEffect(() => {
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        if (!active) return;
        void loadBuildings(true);
        void loadBuildingHouseholdHeads();
        if (selectedBuildingId) void loadHouseholds(selectedBuildingId);
      }, 220);
    };

    const channel = supabase
      .channel("population-map-sync:" + desaId)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "peta_elemen", filter: "desa_id=eq." + desaId },
        () => { void loadElements(); void loadRoadNetworkNodes(); },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "peta_jalan_node", filter: "desa_id=eq." + desaId },
        () => { void loadRoadNetworkNodes(); },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "penduduk", filter: "desa_id=eq." + desaId },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "kartu_keluarga", filter: "desa_id=eq." + desaId },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "anggota_keluarga", filter: "desa_id=eq." + desaId },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bangunan_rumah", filter: "desa_id=eq." + desaId },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bangunan_rumah_kartu_keluarga", filter: "desa_id=eq." + desaId },
        scheduleRefresh,
      )
      .subscribe((status) => {
        if (active && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) {
          console.warn("[population-map-realtime]", status);
        }
      });

    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [
    desaId,
    selectedBuildingId,
    supabase,
    loadBuildings,
    loadBuildingHouseholdHeads,
    loadHouseholds,
    loadElements,
    loadRoadNetworkNodes,
  ]);
  const territoryEntries = useMemo(
    () => buildings.flatMap((building) => {
      const linkedTerritories = buildingHouseholdTerritories[building.id] ?? [];
      const source = linkedTerritories.length > 0
        ? linkedTerritories
        : [{ dusun: building.dusun, rt: building.rt, rw: building.rw }];
      return source.filter((item) => item.dusun || item.rt || item.rw);
    }),
    [buildings, buildingHouseholdTerritories],
  );
  const dusunOptions = useMemo(() => {
    const unique = new Map<string, string>();
    territoryEntries.forEach((item) => {
      const label = item.dusun?.trim();
      const key = normalizeTerritoryValue(label);
      if (label && key && !unique.has(key)) unique.set(key, label);
    });
    return [...unique.values()].sort(compareDusunNames);
  }, [territoryEntries]);
  const rtOptions = useMemo(() => {
    const unique = new Map<string, string>();
    territoryEntries
      .filter((item) => !filterDusun || normalizeTerritoryValue(item.dusun) === normalizeTerritoryValue(filterDusun))
      .forEach((item) => {
        const label = item.rt?.trim();
        if (label && !unique.has(normalizeTerritoryValue(label))) unique.set(normalizeTerritoryValue(label), label);
      });
    return [...unique.values()].sort((left, right) => left.localeCompare(right, "id-ID", { numeric: true }));
  }, [filterDusun, territoryEntries]);
  const rwOptions = useMemo(() => {
    const unique = new Map<string, string>();
    territoryEntries
      .filter((item) =>
        (!filterDusun || normalizeTerritoryValue(item.dusun) === normalizeTerritoryValue(filterDusun)) &&
        (filterRTs.length === 0 || filterRTs.some((rt) => normalizeTerritoryValue(rt) === normalizeTerritoryValue(item.rt)))
      )
      .forEach((item) => {
        const label = item.rw?.trim();
        if (label && !unique.has(normalizeTerritoryValue(label))) unique.set(normalizeTerritoryValue(label), label);
      });
    return [...unique.values()].sort((left, right) => left.localeCompare(right, "id-ID", { numeric: true }));
  }, [filterDusun, filterRTs, territoryEntries]);

  const hasResidentNameFilter = residentNameTerms.length > 0;
  const visibleBuildings = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id-ID");
    const matchedByName = hasResidentNameFilter ? new Set(residentMatchedBuildingIds ?? []) : null;
    const matchedByAge = hasHeadAgeFilter ? new Set(headAgeMatchedBuildingIds ?? []) : null;
    return buildings.filter((building) => {
      if (!isRenderableBuildingGeometry(building.bentuk_geojson)) return false;
      const matchesSearch = !term || [
        building.kode_bangunan, building.alamat, building.rt, building.rw, building.dusun,
      ].some((value) => String(value ?? "").toLocaleLowerCase("id-ID").includes(term));
      const matchesName = matchedByName === null || matchedByName.has(building.id);
      const matchesAge = matchedByAge === null || matchedByAge.has(building.id);
      const linkedTerritories = buildingHouseholdTerritories[building.id] ?? [];
      const territories = linkedTerritories.length > 0
        ? linkedTerritories
        : [{ dusun: building.dusun, rt: building.rt, rw: building.rw }];
      const matchesTerritory = territories.some((territory) =>
        (!filterDusun || normalizeTerritoryValue(territory.dusun) === normalizeTerritoryValue(filterDusun)) &&
        (filterRTs.length === 0 || filterRTs.some((rt) =>
          normalizeTerritoryValue(rt) === normalizeTerritoryValue(territory.rt)
        )) &&
        (!filterRw || normalizeTerritoryValue(territory.rw) === normalizeTerritoryValue(filterRw))
      );
      return matchesSearch && matchesName && matchesAge && matchesTerritory;
    });
  }, [
    buildings, buildingHouseholdTerritories, filterDusun, filterRTs, filterRw,
    hasHeadAgeFilter, hasResidentNameFilter, headAgeMatchedBuildingIds,
    residentMatchedBuildingIds, search,
  ]);

  const hasBuildingSearchFilter = Boolean(
    search.trim() || hasResidentNameFilter || hasHeadAgeFilter || filterDusun || filterRTs.length || filterRw
  );
  const highlightedSearchBuildingIds = useMemo(
    () => hasBuildingSearchFilter && headAgeRangeValid ? visibleBuildings.map((building) => building.id) : [],
    [hasBuildingSearchFilter, headAgeRangeValid, visibleBuildings],
  );

  useEffect(() => {
    if (
      !hasBuildingSearchFilter ||
      !headAgeRangeValid ||
      residentNameSearching ||
      residentNameFilterLoading ||
      headAgeFilterLoading ||
      visibleBuildings.length === 0
    ) return;

    const timer = window.setTimeout(() => {
      setMapFocusSignal((current) => current + 1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    hasBuildingSearchFilter,
    headAgeRangeValid,
    headAgeFilterLoading,
    residentNameFilterLoading,
    residentNameSearching,
    visibleBuildings,
  ]);

  // Keep the full village context visible; matching buildings are highlighted,
  // while the inventory list continues to show only filtered results.
  const baseVisibleBuildings = useMemo(() => buildings.flatMap((building) => {
    if (!isRenderableBuildingGeometry(building.bentuk_geojson)) return [];
    const block = building.blok_id ? buildingBlocks.find((item) => item.id === building.blok_id) : null;
    if (block?.terlihat === false) return [];
    if (!block) return [building];
    return [{
      ...building,
      warna_garis: block.warna_garis ?? building.warna_garis,
      warna_area: block.warna_area ?? building.warna_area,
      ketebalan_garis: block.ketebalan_garis ?? building.ketebalan_garis,
      opasitas_area: block.opasitas_area ?? building.opasitas_area,
    }];
  }), [buildings, buildingBlocks]);
  const activeMapColors = selectedDemographicStatisticId
    ? demographicBuildingColors
    : selectedAdministrationCategoryId ? administrationBuildingColors : null;
  const mapVisibleBuildings = useMemo(() => {
    if (!activeMapColors) return baseVisibleBuildings;
    return baseVisibleBuildings.map((building) => {
      const color = activeMapColors[building.id];
      return color ? { ...building, warna_area: color, warna_garis: color, opasitas_area: 1 } : building;
    });
  }, [activeMapColors, baseVisibleBuildings]);
  const renderableBuildingCount = useMemo(() => buildings.filter((building) => isRenderableBuildingGeometry(building.bentuk_geojson)).length, [buildings]);
  const invalidBuildingGeometryCount = buildings.length - renderableBuildingCount;
  const linkedBuildingCount = Object.values(buildingHouseholdHeads).filter((names) => names.length > 0).length;
  const pendingRoadPreview = useMemo(() => pendingRoadData ? {
    polygon: pendingRoadData.polygon,
    leftBoundary: pendingRoadData.leftBoundary, rightBoundary: pendingRoadData.rightBoundary,
    centerline: pendingRoadData.centerline, edgeColor: pendingRoadData.edgeColor,
    fillColor: pendingRoadData.fillColor, edgeWidth: pendingRoadData.edgeWidth,
    centerlineColor: pendingRoadData.centerlineColor, centerlineWidth: pendingRoadData.centerlineWidth,
    centerlinePattern: pendingRoadData.centerlinePattern, lineCap: pendingRoadData.lineCap,
    returnRoad: pendingRoadData.returnRoad ? {
      polygon: pendingRoadData.returnRoad.polygon,
      leftBoundary: pendingRoadData.returnRoad.leftBoundary, rightBoundary: pendingRoadData.returnRoad.rightBoundary,
      centerline: pendingRoadData.returnRoad.centerline,
    } : null,
  } : null, [pendingRoadData]);

  const selectBuilding = useCallback((id: string, shiftKey = false) => {
    setElementSelectionMode(false);
    if (bulkDeleteMode) {
      setBulkDeleteSelection((current) => current.some((item) => item.kind === "building" && item.id === id)
        ? current.filter((item) => !(item.kind === "building" && item.id === id))
        : [...current, { kind: "building", id }]);
      return;
    }
    if (shiftKey || geometryEditorMode) {
      setMergeSelection((current) => current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id]);
      setMergePreviewGeometry(null);
      setPendingBuildingDeleteId(null);
      setSelectedBuildingId(null);
      setFamilyPopupOpen(false);
      setShowSidePanel(false);
      setSelectedElementId(null);
      setMergeElementSelection([]);
      setEditingBuildingId(null);
      setMovingBuildingId(null);
      setEditedGeometry(null);
      setHouseholdLinks([]);
      setHouseholds([]);
      return;
    }
    setMergeSelection([]);
    setMergeElementSelection([]);
    const targetBuilding = buildings.find((item) => item.id === id);
    // Only an explicitly classified residential building may open KK linking.
    // Legacy or incomplete classifications must be reviewed first.
    const isResidentialBuilding = targetBuilding?.jenis_bangunan === "rumah_tinggal";
    setBuildingTypeEdit(targetBuilding?.jenis_bangunan ?? "");
    setBuildingNameEdit(targetBuilding?.nama_bangunan ?? "");
    setBuildingFunctionEdit(targetBuilding?.fungsi_bangunan ?? "");
    setBuildingOwnerEdit(targetBuilding?.pemilik_nama ?? "");
    setBuildingCapacityEdit(targetBuilding?.kapasitas_nilai == null ? "" : String(targetBuilding.kapasitas_nilai));
    setBuildingCapacityUnitEdit(targetBuilding?.kapasitas_satuan ?? "");
    setBuildingNoteEdit(String(targetBuilding?.detail_bangunan?.catatan ?? ""));
    if (id === selectedBuildingId) {
      setFamilyPopupOpen(isResidentialBuilding);
      setShowSidePanel(!isResidentialBuilding);
      return;
    }
    setShowSidePanel(!isResidentialBuilding);
    setFamilyPopupOpen(isResidentialBuilding);
    setSelectedProfile(null);
    setSelectedBuildingId(id);
    setSelectedElementId(null);
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setShowNik(false);
    setFamilyMemberPanelKkId(null);
    setFamilyMemberError("");
    setFamilyMemberResults([]);
    setFormSuccess("");
    setFormError("");
    setPendingGeometry(null);
    setEditedGeometry(null);
    setEditingBuildingId(null);
    setMovingBuildingId(null);
    setHouseholdLinks([]);
    setHouseholds([]);
    setHouseholdError("");
    setKkResults([]);
    setKkSearch("");
    setAddressEditorOpen(false);
    setDeleteConfirmOpen(false);
    setReplacingLinkId(null);
    setRelationDeleteConfirmId(null);
  }, [buildings, bulkDeleteMode, geometryEditorMode, selectedBuildingId]);

  const clearMapSelection = useCallback(() => {
    setSelectedBuildingId(null);
    setFamilyMemberPanelKkId(null);
    setFamilyMemberError("");
    setFamilyPopupOpen(false);
    setSelectedProfile(null);
    setSelectedElementId(null);
    setMergeSelection([]);
    setMergeElementSelection([]);
    setMergePreviewGeometry(null);
    setEditingBuildingId(null);
    setMovingBuildingId(null);
    setEditedGeometry(null);
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setHouseholdLinks([]);
    setHouseholds([]);
    setHouseholdError("");
  }, []);

  function selectBaseLayer(nextLayer: "satellite" | "streets" | "mapbox-satellite") {
    if (nextLayer === "mapbox-satellite") {
      if (!mapboxSatelliteAvailable) return;
      if (isDrawing || drawingTool || pendingGeometry || pendingFeatureGeometry) {
        setFormError("Selesaikan atau batalkan gambar yang sedang berjalan sebelum beralih ke Mapbox Satellite.");
        return;
      }
      setGeometryEditorMode(false);
      setEditingBuildingId(null);
      setMovingBuildingId(null);
      setEditedGeometry(null);
      setEditingElementId(null);
      setEditedFeatureGeometry(null);
      setElementSelectionMode(false);
      setShowLayerTools(false);
      setLayerFormOpen(false);
      setCoordinateOpen(false);
      setShowSidePanel(false);
    }
    setBaseLayer(nextLayer);
    setFormError("");
  }

  function beginDrawing(mode: "Polygon" | "Rectangle" = "Polygon", targetBuildingBlockId: string | null = null) {
    setDrawConstraint(null);
    setDrawDistanceInput("");
    setDrawAngleInput("");
    setDrawConstraintError("");
    if (baseLayer === "mapbox-satellite") {
      setFormError("Digitasi tidak diaktifkan pada Mapbox Satellite. Pilih Esri Satellite atau sumber peta lain yang mengizinkan digitasi.");
      return;
    }
    setGeometryEditorMode(false);
    setMergeSelection([]);
    setMergePreviewGeometry(null);
    drawingToolRef.current = mode;
    setDrawingTool(mode);
    setElementSelectionMode(false);
    setMergeElementSelection([]);
    setShowSidePanel(false);
    setShowLayerTools(false);
    setShowBuildingBlocksPanel(false);
    setSelectedBuildingId(null);
    setSelectedElementId(null);
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setPendingFeatureGeometry(null);
    setPendingFeatureKind(null);
    setPendingFeatureLayerId(null);
    setPendingBuildingBlockId(targetBuildingBlockId || selectedBuildingBlockId || null);
    setFeatureDrawConfig(null);
    setMovingBuildingId(null);
    setMergeSelection([]);
    setHouseholdLinks([]);
    setHouseholds([]);
    setHouseholdError("");
    setPendingGeometry(null);
    setEditedGeometry(null);
    setFormAddress("");
    setFormRt("");
    setFormRw("");
    setFormDusun("");
    setFormError("");
    setFormSuccess("");
    const targetBlock = buildingBlocks.find((block) => block.id === (targetBuildingBlockId || selectedBuildingBlockId));
    setNewBuildingCapacity(targetBlock?.kapasitas_default == null ? "" : String(targetBlock.kapasitas_default));
    setNewBuildingCapacityUnit(targetBlock?.kapasitas_satuan_default ?? "");
    // Jangan kirim sinyal batal bersamaan dengan mulai gambar:
    // efek pembatalan dapat berjalan sesudah efek Geoman aktif.
    if (mode === "Rectangle") setRectangleDrawSignal((value) => value + 1);
    else setDrawSignal((value) => value + 1);
  }

  function cancelDrawing() {
    setDrawConstraint(null);
    setDrawDistanceInput("");
    setDrawAngleInput("");
    setDrawConstraintError("");
    drawingToolRef.current = null;
    setDrawingTool(null);
    setCancelSignal((value) => value + 1);
    setPendingGeometry(null);
    setPendingFeatureGeometry(null);
    setPendingFeatureKind(null);
    setPendingFeatureLayerId(null);
    setPendingBuildingBlockId(null);
    setPendingRoadData(null);
    setRoadBuilderDrawing(false);
    riverDrawingStageRef.current = null;
    firstRiverBoundaryRef.current = null;
    setRiverDrawingStage(null);
    setFeatureDrawConfig(null);
    setFormError("");
  }

  const handlePolygonCreated = useCallback((geometry: PolygonGeometry) => {
    setShowSidePanel(true);
    setPendingGeometry(geometry);
    setEditedGeometry(null);
    setEditingBuildingId(null);
    setFormAddress("");
    setFormRt("");
    setFormRw("");
    setFormDusun("");
    setFormError("");
  }, []);

  const handlePolygonEdited = useCallback((buildingId: string, geometry: BuildingGeometry) => {
    setEditedGeometry(geometry);
    setEditingBuildingId(buildingId);
    setFormSuccess("");
    setFormError("");
  }, []);

  const handleFeatureEdited = useCallback((elementId: string, geometry: MapElementGeometry) => {
    setEditingElementId(elementId);
    setEditedFeatureGeometry(geometry);
    setFormError("");
    setFormSuccess("");
  }, []);

  const handleDrawingMeasurementChange = useCallback((measurement: MapDrawingMeasurement | null) => {
    if (!measurement) {
      if (drawDistanceDisplayRef.current) drawDistanceDisplayRef.current.textContent = "\u2014";
      if (drawAngleDisplayRef.current) drawAngleDisplayRef.current.textContent = drawVertexCountRef.current >= 2 ? "\u2014" : "Titik ke-3";
      if (drawSuggestionDisplayRef.current) drawSuggestionDisplayRef.current.textContent = "Bebas \u00b7 menunggu kursor";
      return;
    }
    if (drawDistanceDisplayRef.current) drawDistanceDisplayRef.current.textContent = measurement.distanceM === null ? "\u2014" : measurement.distanceM >= 1 ? measurement.distanceM.toFixed(2) + " m" : (measurement.distanceM * 100).toFixed(1) + " cm";
    if (drawAngleDisplayRef.current) drawAngleDisplayRef.current.textContent = measurement.angleDeg === null ? "\u2014" : measurement.angleDeg.toFixed(1) + "\u00b0";
    if (drawSuggestionDisplayRef.current) drawSuggestionDisplayRef.current.textContent = measurement.suggestion === "Dimensi dikunci" ? "DIMENSI TERKUNCI" : measurement.suggestion ?? "Bebas \u00b7 menunggu kursor";
  }, []);

  const handleDrawingStateChange = useCallback((active: boolean, shape: string | null) => {
    setIsDrawing(active);
    setDrawShape(shape);
    if (active) handleDrawingMeasurementChange(null);
    if (!active) {
      drawVertexCountRef.current = 0;
      setDrawVertexCount(0);
      setDrawConstraint(null);
      setDrawDistanceInput("");
      setDrawAngleInput("");
      // Geoman may emit pm:drawend before pm:create. Keep the active maintenance
      // config until pm:create has delivered the final line to handleFeatureCreated.
      if (riverDrawingStageRef.current === null && !maintenanceDrawingRef.current) {
        setFeatureDrawConfig(null);
      }
    }
  }, [handleDrawingMeasurementChange]);

  const handleDrawVertexCountChange = useCallback((count: number) => {
    drawVertexCountRef.current = count;
    setDrawVertexCount(count);
  }, []);

  const handleDrawingConstraintConsumed = useCallback(() => {
    setDrawConstraint(null);
    setDrawDistanceInput("");
    setDrawAngleInput("");
    setDrawConstraintError("");
  }, []);

  function applyDrawingConstraint() {
    const distanceText = drawDistanceInput.trim();
    const angleText = drawAngleInput.trim();
    const distanceM = distanceText ? Number(distanceText.replace(",", ".")) : null;
    const angleDeg = angleText ? Number(angleText.replace(",", ".")) : null;
    if (distanceM === null && angleDeg === null) {
      setDrawConstraint(null);
      setDrawConstraintError("Isi jarak atau sudut yang ingin dikunci.");
      return;
    }
    if (distanceM !== null && (!Number.isFinite(distanceM) || distanceM <= 0 || distanceM > 10000)) {
      setDrawConstraintError("Jarak harus lebih dari 0 dan maksimal 10.000 meter.");
      return;
    }
    if (angleDeg !== null && (!Number.isFinite(angleDeg) || angleDeg < 0 || angleDeg > 180)) {
      setDrawConstraintError("Sudut harus berada di antara 0° hingga 180°.");
      return;
    }
    if (angleDeg !== null && drawVertexCount < 2) {
      setDrawConstraintError("Sudut baru dapat dikunci setelah dua titik pertama dibuat.");
      return;
    }
    setDrawConstraint({ distanceM, angleDeg, direction: drawConstraintDirection });
    setDrawConstraintError("");
  }

  function clearDrawingConstraint() {
    setDrawConstraint(null);
    setDrawDistanceInput("");
    setDrawAngleInput("");
    setDrawConstraintError("");
  }

  const exitDrawingTool = useCallback(() => {
    drawingToolRef.current = null;
    setDrawingTool(null);
    setCancelSignal((value) => value + 1);
    setPendingGeometry(null);
    setShowSidePanel(false);
    setFormError("");
    setDrawVertexCount(0);
  }, []);

  const handleFeatureCreated = useCallback((kind: MapElementKind, geometry: MapElementGeometry) => {
    if (maintenanceDrawing) {
      const road = elements.find((item) => item.id === maintenanceRoadId);
      const centerline = road?.centerline_geojson;
      if (geometry.type !== "LineString" || geometry.coordinates.length < 2
        || !centerline || (centerline.type !== "LineString" && centerline.type !== "MultiLineString")) {
        maintenanceDrawingRef.current = false;
        setMaintenanceDrawing(false);
        setFeatureDrawConfig(null);
        setFormError("Segmen harus memiliki dua titik pada ruas jalan yang dipilih. Silakan gambar ulang.");
        return;
      }
      try {
        const segment = sliceRoadCenterlineBetweenPoints(
          centerline,
          geometry.coordinates[0],
          geometry.coordinates[geometry.coordinates.length - 1],
        );
        setPendingMaintenanceGeometry(segment);
        maintenanceDrawingRef.current = false;
        setMaintenanceDrawing(false);
        setFeatureDrawConfig(null);
        setShowSidePanel(true);
        setFormError("");
        setFormSuccess("Dua vertex sudah diproyeksikan ke centerline. Sistem menyimpan segmen mengikuti lengkung ruas jalan asli.");
      } catch (error) {
        maintenanceDrawingRef.current = false;
        setMaintenanceDrawing(false);
        setFeatureDrawConfig(null);
        setFormError(error instanceof Error ? error.message : "Segmen kebutuhan jalan gagal dibentuk.");
      }
      return;
    }

    const activeRiverStage = riverDrawingStageRef.current;
    if (kind === "sungai" && activeRiverStage) {
      if (geometry.type !== "LineString" || geometry.coordinates.length < 2) {
        setFormError("Garis tepi sungai tidak terbaca. Gambar minimal dua titik lalu double-click di ujung garis.");
        if (activeRiverStage === "first") {
          riverDrawingStageRef.current = null;
          firstRiverBoundaryRef.current = null;
          setRiverDrawingStage(null);
          setFeatureDrawConfig(null);
        } else {
          setFeatureDrawSignal((value) => value + 1);
        }
        return;
      }

      if (activeRiverStage === "first") {
        firstRiverBoundaryRef.current = geometry;
        riverDrawingStageRef.current = "second";
        setRiverDrawingStage("second");
        setPendingFeatureGeometry(geometry);
        setFormError("");
        setFormSuccess("Garis tepi pertama selesai. Sekarang gambar garis tepi sungai yang berlawanan, lalu double-click di ujungnya.");
        setFeatureDrawSignal((value) => value + 1);
        return;
      }

      const firstBoundary = firstRiverBoundaryRef.current;
      if (!firstBoundary) {
        setFormError("Garis tepi pertama tidak ditemukan. Silakan mulai digitasi sungai kembali.");
        riverDrawingStageRef.current = null;
        setRiverDrawingStage(null);
        setFeatureDrawConfig(null);
        return;
      }

      try {
        const riverPolygon = createRiverPolygonFromBanks(firstBoundary, geometry);
        riverDrawingStageRef.current = null;
        firstRiverBoundaryRef.current = null;
        setRiverDrawingStage(null);
        setPendingFeatureKind("sungai");
        setPendingFeatureLayerId(riverBuilderLayerId);
        setPendingFeatureGeometry(riverPolygon);
        setPendingRoadData(null);
        setFeatureName("");
        setFeatureDescription("");
        setFeatureEditorId(null);
        setFeatureDrawConfig(null);
        setFormError("");
        setFormSuccess("Dua garis tepi berhasil dibentuk menjadi polygon sungai. Periksa bidangnya lalu simpan; garis pinggir dapat diedit setelah tersimpan.");
        setShowSidePanel(true);
        setSelectedBuildingId(null);
        setSelectedElementId(null);
      } catch (error) {
        setFormError(error instanceof Error ? error.message : "Polygon sungai gagal dibentuk dari dua garis tepi.");
        setFeatureDrawSignal((value) => value + 1);
      }
      return;
    }

    if (roadBuilderDrawing) {
      if (geometry.type !== "LineString" || !roadBuilderLayerId) {
        setFormError("Garis tengah jalan tidak terbaca. Ulangi gambar minimal dua titik.");
        setRoadBuilderDrawing(false);
        return;
      }
      try {
        const roadGuideCoordinates = roadBuilderCurveEnabled
          ? roundRoadCenterline(geometry.coordinates, roadBuilderCurveDiameterM, roadBuilderCurveSide)
          : geometry.coordinates;
        const junctionFlare: JunctionFlare | undefined = roadJunctionCurveSide === "none"
          ? undefined
          : { sides: roadJunctionCurveSide, diameterMeters: roadJunctionCurveDiameterM, end: roadJunctionCurveEnd };
        const pair = roadBuilderDualEnabled
          ? createParallelRoadPair(roadGuideCoordinates, roadBuilderWidthM, roadBuilderGapM, roadBuilderLineCap, junctionFlare)
          : null;
        const corridor = pair?.first ?? createRoadCorridor(roadGuideCoordinates, roadBuilderWidthM, roadBuilderLineCap, junctionFlare);
        const makeRoadPart = (road: typeof corridor): PendingRoadPart => ({
          polygon: road.polygon as MapElementGeometry,
          centerline: road.centerline,
          leftBoundary: road.leftBoundary as MapElementGeometry,
          rightBoundary: road.rightBoundary as MapElementGeometry,
          lengthMeters: road.lengthMeters,
          areaSquareMeters: road.areaSquareMeters,
          widthMeters: roadBuilderWidthM,
          edgeColor: roadBuilderEdgeColor,
          fillColor: roadBuilderFillColor,
          edgeWidth: roadBuilderEdgeWidth,
          centerlineColor: roadBuilderCenterlineColor,
          centerlineWidth: roadBuilderCenterlineWidth,
          centerlinePattern: roadBuilderLinePattern,
          lineCap: roadBuilderLineCap,
          junctionFlare,
          capacitySmpHour: roadBuilderCapacity.trim() ? Number(roadBuilderCapacity) : null,
        });
        setPendingRoadWidthInput(String(roadBuilderWidthM));
        setPendingRoadGapInput(String(roadBuilderGapM));
        setPendingRoadData({
          ...makeRoadPart(corridor),
          guideCenterline: { type: "LineString", coordinates: roadGuideCoordinates },
          gapMeters: pair ? roadBuilderGapM : undefined,
          returnRoad: pair ? makeRoadPart(pair.second) : undefined,
        });
        setPendingFeatureKind("jalan");
        setPendingFeatureLayerId(roadBuilderLayerId);
        setPendingFeatureGeometry(corridor.polygon as MapElementGeometry);
        setFeatureName("");
        setFeatureDescription("");
        setFeatureEditorId(null);
        setFeatureDrawConfig(null);
        setRoadBuilderDrawing(false);
        setShowSidePanel(true);
        setSelectedBuildingId(null);
        setSelectedElementId(null);
        setFormError("");
        setFormSuccess(pair
          ? "Dua polygon jalan paralel berhasil dibentuk terpisah. Atur lebar dan jarak antarjalur sebelum menyimpan."
          : "Koridor jalan berhasil dibuat dari garis tengah. Periksa lebar dan atribut sebelum menyimpan.");
        return;
      } catch (error) {
        setRoadBuilderDrawing(false);
        setFormError(error instanceof Error ? error.message : "Polygon jalan gagal dibentuk.");
        return;
      }
    }
    setShowSidePanel(true);
    setPendingFeatureKind(kind);
    setPendingFeatureGeometry(geometry);
    setPendingRoadData(null);
    setFeatureName("");
    setFeatureDescription("");
    setFeatureEditorId(null);
    setFeatureDrawConfig(null);
    setFormError("");
    setSelectedBuildingId(null);
    setSelectedElementId(null);
  }, [
    roadBuilderDrawing, roadBuilderLayerId, roadBuilderWidthM, roadBuilderCurveEnabled, roadBuilderCurveDiameterM, roadBuilderCurveSide, roadJunctionCurveSide, roadJunctionCurveDiameterM, roadJunctionCurveEnd, roadBuilderDualEnabled, roadBuilderGapM, roadBuilderEdgeColor,
    roadBuilderFillColor, roadBuilderEdgeWidth, roadBuilderCenterlineColor,
    roadBuilderCenterlineWidth, roadBuilderLinePattern, roadBuilderLineCap, roadBuilderCapacity,
    riverBuilderLayerId,
    maintenanceDrawing, maintenanceRoadId, elements,
  ]);


  function cancelMaintenanceSegmentDrawing() {
    maintenanceDrawingRef.current = false;
    setMaintenanceDrawing(false);
    setFeatureDrawConfig(null);
    setCancelSignal((value) => value + 1);
    setPendingMaintenanceGeometry(null);
    setMaintenanceEditingRecordId(null);
    setMaintenanceRoadId(null);
    setShowSidePanel(true);
    setFormError("");
    setFormSuccess("Mode penandaan dibatalkan. Semua blok perbaikan yang sudah tersimpan tetap aman.");
  }

  function startMaintenanceSegmentDrawing(record?: RoadMaintenanceRecord) {
    if (!selectedElement || selectedElement.jenis_fitur !== "jalan" || !selectedElement.centerline_geojson) return;
    if (!roadMaintenanceSchemaAvailable) {
      setFormError("Tabel kebutuhan jalan belum tersedia. Terapkan migrasi peta_jalan_kebutuhan terlebih dahulu.");
      return;
    }
    setMaintenanceRoadId(selectedElement.id);
    setMaintenanceEditingRecordId(record?.id ?? null);
    setPendingMaintenanceGeometry(null);
    setMaintenanceKind(record?.jenis_kebutuhan ?? "pemeliharaan");
    setMaintenancePriority(record?.prioritas ?? "sedang");
    setMaintenanceDescription(record?.keterangan ?? "");
    setMaintenanceColor(record?.warna ?? (record?.jenis_kebutuhan === "pembangunan" ? "#dc2626" : "#f59e0b"));
    maintenanceDrawingRef.current = true;
    setMaintenanceDrawing(true);
    setShowSidePanel(false);
    setShowRoadStatistics(false);
    setShowKmlImportPanel(false);
    setSelectedBuildingId(null);
    const drawingKind = record?.jenis_kebutuhan ?? maintenanceKind;
    setFeatureDrawConfig({
      kind: "jalan",
      layerId: selectedElement.layer_id ?? "",
      geometryType: "LineString",
      smooth: false,
      strokeColor: drawingKind === "pembangunan" ? "#dc2626" : "#f59e0b",
      fillColor: "transparent",
      strokeWidth: 5,
      fillOpacity: 0,
      snapping: true,
      snapDistancePx: 26,
      finishOn: "dblclick",
    });
    setFeatureDrawSignal((value) => value + 1);
    setFormError("");
    setFormSuccess("Klik vertex awal dan vertex akhir pada centerline jalan, lalu double-click untuk menyelesaikan. Kedua titik akan diproyeksikan ke centerline ruas terpilih.");
  }

  function startFeatureDrawing(layer: MapLayer, geometryTypeOverride?: FeatureDrawConfig["geometryType"]) {
    if (baseLayer === "mapbox-satellite") {
      setFormError("Digitasi tidak diaktifkan pada Mapbox Satellite. Pilih Esri Satellite atau sumber peta lain yang mengizinkan digitasi.");
      return;
    }
    if (layer.jenis_fitur !== "rumah") {
      drawingToolRef.current = null;
      setDrawingTool(null);
    }
    setElementSelectionMode(false);
    setMergeElementSelection([]);
    setShowSidePanel(false);
    setShowLayerTools(false);
    if (layer.jenis_fitur === "rumah") {
      return;
    }
    if (schemaMissing || elementsSchemaMissing) {
      setFormError("Siapkan migrasi layer peta terlebih dahulu sebelum membuat elemen baru.");
      return;
    }
    setDrawStrokeColor(layer.warna_garis);
    setDrawFillColor(layer.warna_area);
    setDrawStrokeWidth(layer.ketebalan_garis);
    setDrawFillOpacity(layer.opasitas_area);
    setCustomFeatureStyle(false);
    setPendingGeometry(null);
    setPendingFeatureGeometry(null);
    setSelectedBuildingId(null);
    setSelectedElementId(null);
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setFeatureName("");
    setFeatureDescription("");
    setFeatureEditorId(null);
    setPendingFeatureLayerId(layer.id);
    setFeatureDrawConfig({
      kind: layer.jenis_fitur,
      layerId: layer.id,
      geometryType: geometryTypeOverride ?? (layer.tipe_geometri === "Text" ? "Point" : layer.tipe_geometri),
      smooth: smoothCurves,
      strokeColor: layer.warna_garis,
      fillColor: layer.warna_area,
      strokeWidth: layer.ketebalan_garis,
      fillOpacity: layer.opasitas_area,
      snapping: featureSnapEnabled,
      snapDistancePx: featureSnapDistancePx,
      finishOn: layer.jenis_fitur === "sungai" ? "dblclick" : undefined,
    });
    setFeatureLinePattern(layer.jenis_garis ?? "menerus");
    setFeatureLineCap((layer.ujung_garis ?? "bulat") === "datar" ? "datar" : "bulat");
    setFeatureCategory(layer.jenis_fitur === "batas_tanah" ? "tanah" : "lainnya");
    setFeatureOwner("");
    setFeatureIdentifier("");
    setFeatureHistory("");
    setFeatureCapacity(layer.kapasitas_nilai == null ? "" : String(layer.kapasitas_nilai));
    setFeatureCapacityUnit(layer.kapasitas_satuan ?? "");
    setFormError("");
    setFeatureDrawSignal((value) => value + 1);
  }

  function applyRoadLayerConfig(layer: MapLayer) {
    setRoadBuilderLayerId(layer.id);
    setRoadBuilderWidthM(Number(layer.lebar_jalan_m ?? 4));
    setRoadBuilderEdgeColor(layer.warna_garis ?? "#384b3d");
    setRoadBuilderFillColor(layer.warna_area ?? "#657d69");
    setRoadBuilderEdgeWidth(Number(layer.ketebalan_garis ?? 2.5));
    setRoadBuilderCenterlineColor(layer.warna_garis_tengah ?? "#ffffff");
    setRoadBuilderCenterlineWidth(Number(layer.ketebalan_garis_tengah ?? 1.5));
    setRoadBuilderLinePattern(layer.jenis_garis_tengah ?? "putus_putus");
    setRoadBuilderLineCap((layer.ujung_garis ?? "datar") === "bulat" ? "bulat" : "datar");
    setRoadBuilderCapacity(layer.kapasitas_smp_jam === null || layer.kapasitas_smp_jam === undefined ? "" : String(layer.kapasitas_smp_jam));
  }

  function openRoadBuilder() {
    if (!roadSchemaAvailable || elementsSchemaMissing) {
      setFormError("Jalan Paralel membutuhkan migrasi supabase/migrations/20261204223938_jalan_paralel_sub_layer.sql. Terapkan migrasi terlebih dahulu.");
      return;
    }
    if (baseLayer === "mapbox-satellite") {
      setFormError("Digitasi tidak diaktifkan pada Mapbox Satellite. Pilih Esri Satellite atau sumber peta lain.");
      return;
    }
    const isSelectableRoadLayer = (layer: MapLayer) =>
      layer.jenis_fitur !== "rumah" && !layers.some((child) => child.parent_layer_id === layer.id);
    const selected = layers.find((layer) => layer.id === roadBuilderLayerId && isSelectableRoadLayer(layer));
    const preferred = selected
      ?? layers.find((layer) => layer.kode_layer === "default-jalan-desa" && isSelectableRoadLayer(layer))
      ?? layers.find((layer) => layer.jenis_fitur === "jalan" && layer.parent_layer_id && isSelectableRoadLayer(layer))
      ?? layers.find((layer) => isSelectableRoadLayer(layer));
    if (!preferred) {
      setFormError("Belum ada layer tujuan. Buat sub-layer jalan atau layer tematik terlebih dahulu.");
      setLayerFormOpen(true);
      setShowLayerTools(true);
      return;
    }
    applyRoadLayerConfig(preferred);
    setRiverBuilderOpen(false);
    setRoadBuilderOpen(true);
    setShowLayerTools(true);
    setShowSidePanel(false);
    setFormError("");
    setFormSuccess("");
  }

  function selectRoadBuilderLayer(layerId: string) {
    const layer = layers.find((item) => item.id === layerId);
    if (!layer || layer.jenis_fitur === "rumah" || layers.some((child) => child.parent_layer_id === layer.id)) return;
    applyRoadLayerConfig(layer);
    setFormError("");
  }

  function startRoadParallelDrawing() {
    const layer = layers.find((item) => item.id === roadBuilderLayerId);
    if (!layer || layer.jenis_fitur === "rumah" || layers.some((child) => child.parent_layer_id === layer.id)) {
      setFormError("Pilih sub-layer jalan atau layer tematik selain Rumah. Layer induk hanya untuk mengelompokkan sub-layer.");
      return;
    }
    if (!roadSchemaAvailable || elementsSchemaMissing) {
      setFormError("Skema Jalan Paralel belum tersedia. Terapkan migrasi database terlebih dahulu.");
      return;
    }
    if (baseLayer === "mapbox-satellite") {
      setFormError("Digitasi tidak diaktifkan pada Mapbox Satellite. Pilih Esri Satellite.");
      return;
    }
    if (!Number.isFinite(roadBuilderWidthM) || roadBuilderWidthM < 0.5 || roadBuilderWidthM > 100) {
      setFormError("Lebar jalan harus antara 0,5 hingga 100 meter.");
      return;
    }
    if (roadBuilderDualEnabled && (!Number.isFinite(roadBuilderGapM) || roadBuilderGapM < 0 || roadBuilderGapM > 100)) {
      setFormError("Jarak antar jalan harus antara 0 hingga 100 meter.");
      return;
    }
    const capacity = roadBuilderCapacity.trim() ? Number(roadBuilderCapacity) : null;
    if (capacity !== null && (!Number.isFinite(capacity) || capacity < 0)) {
      setFormError("Kapasitas jalan harus berupa angka SMP/jam yang tidak negatif.");
      return;
    }

    drawingToolRef.current = null;
    setDrawingTool(null);
    setPendingFeatureGeometry(null);
    setPendingRoadData(null);
    setPendingFeatureKind(null);
    setPendingFeatureLayerId(layer.id);
    setFeatureName("");
    setFeatureDescription("");
    setFeatureEditorId(null);
    setRoadBuilderDrawing(true);
    setSelectedBuildingId(null);
    setSelectedElementId(null);
    setElementSelectionMode(false);
    setMergeElementSelection([]);
    setShowSidePanel(false);
    setShowLayerTools(false);
    setFeatureDrawConfig({
      kind: "jalan",
      layerId: layer.id,
      geometryType: "LineString",
      smooth: smoothCurves,
      strokeColor: layer.warna_garis,
      fillColor: layer.warna_area,
      strokeWidth: layer.ketebalan_garis,
      fillOpacity: layer.opasitas_area,
      roadNetworkSnap: roadSnapEnabled,
      roadSnapDistancePx,
      hideFirstVertex: true,
      snapping: roadSnapEnabled,
      snapDistancePx: roadSnapDistancePx,
    });
    setFormError("");
    setFormSuccess("");
    setFeatureDrawSignal((value) => value + 1);
  }

  function openRiverBuilder() {
    if (schemaMissing || elementsSchemaMissing) {
      setFormError("Tools Sungai membutuhkan skema layer dan elemen peta yang aktif. Terapkan migrasi peta tematik terlebih dahulu.");
      return;
    }
    if (baseLayer === "mapbox-satellite") {
      setFormError("Digitasi tidak diaktifkan pada Mapbox Satellite. Pilih Esri Satellite atau sumber peta lain.");
      return;
    }
    const isSelectableRiverLayer = (layer: MapLayer) =>
      layer.jenis_fitur === "sungai"
      && layer.tipe_geometri === "Polygon"
      && !layers.some((child) => child.parent_layer_id === layer.id);
    const selected = layers.find((layer) => layer.id === riverBuilderLayerId && isSelectableRiverLayer(layer));
    const preferred = selected
      ?? layers.find((layer) => layer.kode_layer === "default-sungai" && isSelectableRiverLayer(layer))
      ?? layers.find(isSelectableRiverLayer);
    if (!preferred) {
      setFormError("Belum ada layer Sungai bertipe Polygon. Pastikan layer Sungai tersedia atau buat sub-layer Polygon untuk Sungai.");
      setShowLayerTools(true);
      setLayerFormOpen(true);
      return;
    }
    setRiverBuilderLayerId(preferred.id);
    setRiverBuilderOpen(true);
    setRoadBuilderOpen(false);
    setShowLayerTools(true);
    setShowSidePanel(false);
    setFormError("");
    setFormSuccess("");
  }

  function selectRiverBuilderLayer(layerId: string) {
    const layer = layers.find((item) => item.id === layerId);
    if (!layer || layer.jenis_fitur !== "sungai" || layer.tipe_geometri !== "Polygon"
      || layers.some((child) => child.parent_layer_id === layer.id)) return;
    setRiverBuilderLayerId(layer.id);
    setFormError("");
  }

  function startRiverDrawing() {
    const layer = layers.find((item) => item.id === riverBuilderLayerId);
    if (!layer || layer.jenis_fitur !== "sungai" || layer.tipe_geometri !== "Polygon"
      || layers.some((child) => child.parent_layer_id === layer.id)) {
      setFormError("Pilih layer Sungai bertipe Polygon. Setiap bidang sungai akan disimpan sebagai polygon terpisah pada layer yang sama.");
      return;
    }
    if (schemaMissing || elementsSchemaMissing) {
      setFormError("Skema peta tematik belum tersedia. Terapkan migrasi database terlebih dahulu.");
      return;
    }
    if (baseLayer === "mapbox-satellite") {
      setFormError("Digitasi tidak diaktifkan pada Mapbox Satellite. Pilih Esri Satellite.");
      return;
    }
    setRiverBuilderOpen(false);
    firstRiverBoundaryRef.current = null;
    riverDrawingStageRef.current = "first";
    setRiverDrawingStage("first");
    setPendingFeatureKind(null);
    setPendingFeatureGeometry(null);
    startFeatureDrawing(layer, "LineString");
    setFormSuccess("GARIS TEPI 1/2: gambar salah satu sisi sungai, lalu double-click pada ujung garis. Setelah itu gambar sisi seberangnya.");
  }

  function rebuildPendingRoadWidth(nextWidth: number, nextGap = Number(pendingRoadGapInput)) {
    if (!pendingRoadData) return;
    if (!Number.isFinite(nextWidth) || nextWidth < 0.5 || nextWidth > 100) {
      setFormError("Lebar jalan harus antara 0,5 hingga 100 meter.");
      return;
    }
    if (pendingRoadData.returnRoad && (!Number.isFinite(nextGap) || nextGap < 0 || nextGap > 100)) {
      setFormError("Jarak antar jalan harus antara 0 hingga 100 meter.");
      return;
    }
    try {
      const guide = pendingRoadData.guideCenterline?.coordinates ?? pendingRoadData.centerline.coordinates;
      const pair = pendingRoadData.returnRoad ? createParallelRoadPair(guide, nextWidth, nextGap, pendingRoadData.lineCap, pendingRoadData.junctionFlare) : null;
      const corridor = pair?.first ?? createRoadCorridor(guide, nextWidth, pendingRoadData.lineCap, pendingRoadData.junctionFlare);
      setPendingFeatureGeometry(corridor.polygon as MapElementGeometry);
      setPendingRoadWidthInput(String(nextWidth));
      if (pair) setPendingRoadGapInput(String(nextGap));
      const updatePart = (current: PendingRoadPart, next: typeof corridor): PendingRoadPart => ({
        ...current,
        polygon: next.polygon as MapElementGeometry,
        centerline: next.centerline,
        leftBoundary: next.leftBoundary as MapElementGeometry,
        rightBoundary: next.rightBoundary as MapElementGeometry,
        widthMeters: nextWidth,
        lengthMeters: next.lengthMeters,
        areaSquareMeters: next.areaSquareMeters,
      });
      setPendingRoadData((current) => current ? {
        ...current,
        ...updatePart(current, corridor),
        gapMeters: pair ? nextGap : current.gapMeters,
        returnRoad: pair && current.returnRoad ? updatePart(current.returnRoad, pair.second) : current.returnRoad,
      } : current);
      setFormError("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Lebar jalan tidak dapat diterapkan pada geometri ini.");
    }
  }

  async function saveRoadLayerSettings() {
    const layer = layers.find((item) => item.id === roadBuilderLayerId);
    if (!layer || layer.jenis_fitur === "rumah") return;
    const capacity = roadBuilderCapacity.trim() ? Number(roadBuilderCapacity) : null;
    if (!Number.isFinite(roadBuilderWidthM) || roadBuilderWidthM < 0.5 || roadBuilderWidthM > 100
      || !Number.isFinite(roadBuilderEdgeWidth) || roadBuilderEdgeWidth < 1 || roadBuilderEdgeWidth > 10
      || !Number.isFinite(roadBuilderCenterlineWidth) || roadBuilderCenterlineWidth < 0.5 || roadBuilderCenterlineWidth > 10
      || (capacity !== null && (!Number.isFinite(capacity) || capacity < 0))) {
      setFormError("Periksa kembali lebar jalan, ketebalan garis, dan kapasitas SMP/jam.");
      return;
    }
    setSaving(true);
    setFormError("");
    const { error } = await supabase.from("peta_layer").update({
      lebar_jalan_m: roadBuilderWidthM,
      warna_garis: roadBuilderEdgeColor,
      warna_area: roadBuilderFillColor,
      ketebalan_garis: roadBuilderEdgeWidth,
      warna_garis_tengah: roadBuilderCenterlineColor,
      ketebalan_garis_tengah: roadBuilderCenterlineWidth,
        jenis_garis_tengah: roadBuilderLinePattern,
        ujung_garis: roadBuilderLineCap,
        kapasitas_smp_jam: capacity,
      diperbarui_oleh: penggunaId,
      diperbarui_pada: new Date().toISOString(),
    }).eq("desa_id", desaId).eq("id", layer.id);
    if (error) setFormError(error.message);
    else {
      await loadLayers();
      setFormSuccess("Pengaturan sub-layer " + layer.nama + " berhasil disimpan.");
    }
    setSaving(false);
  }

  async function createRoadSubLayer() {
    const parent = layers.find((layer) => layer.kode_layer === "default-jalan" && layer.jenis_fitur === "jalan");
    if (!parent) {
      setFormError("Layer induk Jalan belum tersedia. Terapkan migrasi Jalan Paralel terlebih dahulu.");
      return;
    }
    const name = newRoadSubLayerName.trim();
    if (name.length < 3) {
      setFormError("Nama sub-layer minimal 3 karakter.");
      return;
    }
    const capacity = roadBuilderCapacity.trim() ? Number(roadBuilderCapacity) : null;
    if (!Number.isFinite(roadBuilderWidthM) || roadBuilderWidthM < 0.5 || roadBuilderWidthM > 100
      || !Number.isFinite(roadBuilderEdgeWidth) || roadBuilderEdgeWidth < 1 || roadBuilderEdgeWidth > 10
      || !Number.isFinite(roadBuilderCenterlineWidth) || roadBuilderCenterlineWidth <= 0 || roadBuilderCenterlineWidth > 10
      || (capacity !== null && (!Number.isFinite(capacity) || capacity < 0))) {
      setFormError("Periksa kembali lebar, ketebalan garis, dan kapasitas jalan.");
      return;
    }
    setSaving(true);
    setFormError("");
    const result = await supabase.from("peta_layer").insert({
      desa_id: desaId,
      kode_layer: "custom-jalan-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
      nama: name,
      jenis_fitur: "jalan",
      tipe_geometri: "Polygon",
      parent_layer_id: parent.id,
      warna_garis: roadBuilderEdgeColor,
      warna_area: roadBuilderFillColor,
      ketebalan_garis: roadBuilderEdgeWidth,
      opasitas_area: 0.78,
      lebar_jalan_m: roadBuilderWidthM,
      warna_garis_tengah: roadBuilderCenterlineColor,
      ketebalan_garis_tengah: roadBuilderCenterlineWidth,
        jenis_garis_tengah: roadBuilderLinePattern,
        ujung_garis: roadBuilderLineCap,
        kapasitas_smp_jam: capacity,
      urutan: layers.length ? Math.max(...layers.map((item) => item.urutan)) + 1 : 1,
      terlihat: true,
      bawaan: false,
      dibuat_oleh: penggunaId,
    }).select("id").single();
    if (result.error || !result.data) {
      setFormError(result.error?.message ?? "Sub-layer jalan gagal dibuat.");
      setSaving(false);
      return;
    }
    setNewRoadSubLayerName("");
    setRoadSubLayerFormOpen(false);
    await loadLayers();
    const newLayerId = String(result.data.id);
    setRoadBuilderLayerId(newLayerId);
    setFormSuccess("Sub-layer " + name + " berhasil ditambahkan di bawah layer Jalan.");
    setSaving(false);
  }



  function openElementLayerMove() {
    if (!selectedElement) return;
    setMoveLayerTargetId(moveLayerCandidates[0]?.id ?? "");
    const sourceLayer = layers.find((layer) => layer.id === selectedElement.layer_id) ?? null;
    const sourceParentId = sourceLayer?.parent_layer_id ?? sourceLayer?.id ?? "";
    const compatibleParent = moveLayerParentCandidates.some((layer) => layer.id === sourceParentId);
    setMoveLayerParentId(compatibleParent ? sourceParentId : moveLayerParentCandidates[0]?.id ?? "");
    setMoveLayerNewName(selectedElement.jenis_fitur === "jalan" ? "Jalan Kabupaten" : "");
    setMoveLayerCreateNew(moveLayerCandidates.length === 0);
    setMoveLayerOpen(true);
    setFormError("");
  }

  async function moveSelectedElementToLayer() {
    if (!selectedElement) return;

    let targetLayerId = moveLayerTargetId;
    let createdLayerId: string | null = null;
    setMoveLayerSaving(true);
    setFormError("");

    if (moveLayerCreateNew) {
      const name = moveLayerNewName.trim();
      if (name.length < 3) {
        setFormError("Nama sub-layer minimal 3 karakter.");
        setMoveLayerSaving(false);
        return;
      }

      const sourceLayer = layers.find((layer) => layer.id === selectedElement.layer_id) ?? null;
      const parentLayer = moveLayerParentCandidates.find((layer) => layer.id === moveLayerParentId) ?? null;
      if (!parentLayer || parentLayer.jenis_fitur !== selectedElement.jenis_fitur) {
        setFormError("Pilih kelompok layer utama tujuan yang sesuai dengan jenis objek.");
        setMoveLayerSaving(false);
        return;
      }

      const duplicate = layers.find((layer) =>
        layer.parent_layer_id === parentLayer.id
        && layer.nama.trim().toLocaleLowerCase("id-ID") === name.toLocaleLowerCase("id-ID")
      );
      if (duplicate) {
        setFormError("Sub-layer dengan nama tersebut sudah ada. Pilih mode layer tersedia dan gunakan " + duplicate.nama + ".");
        setMoveLayerSaving(false);
        return;
      }

      const geometryType = selectedElementLayerGeometryType;
      if (!geometryType) {
        setFormError("Tipe geometri objek tidak dapat dikenali.");
        setMoveLayerSaving(false);
        return;
      }

      const styleLayer = sourceLayer ?? parentLayer;
      const inserted = await supabase.from("peta_layer").insert({
        desa_id: desaId,
        kode_layer: "custom-" + selectedElement.jenis_fitur + "-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
        nama: name,
        jenis_fitur: selectedElement.jenis_fitur,
        tipe_geometri: geometryType,
        parent_layer_id: parentLayer.id,
        warna_garis: styleLayer.warna_garis,
        warna_area: styleLayer.warna_area,
        ketebalan_garis: styleLayer.ketebalan_garis,
        opasitas_area: styleLayer.opasitas_area,
        jenis_garis: styleLayer.jenis_garis ?? "menerus",
        ujung_garis: styleLayer.ujung_garis ?? "bulat",
        ...(selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson ? {
          lebar_jalan_m: styleLayer.lebar_jalan_m ?? 4,
          warna_garis_tengah: styleLayer.warna_garis_tengah ?? "#ffffff",
          ketebalan_garis_tengah: styleLayer.ketebalan_garis_tengah ?? 1.5,
          jenis_garis_tengah: styleLayer.jenis_garis_tengah ?? "putus_putus",
          kapasitas_smp_jam: styleLayer.kapasitas_smp_jam ?? null,
        } : {}),
        urutan: layers.length ? Math.max(...layers.map((layer) => layer.urutan)) + 10 : 10,
        terlihat: true,
        bawaan: false,
        dibuat_oleh: penggunaId,
      }).select("id").single();

      if (inserted.error || !inserted.data) {
        setFormError(inserted.error?.message ?? "Sub-layer baru gagal dibuat.");
        setMoveLayerSaving(false);
        return;
      }
      targetLayerId = String(inserted.data.id);
      createdLayerId = targetLayerId;
    }

    const targetLayer = layers.find((layer) => layer.id === targetLayerId);
    const compatibleTarget = targetLayer && moveLayerCandidates.some((layer) => layer.id === targetLayer.id);
    if (!moveLayerCreateNew && (!targetLayer || !compatibleTarget)) {
      setFormError("Pilih layer tujuan yang sesuai dengan jenis objek dan geometri saat ini.");
      setMoveLayerSaving(false);
      return;
    }
    if (!targetLayerId || targetLayerId === selectedElement.layer_id) {
      setFormError("Pilih layer tujuan yang berbeda dari layer saat ini.");
      setMoveLayerSaving(false);
      return;
    }

    const { data, error } = await supabase.from("peta_elemen")
      .update({
        layer_id: targetLayerId,
        diperbarui_oleh: penggunaId,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("desa_id", desaId)
      .eq("id", selectedElement.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      if (createdLayerId) {
        await supabase.from("peta_layer").delete().eq("desa_id", desaId).eq("id", createdLayerId);
      }
      setFormError(error?.message ?? "Objek tidak berhasil dipindahkan. Data geometri tetap berada pada layer lama.");
      setMoveLayerSaving(false);
      return;
    }

    const destinationName = moveLayerCreateNew ? moveLayerNewName.trim() : targetLayer?.nama ?? "layer tujuan";
    await Promise.all([loadLayers(), loadElements()]);
    setSelectedElementId(selectedElement.id);
    setMoveLayerOpen(false);
    setMoveLayerTargetId("");
    setMoveLayerCreateNew(false);
    setFormSuccess(
      "Objek " + (selectedElement.nama ? "\"" + selectedElement.nama + "\"" : "terpilih")
      + " berhasil dipindahkan ke " + destinationName
      + ". Geometri, nama, keterangan, dan atribut objek tetap dipertahankan."
    );
    setMoveLayerSaving(false);
  }

  async function importKmlFile(file: File | null) {
    if (!file) return;
    setKmlImportMessage("");
    const targetLayer = layers.find((layer) => layer.id === kmlTargetLayerId);
    if (!targetLayer || targetLayer.tipe_geometri === "Text"
      || (targetLayer.jenis_fitur === "rumah" && targetLayer.tipe_geometri !== "Polygon")) {
      setKmlImportMessage("Pilih layer tujuan dengan tipe geometri yang sesuai. Layer Rumah harus bertipe Polygon.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setKmlImportMessage("Ukuran KML melebihi batas 50 MB.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".kml")) {
      setKmlImportMessage("Format belum sesuai. Gunakan file .kml.");
      return;
    }

    setKmlImporting(true);
    try {
      const xml = new DOMParser().parseFromString(await file.text(), "text/xml");
      if (xml.querySelector("parsererror")) throw new Error("Struktur KML tidak valid atau file rusak.");
      const converter = await import("@tmcw/togeojson");
      const collection = converter.kml(xml) as FeatureCollection;
      const features = collection.features ?? [];
      if (!features.length) throw new Error("File KML tidak berisi geometri yang dapat diimpor.");
      if (features.length > 5000) throw new Error("File berisi lebih dari 5.000 fitur. Pecah KML menjadi beberapa file.");

      if (targetLayer.jenis_fitur === "rumah") {
        const existingHouseGeometries: unknown[] = [];
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await supabase.from("bangunan_rumah")
            .select("bentuk_geojson")
            .eq("desa_id", desaId)
            .range(offset, offset + 999);
          if (error) throw new Error("Data rumah yang sudah ada tidak dapat diperiksa untuk mencegah duplikasi. " + error.message);
          (data ?? []).forEach((item) => existingHouseGeometries.push(item.bentuk_geojson));
          if ((data ?? []).length < 1000) break;
        }

        const knownFingerprints = new Set<string>();
        existingHouseGeometries.forEach((geometry) => {
          const fingerprint = createPolygonFingerprint(geometry);
          if (fingerprint) knownFingerprints.add(fingerprint);
        });

        const houseRows: Array<Record<string, unknown>> = [];
        let duplicateCount = 0;
        let skippedHouseCount = 0;
        features.forEach((feature) => {
          const polygonalGeometry = extractPolygonalGeometry(feature.geometry);
          if (!polygonalGeometry) {
            skippedHouseCount += 1;
            return;
          }

          const fingerprint = createPolygonFingerprint(polygonalGeometry);
          if (!fingerprint) {
            skippedHouseCount += 1;
            return;
          }
          if (knownFingerprints.has(fingerprint)) {
            duplicateCount += 1;
            return;
          }
          knownFingerprints.add(fingerprint);

          const properties = (feature.properties ?? {}) as Record<string, unknown>;
          const sourceName = String(properties.name ?? properties.Name ?? "").trim();
          const descriptionValue = properties.description ?? properties.Description ?? "";
          const description = typeof descriptionValue === "string"
            ? descriptionValue.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4000)
            : "";

          houseRows.push({
            desa_id: desaId,
            kode_bangunan: "BJ-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
            alamat: null,
            rt: null,
            rw: null,
            dusun: null,
            bentuk_geojson: polygonalGeometry,
            status_verifikasi: "belum_diverifikasi",
            catatan: null,
            layer_id: targetLayer.id,
            warna_garis: null,
            warna_area: null,
            ketebalan_garis: null,
            opasitas_area: null,
            jenis_bangunan: "rumah_tinggal",
            nama_bangunan: sourceName ? sourceName.slice(0, 180) : null,
            fungsi_bangunan: null,
            pemilik_nama: null,
            kapasitas_nilai: null,
            kapasitas_satuan: null,
            detail_bangunan: {
              sumber_impor: "Google Earth KML",
              file_sumber: file.name.slice(0, 255),
              nama_placemark: sourceName || null,
              deskripsi_placemark: description || null,
            },
            riwayat_kepemilikan: [],
            dibuat_oleh: penggunaId,
            diperbarui_oleh: penggunaId,
          });
        });

        if (!houseRows.length) {
          setKmlImportMessage(
            "Tidak ada polygon rumah baru untuk disimpan."
            + (duplicateCount ? " " + duplicateCount.toLocaleString("id-ID") + " geometri identik sudah ada dan dilewati." : "")
            + (skippedHouseCount ? " " + skippedHouseCount.toLocaleString("id-ID") + " fitur bukan polygon rumah atau tidak valid." : ""),
          );
          return;
        }

        let importedHouseCount = 0;
        for (let offset = 0; offset < houseRows.length; offset += 100) {
          const batch = houseRows.slice(offset, offset + 100);
          const { error } = await supabase.from("bangunan_rumah").insert(batch);
          if (error) {
            throw new Error("Impor berhenti setelah " + importedHouseCount.toLocaleString("id-ID") + " polygon tersimpan. " + error.message);
          }
          importedHouseCount += batch.length;
        }

        await Promise.all([loadBuildings(true), loadBuildingHouseholdHeads()]);
        setKmlImportMessage(
          importedHouseCount.toLocaleString("id-ID") + " polygon rumah berhasil diimpor ke database Bangunan Rumah sebagai belum diverifikasi."
          + (duplicateCount ? " " + duplicateCount.toLocaleString("id-ID") + " geometri identik dilewati agar tidak duplikat." : "")
          + (skippedHouseCount ? " " + skippedHouseCount.toLocaleString("id-ID") + " fitur bukan polygon rumah atau tidak valid dilewati." : "")
          + " Nama Placemark disimpan sebagai nama bangunan; relasi KK tidak diubah.",
        );
        return;
      }

      const baseName = file.name.replace(/\.kml$/i, "");
      const rows: Array<Record<string, unknown>> = [];
      let skipped = 0;
      features.forEach((feature, featureIndex) => {
        const geometry = feature.geometry;
        if (!geometry) {
          skipped += 1;
          return;
        }
        const properties = (feature.properties ?? {}) as Record<string, unknown>;
        const sourceName = String(properties.name ?? properties.Name ?? "").trim();
        const name = sourceName || (baseName + " " + String(featureIndex + 1));
        const descriptionValue = properties.description ?? properties.Description ?? "";
        const description = typeof descriptionValue === "string" ? descriptionValue.replace(/<[^>]*>/g, " ").trim().slice(0, 4000) : "";
        const common = {
          desa_id: desaId,
          kode_elemen: "MAP-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
          jenis_fitur: targetLayer.jenis_fitur,
          layer_id: targetLayer.id,
          nama: name.slice(0, 180),
          keterangan: description || null,
          warna_garis: targetLayer.warna_garis,
          warna_area: targetLayer.warna_area,
          ketebalan_garis: targetLayer.ketebalan_garis,
          opasitas_area: targetLayer.opasitas_area,
          dibuat_oleh: penggunaId,
        };

        if (targetLayer.jenis_fitur === "jalan" && (geometry.type === "LineString" || geometry.type === "MultiLineString")) {
          const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
          lines.forEach((coordinates, partIndex) => {
            try {
              const width = Number(targetLayer.lebar_jalan_m ?? 4);
              const corridor = createRoadCorridor(coordinates as number[][], width, targetLayer.ujung_garis === "bulat" ? "bulat" : "datar");
              rows.push({
                ...common,
                kode_elemen: "MAP-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
                nama: lines.length > 1 ? (name + " - " + String(partIndex + 1)).slice(0, 180) : name.slice(0, 180),
                bentuk_geojson: corridor.polygon,
                centerline_geojson: corridor.centerline,
                lebar_jalan_m: width,
                warna_garis_tengah: targetLayer.warna_garis_tengah ?? "#ffffff",
                ketebalan_garis_tengah: targetLayer.ketebalan_garis_tengah ?? 1.5,
                jenis_garis_tengah: targetLayer.jenis_garis_tengah ?? "putus_putus",
                kapasitas_smp_jam: targetLayer.kapasitas_smp_jam ?? null,
              });
            } catch {
              skipped += 1;
            }
          });
          return;
        }

        const compatible = targetLayer.jenis_fitur === "jalan"
          ? geometry.type === "Polygon" || geometry.type === "MultiPolygon"
          : targetLayer.tipe_geometri === "LineString"
            ? geometry.type === "LineString" || geometry.type === "MultiLineString"
            : targetLayer.tipe_geometri === "Polygon"
              ? geometry.type === "Polygon" || geometry.type === "MultiPolygon"
              : targetLayer.tipe_geometri === "Point"
                ? geometry.type === "Point" || geometry.type === "MultiPoint"
                : false;
        if (!compatible) {
          skipped += 1;
          return;
        }
        rows.push({ ...common, bentuk_geojson: geometry });
      });

      if (!rows.length) throw new Error("Tidak ada geometri yang cocok dengan layer " + targetLayer.nama + ". " + skipped + " fitur dilewati.");
      let importedCount = 0;
      const importedRoadIds: string[] = [];
      for (let offset = 0; offset < rows.length; offset += 100) {
        const batch = rows.slice(offset, offset + 100);
        const { data, error } = await supabase.from("peta_elemen")
          .insert(batch)
          .select("id,jenis_fitur,centerline_geojson");
        if (error) throw new Error("Impor berhenti setelah " + importedCount + " fitur. " + error.message);
        importedCount += data?.length ?? 0;
        (data ?? []).forEach((item) => {
          if (item.jenis_fitur === "jalan" && item.centerline_geojson) importedRoadIds.push(String(item.id));
        });
      }

      let topologyFailures = 0;
      for (let offset = 0; offset < importedRoadIds.length; offset += 12) {
        const results = await Promise.all(importedRoadIds.slice(offset, offset + 12).map((roadId) =>
          supabase.rpc("sinkronkan_jaringan_jalan", {
            p_desa_id: desaId,
            p_ruas_id: roadId,
            p_toleransi_m: roadSnapToleranceM,
          })
        ));
        topologyFailures += results.filter((result) => result.error).length;
      }
      await Promise.all([loadElements(), loadLayers(), loadRoadNetworkNodes(), loadRoadMaintenance()]);
      setKmlImportMessage(
        importedCount.toLocaleString("id-ID") + " fitur berhasil diimpor ke layer " + targetLayer.nama
        + (skipped ? ". " + skipped.toLocaleString("id-ID") + " fitur dilewati karena geometri tidak cocok atau tidak valid." : ".")
        + (topologyFailures ? " " + topologyFailures + " ruas belum tersinkron ke topologi." : ""),
      );
    } catch (error) {
      setKmlImportMessage(error instanceof Error ? error.message : "File KML gagal diproses.");
    } finally {
      setKmlImporting(false);
      if (kmlFileInputRef.current) kmlFileInputRef.current.value = "";
    }
  }

  async function saveRoadMaintenanceSegment() {
    if (!maintenanceRoadId || !pendingMaintenanceGeometry || pendingMaintenanceGeometry.coordinates.length < 2) return;
    const lengthMeters = turfLength({
      type: "Feature",
      properties: {},
      geometry: pendingMaintenanceGeometry as LineString,
    }, { units: "kilometers" }) * 1000;
    if (!Number.isFinite(lengthMeters) || lengthMeters < 0.5) {
      setFormError("Panjang segmen harus minimal 0,5 meter.");
      return;
    }
    setMaintenanceSaving(true);
    setFormError("");
    const colorPayload = roadMaintenanceColorSchemaAvailable ? { warna: maintenanceColor } : {};
    const commonPayload = {
      jenis_kebutuhan: maintenanceKind,
      prioritas: maintenancePriority,
      garis_geojson: pendingMaintenanceGeometry,
      keterangan: maintenanceDescription.trim() || null,
      ...colorPayload,
      diperbarui_pada: new Date().toISOString(),
    };
    const result = maintenanceEditingRecordId
      ? await supabase.from("peta_jalan_kebutuhan").update(commonPayload)
        .eq("desa_id", desaId)
        .eq("ruas_id", maintenanceRoadId)
        .eq("id", maintenanceEditingRecordId)
      : await supabase.from("peta_jalan_kebutuhan").insert({
        desa_id: desaId,
        ruas_id: maintenanceRoadId,
        ...commonPayload,
        status: "direncanakan",
        dibuat_oleh: penggunaId,
      });
    if (result.error) {
      setFormError((maintenanceEditingRecordId ? "Perubahan blok belum tersimpan. " : "Segmen belum tersimpan. ")
        + result.error.message);
      setMaintenanceSaving(false);
      return;
    }
    const savedRoadId = maintenanceRoadId;
    const wasEditing = Boolean(maintenanceEditingRecordId);
    maintenanceDrawingRef.current = false;
    setMaintenanceDrawing(false);
    setPendingMaintenanceGeometry(null);
    setMaintenanceEditingRecordId(null);
    setMaintenanceDescription("");
    await loadRoadMaintenance();
    setSelectedElementId(savedRoadId);
    setShowSidePanel(true);
    setFormSuccess(wasEditing
      ? "Vertex blok perbaikan berhasil diperbarui. Geometri ruas jalan utama tetap tidak berubah."
      : "Segmen kebutuhan jalan berhasil disimpan. Panjang dihitung ulang oleh database berdasarkan geometri.");
    setMaintenanceDrawing(false);
    setFeatureDrawConfig(null);
    setMaintenanceRoadId(null);
    setMaintenanceSaving(false);
  }

  async function deleteRoadMaintenanceSegment(recordId: string) {
    const record = roadMaintenanceRecords.find((item) => item.id === recordId);
    if (!record) {
      setFormError("Blok perbaikan tidak ditemukan. Muat ulang daftar segmen.");
      return;
    }
    const confirmed = window.confirm(
      "Hapus hanya blok " + (record.jenis_kebutuhan === "pembangunan" ? "pembangunan" : "pemeliharaan")
      + " sepanjang " + formatRoadLength(Number(record.panjang_meter)) + "?\n\n"
      + "Ruas jalan utama dan centerline tidak akan dihapus."
    );
    if (!confirmed) return;

    setMaintenanceDeletingId(recordId);
    setFormError("");
    const { error } = await supabase.from("peta_jalan_kebutuhan")
      .delete()
      .eq("desa_id", desaId)
      .eq("ruas_id", record.ruas_id)
      .eq("id", recordId);
    if (error) {
      setFormError("Blok perbaikan gagal dihapus. " + error.message);
      setMaintenanceDeletingId(null);
      return;
    }
    if (maintenanceEditingRecordId === recordId) {
      maintenanceDrawingRef.current = false;
      setMaintenanceEditingRecordId(null);
      setPendingMaintenanceGeometry(null);
      setMaintenanceDrawing(false);
      setFeatureDrawConfig(null);
      setCancelSignal((value) => value + 1);
    }
    await loadRoadMaintenance();
    setFormSuccess("Blok perbaikan berhasil dihapus. Ruas jalan utama tetap dipertahankan.");
    setMaintenanceDeletingId(null);
  }

  async function updateRoadMaintenanceStatus(recordId: string, status: RoadMaintenanceStatus) {
    const { error } = await supabase.from("peta_jalan_kebutuhan")
      .update({ status, diperbarui_pada: new Date().toISOString() })
      .eq("desa_id", desaId)
      .eq("id", recordId);
    if (error) {
      setFormError(error.message);
      return;
    }
    await loadRoadMaintenance();
  }

  async function savePendingFeature(continueDrawing = false) {
    if (!pendingFeatureGeometry || !pendingFeatureKind) return;
    const isEditing = Boolean(featureEditorId);
    const activeLayer = layers.find((layer) => layer.id === pendingFeatureLayerId) ?? null;
    const isTextLayer = activeLayer?.tipe_geometri === "Text";
    const isRoadBuilderFeature = Boolean(pendingRoadData);
    const layerToContinue = activeLayer;
    if (isTextLayer && !featureName.trim()) {
      setFormError("Isi teks yang akan ditampilkan pada peta.");
      return;
    }
    if (isRoadBuilderFeature && !featureName.trim()) {
      setFormError("Nama jalan wajib diisi agar mudah ditemukan kembali pada layer.");
      return;
    }
    if (isRoadBuilderFeature && pendingRoadData && (
      pendingRoadData.edgeWidth < 1 || pendingRoadData.edgeWidth > 10
      || pendingRoadData.centerlineWidth < 0.5 || pendingRoadData.centerlineWidth > 10
      || (pendingRoadData.capacitySmpHour !== null && (!Number.isFinite(pendingRoadData.capacitySmpHour) || pendingRoadData.capacitySmpHour < 0))
    )) {
      setFormError("Periksa ketebalan garis dan kapasitas jalan sebelum menyimpan.");
      return;
    }
    const isPolygonFeature = pendingFeatureGeometry.type === "Polygon" || pendingFeatureGeometry.type === "MultiPolygon";
    const capacityValue = featureCapacity.trim() ? Number(featureCapacity) : null;
    if (capacityValue !== null && (!Number.isFinite(capacityValue) || capacityValue < 0)) {
      setFormError("Kapasitas bidang harus berupa angka yang tidak negatif.");
      return;
    }
    const roadUsesLayerStyle = Boolean(isRoadBuilderFeature && activeLayer && activeLayer.jenis_fitur !== "rumah");
    setSaving(true);
    setFormError("");
    if (roadUsesLayerStyle && pendingRoadData && pendingFeatureLayerId) {
      const layerUpdate = await supabase.from("peta_layer").update({
        lebar_jalan_m: pendingRoadData.widthMeters,
        warna_garis: pendingRoadData.edgeColor,
        warna_area: pendingRoadData.fillColor,
        ketebalan_garis: pendingRoadData.edgeWidth,
        warna_garis_tengah: pendingRoadData.centerlineColor,
        ketebalan_garis_tengah: pendingRoadData.centerlineWidth,
        jenis_garis_tengah: pendingRoadData.centerlinePattern,
        ujung_garis: pendingRoadData.lineCap,
        kapasitas_smp_jam: pendingRoadData.capacitySmpHour,
        diperbarui_oleh: penggunaId,
        diperbarui_pada: new Date().toISOString(),
      }).eq("desa_id", desaId).eq("id", pendingFeatureLayerId);
      if (layerUpdate.error) {
        setFormError(layerUpdate.error.message);
        setSaving(false);
        return;
      }
    }
    const payload = {
      nama: featureName.trim() || null,
      keterangan: featureDescription.trim() || null,
      bentuk_geojson: pendingFeatureGeometry,
      layer_id: pendingFeatureLayerId,
      warna_garis: isRoadBuilderFeature ? (roadUsesLayerStyle ? null : pendingRoadData?.edgeColor ?? null) : customFeatureStyle ? drawStrokeColor : null,
      warna_area: isRoadBuilderFeature ? (roadUsesLayerStyle ? null : pendingRoadData?.fillColor ?? null) : customFeatureStyle ? drawFillColor : null,
      ketebalan_garis: isRoadBuilderFeature ? (roadUsesLayerStyle ? null : pendingRoadData?.edgeWidth ?? null) : customFeatureStyle ? drawStrokeWidth : null,
      opasitas_area: isRoadBuilderFeature ? (roadUsesLayerStyle ? null : 0.78) : customFeatureStyle ? drawFillOpacity : null,
      jenis_garis: isRoadBuilderFeature ? null : customFeatureStyle ? featureLinePattern : null,
      ujung_garis: isRoadBuilderFeature ? pendingRoadData?.lineCap ?? null : customFeatureStyle ? featureLineCap : null,
      kategori_bidang: isPolygonFeature ? featureCategory : null,
      nomor_bidang: isPolygonFeature ? (featureIdentifier.trim() || null) : null,
      pemilik_nama: isPolygonFeature ? (featureOwner.trim() || null) : null,
      riwayat_kepemilikan: isPolygonFeature ? featureHistory.split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean).map((keterangan, index) => ({ urutan: index + 1, keterangan })) : [],
      atribut_bidang: isPolygonFeature ? { kapasitas_nilai: capacityValue, kapasitas_satuan: featureCapacityUnit.trim() || null } : {},
      kapasitas_nilai: isRoadBuilderFeature ? null : isPolygonFeature ? capacityValue : null,
      kapasitas_satuan: isRoadBuilderFeature ? null : isPolygonFeature ? (featureCapacityUnit.trim() || null) : null,
      ...(isRoadBuilderFeature ? {
        centerline_geojson: pendingRoadData?.centerline ?? null,
        lebar_jalan_m: pendingRoadData?.widthMeters ?? null,
        warna_garis_tengah: !roadUsesLayerStyle ? pendingRoadData?.centerlineColor ?? null : null,
        ketebalan_garis_tengah: !roadUsesLayerStyle ? pendingRoadData?.centerlineWidth ?? null : null,
        jenis_garis_tengah: !roadUsesLayerStyle ? pendingRoadData?.centerlinePattern ?? null : null,
        kapasitas_smp_jam: pendingRoadData?.capacitySmpHour ?? null,
      } : {}),
      diperbarui_oleh: penggunaId,
      diperbarui_pada: new Date().toISOString(),
    };
    const isDualRoad = Boolean(pendingRoadData?.returnRoad && !featureEditorId);
    let savedIds: string[] = [];
    if (featureEditorId) {
      const result = await supabase.from("peta_elemen").update(payload)
        .eq("desa_id", desaId).eq("id", featureEditorId).select("id").maybeSingle();
      if (result.error || !result.data) {
        setFormError(result.error?.message ?? "Elemen peta tidak berhasil disimpan.");
        setSaving(false);
        return;
      }
      savedIds = [String(result.data.id)];
    } else {
      const roadParts = pendingRoadData?.returnRoad
        ? [pendingRoadData, pendingRoadData.returnRoad]
        : pendingRoadData ? [pendingRoadData] : null;
      const rows = roadParts
        ? roadParts.map((part, index) => ({
            ...payload,
            nama: isDualRoad ? `${featureName.trim()} — Arah ${index + 1}` : featureName.trim() || null,
            bentuk_geojson: part.polygon,
            centerline_geojson: part.centerline,
            lebar_jalan_m: part.widthMeters,
            warna_garis_tengah: roadUsesLayerStyle ? null : part.centerlineColor,
            ketebalan_garis_tengah: roadUsesLayerStyle ? null : part.centerlineWidth,
            jenis_garis_tengah: roadUsesLayerStyle ? null : part.centerlinePattern,
            kapasitas_smp_jam: part.capacitySmpHour,
            desa_id: desaId,
            kode_elemen: "MAP-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
            jenis_fitur: pendingFeatureKind,
            layer_id: pendingFeatureLayerId,
            dibuat_oleh: penggunaId,
          }))
        : [{
            ...payload,
            desa_id: desaId,
            kode_elemen: "MAP-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
            jenis_fitur: pendingFeatureKind,
            layer_id: pendingFeatureLayerId,
            dibuat_oleh: penggunaId,
          }];
      const result = await supabase.from("peta_elemen").insert(rows).select("id");
      if (result.error || !result.data?.length) {
        setFormError(result.error?.message ?? "Elemen peta tidak berhasil disimpan.");
        setSaving(false);
        return;
      }
      savedIds = result.data.map((row) => String(row.id));
    }
    const savedId = savedIds[0];
    let roadTopologyWarning = "";
    if (isRoadBuilderFeature) {
      for (const id of savedIds) {
        const topologyResult = await supabase.rpc("sinkronkan_jaringan_jalan", {
          p_desa_id: desaId,
          p_ruas_id: id,
          p_toleransi_m: roadSnapToleranceM,
        });
        if (topologyResult.error) {
          roadTopologyWarning = topologyResult.error.message;
          break;
        }
      }
    }
    setPendingFeatureGeometry(null);
    setPendingFeatureKind(null);
    setPendingFeatureLayerId(null);
    setPendingRoadData(null);
    setRoadBuilderDrawing(false);
    setFeatureEditorId(null);
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setFeatureName("");
    setFeatureDescription("");
    setFeatureOwner("");
    setFeatureIdentifier("");
    setFeatureHistory("");
    setFeatureCapacity("");
    setFeatureCapacityUnit("");
    setMergeElementSelection([]);
    await loadElements();
    await loadLayers();
    if (isRoadBuilderFeature) await loadRoadNetworkNodes();
    if (isEditing) {
      setSelectedElementId(savedId);
      setShowSidePanel(true);
      setFormSuccess("");
    } else if (isTextLayer) {
      setSelectedElementId(savedId);
      setShowSidePanel(true);
      setFormSuccess("");
    } else if (isRoadBuilderFeature) {
      setSelectedElementId(savedId);
      setShowSidePanel(true);
      setRoadBuilderOpen(false);
      setShowLayerTools(false);
      setFormSuccess("");
      if (roadTopologyWarning) setFormError("Ruas sudah tersimpan, tetapi sinkronisasi simpang gagal: " + roadTopologyWarning);
    } else if (pendingFeatureKind === "sungai") {
      setSelectedElementId(null);
      setShowSidePanel(false);
      setFormSuccess("");
    } else {
      setSelectedElementId(null);
      setShowSidePanel(false);
      setFormSuccess("");
    }
    setSaving(false);
    if (!isEditing && continueDrawing && layerToContinue && !isRoadBuilderFeature) startFeatureDrawing(layerToContinue);
  }

  function editSelectedElement() {
    if (!selectedElement) return;
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setFeatureEditorId(selectedElement.id);
    setPendingFeatureKind(selectedElement.jenis_fitur);
    setPendingFeatureLayerId(selectedElement.layer_id);
    setPendingFeatureGeometry(selectedElement.bentuk_geojson);
    const layerStyle = layers.find((layer) => layer.id === selectedElement.layer_id);
    setDrawStrokeColor(selectedElement.warna_garis ?? layerStyle?.warna_garis ?? "#172b24");
    setDrawFillColor(selectedElement.warna_area ?? layerStyle?.warna_area ?? "#60a5fa");
    setDrawStrokeWidth(selectedElement.ketebalan_garis ?? layerStyle?.ketebalan_garis ?? 4);
    setDrawFillOpacity(selectedElement.opasitas_area ?? layerStyle?.opasitas_area ?? 0.28);
    setFeatureLinePattern(selectedElement.jenis_garis ?? layerStyle?.jenis_garis ?? "menerus");
    setFeatureLineCap((selectedElement.ujung_garis ?? layerStyle?.ujung_garis ?? "bulat") === "datar" ? "datar" : "bulat");
    setFeatureCategory(selectedElement.kategori_bidang ?? "tanah");
    setFeatureOwner(selectedElement.pemilik_nama ?? "");
    setFeatureIdentifier(selectedElement.nomor_bidang ?? "");
    setFeatureHistory((selectedElement.riwayat_kepemilikan ?? []).map((entry) => entry.keterangan ?? "").filter(Boolean).join("\n"));
    setFeatureCapacity(selectedElement.kapasitas_nilai == null ? "" : String(selectedElement.kapasitas_nilai));
    setFeatureCapacityUnit(selectedElement.kapasitas_satuan ?? "");
    setCustomFeatureStyle(Boolean(selectedElement.warna_garis || selectedElement.warna_area || selectedElement.ketebalan_garis || selectedElement.opasitas_area || selectedElement.jenis_garis || selectedElement.ujung_garis));
    setFeatureName(selectedElement.nama ?? "");
    setFeatureDescription(selectedElement.keterangan ?? "");
    setFormError("");
  }

  function beginElementGeometryEdit() {
    if (!selectedElement) return;
    if (selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson) {
      if (selectedElement.centerline_geojson.type !== "LineString") {
        setFormError("Editor jaringan jalan membutuhkan satu centerline LineString. Pecah MultiLineString menjadi beberapa ruas terlebih dahulu.");
        return;
      }
      const roadLayer = layers.find((layer) => layer.id === selectedElement.layer_id);
      const width = selectedElement.lebar_jalan_m ?? roadLayer?.lebar_jalan_m ?? 4;
      setRoadEditWidthInput(String(width));
      setEditingElementId(selectedElement.id);
      setEditedFeatureGeometry(selectedElement.centerline_geojson);
      setFormError("");
      setFormSuccess("");
      return;
    }
    setEditingElementId(selectedElement.id);
    setEditedFeatureGeometry(null);
    setFormError("");
  }

  const handleRoadCutPoint = useCallback((roadId: string, coordinate: [number, number]) => {
    if (roadCutSavingRef.current || pendingRoadSplit) return;
    const road = elements.find((item) => item.id === roadId && item.jenis_fitur === "jalan");
    if (!road?.centerline_geojson || road.centerline_geojson.type !== "LineString") {
      setFormError("Ruas ini belum memiliki satu centerline LineString yang kontinu. Rapikan centerline terlebih dahulu.");
      setRoadCutTargetId(null);
      return;
    }

    const roadLayer = layers.find((layer) => layer.id === road.layer_id);
    const widthMeters = Number(road.lebar_jalan_m ?? roadLayer?.lebar_jalan_m ?? 4);
    if (!Number.isFinite(widthMeters) || widthMeters < 0.5 || widthMeters > 100) {
      setFormError("Lebar ruas tidak valid. Periksa pengaturan sub-layer jalan sebelum memotong.");
      return;
    }

    setFormError("");
    setFormSuccess("");
    try {
      // A click anywhere on the road surface is projected to its centerline.
      // The snap tolerance follows the configured road width, with safe bounds.
      const snapDistance = Math.min(70, Math.max(12, widthMeters / 2 + 10));
      const split = splitRoadCenterlineAtPoint(
        road.centerline_geojson as LineString,
        coordinate,
        snapDistance,
      );
      const capStyle = road.ujung_garis === "bulat" ? "bulat" : "datar";
      const firstCorridor = createRoadCorridor(split.first.coordinates, widthMeters, capStyle);
      const secondCorridor = createRoadCorridor(split.second.coordinates, widthMeters, capStyle);
      setPendingRoadSplit({
        roadId,
        roadName: road.nama,
        widthMeters,
        split,
        firstCorridor,
        secondCorridor,
      });
      setRoadCutTargetId(null);
      setSelectedElementId(roadId);
      setShowSidePanel(true);
      setFormSuccess("Pratinjau potongan siap. Periksa dua ruas berwarna pada peta, lalu pilih Terapkan atau Batal.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Pratinjau potongan tidak dapat dibuat.");
    }
  }, [elements, layers, pendingRoadSplit]);

  async function applyRoadCutPreview() {
    if (!pendingRoadSplit || roadCutSavingRef.current) return;
    roadCutSavingRef.current = true;
    setRoadCutSaving(true);
    setFormError("");
    setFormSuccess("");
    try {
      const { data, error } = await supabase.rpc("potong_ruas_jalan", {
        p_desa_id: desaId,
        p_ruas_id: pendingRoadSplit.roadId,
        p_centerline_bagian_1: pendingRoadSplit.firstCorridor.centerline,
        p_centerline_bagian_2: pendingRoadSplit.secondCorridor.centerline,
        p_polygon_bagian_1: pendingRoadSplit.firstCorridor.polygon,
        p_polygon_bagian_2: pendingRoadSplit.secondCorridor.polygon,
        p_pengguna_id: penggunaId,
        p_toleransi_m: roadSnapToleranceM,
      });
      if (error) throw error;

      const result = data as { id_bagian_2?: string; nama_bagian_2?: string } | null;
      const completed = pendingRoadSplit;
      setPendingRoadSplit(null);
      setRoadCutTargetId(null);
      setSelectedElementId(completed.roadId);
      setShowSidePanel(true);
      await Promise.all([loadElements(), loadRoadNetworkNodes()]);
      if (showGeometryStatistics) await loadGeometryStatistics();
      setFormSuccess(
        "Ruas " + (completed.roadName ?? "jalan") + " berhasil dipotong menjadi dua. "
        + "Bagian 1: " + formatRoadLength(completed.firstCorridor.lengthMeters)
        + "; Bagian 2: " + formatRoadLength(completed.secondCorridor.lengthMeters)
        + ". Geometri, lebar, gaya, dan jaringan simpang kedua ruas sudah disinkronkan."
        + (result?.id_bagian_2 ? " ID ruas baru: " + result.id_bagian_2 : ""),
      );
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Jalan gagal dipotong. Pratinjau tetap tersedia untuk dicoba kembali.");
    } finally {
      roadCutSavingRef.current = false;
      setRoadCutSaving(false);
    }
  }

  async function saveEditedFeatureGeometry() {
    if (!editingElementId || !editedFeatureGeometry) return;
    setSaving(true);
    setFormError("");
    const editingRoad = selectedElement?.id === editingElementId
      && selectedElement.jenis_fitur === "jalan"
      && Boolean(selectedElement.centerline_geojson);

    if (editingRoad) {
      if (editedFeatureGeometry.type !== "LineString") {
        setFormError("Centerline jalan harus berupa satu LineString yang kontinu. Pecah jalur bercabang menjadi ruas terpisah.");
        setSaving(false);
        return;
      }
      const widthMeters = Number(roadEditWidthInput);
      if (!Number.isFinite(widthMeters) || widthMeters < 0.5 || widthMeters > 100) {
        setFormError("Lebar ruas harus antara 0,5 hingga 100 meter.");
        setSaving(false);
        return;
      }
      let corridor: ReturnType<typeof createRoadCorridor>;
      try {
        const roadStyle = layers.find((layer) => layer.id === selectedElement?.layer_id);
        const capSetting = selectedElement?.ujung_garis ?? roadStyle?.ujung_garis;
        corridor = createRoadCorridor(editedFeatureGeometry.coordinates, widthMeters, capSetting === "bulat" ? "bulat" : "datar");
      } catch (error) {
        setFormError(error instanceof Error ? error.message : "Koridor tidak dapat dibentuk dari centerline baru.");
        setSaving(false);
        return;
      }
      const { data, error } = await supabase
        .from("peta_elemen")
        .update({
          bentuk_geojson: corridor.polygon,
          centerline_geojson: corridor.centerline,
          lebar_jalan_m: widthMeters,
          diperbarui_oleh: penggunaId,
          diperbarui_pada: new Date().toISOString(),
        })
        .eq("desa_id", desaId)
        .eq("id", editingElementId)
        .select("id")
        .maybeSingle();
      if (error || !data) {
        setFormError(error?.message ?? "Geometri ruas jalan tidak berhasil diperbarui.");
        setSaving(false);
        return;
      }

      const topology = await supabase.rpc("sinkronkan_jaringan_jalan", {
        p_desa_id: desaId,
        p_ruas_id: editingElementId,
        p_toleransi_m: roadSnapToleranceM,
      });
      setEditingElementId(null);
      setEditedFeatureGeometry(null);
      await Promise.all([loadElements(), loadRoadNetworkNodes()]);
      setSelectedElementId(editingElementId);
      setShowSidePanel(true);
      setRoadBuilderOpen(false);
      setShowLayerTools(false);
      if (topology.error) {
        setFormError("Geometri jalan berhasil diperbarui, tetapi sinkronisasi simpang perlu diulang: " + topology.error.message);
        setFormSuccess("");
      } else {
        const summary = topology.data as { jumlah_koneksi?: number; jumlah_simpang?: number } | null;
        setFormSuccess(
          "Centerline dan polygon ruas " + (selectedElement?.nama ?? "") + " berhasil diperbarui. Panjang " +
          corridor.lengthMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " m · Lebar " +
          widthMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " m · " +
          Number(summary?.jumlah_koneksi ?? 0) + " koneksi · " +
          Number(summary?.jumlah_simpang ?? 0) + " simpang disinkronkan."
        );
      }
      setSaving(false);
      return;
    }

    const { data, error } = await supabase
      .from("peta_elemen")
      .update({
        bentuk_geojson: editedFeatureGeometry,
        diperbarui_oleh: penggunaId,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("desa_id", desaId)
      .eq("id", editingElementId)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Geometri elemen tidak berhasil diperbarui.");
      setSaving(false);
      return;
    }
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    await loadElements();
    setFormSuccess(selectedElement?.jenis_fitur === "sungai"
      ? "Garis tepi polygon sungai berhasil diperbarui. Perubahan lebar sungai mengikuti bentuk tepi yang baru."
      : "Bentuk elemen peta berhasil diperbarui.");
    setSaving(false);
  }

  const handleBulkAreaSelection = useCallback((buildingIds: string[], elementIds: string[]) => {
    if (!buildingIds.length && !elementIds.length) return;
    setBulkDeleteSelection((current) => {
      const next = new Map(current.map((item) => [item.kind + ":" + item.id, item]));
      buildingIds.forEach((id) => next.set("building:" + id, { kind: "building", id }));
      elementIds.forEach((id) => next.set("element:" + id, { kind: "element", id }));
      return Array.from(next.values());
    });
  }, []);

  function toggleQuickProperties() {
    const next = !quickPropertiesEnabled;
    setQuickPropertiesEnabled(next);
    setQuickPropertiesOpen(next && Boolean(selectedElement));
    if (selectedElement) setShowSidePanel(!next);
  }

  function toggleBulkDeleteMode() {
    if (bulkDeleteMode) {
      setBulkDeleteMode(false);
      return;
    }
    if (bulkDeleteSelection.length > 0) {
      setBulkDeleteMode(true);
      return;
    }
    if (isDrawing || drawingTool || editingBuildingId || editingElementId || roadCutTargetId) {
      setFormError("Selesaikan atau batalkan mode gambar/edit terlebih dahulu sebelum memulai hapus massal.");
      return;
    }
    setQuickPropertiesOpen(false);
    setBulkDeleteConfirmOpen(false);
    setSelectedBuildingId(null);
    setSelectedElementId(null);
    setFamilyPopupOpen(false);
    setElementSelectionMode(false);
    setGeometryEditorMode(false);
    setMergeSelection([]);
    setMergeElementSelection([]);
    setShowSidePanel(false);
    setEditingBuildingId(null);
    setEditingElementId(null);
    setEditedGeometry(null);
    setEditedFeatureGeometry(null);
    setBulkDeleteSelection([]);
    setBulkDeleteMode(true);
  }

  async function saveQuickProperties() {
    if (!selectedElement || !canEdit || quickPropertiesSaving) return;
    if (!Number.isFinite(quickPropertiesStrokeWidth) || quickPropertiesStrokeWidth < 1 || quickPropertiesStrokeWidth > 10) {
      setQuickPropertiesMessage("Ketebalan garis harus antara 1 hingga 10 px.");
      return;
    }
    if (!Number.isFinite(quickPropertiesCenterlineWidth) || quickPropertiesCenterlineWidth < 0.5 || quickPropertiesCenterlineWidth > 10) {
      setQuickPropertiesMessage("Ketebalan centerline harus antara 0,5 hingga 10 px.");
      return;
    }
    let rebuiltRoadGeometry: MapElementGeometry | null = null;
    if (selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson?.type === "LineString") {
      const selectedLayer = layers.find((layer) => layer.id === selectedElement.layer_id);
      const previousCap = selectedElement.ujung_garis ?? selectedLayer?.ujung_garis ?? "bulat";
      if (previousCap !== quickPropertiesLineCap) {
        try {
          const width = selectedElement.lebar_jalan_m ?? selectedLayer?.lebar_jalan_m ?? 4;
          rebuiltRoadGeometry = createRoadCorridor(selectedElement.centerline_geojson.coordinates, width, quickPropertiesLineCap).polygon as MapElementGeometry;
        } catch (error) {
          setQuickPropertiesMessage(error instanceof Error ? error.message : "Bentuk ujung koridor tidak dapat dibangun.");
          return;
        }
      }
    }
    setQuickPropertiesSaving(true);
    setQuickPropertiesMessage("");
    const payload = {
      nama: quickPropertiesName.trim() || null,
      warna_garis: quickPropertiesStrokeColor,
      warna_area: quickPropertiesFillColor,
      ketebalan_garis: quickPropertiesStrokeWidth,
      opasitas_area: quickPropertiesFillOpacity / 100,
      jenis_garis: quickPropertiesLinePattern,
      ujung_garis: quickPropertiesLineCap,
      ...(selectedElement.jenis_fitur === "jalan" ? {
        warna_garis_tengah: quickPropertiesCenterlineColor,
        ketebalan_garis_tengah: quickPropertiesCenterlineWidth,
        jenis_garis_tengah: quickPropertiesCenterlinePattern,
      } : {}),
      ...(rebuiltRoadGeometry ? { bentuk_geojson: rebuiltRoadGeometry } : {}),
      diperbarui_oleh: penggunaId,
      diperbarui_pada: new Date().toISOString(),
    };
    const { data, error } = await supabase.from("peta_elemen")
      .update(payload)
      .eq("desa_id", desaId)
      .eq("id", selectedElement.id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setQuickPropertiesMessage(error?.message ?? "Properties tidak tersimpan. Periksa hak akses dan kondisi objek.");
      setQuickPropertiesSaving(false);
      return;
    }
    await loadElements();
    setQuickPropertiesMessage(rebuiltRoadGeometry ? "Gaya tersimpan dan ujung polygon koridor dibentuk ulang sesuai pilihan." : "Nama dan gaya objek berhasil diperbarui.");
    setQuickPropertiesSaving(false);
  }

  async function deleteSelectedElement() {
    if (!selectedElement) return;
    setSaving(true);
    setFormError("");
    const { data, error } = await supabase
      .from("peta_elemen")
      .delete()
      .eq("desa_id", desaId)
      .eq("id", selectedElement.id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Elemen peta tidak ditemukan atau tidak dapat dihapus.");
      setSaving(false);
      return;
    }
    setSelectedElementId(null);
    await Promise.all([loadElements(), loadRoadNetworkNodes()]);
    setFormSuccess("Elemen peta berhasil dihapus. Relasi simpang dan node tanpa koneksi ikut dibersihkan otomatis.");
    setSaving(false);
  }

  function prepareCoordinatePoint() {
    if (!coordinateLat.trim() || !coordinateLon.trim()) {
      setFormError("Latitude dan longitude wajib diisi.");
      return;
    }
    const lat = Number(coordinateLat);
    const lon = Number(coordinateLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setFormError("Koordinat tidak valid. Latitude harus -90 sampai 90 dan longitude -180 sampai 180.");
      return;
    }
    if (!coordinateName.trim()) {
      setFormError("Isi nama titik lokasi terlebih dahulu.");
      return;
    }
    setPendingFeatureKind("titik_lokasi");
    setPendingFeatureLayerId(layers.find((layer) => layer.jenis_fitur === "titik_lokasi")?.id ?? null);
    setCustomFeatureStyle(false);
    setPendingFeatureGeometry({ type: "Point", coordinates: [lon, lat] });
    setShowSidePanel(true);
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setFeatureName(coordinateName.trim());
    setFeatureDescription(coordinateDescription.trim());
    setFeatureEditorId(null);
    setCoordinateOpen(false);
    setSelectedBuildingId(null);
    setSelectedElementId(null);
    setFormError("");
  }

  async function previewSelectedBuildings() {
    if (mergeSelection.length < 2) return;
    setMerging(true);
    setFormError("");
    setMergePreviewGeometry(null);
    const { data, error } = await supabase.rpc("pratinjau_union_polygon_bangunan", {
      p_desa_id: desaId,
      p_ids: mergeSelection,
    });
    if (error || !data || typeof data !== "object" || !("type" in data)) {
      setFormError(error?.message ?? "Pratinjau Union tidak berhasil dibuat. Periksa kembali polygon yang dipilih.");
      setMerging(false);
      return;
    }
    setMergePreviewGeometry(data as BuildingGeometry);
    setMerging(false);
  }

  async function mergeSelectedBuildings() {
    if (mergeSelection.length < 2) return;
    setMerging(true);
    setFormError("");
    const mainId = mergeSelection[0];
    const { data, error } = await supabase.rpc("gabungkan_polygon_bangunan", {
      p_desa_id: desaId,
      p_id_utama: mainId,
      p_ids: mergeSelection,
      p_pengguna_id: penggunaId,
    });
    if (error) {
      setFormError(error.message);
      setMerging(false);
      return;
    }
    setMergeSelection([mainId]);
    setMergePreviewGeometry(null);
    setMergeConfirmOpen(false);
    await loadBuildings(true);
    await loadBuildingHouseholdHeads();
    setSelectedBuildingId(null);
    setFamilyPopupOpen(false);
    setShowSidePanel(false);
    const disconnectedParts = typeof data === "object" && data && "jumlah_polygon_hasil" in data
      ? Number((data as { jumlah_polygon_hasil: number }).jumlah_polygon_hasil)
      : 1;
    setFormSuccess(disconnectedParts > 1
      ? "Union berhasil. Hasilnya terdiri dari " + disconnectedParts + " bagian yang terpisah; semua relasi KK telah dipindahkan ke polygon utama."
      : "Union berhasil. Semua bidang kini menjadi satu bentuk tanpa garis batas internal; relasi KK tetap terhubung.");
    setMerging(false);
  }

  async function saveNewBuilding() {
    if (!pendingGeometry) return;
    if (pendingGeometry.coordinates[0]?.length < 4) {
      setFormError("Batas bangunan belum membentuk polygon yang valid.");
      return;
    }
    if (newBuildingType !== "rumah_tinggal" && !newBuildingName.trim()) {
      setFormError("Nama bangunan wajib diisi untuk bangunan umum/nonhunian.");
      return;
    }
    if (newBuildingCapacity.trim() && (!Number.isFinite(Number(newBuildingCapacity)) || Number(newBuildingCapacity) < 0)) {
      setFormError("Kapasitas bangunan harus berupa angka yang tidak negatif.");
      return;
    }
    setSaving(true);
    setFormError("");
    const code = "BJ-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    const { error } = await supabase
      .from("bangunan_rumah")
      .insert({
        desa_id: desaId,
        kode_bangunan: code,
        alamat: formAddress.trim() || null,
        rt: formRt.trim() || null,
        rw: formRw.trim() || null,
        dusun: formDusun.trim() || null,
        bentuk_geojson: pendingGeometry,
        jenis_bangunan: newBuildingType,
        nama_bangunan: newBuildingName.trim() || null,
        fungsi_bangunan: newBuildingFunction.trim() || null,
        pemilik_nama: newBuildingOwner.trim() || null,
        kapasitas_nilai: newBuildingCapacity.trim() ? Number(newBuildingCapacity) : null,
        kapasitas_satuan: newBuildingCapacityUnit.trim() || null,
        detail_bangunan: { catatan: newBuildingNote.trim() || null },
        riwayat_kepemilikan: [],
        blok_id: buildingBlocksSchemaAvailable ? (pendingBuildingBlockId ?? (selectedBuildingBlockId || null)) : undefined,
        layer_id: houseLayer?.id ?? null,
        warna_garis: null,
        warna_area: null,
        ketebalan_garis: null,
        opasitas_area: null,
        status_verifikasi: "terverifikasi",
        dibuat_oleh: penggunaId,
        diperbarui_oleh: penggunaId,
      });
    if (error) {
      setFormError(error.message);
      setSaving(false);
      return;
    }
    setPendingGeometry(null);
    setSelectedBuildingId(null);
    setFamilyPopupOpen(false);
    setShowSidePanel(false);
    setFormAddress("");
    setFormRt("");
    setFormRw("");
    setFormDusun("");
    setNewBuildingType("rumah_tinggal");
    setNewBuildingName("");
    setNewBuildingFunction("");
    setNewBuildingOwner("");
    const nextBlock = buildingBlocks.find((block) => block.id === (pendingBuildingBlockId ?? selectedBuildingBlockId));
    setNewBuildingCapacity(nextBlock?.kapasitas_default == null ? "" : String(nextBlock.kapasitas_default));
    setNewBuildingCapacityUnit(nextBlock?.kapasitas_satuan_default ?? "");
    setNewBuildingNote("");
    await loadBuildings(true);
    await loadBuildingHouseholdHeads();
    setFormSuccess("");
    setSaving(false);
    const activeTool = drawingToolRef.current;
    if (activeTool === "Rectangle") setRectangleDrawSignal((value) => value + 1);
    else if (activeTool === "Polygon") setDrawSignal((value) => value + 1);
  }

  async function saveEditedGeometry() {
    if (!editingBuildingId || !editedGeometry) return;
    setSaving(true);
    setFormError("");
    const { data, error } = await supabase
      .from("bangunan_rumah")
      .update({ bentuk_geojson: editedGeometry, diperbarui_oleh: penggunaId })
      .eq("desa_id", desaId)
      .eq("id", editingBuildingId)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Perubahan geometri tidak tersimpan. Data mungkin berubah atau akses tidak tersedia.");
      setSaving(false);
      return;
    }

    // Keep the edited geometry as the map's display source until the refreshed
    // database row arrives, so saving never flashes the old polygon position.
    await loadBuildings(true);
    setEditedGeometry(null);
    setEditingBuildingId(null);
    setMovingBuildingId(null);
    setFormSuccess("Batas polygon berhasil diperbarui.");
    setSaving(false);
  }

  function beginAddressEdit() {
    if (!selectedBuilding) return;
    setEditingBuildingId(null);
    setEditedGeometry(null);
    setFormAddress(selectedBuilding.alamat ?? "");
    setFormRt(selectedBuilding.rt ?? "");
    setFormRw(selectedBuilding.rw ?? "");
    setFormDusun(selectedBuilding.dusun ?? "");
    setFormError("");
    setAddressEditorOpen(true);
    setDeleteConfirmOpen(false);
  }

  async function saveBuildingStyle() {
    if (!selectedBuilding) return;
    setSaving(true);
    setFormError("");
    const payload = customBuildingStyle
      ? {
          warna_garis: buildingStrokeColor,
          warna_area: buildingFillColor,
          ketebalan_garis: buildingStrokeWidth,
          opasitas_area: buildingFillOpacity,
          diperbarui_oleh: penggunaId,
        }
      : {
          warna_garis: null,
          warna_area: null,
          ketebalan_garis: null,
          opasitas_area: null,
          diperbarui_oleh: penggunaId,
        };
    const { data, error } = await supabase
      .from("bangunan_rumah")
      .update(payload)
      .eq("desa_id", desaId)
      .eq("id", selectedBuilding.id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Gaya polygon rumah tidak berhasil disimpan.");
      setSaving(false);
      return;
    }
    await loadBuildings(true);
    setFormSuccess(customBuildingStyle
      ? "Gaya kustom polygon rumah berhasil disimpan."
      : "Polygon rumah kembali menggunakan gaya layer Rumah.");
    setSaving(false);
  }

  async function saveBuildingAddress() {
    if (!selectedBuilding) return;
    setSaving(true);
    setFormError("");
    const { data, error } = await supabase
      .from("bangunan_rumah")
      .update({
        alamat: formAddress.trim() || null,
        rt: formRt.trim() || null,
        rw: formRw.trim() || null,
        dusun: formDusun.trim() || null,
        diperbarui_oleh: penggunaId,
      })
      .eq("desa_id", desaId)
      .eq("id", selectedBuilding.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      setFormError(error?.message ?? "Alamat tidak tersimpan. Data mungkin sudah berubah atau akses tidak tersedia.");
      setSaving(false);
      return;
    }

    setAddressEditorOpen(false);
    await loadBuildings(true);
    setFormSuccess("Alamat bangunan berhasil diperbarui.");
    setSaving(false);
  }

  async function saveBuildingClassification() {
    if (!selectedBuilding) return;
    if (!buildingTypeEdit) {
      setFormError("Pilih jenis bangunan terlebih dahulu. Objek yang belum diklasifikasikan tidak dapat ditautkan ke KK.");
      return;
    }
    if (buildingTypeEdit !== "rumah_tinggal" && !buildingNameEdit.trim()) {
      setFormError("Nama bangunan wajib diisi untuk bangunan umum/nonhunian.");
      return;
    }
    const capacity = buildingCapacityEdit.trim() ? Number(buildingCapacityEdit) : null;
    if (capacity !== null && (!Number.isFinite(capacity) || capacity < 0)) {
      setFormError("Kapasitas bangunan harus berupa angka yang tidak negatif.");
      return;
    }
    setSaving(true);
    setFormError("");
    if (buildingTypeEdit !== "rumah_tinggal") {
      const activeLinks = await supabase.from("bangunan_rumah_kartu_keluarga")
        .select("id")
        .eq("desa_id", desaId)
        .eq("bangunan_id", selectedBuilding.id)
        .is("berlaku_sampai", null)
        .limit(1);
      if (activeLinks.error) {
        setFormError("Relasi KK aktif tidak dapat diperiksa: " + activeLinks.error.message);
        setSaving(false);
        return;
      }
      if ((activeLinks.data ?? []).length > 0) {
        setFormError("Bangunan ini masih tertaut ke KK aktif. Lepaskan relasi KK terlebih dahulu sebelum mengubahnya menjadi bangunan nonhunian.");
        setSaving(false);
        return;
      }
    }
    const { data, error } = await supabase.from("bangunan_rumah")
      .update({
        jenis_bangunan: buildingTypeEdit,
        nama_bangunan: buildingNameEdit.trim() || null,
        fungsi_bangunan: buildingFunctionEdit.trim() || null,
        pemilik_nama: buildingOwnerEdit.trim() || null,
        kapasitas_nilai: capacity,
        kapasitas_satuan: buildingCapacityUnitEdit.trim() || null,
        detail_bangunan: { ...(selectedBuilding.detail_bangunan ?? {}), catatan: buildingNoteEdit.trim() || null },
        diperbarui_oleh: penggunaId,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("desa_id", desaId)
      .eq("id", selectedBuilding.id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Jenis dan spesifikasi bangunan tidak berhasil disimpan.");
      setSaving(false);
      return;
    }
    await loadBuildings(true);
    await loadBuildingHouseholdHeads();
    const residential = buildingTypeEdit === "rumah_tinggal";
    setFamilyPopupOpen(residential);
    setShowSidePanel(!residential);
    if (!residential) {
      setHouseholdLinks([]);
      setHouseholds([]);
    }
    setFormSuccess("Jenis dan spesifikasi bangunan berhasil diperbarui.");
    setSaving(false);
  }

  async function deletePolygonById(buildingId: string) {
    setDeletingBuilding(true);
    setFormError("");
    const { data, error } = await supabase.rpc("hapus_polygon_bangunan_dengan_relasi", {
      p_desa_id: desaId,
      p_bangunan_id: buildingId,
    });
    if (error || !data || typeof data !== "object") {
      setFormError(error?.message ?? "Polygon tidak terhapus. Data mungkin sudah berubah atau akses tidak tersedia.");
      setDeletingBuilding(false);
      return;
    }

    const result = data as { kartu_keluarga_ids?: string[] };
    const releasedHouseholdIds = new Set(result.kartu_keluarga_ids ?? householdLinks.map((link) => link.kartu_keluarga_id));
    setResidentResults((rows) => rows.map((row) => releasedHouseholdIds.has(row.household_id)
      ? { ...row, tertaut_bangunan_id: null }
      : row));
    setSelectedBuildingId(null);
    setSelectedElementId(null);
    setMergeSelection((current) => current.filter((id) => id !== buildingId));
    setMergePreviewGeometry(null);
    setPendingBuildingDeleteId(null);
    setMovingBuildingId(null);
    setEditingBuildingId(null);
    setEditedGeometry(null);
    setDeleteConfirmOpen(false);
    setAddressEditorOpen(false);
    setHouseholdLinks([]);
    setHouseholds([]);
    setKkResults([]);
    setReplacingLinkId(null);
    setFamilyPopupOpen(false);
    await loadBuildings(true);
    await loadBuildingHouseholdHeads();
    const removedRelations = typeof data === "object" && "jumlah_relasi_dihapus" in data
      ? Number((data as { jumlah_relasi_dihapus: number }).jumlah_relasi_dihapus)
      : releasedHouseholdIds.size;
    setFormSuccess("Polygon berhasil dihapus. " + removedRelations + " relasi KK ikut dilepaskan; data induk KK dan penduduk tetap tersimpan.");
    setDeletingBuilding(false);
  }

  async function deleteSelectedBuilding() {
    if (!selectedBuilding) return;
    await deletePolygonById(selectedBuilding.id);
  }

  async function deleteBulkSelected() {
    if (!bulkDeleteSelection.length || bulkDeleteRunning) return;
    setBulkDeleteRunning(true);
    setFormError("");
    setFormSuccess("");
    const requested = [...bulkDeleteSelection];
    const deletedKeys = new Set<string>();
    const failures: string[] = [];
    const buildingIds = requested.filter((item) => item.kind === "building").map((item) => item.id);
    const elementIds = requested.filter((item) => item.kind === "element").map((item) => item.id);

    for (let index = 0; index < buildingIds.length; index += 5) {
      const batch = buildingIds.slice(index, index + 5);
      const results = await Promise.all(batch.map(async (buildingId) => {
        const { data, error } = await supabase.rpc("hapus_polygon_bangunan_dengan_relasi", {
          p_desa_id: desaId,
          p_bangunan_id: buildingId,
        });
        if (error || !data || typeof data !== "object") {
          return { id: buildingId, error: error?.message ?? "Prosedur penghapusan rumah tidak mengembalikan hasil." };
        }
        return { id: buildingId, error: null as string | null };
      }));
      results.forEach((result) => {
        if (result.error) failures.push("Rumah " + result.id.slice(0, 8) + ": " + result.error);
        else deletedKeys.add("building:" + result.id);
      });
    }

    if (elementIds.length) {
      const { data, error } = await supabase
        .from("peta_elemen")
        .delete()
        .eq("desa_id", desaId)
        .in("id", elementIds)
        .select("id");
      if (error) {
        failures.push("Objek tematik: " + error.message);
      } else {
        const removed = new Set((data ?? []).map((row) => String(row.id)));
        removed.forEach((id) => deletedKeys.add("element:" + id));
        elementIds.filter((id) => !removed.has(id)).forEach((id) => failures.push("Objek " + id.slice(0, 8) + ": tidak ditemukan atau tidak memiliki izin hapus."));
      }
    }

    const remaining = requested.filter((item) => !deletedKeys.has(item.kind + ":" + item.id));
    setBulkDeleteSelection(remaining);
    setBulkDeleteConfirmOpen(false);
    setBulkDeleteMode(false);
    setSelectedBuildingId(null);
    setSelectedElementId(null);
    setQuickPropertiesOpen(false);
    const refreshTasks: Promise<unknown>[] = [];
    if (buildingIds.length) {
      refreshTasks.push(loadBuildings(true), loadBuildingHouseholdHeads());
    }
    if (elementIds.length) {
      refreshTasks.push(loadElements(), loadRoadNetworkNodes());
    }
    if (refreshTasks.length) await Promise.all(refreshTasks);
    if (deletedKeys.size) {
      setFormSuccess(deletedKeys.size + " dari " + requested.length + " objek berhasil dihapus. Relasi KK pada rumah yang terhapus telah dilepaskan; data induk KK dan penduduk tetap dipertahankan.");
    }
    if (failures.length) setFormError("Sebagian objek tidak terhapus (" + failures.length + "): " + failures.slice(0, 4).join(" · "));
    setBulkDeleteRunning(false);
  }

  const assignHouseholdToBuilding = useCallback(async (buildingId: string, householdId: string) => {
    setDraggingHouseholdId(null);
    setAssignmentMessage("");
    setResidentSearchError("");
    const targetBuilding = buildings.find((item) => item.id === buildingId);
    if (!targetBuilding || targetBuilding.jenis_bangunan !== "rumah_tinggal") {
      setResidentSearchError("KK hanya dapat ditautkan pada bangunan berjenis Rumah Tinggal. Ubah jenis bangunan terlebih dahulu bila klasifikasinya keliru.");
      return;
    }
    const duplicate = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .select("id")
      .eq("desa_id", desaId)
      .eq("bangunan_id", buildingId)
      .eq("kartu_keluarga_id", householdId)
      .is("berlaku_sampai", null)
      .maybeSingle();
    if (duplicate.error) {
      setResidentSearchError(duplicate.error.message);
      return;
    }
    const { data: existingActiveLinks, error: activeLinkError } = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .select("id,bangunan_id")
      .eq("desa_id", desaId)
      .eq("kartu_keluarga_id", householdId)
      .is("berlaku_sampai", null)
      .limit(1);
    if (activeLinkError) {
      setResidentSearchError("Status tautan KK tidak dapat diverifikasi: " + activeLinkError.message);
      return;
    }
    if (existingActiveLinks?.length) {
      const linkedBuildingId = String(existingActiveLinks[0].bangunan_id);
      setResidentResults((rows) => rows.map((row) => row.household_id === householdId
        ? { ...row, tertaut_bangunan_id: linkedBuildingId }
        : row));
      setAssignmentMessage("KK sudah terkunci karena masih tertaut pada polygon rumah. Lepaskan tautannya terlebih dahulu.");
      return;
    }
    if (duplicate.data) {
      setAssignmentMessage("KK tersebut sudah tertaut pada rumah yang dipilih.");
      return;
    }

    const { error } = await supabase.from("bangunan_rumah_kartu_keluarga").insert({
      desa_id: desaId,
      bangunan_id: buildingId,
      kartu_keluarga_id: householdId,
      dibuat_oleh: penggunaId,
    });
    if (error) {
      setResidentSearchError(error.message);
      return;
    }
    setResidentResults((rows) => rows.map((row) => row.household_id === householdId
      ? { ...row, tertaut_bangunan_id: buildingId }
      : row));
    await loadBuildingHouseholdHeads();
    if (selectedBuildingId === buildingId) await loadHouseholds(buildingId);
    const building = buildings.find((item) => item.id === buildingId);
    setAssignmentMessage("KK berhasil ditautkan ke " + (building?.kode_bangunan ?? "rumah yang dipilih") + ". KK sekarang terkunci dan tidak dapat ditautkan ke rumah lain sebelum dilepas.");
  }, [buildings, desaId, loadBuildingHouseholdHeads, loadHouseholds, penggunaId, selectedBuildingId, supabase]);

  const handleHouseholdDrop = useCallback((buildingId: string | null, householdId: string) => {
    if (!buildingId) {
      setResidentSearchError("Lepaskan kartu KK tepat di atas bidang polygon rumah.");
      setDraggingHouseholdId(null);
      return;
    }
    void assignHouseholdToBuilding(buildingId, householdId);
  }, [assignHouseholdToBuilding]);

  function closeFamilyMemberPanel() {
    setFamilyMemberPanelKkId(null);
    setFamilyMemberMode("search");
    setFamilyMemberSearch("");
    setFamilyMemberResults([]);
    setFamilyMemberError("");
    setFamilyMemberRelationship("Anak");
    setNewFamilyMemberName("");
    setNewFamilyMemberNik("");
    setNewFamilyMemberGender("");
    setNewFamilyMemberBirthPlace("");
    setNewFamilyMemberBirthDate("");
    setNewFamilyMemberJob("");
  }

  async function searchResidentsForFamilyMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const household = households.find((item) => item.id === familyMemberPanelKkId);
    const term = familyMemberSearch.trim();
    if (!household) {
      setFamilyMemberError("Kartu Keluarga tujuan tidak ditemukan. Muat ulang detail bangunan.");
      return;
    }
    if (term.length < 3) {
      setFamilyMemberError("Masukkan minimal 3 karakter nama atau NIK.");
      return;
    }

    const safeTerm = term.replace(/[,%()_*]/g, " ").replace(/\s+/g, " ").trim();
    if (safeTerm.length < 3) {
      setFamilyMemberError("Kata pencarian minimal 3 karakter.");
      return;
    }

    setFamilyMemberSearching(true);
    setFamilyMemberError("");
    setFamilyMemberResults([]);

    const result = await supabase
      .from("penduduk")
      .select("id,nik,nama_lengkap,jenis_kelamin,tanggal_lahir,alamat,rt,rw,dusun")
      .eq("desa_id", desaId)
      .eq("status_penduduk", "aktif")
      .or("nama_lengkap.ilike.%" + safeTerm + "%,nik.ilike.%" + safeTerm + "%")
      .order("nama_lengkap", { ascending: true })
      .limit(15);

    if (result.error) {
      setFamilyMemberError(result.error.message);
      setFamilyMemberSearching(false);
      return;
    }

    const residents = (result.data ?? []) as unknown as Omit<FamilyMemberCandidate, "membershipStatus">[];
    if (!residents.length) {
      setFamilyMemberError("Penduduk tidak ditemukan. Anda dapat mendaftarkannya melalui tab Penduduk baru.");
      setFamilyMemberSearching(false);
      return;
    }

    const residentIds = residents.map((resident) => resident.id);
    const membershipResult = await supabase
      .from("anggota_keluarga")
      .select("penduduk_id,kartu_keluarga_id")
      .eq("desa_id", desaId)
      .eq("status_anggota", "aktif")
      .is("tanggal_akhir", null)
      .in("penduduk_id", residentIds);

    if (membershipResult.error) {
      setFamilyMemberError(membershipResult.error.message);
      setFamilyMemberSearching(false);
      return;
    }

    const activeMemberships = (membershipResult.data ?? []) as Array<{
      penduduk_id: string;
      kartu_keluarga_id: string;
    }>;
    const candidates: FamilyMemberCandidate[] = residents.map((resident) => {
      const activeMembership = activeMemberships.find((item) => item.penduduk_id === resident.id);
      const isHouseholdHead = household.kepala_keluarga?.id === resident.id;
      return {
        ...resident,
        membershipStatus: activeMembership
          ? activeMembership.kartu_keluarga_id === household.id ? "same" : "other"
          : isHouseholdHead ? "same" : "available",
      };
    });

    setFamilyMemberResults(candidates);
    setFamilyMemberSearching(false);
    if (candidates.length === 0) {
      setFamilyMemberError("Penduduk tidak ditemukan. Periksa kembali nama atau NIK.");
    } else if (candidates.every((candidate) => candidate.membershipStatus === "same")) {
      setFamilyMemberError("Semua hasil sudah menjadi anggota aktif KK ini.");
    }
  }

  async function addResidentToHousehold(household: Household, residentId: string, allowMove = false) {
    if (!canEdit) return;
    if (household.kepala_keluarga?.id === residentId) {
      setFamilyMemberError("Penduduk tersebut sudah menjadi kepala keluarga pada KK ini.");
      return;
    }

    setFamilyMemberSaving(true);
    setFamilyMemberError("");
    const { data, error } = await supabase.rpc("peta_tambah_anggota_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household.id,
      p_penduduk_id: residentId,
      p_hubungan_keluarga: familyMemberRelationship,
      p_pindahkan: allowMove,
    });

    if (error || !data) {
      setFamilyMemberError(error?.message ?? "Keanggotaan keluarga gagal disimpan.");
      setFamilyMemberSaving(false);
      return;
    }

    if (selectedBuildingId) await loadHouseholds(selectedBuildingId);
    await loadBuildingHouseholdHeads();
    setFormSuccess((allowMove ? "Anggota keluarga berhasil dipindahkan ke " : "Anggota keluarga berhasil ditambahkan ke ") + "KK " + household.nomor_kk + ".");
    setFamilyMemberSaving(false);
    closeFamilyMemberPanel();
  }
  async function createResidentForHousehold(event: FormEvent<HTMLFormElement>, household: Household) {
    event.preventDefault();
    if (!canEdit || familyMemberSaving) return;

    const name = newFamilyMemberName.trim();
    const nik = newFamilyMemberNik.replace(/\D/g, "");
    if (name.length < 3) {
      setFamilyMemberError("Nama lengkap minimal 3 karakter.");
      return;
    }
    if (newFamilyMemberNik.trim() && nik.length !== 16) {
      setFamilyMemberError("NIK harus terdiri dari 16 digit. Kosongkan bila penduduk belum memiliki NIK.");
      return;
    }

    setFamilyMemberSaving(true);
    setFamilyMemberError("");
    const inserted = await supabase
      .from("penduduk")
      .insert({
        desa_id: desaId,
        nama_lengkap: name,
        nik: nik || null,
        jenis_kelamin: newFamilyMemberGender || null,
        tempat_lahir: newFamilyMemberBirthPlace.trim() || null,
        tanggal_lahir: newFamilyMemberBirthDate || null,
        pekerjaan: newFamilyMemberJob.trim() || null,
        nomor_kartu_keluarga: household.nomor_kk,
        alamat: household.alamat,
        rt: household.rt,
        rw: household.rw,
        dusun: household.dusun,
        kewarganegaraan: "WNI",
        status_penduduk: "aktif",
      })
      .select("id")
      .single();

    if (inserted.error || !inserted.data) {
      setFamilyMemberError(inserted.error?.message ?? "Penduduk baru gagal disimpan.");
      setFamilyMemberSaving(false);
      return;
    }

    await addResidentToHousehold(household, inserted.data.id);
  }
  function beginHouseholdMasterEdit(household: Household) {
    setEditingHouseholdMasterId(household.id);
    setHouseholdMasterForm({
      nomor_kk: household.nomor_kk ?? "",
      alamat: household.alamat ?? "",
      rt: household.rt ?? "",
      rw: household.rw ?? "",
      dusun: household.dusun ?? "",
      tanggal_terbit: household.tanggal_terbit ?? "",
    });
    setHouseholdMasterError("");
    setFamilyMemberActionError("");
  }

  async function saveHouseholdMaster(event: FormEvent<HTMLFormElement>, household?: Household) {
    event.preventDefault();
    if (!canEdit || householdMasterSaving || !selectedBuildingId) return;
    const nomor = householdMasterForm.nomor_kk.trim();
    if (!nomor) { setHouseholdMasterError("Nomor KK wajib diisi."); return; }

    setHouseholdMasterSaving(true);
    setHouseholdMasterError("");
    const { data, error } = await supabase.rpc("peta_simpan_master_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household?.id ?? null,
      p_bangunan_id: selectedBuildingId,
      p_nomor_kk: nomor,
      p_kepala_keluarga_id: household?.kepala_keluarga?.id ?? null,
      p_alamat: householdMasterForm.alamat.trim() || null,
      p_rt: householdMasterForm.rt.trim() || null,
      p_rw: householdMasterForm.rw.trim() || null,
      p_dusun: householdMasterForm.dusun.trim() || null,
      p_tanggal_terbit: householdMasterForm.tanggal_terbit || null,
    });

    if (error || !data) {
      setHouseholdMasterError(error?.message ?? "Data Master KK gagal diperbarui.");
      setHouseholdMasterSaving(false);
      return;
    }

    setEditingHouseholdMasterId(null);
    await loadHouseholds(selectedBuildingId);
    await loadBuildingHouseholdHeads();
    setFormSuccess(household ? "Master KK " + nomor + " berhasil diperbarui. Nomor KK seluruh anggota aktif sudah diselaraskan." : "Master KK " + nomor + " berhasil dibuat dan ditautkan ke polygon rumah.");
    setHouseholdMasterSaving(false);
  }

  function beginFamilyMemberEdit(member: FamilyMember) {
    setEditingFamilyMemberId(member.id);
    setEditingFamilyMemberRelationship(member.hubungan_keluarga);
    setEditingFamilyMemberOrder(String(member.nomor_urut ?? 1));
    setFamilyMemberActionError("");
    setFamilyMemberRemoveConfirmId(null);
  }

  async function saveFamilyMemberEdit(household: Household, member: FamilyMember) {
    if (!canEdit || familyMemberActionSaving || !member.penduduk) return;
    const order = Number(editingFamilyMemberOrder);
    if (!Number.isInteger(order) || order < 1 || order > 999) {
      setFamilyMemberActionError("Nomor urut harus berupa angka 1 sampai 999.");
      return;
    }

    setFamilyMemberActionSaving(true);
    setFamilyMemberActionError("");
    const { error } = await supabase.rpc("peta_ubah_hubungan_anggota_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household.id,
      p_penduduk_id: member.penduduk.id,
      p_hubungan_keluarga: editingFamilyMemberRelationship,
      p_nomor_urut: order,
    });

    if (error) { setFamilyMemberActionError(error.message); setFamilyMemberActionSaving(false); return; }
    setEditingFamilyMemberId(null);
    if (selectedBuildingId) await loadHouseholds(selectedBuildingId);
    await loadBuildingHouseholdHeads();
    setFormSuccess("Hubungan keluarga " + member.penduduk.nama_lengkap + " berhasil diperbarui.");
    setFamilyMemberActionSaving(false);
  }

  async function removeFamilyMember(household: Household, member: FamilyMember) {
    if (!canEdit || familyMemberActionSaving || !member.penduduk) return;
    setFamilyMemberActionSaving(true);
    setFamilyMemberActionError("");
    const { error } = await supabase.rpc("peta_keluarkan_anggota_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household.id,
      p_penduduk_id: member.penduduk.id,
    });

    if (error) { setFamilyMemberActionError(error.message); setFamilyMemberActionSaving(false); return; }
    setFamilyMemberRemoveConfirmId(null);
    setEditingFamilyMemberId(null);
    if (selectedBuildingId) await loadHouseholds(selectedBuildingId);
    await loadBuildingHouseholdHeads();
    setFormSuccess(member.penduduk.nama_lengkap + " dikeluarkan dari KK. Riwayat keanggotaan tetap tersimpan.");
    setFamilyMemberActionSaving(false);
  }
  async function searchHouseholds(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = kkSearch.trim();
    if (term.length < 3) {
      setHouseholdError("Masukkan minimal 3 angka nomor KK untuk mencari.");
      return;
    }
    setKkSearching(true);
    setHouseholdError("");
    const existingIds = new Set(householdLinks.map((link) => link.kartu_keluarga_id));
    const { data, error } = await supabase
      .from("kartu_keluarga")
      .select("id,nomor_kk,alamat,kepala_keluarga:penduduk!kartu_keluarga_kepala_keluarga_id_fkey(nama_lengkap,nik)")
      .eq("desa_id", desaId)
      .eq("status_kk", "aktif")
      .ilike("nomor_kk", "%" + term + "%")
      .limit(12);
    if (error) setHouseholdError(error.message);
    else setKkResults(((data ?? []) as unknown as HouseholdOption[]).filter((row) => !existingIds.has(row.id)));
    setKkSearching(false);
  }

  async function attachHousehold(householdId: string) {
    if (!selectedBuildingId) return;
    setKkSavingId(householdId);
    setHouseholdError("");
    const { data: existingActiveLinks, error: activeLinkError } = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .select("id")
      .eq("desa_id", desaId)
      .eq("kartu_keluarga_id", householdId)
      .is("berlaku_sampai", null)
      .limit(1);
    if (activeLinkError || existingActiveLinks?.length) {
      setHouseholdError(activeLinkError?.message ?? "KK sudah tertaut pada polygon rumah lain. Lepaskan tautan aktifnya terlebih dahulu.");
      setKkSavingId(null);
      return;
    }
    const { error } = await supabase.from("bangunan_rumah_kartu_keluarga").insert({
      desa_id: desaId,
      bangunan_id: selectedBuildingId,
      kartu_keluarga_id: householdId,
      dibuat_oleh: penggunaId,
    });
    if (error) setHouseholdError(error.message);
    else {
      setResidentResults((rows) => rows.map((row) => row.household_id === householdId
        ? { ...row, tertaut_bangunan_id: selectedBuildingId }
        : row));
      await loadHouseholds(selectedBuildingId);
      await loadBuildingHouseholdHeads();
      setFormSuccess("Kartu Keluarga berhasil dihubungkan ke bangunan dan sekarang terkunci dari tautan rumah lain.");
    }
    setKkSavingId(null);
  }

  async function replaceHousehold(linkId: string, nextHouseholdId: string) {
    if (!selectedBuildingId) return;
    const previousLink = householdLinks.find((link) => link.id === linkId);
    if (!previousLink) {
      setHouseholdError("Relasi KK lama tidak ditemukan. Muat ulang data bangunan lalu coba kembali.");
      return;
    }
    if (previousLink.kartu_keluarga_id === nextHouseholdId) return;

    setKkSavingId(nextHouseholdId);
    setHouseholdError("");
    const { data: nextHouseholdLinks, error: nextHouseholdLockError } = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .select("id,bangunan_id")
      .eq("desa_id", desaId)
      .eq("kartu_keluarga_id", nextHouseholdId)
      .is("berlaku_sampai", null)
      .limit(1);
    if (nextHouseholdLockError || nextHouseholdLinks?.some((link) => String(link.id) !== linkId)) {
      setHouseholdError(nextHouseholdLockError?.message ?? "KK pengganti sudah tertaut pada polygon rumah lain. Lepaskan tautan aktif tersebut terlebih dahulu.");
      setKkSavingId(null);
      return;
    }

    // Buat relasi baru lebih dahulu agar hubungan lama tidak hilang
    // bila penyimpanan KK pengganti gagal.
    const inserted = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .insert({
        desa_id: desaId,
        bangunan_id: selectedBuildingId,
        kartu_keluarga_id: nextHouseholdId,
        dibuat_oleh: penggunaId,
      })
      .select("id")
      .single();

    if (inserted.error || !inserted.data) {
      setHouseholdError(inserted.error?.message ?? "KK pengganti gagal dihubungkan.");
      setKkSavingId(null);
      return;
    }

    const closed = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .update({ berlaku_sampai: currentLocalDate() })
      .eq("desa_id", desaId)
      .eq("id", linkId)
      .is("berlaku_sampai", null)
      .select("id")
      .maybeSingle();

    if (closed.error || !closed.data) {
      // Kompensasi: jangan tinggalkan relasi baru aktif bila relasi lama
      // gagal ditutup. Bila kompensasi gagal, laporkan kedua hasilnya.
      const rollback = await supabase
        .from("bangunan_rumah_kartu_keluarga")
        .delete()
        .eq("desa_id", desaId)
        .eq("id", inserted.data.id);
      const detail = closed.error?.message ?? "Relasi lama tidak ditemukan atau sudah berubah.";
      setHouseholdError(
        rollback.error
          ? "Relasi lama gagal ditutup (" + detail + "). Penghapusan relasi baru juga gagal (" + rollback.error.message + "). Periksa daftar KK sebelum melanjutkan."
          : "Penggantian dibatalkan karena relasi lama gagal ditutup: " + detail,
      );
      setKkSavingId(null);
      return;
    }

    setReplacingLinkId(null);
    setKkSearch("");
    setResidentResults((rows) => rows.map((row) => {
      if (row.household_id === previousLink.kartu_keluarga_id) return { ...row, tertaut_bangunan_id: null };
      if (row.household_id === nextHouseholdId) return { ...row, tertaut_bangunan_id: selectedBuildingId };
      return row;
    }));
    await loadHouseholds(selectedBuildingId);
    await loadBuildingHouseholdHeads();
    setFormSuccess("Relasi KK berhasil diganti. KK pengganti sekarang terkunci pada rumah ini, sedangkan KK sebelumnya kembali tersedia.");
    setKkSavingId(null);
  }

  async function detachHousehold(linkId: string) {
    if (!selectedBuildingId) return;
    setKkSavingId(linkId);
    setHouseholdError("");
    const { data, error } = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .update({ berlaku_sampai: currentLocalDate() })
      .eq("desa_id", desaId)
      .eq("id", linkId)
      .is("berlaku_sampai", null)
      .select("id")
      .maybeSingle();
    if (error || !data) setHouseholdError(error?.message ?? "Relasi KK sudah tidak aktif atau tidak ditemukan.");
    else {
      const releasedId = householdLinks.find((link) => link.id === linkId)?.kartu_keluarga_id;
      if (releasedId) setResidentResults((rows) => rows.map((row) => row.household_id === releasedId
        ? { ...row, tertaut_bangunan_id: null }
        : row));
      await loadHouseholds(selectedBuildingId);
      await loadBuildingHouseholdHeads();
      setFormSuccess("Relasi KK dengan bangunan berhasil diakhiri. KK kembali tersedia untuk ditautkan ke polygon lain; riwayat hubungan tetap tersimpan.");
    }
    setKkSavingId(null);
  }

  async function deleteHouseholdRelationPermanently(linkId: string) {
    if (!selectedBuildingId) return;
    setKkSavingId(linkId);
    setHouseholdError("");
    const { data, error } = await supabase
      .from("bangunan_rumah_kartu_keluarga")
      .delete()
      .eq("desa_id", desaId)
      .eq("bangunan_id", selectedBuildingId)
      .eq("id", linkId)
      .is("berlaku_sampai", null)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      setHouseholdError(error?.message ?? "Relasi aktif tidak ditemukan atau sudah berubah.");
      setKkSavingId(null);
      return;
    }

    setRelationDeleteConfirmId(null);
    const releasedId = householdLinks.find((link) => link.id === linkId)?.kartu_keluarga_id;
    if (releasedId) setResidentResults((rows) => rows.map((row) => row.household_id === releasedId
      ? { ...row, tertaut_bangunan_id: null }
      : row));
    await loadHouseholds(selectedBuildingId);
    await loadBuildingHouseholdHeads();
    setFormSuccess("Baris relasi KK berhasil dihapus permanen. KK kembali tersedia untuk ditautkan ke polygon lain; data induk Kartu Keluarga dan penduduk tetap tersimpan.");
    setKkSavingId(null);
  }

  const selectElement = useCallback((id: string, shiftKey = false) => {
    const targetElement = elements.find((item) => item.id === id);
    if (!targetElement) return;
    if (bulkDeleteMode) {
      setBulkDeleteSelection((current) => current.some((item) => item.kind === "element" && item.id === id)
        ? current.filter((item) => !(item.kind === "element" && item.id === id))
        : [...current, { kind: "element", id }]);
      return;
    }
    setSelectedBuildingId(null);
    setFamilyPopupOpen(false);
    setSelectedProfile(null);
    setMergeSelection([]);
    setEditingElementId(null);
    setEditedFeatureGeometry(null);
    setFeatureEditorId(null);
    setElementDeleteConfirmOpen(false);
    setMoveLayerOpen(false);
    setMoveLayerTargetId("");
    setMoveLayerCreateNew(false);
    setFormError("");
    const targetLayer = layers.find((layer) => layer.id === targetElement.layer_id);
    setQuickPropertiesName(targetElement.nama ?? "");
    setQuickPropertiesStrokeColor(targetElement.warna_garis ?? targetLayer?.warna_garis ?? "#263238");
    setQuickPropertiesFillColor(targetElement.warna_area ?? targetLayer?.warna_area ?? "#60a5fa");
    setQuickPropertiesStrokeWidth(targetElement.ketebalan_garis ?? targetLayer?.ketebalan_garis ?? 3);
    setQuickPropertiesFillOpacity(Math.round(Math.max(0, Math.min(1, Number(targetElement.opasitas_area ?? targetLayer?.opasitas_area ?? 0.28))) * 100));
    setQuickPropertiesLinePattern(targetElement.jenis_garis ?? targetLayer?.jenis_garis ?? "menerus");
    setQuickPropertiesLineCap((targetElement.ujung_garis ?? targetLayer?.ujung_garis ?? "bulat") === "bulat" ? "bulat" : "datar");
    setQuickPropertiesCenterlineColor(targetElement.warna_garis_tengah ?? targetLayer?.warna_garis_tengah ?? "#ffffff");
    setQuickPropertiesCenterlineWidth(targetElement.ketebalan_garis_tengah ?? targetLayer?.ketebalan_garis_tengah ?? 1.5);
    setQuickPropertiesCenterlinePattern(targetElement.jenis_garis_tengah ?? targetLayer?.jenis_garis_tengah ?? "putus_putus");
    setQuickPropertiesMessage("");
    if (targetLayer?.tipe_geometri === "Text") {
      setMergeElementSelection([]);
      setSelectedElementId(id);
      setQuickPropertiesOpen(quickPropertiesEnabled);
      setShowSidePanel(!quickPropertiesEnabled);
      return;
    }
    if (shiftKey || elementSelectionMode) {
      setQuickPropertiesOpen(false);
      const firstSelected = elements.find((item) => item.id === mergeElementSelection[0]);
      if ((targetElement.jenis_fitur === "jalan" && targetElement.centerline_geojson)
        || (firstSelected?.jenis_fitur === "jalan" && firstSelected.centerline_geojson)) {
        setFormError("Ruas jalan jaringan tidak boleh di-Union biasa agar identitas ruas, centerline, kelas, dan relasi simpangnya tetap utuh. Edit centerline atau kelola tiap ruas secara terpisah.");
        return;
      }
      if (firstSelected && firstSelected.layer_id !== targetElement.layer_id) {
        setFormError("Union hanya dapat dilakukan untuk objek dalam layer yang sama. Pilih ulang objek dari satu layer.");
        return;
      }
      setMergeElementSelection((current) => current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id]);
      setSelectedElementId(null);
      setShowSidePanel(true);
      return;
    }
    setMergeElementSelection([]);
    setSelectedElementId(id);
    setQuickPropertiesOpen(quickPropertiesEnabled);
    setShowSidePanel(!quickPropertiesEnabled);
  }, [bulkDeleteMode, elements, elementSelectionMode, layers, mergeElementSelection, quickPropertiesEnabled]);

  async function mergeSelectedElements() {
    if (mergeElementSelection.length < 2) return;
    const selectedNetworkRoad = elements.some((item) =>
      mergeElementSelection.includes(item.id) && item.jenis_fitur === "jalan" && Boolean(item.centerline_geojson)
    );
    if (selectedNetworkRoad) {
      setFormError("Ruas jalan jaringan tidak dapat digabung melalui Union biasa. Pertahankan identitas masing-masing ruas dan gunakan koneksi topologi.");
      return;
    }
    const firstElement = elements.find((item) => item.id === mergeElementSelection[0]);
    if (!firstElement?.layer_id) {
      setFormError("Objek sementara ini tidak terhubung dengan layer. Muat ulang dan pilih ulang objek.");
      return;
    }
    const mergedCount = mergeElementSelection.length;
    const layerName = layers.find((layer) => layer.id === firstElement.layer_id)?.nama ?? "layer tematik";
    setMergingElements(true);
    setFormError("");
    const { data, error } = await supabase.rpc("gabungkan_elemen_peta", {
      p_desa_id: desaId,
      p_layer_id: firstElement.layer_id,
      p_ids: mergeElementSelection,
      p_nama: null,
      p_keterangan: null,
      p_pengguna_id: penggunaId,
    });
    if (error) {
      setFormError(error.message);
      setMergingElements(false);
      return;
    }
    const resultId = typeof data === "object" && data && "id" in data ? String((data as { id: string }).id) : mergeElementSelection[0];
    setMergeElementSelection([]);
    setElementSelectionMode(false);
    await loadElements();
    await loadLayers();
    setSelectedElementId(resultId);
    setShowSidePanel(true);
    setFormSuccess("Union berhasil. " + mergedCount + " objek pada layer " + layerName + " telah digabung menjadi satu objek tanpa nama. Nama dapat ditambahkan nanti melalui detail elemen.");
    setMergingElements(false);
  }

  async function curveSelectedElement() {
    if (!selectedElement) return;
    if (selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson) {
      if (selectedElement.centerline_geojson.type !== "LineString") {
        setFormError("Kurva centerline jalan hanya mendukung satu LineString per ruas.");
        return;
      }
      const roadLayer = layers.find((layer) => layer.id === selectedElement.layer_id);
      const widthMeters = selectedElement.lebar_jalan_m ?? roadLayer?.lebar_jalan_m ?? 4;
      const curvedCenterline = curveElementGeometry(selectedElement.centerline_geojson, curveSamples);
      if (curvedCenterline.type !== "LineString") return;
      let corridor: ReturnType<typeof createRoadCorridor>;
      try {
        const capSetting = selectedElement.ujung_garis ?? roadLayer?.ujung_garis;
        corridor = createRoadCorridor(curvedCenterline.coordinates, widthMeters, capSetting === "bulat" ? "bulat" : "datar");
      } catch (error) {
        setFormError(error instanceof Error ? error.message : "Kurva jalan tidak dapat dibentuk.");
        return;
      }
      setSaving(true);
      setFormError("");
      const { error } = await supabase.from("peta_elemen")
        .update({
          bentuk_geojson: corridor.polygon,
          centerline_geojson: corridor.centerline,
          diperbarui_oleh: penggunaId,
          diperbarui_pada: new Date().toISOString(),
        })
        .eq("desa_id", desaId)
        .eq("id", selectedElement.id);
      if (error) {
        setFormError(error.message);
        setSaving(false);
        return;
      }
      const topology = await supabase.rpc("sinkronkan_jaringan_jalan", {
        p_desa_id: desaId,
        p_ruas_id: selectedElement.id,
        p_toleransi_m: roadSnapToleranceM,
      });
      await Promise.all([loadElements(), loadRoadNetworkNodes()]);
      if (topology.error) setFormError("Centerline sudah dikurva, tetapi sinkronisasi simpang gagal: " + topology.error.message);
      else setFormSuccess("Centerline jalan berhasil diperhalus dan polygon dibentuk ulang. Jaringan simpang ikut disinkronkan.");
      setSaving(false);
      return;
    }
    if (selectedElement.bentuk_geojson.type === "Point" || selectedElement.bentuk_geojson.type === "MultiPoint") {
      setFormError("Titik lokasi tidak dapat dibuat menjadi kurva.");
      return;
    }
    setSaving(true);
    setFormError("");
    const curvedGeometry = curveElementGeometry(selectedElement.bentuk_geojson, curveSamples);
    const { error } = await supabase.from("peta_elemen")
      .update({ bentuk_geojson: curvedGeometry, diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString() })
      .eq("desa_id", desaId)
      .eq("id", selectedElement.id);
    if (error) {
      setFormError(error.message);
    } else {
      await loadElements();
      setFormSuccess("Bentuk elemen berhasil diubah menjadi kurva halus. Anda masih dapat memakai Ubah bentuk untuk mengatur titik sudutnya.");
    }
    setSaving(false);
  }

  const handleJunctionCornerPick = useCallback((roadId: string, coordinate: [number, number]) => {
    if (roadId !== selectedElementId) {
      setSelectedElementId(roadId);
      setShowSidePanel(true);
      setJunctionCornerPicks([coordinate]);
      if (junctionCornerCount === 1) setJunctionCornerPickMode(false);
      setFormError("");
      return;
    }
    if (junctionCornerPicks.some((point) => Math.hypot((point[0] - coordinate[0]) * 111320, (point[1] - coordinate[1]) * 110574) < 1)) {
      setFormError("Sudut ini sudah dipilih. Klik sudut yang berbeda.");
      return;
    }
    setJunctionCornerPicks((current) => [...current, coordinate].slice(0, junctionCornerCount));
    if (junctionCornerPicks.length + 1 >= junctionCornerCount) setJunctionCornerPickMode(false);
    setFormError("");
  }, [junctionCornerCount, junctionCornerPicks, selectedElementId]);

  const handleJunctionFlarePointPick = useCallback((roadId: string, coordinate: [number, number]) => {
    void roadId;
    setJunctionFlarePickPoint(coordinate);
    setJunctionFlarePickMode(false);
    setFormError("");
  }, []);

  async function saveJunctionCornerCurves() {
    if (!selectedElement || selectedElement.jenis_fitur !== "jalan") return;
    if (selectedElement.bentuk_geojson.type !== "Polygon" && selectedElement.bentuk_geojson.type !== "MultiPolygon") {
      setFormError("Fitur kurva sudut memerlukan polygon ruas jalan.");
      return;
    }
    try {
      const rounded = roundPolygonCornersAtPoints(
        selectedElement.bentuk_geojson as import("@/lib/perangkat/jalan-paralel").RoadPolygonGeometry,
        junctionCornerPicks,
        junctionCornerDiameterM,
      );
      setJunctionCornerSaving(true);
      setFormError("");
      const { error } = await supabase.from("peta_elemen")
        .update({ bentuk_geojson: rounded, diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString() })
        .eq("desa_id", desaId)
        .eq("id", selectedElement.id);
      if (error) throw error;
      await loadElements();
      setJunctionCornerPicks([]);
      setJunctionCornerPickMode(false);
      setFormSuccess("Sudut simpang berhasil dibulatkan. Garis tengah ruas tetap dipertahankan.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Kurva sudut simpang gagal disimpan.");
    } finally {
      setJunctionCornerSaving(false);
    }
  }

  async function applySelectedRoadJunctionFlare() {
    if (!selectedElement || selectedElement.jenis_fitur !== "jalan") return;
    if (selectedElement.centerline_geojson?.type !== "LineString") {
      setFormError("Kurva keluar simpang memerlukan ruas jalan dengan satu centerline LineString.");
      return;
    }
    if (roadJunctionCurveSide === "none") {
      setFormError("Pilih kurva keluar kiri, kanan, atau keduanya.");
      return;
    }
    if (!junctionFlarePickPoint) {
      setFormError("Pilih dulu titik tepi jalan utama pada peta. Kurva tidak boleh dipusatkan di tengah jalan utama.");
      return;
    }
    const roadLayer = layers.find((layer) => layer.id === selectedElement.layer_id);
    const width = selectedElement.lebar_jalan_m ?? roadLayer?.lebar_jalan_m ?? 4;
    const capStyle = (selectedElement.ujung_garis ?? roadLayer?.ujung_garis) === "bulat" ? "bulat" : "datar";
    let corridor: ReturnType<typeof createRoadCorridor>;
    try {
      const centerline = selectedElement.centerline_geojson;
      const endpoint = roadJunctionCurveEnd === "akhir"
        ? centerline.coordinates[0]
        : centerline.coordinates[centerline.coordinates.length - 1];
      const clippedCenterline = sliceRoadCenterlineBetweenPoints(centerline, endpoint, junctionFlarePickPoint);
      corridor = createRoadCorridor(clippedCenterline.coordinates, width, capStyle, {
        sides: roadJunctionCurveSide,
        diameterMeters: roadJunctionCurveDiameterM,
        end: roadJunctionCurveEnd,
      });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Kurva keluar simpang tidak dapat dibentuk.");
      return;
    }
    setSaving(true);
    setFormError("");
    const { error } = await supabase.from("peta_elemen")
      .update({ bentuk_geojson: corridor.polygon, centerline_geojson: corridor.centerline, diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString() })
      .eq("desa_id", desaId)
      .eq("id", selectedElement.id);
    if (error) {
      setFormError(error.message);
      setSaving(false);
      return;
    }
    await loadElements();
    setJunctionFlarePickPoint(null);
    setFormSuccess("Kurva keluar simpang berhasil dibentuk. Atur sisi atau diameter lagi untuk menyesuaikan pelebarannya.");
    setSaving(false);
  }

  const handleGeometrySaved = useCallback(async () => {
    await loadBuildings(true);
  }, [loadBuildings]);

  async function createCustomLayer() {
    if (!newLayerName.trim()) {
      setFormError("Nama layer wajib diisi.");
      return;
    }
    if (newLayerGeometryType === "Text" && !textLayerSchemaAvailable) {
      setFormError("Layer Teks belum dapat disimpan karena migrasi kolom ukuran_teks, tebal_teks, dan tipe geometri Text belum diterapkan pada Supabase.");
      return;
    }
    const kind: MapElementKind = newLayerGeometryType === "LineString"
      ? "jalan" : newLayerGeometryType === "Point" ? "titik_lokasi" : "lainnya";
    const layerPayload: Record<string, unknown> = {
      desa_id: desaId,
      kode_layer: "custom-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
      nama: newLayerName.trim(),
      jenis_fitur: kind,
      tipe_geometri: newLayerGeometryType,
      parent_layer_id: newLayerParentId || null,
      jenis_garis: "menerus",
      ujung_garis: newLayerGeometryType === "LineString" ? "datar" : "bulat",
      warna_garis: newLayerStroke,
      warna_area: newLayerFill,
      ketebalan_garis: 4,
      opasitas_area: 0.28,
      urutan: layers.length ? Math.max(...layers.map((item) => item.urutan)) + 10 : 10,
      terlihat: true,
      bawaan: false,
      dibuat_oleh: penggunaId,
    };
    if (textLayerSchemaAvailable) {
      layerPayload.ukuran_teks = newLayerGeometryType === "Text" ? newLayerTextSize : 13;
      layerPayload.tebal_teks = newLayerGeometryType === "Text" ? newLayerTextBold : false;
    }
    const { error } = await supabase.from("peta_layer").insert(layerPayload);
    if (error) {
      setFormError(error.message);
      return;
    }
    setNewLayerName("");
    setNewLayerParentId("");
    setNewLayerGeometryType("Polygon");
    setNewLayerTextSize(13);
    setNewLayerTextBold(false);
    setLayerFormOpen(false);
    await loadLayers();
    setFormError("");
    setFormSuccess("Layer baru berhasil ditambahkan.");
  }

  async function createBuildingBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || !buildingBlocksSchemaAvailable) return;
    const name = newBuildingBlockName.trim();
    if (!name) return;
    const { data, error } = await supabase.from("bangunan_blok")
      .insert({ desa_id: desaId, nama: name, urutan: Math.max(0, ...buildingBlocks.map((block) => block.urutan)) + 10, terlihat: true, bawaan: false, dibuat_oleh: penggunaId, diperbarui_oleh: penggunaId })
      .select("id,nama,urutan,terlihat,bawaan")
      .maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Blok rumah gagal dibuat.");
      return;
    }
    const block = data as BuildingBlock;
    setBuildingBlocks((current) => [...current, block].sort((a, b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama, "id")));
    setSelectedBuildingBlockId(block.id);
    setNewBuildingBlockName("");
    setFormError("");
  }

  async function setBuildingBlockVisibility(block: BuildingBlock, visible: boolean) {
    const { data, error } = await supabase.from("bangunan_blok")
      .update({ terlihat: visible, diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString() })
      .eq("desa_id", desaId).eq("id", block.id).select("id").maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Visibilitas blok rumah tidak tersimpan.");
      return;
    }
    setBuildingBlocks((current) => current.map((item) => item.id === block.id ? { ...item, terlihat: visible } : item));
    if (!visible && selectedBuildingBlockId === block.id) {
      setSelectedBuildingBlockId(buildingBlocks.find((item) => item.id !== block.id && item.terlihat)?.id ?? "");
    }
    setFormError("");
  }

  async function saveBuildingBlockStyle(block: BuildingBlock) {
    if (!buildingBlockStyleSchemaAvailable) return;
    const width = Number(buildingBlockStyleDraft.ketebalan_garis);
    const opacity = Number(buildingBlockStyleDraft.opasitas_area) / 100;
    const capacity = buildingBlockStyleDraft.kapasitas_default.trim();
    if (!Number.isFinite(width) || width < 0.5 || width > 10) {
      setFormError("Ketebalan garis harus antara 0,5 sampai 10 px.");
      return;
    }
    if (capacity && (!Number.isFinite(Number(capacity)) || Number(capacity) < 0)) {
      setFormError("Kapasitas bawaan harus berupa angka nol atau lebih.");
      return;
    }
    const patch = {
      warna_garis: buildingBlockStyleDraft.warna_garis,
      warna_area: buildingBlockStyleDraft.warna_area,
      ketebalan_garis: width,
      opasitas_area: opacity,
      kapasitas_default: capacity ? Number(capacity) : null,
      kapasitas_satuan_default: buildingBlockStyleDraft.kapasitas_satuan_default.trim() || null,
      diperbarui_oleh: penggunaId,
      diperbarui_pada: new Date().toISOString(),
    };
    const { data, error } = await supabase.from("bangunan_blok")
      .update(patch).eq("desa_id", desaId).eq("id", block.id).select("id").maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Pengaturan tampilan blok gagal disimpan.");
      return;
    }
    setBuildingBlocks((current) => current.map((item) => item.id === block.id ? { ...item, ...patch } : item));
    setFormError("");
  }

  function updateBuildingBlockStyleDraft<K extends keyof typeof buildingBlockStyleDraft>(key: K, value: (typeof buildingBlockStyleDraft)[K]) {
    setBuildingBlockStyleDraft((current) => ({ ...current, [key]: value }));
  }

  async function renameBuildingBlock(block: BuildingBlock) {
    const name = window.prompt("Nama blok rumah", block.nama)?.trim();
    if (!name || name === block.nama) return;
    const { data, error } = await supabase.from("bangunan_blok")
      .update({ nama: name, diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString() })
      .eq("desa_id", desaId).eq("id", block.id).select("id").maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Nama blok rumah tidak tersimpan.");
      return;
    }
    setBuildingBlocks((current) => current.map((item) => item.id === block.id ? { ...item, nama: name } : item));
    setFormError("");
  }

  async function deleteBuildingBlock(block: BuildingBlock) {
    const count = buildings.filter((building) => building.blok_id === block.id).length;
    if (block.bawaan || count > 0 || !window.confirm(`Hapus blok “${block.nama}”?`)) return;
    const { data, error } = await supabase.from("bangunan_blok")
      .delete().eq("desa_id", desaId).eq("id", block.id).select("id").maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Blok rumah tidak dapat dihapus.");
      return;
    }
    setBuildingBlocks((current) => current.filter((item) => item.id !== block.id));
    if (selectedBuildingBlockId === block.id) setSelectedBuildingBlockId(buildingBlocks.find((item) => item.bawaan)?.id ?? "");
    setFormError("");
  }

  async function updateLayerVisibility(layer: MapLayer, visible: boolean) {
    setLayerVisibility((current) => ({ ...current, [layer.id]: visible }));
    const { error } = await supabase.from("peta_layer")
      .update({ terlihat: visible, diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString() })
      .eq("desa_id", desaId).eq("id", layer.id);
    if (error) setFormError(error.message);
  }

  async function changeLayerOrder(layer: MapLayer, direction: -1 | 1) {
    const orderedSiblings = layers
      .filter((item) => (item.parent_layer_id ?? null) === (layer.parent_layer_id ?? null))
      .sort((a, b) => b.urutan - a.urutan);
    const index = orderedSiblings.findIndex((item) => item.id === layer.id);
    const neighbor = orderedSiblings[index + direction];
    if (!neighbor) return;
    const updates = await Promise.all([
      supabase.from("peta_layer").update({ urutan: neighbor.urutan }).eq("desa_id", desaId).eq("id", layer.id),
      supabase.from("peta_layer").update({ urutan: layer.urutan }).eq("desa_id", desaId).eq("id", neighbor.id),
    ]);
    const failed = updates.find((result) => result.error);
    if (failed?.error) setFormError(failed.error.message);
    else await loadLayers();
  }

  async function saveLayerStyle(layerId: string, styleOverride?: Pick<MapLayer, "warna_garis" | "warna_area" | "ketebalan_garis" | "opasitas_area">): Promise<boolean> {
    const layer = layers.find((item) => item.id === layerId);
    if (!layer) return false;
    const effectiveLayer = styleOverride ? { ...layer, ...styleOverride } : layer;
    const stylePayload: Record<string, unknown> = {
      warna_garis: effectiveLayer.warna_garis,
      warna_area: effectiveLayer.warna_area,
      ketebalan_garis: effectiveLayer.ketebalan_garis,
      opasitas_area: effectiveLayer.opasitas_area,
      jenis_garis: layer.jenis_garis ?? "menerus",
      ujung_garis: layer.ujung_garis ?? "bulat",
      kapasitas_nilai: layer.kapasitas_nilai ?? null,
      kapasitas_satuan: layer.kapasitas_satuan ?? null,
      diperbarui_oleh: penggunaId,
      diperbarui_pada: new Date().toISOString(),
    };
    if (textLayerSchemaAvailable) {
      stylePayload.ukuran_teks = layer.ukuran_teks ?? 13;
      stylePayload.tebal_teks = layer.tebal_teks ?? false;
    }
    const { data, error } = await supabase.from("peta_layer").update(stylePayload)
      .eq("desa_id", desaId).eq("id", layerId).select("id").maybeSingle();
    if (error || !data) {
      setFormError(error?.message ?? "Pengaturan layer Rumah tidak tersimpan. Periksa hak akses dan coba kembali.");
      return false;
    }
    if (styleOverride) setLayers((current) => current.map((item) => item.id === layerId ? effectiveLayer : item));
    return true;
  }

  async function applyHouseLayerStyleToAll(layerId: string | null, styleOverride?: Pick<MapLayer, "warna_garis" | "warna_area" | "ketebalan_garis" | "opasitas_area">) {
    if (!canEdit) return;
    const layer = layerId ? layers.find((item) => item.id === layerId && item.jenis_fitur === "rumah") ?? null : null;
    if (layerId && !layer) {
      setFormError("Layer bertipe Rumah tidak tersedia. Gunakan tombol gaya pada polygon BJ untuk menerapkan warna secara seragam.");
      return;
    }
    if (!layer && !styleOverride) return;
    let residentialRows: Array<{ id: string }>;
    try {
      residentialRows = await readMapPages((from, to) => supabase.from("bangunan_rumah")
        .select("id")
        .eq("desa_id", desaId)
        .eq("jenis_bangunan", "rumah_tinggal")
        .like("kode_bangunan", "BJ-%")
        .order("id")
        .range(from, to));
    } catch (error) {
      setFormError("Daftar rumah untuk penerapan gaya gagal dimuat: " + (error instanceof Error ? error.message : "kesalahan baca data"));
      return;
    }
    // Only registered home polygons (BJ-...), never generic map elements.
    const targetBuildingIds = new Set(residentialRows.map((row) => String(row.id)));
    const targetCount = targetBuildingIds.size;
    const confirmed = window.confirm(`${styleOverride ? "Gunakan gaya yang sedang dipilih" : `Terapkan gaya layer "${layer?.nama ?? "Rumah"}"`} ke ${targetCount.toLocaleString("id-ID")} polygon rumah beridentitas BJ- (termasuk yang tertaut KK)? ${layer ? "Semua dimasukkan ke layer Rumah dan gaya kustom per rumah dihapus." : "Gaya yang sama disimpan pada setiap polygon BJ, tanpa mengubah layer jalan."} Jalan, elemen peta, tautan KK, geometri, dan alamat tidak berubah.`);
    if (!confirmed) return;

    setSaving(true);
    setFormError("");
    setFormSuccess("");
    if (layer) {
      const layerSaved = await saveLayerStyle(layer.id, styleOverride);
      if (!layerSaved) {
        setSaving(false);
        return;
      }
    }

    const styleResetPayload = layer
      ? { layer_id: layer.id, warna_garis: null, warna_area: null, ketebalan_garis: null, opasitas_area: null }
      : { layer_id: null, ...styleOverride! };
    const targetIdList = [...targetBuildingIds];
    for (let index = 0; index < targetIdList.length; index += 600) {
      const chunks = Array.from({ length: Math.ceil(Math.min(600, targetIdList.length - index) / 150) }, (_, chunkIndex) =>
        targetIdList.slice(index + chunkIndex * 150, Math.min(index + (chunkIndex + 1) * 150, targetIdList.length)));
      const results = await Promise.all(chunks.map((chunk) => supabase.from("bangunan_rumah").update(styleResetPayload)
        .eq("desa_id", desaId).in("id", chunk).select("id")));
      const failedIndex = results.findIndex((result, chunkIndex) => result.error || (result.data?.length ?? 0) !== chunks[chunkIndex].length);
      if (failedIndex !== -1) {
        const failed = results[failedIndex];
        setFormError(`Gaya rumah tersimpan, tetapi penerapan ke semua polygon BJ tidak lengkap: ${failed.error?.message ?? "jumlah baris yang berubah tidak sesuai"}.`);
        setSaving(false);
        return;
      }
    }

    setSelectedDemographicStatisticId("");
    setSelectedAdministrationCategoryId("");
    setCustomBuildingStyle(!layer);
    setEditingHouseLayerStyle(false);
    setBuildings((current) => current.map((building) =>
      targetBuildingIds.has(building.id)
        ? layer
          ? { ...building, layer_id: layer.id, warna_garis: null, warna_area: null, ketebalan_garis: null, opasitas_area: null }
          : { ...building, ...styleOverride!, layer_id: null }
        : building));
    await loadBuildings(true);
    setFormSuccess(`${layer ? `Gaya layer ${layer.nama} diterapkan` : "Gaya diterapkan seragam"} ke ${targetCount.toLocaleString("id-ID")} polygon rumah BJ-. Jalan, elemen peta, tautan KK, geometri, dan alamat tidak berubah.`);
    setSaving(false);
  }

  async function deleteCustomLayer(layer: MapLayer) {
    if (layer.bawaan) return;
    if (!window.confirm("Hapus layer " + layer.nama + "? Objek pada layer ini akan tetap tersimpan tanpa layer.")) return;
    const { error } = await supabase.from("peta_layer").delete().eq("desa_id", desaId).eq("id", layer.id);
    if (error) setFormError(error.message);
    else {
      await loadLayers();
      await loadElements();
      setFormSuccess("Layer berhasil dihapus. Objek geometri tetap dipertahankan.");
    }
  }

  const selectedElementLayer = selectedElement
    ? layers.find((layer) => layer.id === selectedElement.layer_id) ?? null
    : null;
  const selectedElementLayerGeometryType = selectedElement
    ? selectedElementLayer?.tipe_geometri === "Text"
      ? "Text"
      : selectedElement.bentuk_geojson.type === "LineString" || selectedElement.bentuk_geojson.type === "MultiLineString"
        ? "LineString"
        : selectedElement.bentuk_geojson.type === "Point" || selectedElement.bentuk_geojson.type === "MultiPoint"
          ? "Point"
          : "Polygon"
    : null;
  const moveLayerCandidates = selectedElement
    ? layers.filter((layer) =>
        layer.id !== selectedElement.layer_id
        && layer.jenis_fitur === selectedElement.jenis_fitur
        && layer.tipe_geometri === selectedElementLayerGeometryType
        && !layers.some((child) => child.parent_layer_id === layer.id)
      )
    : [];
  const moveLayerParentCandidates = selectedElement
    ? layers.filter((layer) => !layer.parent_layer_id && layer.jenis_fitur === selectedElement.jenis_fitur)
    : [];

  const thematicLayers = layers.filter((layer) => layer.jenis_fitur !== "rumah");
  const orderedLayerTree = [
    ...thematicLayers.filter((layer) => !layer.parent_layer_id).sort((a, b) => b.urutan - a.urutan)
      .flatMap((parent) => [
        parent,
        ...thematicLayers.filter((child) => child.parent_layer_id === parent.id).sort((a, b) => b.urutan - a.urutan),
      ]),
    ...thematicLayers.filter((layer) => layer.parent_layer_id && !thematicLayers.some((parent) => parent.id === layer.parent_layer_id)),
  ];
  const layerGroupOptions = thematicLayers.filter((layer) => !layer.parent_layer_id).sort((a, b) => b.urutan - a.urutan);
  const selectedLayerGroupId = layerGroupOptions.some((layer) => layer.id === layerGroupFilterId) ? layerGroupFilterId : "";
  const layerVisibilityItems = selectedLayerGroupId
    ? thematicLayers.filter((layer) => layer.id === selectedLayerGroupId || layer.parent_layer_id === selectedLayerGroupId)
    : thematicLayers;
  const allLayersLocked = thematicLayers.length > 0 && thematicLayers.every((layer) => lockedLayerIds.includes(layer.id));

  function toggleLayerLock(layerId: string) {
    const willLock = !lockedLayerIds.includes(layerId);
    setLockedLayerIds((current) => willLock
      ? [...current, layerId]
      : current.filter((id) => id !== layerId));
    if (willLock) clearMapSelection();
  }

  function toggleAllLayerLocks() {
    if (allLayersLocked) setLockedLayerIds([]);
    else {
      setLockedLayerIds(thematicLayers.map((layer) => layer.id));
      clearMapSelection();
    }
  }

  return (
    <div className={`bj-popmap-page${isFullscreen ? " bj-popmap-page--fullscreen" : ""}`}>
      {!isFullscreen && <>
        <header className="bj-popmap-heading">
          <div>
            <span className="bj-eyebrow">DATA WILAYAH & KEPENDUDUKAN</span>
            <h1>Peta Kependudukan</h1>
            <p>Pemetaan lokasi rumah, hubungan Kartu Keluarga, dan digitasi objek wilayah Sukarami.</p>
          </div>
          <div className="bj-popmap-heading__meta"><span className="bj-popmap-live-dot" /> Terhubung dengan database desa</div>
        </header>

        <section className="bj-popmap-stats">
          <article><span className="bj-popmap-stat-icon"><House size={18} /></span><div><small>Rumah terpetakan</small><strong>{renderableBuildingCount.toLocaleString("id-ID")}</strong></div></article>
          <article><span className="bj-popmap-stat-icon is-verified"><MapPinned size={18} /></span><div><small>Rumah tertaut KK</small><strong>{linkedBuildingCount.toLocaleString("id-ID")}</strong></div></article>
        </section>
      </>}

      {formSuccess && (formSuccess.includes("Centerline jalan berhasil diperhalus") || formSuccess.includes("Bentuk elemen berhasil diubah menjadi kurva halus")) && <div className="bj-popmap-message is-success"><CheckCircle2 size={17} /> {formSuccess}<button type="button" onClick={() => setFormSuccess("")} aria-label="Tutup"><X size={15} /></button></div>}
      {formError && !selectedBuilding && <div className="bj-popmap-message is-error"><AlertCircle size={16} /> {formError}</div>}
      {canEdit && invalidBuildingGeometryCount > 0 && <div className="bj-popmap-message is-warning"><AlertCircle size={17} /><div><strong>{invalidBuildingGeometryCount.toLocaleString("id-ID")} polygon tidak ditampilkan karena geometri tidak valid.</strong><p>Geometri tersebut melewati batas koordinat antimeridian dan dapat menutupi seluruh peta. Periksa data sumber polygon sebelum memperbaiki geometri yang tidak valid.</p></div></div>}
      {loadError && !schemaMissing && <div className="bj-popmap-message is-error"><AlertCircle size={17} /> Gagal memuat data bangunan: {loadError}</div>}
      {schemaMissing && <div className="bj-popmap-message is-warning"><AlertCircle size={18} /><div><strong>Struktur bangunan belum tersedia.</strong><p>Periksa migrasi Peta Kependudukan pada database Supabase.</p></div></div>}

      <div className={`bj-popmap-workspace${isFullscreen ? " bj-popmap-workspace--fullscreen" : ""}${showSidePanel ? " has-side-panel" : ""}`}>
        <section className="bj-popmap-map-panel">
          <div className="bj-popmap-toolbar">
            <TabList className="bj-popmap-layer-switch" appearance="segmented" label="Jenis peta">
              <Tab appearance="segmented" active={baseLayer === "satellite"} icon={<Layers3 size={15} />} onClick={() => selectBaseLayer("satellite")}>Esri Satelit</Tab>
              <Tab appearance="segmented" active={baseLayer === "streets"} icon={<MapPin size={15} />} onClick={() => selectBaseLayer("streets")}>Peta Jalan</Tab>
              <Tab appearance="segmented" active={baseLayer === "mapbox-satellite"} icon={<Layers3 size={15} />} onClick={() => selectBaseLayer("mapbox-satellite")} disabled={!mapboxSatelliteAvailable}
                title={mapboxSatelliteAvailable ? "Mapbox Satellite — mode referensi, digitasi nonaktif" : "Tambahkan NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN untuk mengaktifkan"}>
                {mapboxSatelliteAvailable ? "Mapbox" : "Mapbox (token)"}
              </Tab>
            </TabList>
            <button
              type="button"
              className={"bj-button bj-button--outline bj-popmap-search-launch" + (showMapSearchPanel ? " is-open" : "") + (hasBuildingSearchFilter ? " is-filtered" : "")}
              onClick={() => {
                setShowSidePanel(false);
                setShowMapSearchPanel((value) => !value);
              }}
              aria-controls="bj-popmap-toolbar-search-panel"
              aria-expanded={showMapSearchPanel}
              title="Buka pencarian nama penduduk dan filter wilayah"
            >
              <Search size={15} />
              Pencarian
              {hasBuildingSearchFilter && <span className="bj-popmap-search-launch__count">{visibleBuildings.length}</span>}
            </button>
            <div className="bj-popmap-toolbar__actions">
              <span className="bj-popmap-visible-count">{visibleBuildings.length} bangunan tampil</span>
              {canEdit && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showMapLocationPanel ? " is-active" : "")} onClick={() => { setShowMapLocationPanel((value) => !value); setLocationPickerMode(false); setMapLocationError(""); setMapLocationMessage(""); }} aria-expanded={showMapLocationPanel}><MapPin size={15} /> Lokasi desa</button>}
              <label className="bj-popmap-house-icon-toggle" title="Sembunyikan ikon rumah yang tertaut dengan kartu keluarga">
                <input type="checkbox" checked={hideHouseIcons} onChange={(event) => setHideHouseIcons(event.target.checked)} />
                <span>Sembunyikan ikon rumah</span>
              </label>
              {isMapboxReferenceMode && <span className="bj-popmap-visible-count" title="Mapbox Satellite hanya untuk referensi visual">Mode referensi · digitasi nonaktif</span>}
              {canEdit && !isMapboxReferenceMode && <label className={"bj-popmap-editor-mode-toggle" + (geometryEditorMode ? " is-active" : "")}>
                <input
                  type="checkbox"
                  checked={geometryEditorMode}
                  onChange={(event) => {
                    const active = event.target.checked;
                    setGeometryEditorMode(active);
                    setMergeSelection([]);
                    setMergePreviewGeometry(null);
                    setPendingBuildingDeleteId(null);
                    setSelectedBuildingId(null);
                    setSelectedElementId(null);
                    setFamilyPopupOpen(false);
                    setAssignmentOpen(false);
                    setEditingBuildingId(null);
                    setMovingBuildingId(null);
                    setEditedGeometry(null);
                    setShowSidePanel(false);
                    setFormError("");
                  }}
                />
                <span className="bj-popmap-editor-mode-toggle__icon" aria-hidden="true"><Pencil size={15} strokeWidth={2.2} /></span>
                <span className="bj-popmap-editor-mode-toggle__label">Mode gambar & edit</span>
                <span className="bj-popmap-editor-mode-toggle__state" aria-hidden="true" />
              </label>}
              <button
                type="button"
                className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showLayerVisibilityPanel ? " is-active" : "")}
                onClick={() => {
                  setShowLayerVisibilityPanel((value) => !value);
                  setShowBhumiParcelPanel(false);
                  setShowLayerTools(false);
                  setShowSidePanel(false);
                  setShowMapSearchPanel(false);
                }}
                aria-controls="bj-popmap-layer-visibility-panel"
                aria-expanded={showLayerVisibilityPanel}
                title={showLayerVisibilityPanel ? "Tutup pengaturan tampilan layer" : "Atur layer yang tampil pada peta"}
              >
                <Layers3 size={15} /> {showLayerVisibilityPanel ? "Tutup tampilan layer" : "Tampilan layer"}
              </button>
              <button
                type="button"
                className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showBhumiParcelPanel ? " is-active" : "")}
                onClick={() => {
                  setShowBhumiParcelPanel((value) => !value);
                  setShowLayerVisibilityPanel(false);
                  setShowAdministrationLayerPanel(false);
                  setShowDemographicLayerPanel(false);
                  setShowLayerTools(false);
                  setShowSidePanel(false);
                  setShowMapSearchPanel(false);
                }}
                aria-controls="bj-popmap-bhumi-parcel-panel"
                aria-expanded={showBhumiParcelPanel}
                title="Atur overlay batas bidang tanah BHUMI"
              >
                <Layers3 size={15} /> Referensi tanah
              </button>
              <button
                type="button"
                className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showAdministrationLayerPanel ? " is-active" : "")}
                onClick={() => {
                  setShowAdministrationLayerPanel((value) => !value);
                  setShowDemographicLayerPanel(false);
                  setSelectedDemographicStatisticId("");
                  setShowBhumiParcelPanel(false);
                  setShowLayerVisibilityPanel(false);
                  setShowLayerTools(false);
                  setShowSidePanel(false);
                  setShowMapSearchPanel(false);
                }}
                aria-controls="bj-popmap-administration-panel"
                aria-expanded={showAdministrationLayerPanel}
                title="Tampilkan kategori administrasi sebagai warna rumah"
              >
                <ClipboardCheck size={15} /> Administrasi
              </button>
              <button
                type="button"
                className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showDemographicLayerPanel ? " is-active" : "")}
                onClick={() => {
                  setShowDemographicLayerPanel((value) => !value);
                  setShowAdministrationLayerPanel(false);
                  setSelectedAdministrationCategoryId("");
                  setShowBhumiParcelPanel(false);
                  setShowLayerVisibilityPanel(false);
                  setShowLayerTools(false);
                  setShowSidePanel(false);
                  setShowMapSearchPanel(false);
                }}
                aria-controls="bj-popmap-demographic-panel"
                aria-expanded={showDemographicLayerPanel}
                title="Pilih statistik demografi untuk mewarnai polygon rumah"
              >
                <ChartNoAxesCombined size={15} /> Demografi
              </button>
              {canEdit && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (assignmentOpen ? " is-active" : "")} onClick={() => { setAssignmentOpen((value) => !value); setFamilyPopupOpen(false); setShowSidePanel(false); setResidentSearchError(""); setAssignmentMessage(""); }} aria-expanded={assignmentOpen}><MapPinned size={15} /> Tautkan KK</button>}
              {canEdit && !isMapboxReferenceMode && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle bj-popmap-select-toggle" + (elementSelectionMode ? " is-active" : "")} onClick={() => { const next = !elementSelectionMode; setElementSelectionMode(next); setSelectedElementId(null); setSelectedBuildingId(null); setMergeSelection([]); if (next) { setMergeElementSelection([]); setShowSidePanel(false); setQuickPropertiesOpen(false); setFormError(""); } else if (mergeElementSelection.length > 0) { setShowSidePanel(true); } }} aria-pressed={elementSelectionMode}><MousePointer2 size={15} /> {elementSelectionMode ? "Selesai pilih" : "Pilih tematik"}</button>}
              <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (quickPropertiesEnabled ? " is-active" : "")} onClick={toggleQuickProperties} aria-pressed={quickPropertiesEnabled} title="Tampilkan atau nonaktifkan jendela Quick Properties"><SlidersHorizontal size={15} /> Quick Properties {quickPropertiesEnabled ? "ON" : "OFF"}</button>
              {canEdit && !isMapboxReferenceMode && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle bj-popmap-bulk-delete-toggle" + (bulkDeleteMode || bulkDeleteSelection.length ? " is-active" : "")} onClick={toggleBulkDeleteMode} aria-pressed={bulkDeleteMode}><Trash2 size={15} /> {bulkDeleteMode ? "Selesai pilih hapus" : "Hapus massal"}</button>}
              {canEdit && isFullscreen && !isMapboxReferenceMode && <button type="button" className="bj-button bj-button--outline bj-popmap-tool-toggle" onClick={() => { setShowLayerTools((value) => !value); setShowBhumiParcelPanel(false); }} aria-expanded={showLayerTools}><SlidersHorizontal size={15} /> {showLayerTools ? "Tutup layer" : "Layer & tools"}</button>}
              {isFullscreen && <button type="button" className="bj-button bj-button--outline bj-popmap-tool-toggle" onClick={() => { setShowMapSearchPanel(false); setShowSidePanel((value) => !value); }} aria-expanded={showSidePanel}>{showSidePanel ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />} Data & detail</button>}
              <button type="button" className="bj-button bj-button--outline" onClick={() => { void loadBuildings(true); void loadBuildingHouseholdHeads(); if (selectedBuildingId) void loadHouseholds(selectedBuildingId); void loadElements(); void loadLayers(); void loadAdministrationMapCategories(); void loadDemographicStatistics(); }} disabled={loading || refreshing}><RefreshCw size={15} className={refreshing ? "bj-popmap-spin" : ""} /> Segarkan</button>
              {canEdit && !isMapboxReferenceMode && <>
                <select aria-label="Layer tujuan gambar" value={toolbarDrawLayerId} onChange={(event) => setToolbarDrawLayerId(event.target.value)}>
                  <option value="">Pilih layer gambar</option>
                  {layers.filter((layer) => layer.jenis_fitur !== "rumah" && (layer.tipe_geometri === "Polygon" || layer.tipe_geometri === "LineString")).map((layer) => <option key={layer.id} value={layer.id}>{layer.nama} · {layer.tipe_geometri === "LineString" ? "Polyline" : "Polygon"}</option>)}
                </select>
                <button type="button" className="bj-button bj-button--outline bj-popmap-tool-toggle" onClick={() => { const layer = layers.find((item) => item.id === toolbarDrawLayerId && item.tipe_geometri === "Polygon"); if (layer) startFeatureDrawing(layer, "Polygon"); }} disabled={elementsSchemaMissing || !layers.some((layer) => layer.id === toolbarDrawLayerId && layer.tipe_geometri === "Polygon")}><Plus size={15} /> Polygon</button>
                <button type="button" className="bj-button bj-button--outline bj-popmap-tool-toggle" onClick={() => { const layer = layers.find((item) => item.id === toolbarDrawLayerId && item.tipe_geometri === "LineString"); if (layer) startFeatureDrawing(layer, "LineString"); }} disabled={elementsSchemaMissing || !layers.some((layer) => layer.id === toolbarDrawLayerId && layer.tipe_geometri === "LineString")}><Pencil size={15} /> Polyline</button>
              </>}
              {canEdit && !isMapboxReferenceMode && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (roadBuilderOpen ? " is-active" : "")} onClick={() => roadBuilderOpen ? setRoadBuilderOpen(false) : openRoadBuilder()} title={roadSchemaAvailable ? "Gambar jalan dari garis tengah dengan lebar terukur" : "Terapkan migrasi Jalan Paralel terlebih dahulu"}><Route size={15} /> Jalan Paralel</button>}
              {canEdit && !isMapboxReferenceMode && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showKmlImportPanel ? " is-active" : "")} onClick={() => {
                setShowKmlImportPanel((value) => !value);
                setShowRoadStatistics(false);
                setShowLayerVisibilityPanel(false);
                setShowBhumiParcelPanel(false);
                setShowSidePanel(false);
                setKmlTargetLayerId((current) => current || layers.find((layer) => layer.jenis_fitur === "jalan" && layer.parent_layer_id)?.id || layers.find((layer) => layer.jenis_fitur !== "rumah" && layer.tipe_geometri !== "Text")?.id || "");
              }} aria-expanded={showKmlImportPanel}><Upload size={15} /> Import KML</button>}
              <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showRoadStatistics ? " is-active" : "")} onClick={() => {
                setShowRoadStatistics((value) => !value);
                setShowGeometryStatistics(false);
                setShowKmlImportPanel(false);
                setShowLayerVisibilityPanel(false);
                setShowSidePanel(false);
              }} aria-expanded={showRoadStatistics}><ChartNoAxesCombined size={15} /> Statistik jalan</button>
              <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showGeometryStatistics ? " is-active" : "")} onClick={() => {
                const next = !showGeometryStatistics;
                setShowGeometryStatistics(next);
                if (next) void loadGeometryStatistics();
                setShowRoadStatistics(false);
                setShowKmlImportPanel(false);
                setShowLayerVisibilityPanel(false);
                setShowSidePanel(false);
              }} aria-expanded={showGeometryStatistics}><Ruler size={15} /> Hitung luas & panjang</button>
              {canEdit && !isMapboxReferenceMode && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (riverBuilderOpen ? " is-active" : "")} onClick={() => riverBuilderOpen ? setRiverBuilderOpen(false) : openRiverBuilder()} title="Gambar bidang sungai langsung dari garis tepi dan edit polygon-nya"><Waves size={15} /> Tools Sungai</button>}
              {canEdit && !isMapboxReferenceMode && <label className="bj-popmap-house-draw-layer"><span>Blok Rumah</span><select aria-label="Pilih blok rumah tujuan gambar" value={selectedBuildingBlockId} onChange={(event) => setSelectedBuildingBlockId(event.target.value)} disabled={!buildingBlocksSchemaAvailable}><option value="">Pilih blok rumah</option>{buildingBlocks.filter((block) => block.terlihat).map((block) => <option key={block.id} value={block.id}>{block.nama}</option>)}</select></label>}
              {canEdit && !isMapboxReferenceMode && <button type="button" className={"bj-button bj-button--outline bj-popmap-tool-toggle" + (showBuildingBlocksPanel ? " is-active" : "")} onClick={() => { setShowBuildingBlocksPanel((value) => !value); setShowLayerTools(false); setShowSidePanel(false); }} aria-expanded={showBuildingBlocksPanel} title="Kelola blok rumah dan visibilitasnya"><Layers3 size={15} /> Blok rumah</button>}
              {canEdit && !isMapboxReferenceMode && <button type="button" className="bj-button bj-button--outline bj-popmap-house-polygon-tool" onClick={() => beginDrawing("Polygon", selectedBuildingBlockId || null)} disabled={schemaMissing || !buildingBlocksSchemaAvailable || !buildingBlocks.some((block) => block.id === selectedBuildingBlockId && block.terlihat)} title="Gambar polygon rumah melalui alur bangunan yang dapat ditautkan ke KK"><Pencil size={14} /> Polygon rumah</button>}
              {canEdit && !isMapboxReferenceMode && <button type="button" className="bj-button bj-button--outline bj-popmap-rectangle-tool" onClick={() => beginDrawing("Rectangle", selectedBuildingBlockId || null)} disabled={schemaMissing || !buildingBlocksSchemaAvailable || !buildingBlocks.some((block) => block.id === selectedBuildingBlockId && block.terlihat)} title="Gambar bangunan rumah pada blok yang dipilih"><Square size={15} /> Rectangle dinamis</button>}
              {isFullscreen ? <button type="button" className="bj-button bj-button--outline bj-popmap-exit-fullscreen" onClick={() => { setIsFullscreen(false); setShowSidePanel(false); setShowLayerTools(false); }} title="Kembali ke dashboard"><Minimize2 size={15} /> Keluar layar penuh</button> : <button type="button" className="bj-button bj-button--outline" onClick={() => { setIsFullscreen(true); setShowSidePanel(false); setShowLayerTools(false); }} title="Perbesar peta"><Maximize2 size={15} /> Layar penuh</button>}
            </div>
          </div>

          {showBuildingBlocksPanel && canEdit && <section className="bj-popmap-administration-panel bj-popmap-house-blocks-panel" aria-label="Pengaturan blok bangunan rumah">
            <header><div><strong><Layers3 size={15} /> Blok rumah</strong><small>Atur visibilitas dan tampilan tiap blok. Blok terpilih dipakai untuk Polygon Rumah dan Rectangle dinamis.</small></div><div className="bj-popmap-administration-panel__actions"><button type="button" onClick={() => setShowBuildingBlocksPanel(false)} aria-label="Tutup pengaturan blok rumah"><X size={15} /></button></div></header>
            {!buildingBlocksSchemaAvailable ? <p className="bj-popmap-tools-warning">Tabel pengaturan blok rumah belum tersedia pada database desa ini.</p> : <div className="bj-popmap-house-blocks-content">
              <form className="bj-popmap-house-blocks-create" onSubmit={(event) => void createBuildingBlock(event)}><label><span>Blok baru</span><input value={newBuildingBlockName} onChange={(event) => setNewBuildingBlockName(event.target.value)} placeholder="Nama blok" maxLength={100} required /></label><button type="submit" className="bj-button bj-button--primary"><Plus size={13} /> Buat</button></form>
              <div className="bj-popmap-house-blocks-list">{buildingBlocks.map((block) => {
                const count = buildings.filter((building) => building.blok_id === block.id).length;
                return <div className={"bj-popmap-house-block-row" + (selectedBuildingBlockId === block.id ? " is-selected" : "")} key={block.id}>
                  <input type="checkbox" checked={block.terlihat} onChange={(event) => void setBuildingBlockVisibility(block, event.target.checked)} aria-label={`Tampilkan blok ${block.nama}`} />
                  <span className="bj-popmap-house-block-swatch" style={{ background: block.warna_area ?? "#36a77a", borderColor: block.warna_garis ?? "#263238" }} />
                  <button type="button" className="bj-popmap-house-block-select" onClick={() => setSelectedBuildingBlockId(block.id)}><strong>{block.nama}{block.bawaan ? " · bawaan" : ""}</strong><small>{count.toLocaleString("id-ID")} rumah · {block.terlihat ? "Tampil" : "Tersembunyi"}</small></button>
                  <button type="button" onClick={() => void renameBuildingBlock(block)} title={`Ubah nama ${block.nama}`} aria-label={`Ubah nama ${block.nama}`}><Pencil size={12} /></button>
                  <button type="button" onClick={() => setSelectedBuildingBlockId(block.id)} title={`Atur gaya ${block.nama}`} aria-label={`Atur gaya ${block.nama}`}><SlidersHorizontal size={12} /></button>
                  <button type="button" onClick={() => void deleteBuildingBlock(block)} disabled={block.bawaan || count > 0} title={block.bawaan ? "Blok bawaan tidak dapat dihapus" : count ? "Pindahkan bangunan terlebih dahulu" : "Hapus blok kosong"}><Trash2 size={12} /></button>
                </div>;
              })}</div>
              {buildingBlocks.find((block) => block.id === selectedBuildingBlockId) && (() => {
                const block = buildingBlocks.find((item) => item.id === selectedBuildingBlockId)!;
                return <section className="bj-popmap-house-block-style">
                  <header><strong>Tampilan · {block.nama}</strong><small>Warna dan opasitas diterapkan ke seluruh bangunan di blok ini.</small></header>
                  {!buildingBlockStyleSchemaAvailable ? <p className="bj-popmap-house-blocks-hint">Pengaturan gaya perlu migrasi tambahan database.</p> : <>
                    <div className="bj-popmap-house-block-style__grid">
                      <label><span>Garis</span><input type="color" value={buildingBlockStyleDraft.warna_garis} onChange={(event) => updateBuildingBlockStyleDraft("warna_garis", event.target.value)} /></label>
                      <label><span>Isi</span><input type="color" value={buildingBlockStyleDraft.warna_area} onChange={(event) => updateBuildingBlockStyleDraft("warna_area", event.target.value)} /></label>
                      <label><span>Ketebalan garis (px)</span><input type="number" min="0.5" max="10" step="0.5" value={buildingBlockStyleDraft.ketebalan_garis} onChange={(event) => updateBuildingBlockStyleDraft("ketebalan_garis", event.target.value)} /></label>
                      <label><span>Opasitas isi · {buildingBlockStyleDraft.opasitas_area}%</span><input type="range" min="0" max="100" step="5" value={buildingBlockStyleDraft.opasitas_area} onChange={(event) => updateBuildingBlockStyleDraft("opasitas_area", event.target.value)} /></label>
                      <label><span>Kapasitas bawaan</span><input type="number" min="0" step="0.1" value={buildingBlockStyleDraft.kapasitas_default} onChange={(event) => updateBuildingBlockStyleDraft("kapasitas_default", event.target.value)} placeholder="Opsional" /></label>
                      <label><span>Satuan kapasitas</span><input type="text" value={buildingBlockStyleDraft.kapasitas_satuan_default} onChange={(event) => updateBuildingBlockStyleDraft("kapasitas_satuan_default", event.target.value)} placeholder="orang, unit, dll." /></label>
                    </div>
                    <p className="bj-popmap-house-blocks-hint">Kapasitas bawaan akan mengisi form otomatis saat menggambar bangunan baru.</p>
                    <button type="button" className="bj-button bj-button--primary bj-popmap-house-block-style__save" onClick={() => void saveBuildingBlockStyle(block)}><Save size={13} /> Simpan pengaturan</button>
                  </>}
                </section>;
              })()}
              {formError && <p className="bj-popmap-message is-error" role="alert">{formError}</p>}
            </div>}
          </section>}

          {showMapLocationPanel && canEdit && <section className="bj-popmap-administration-panel" aria-label="Pengaturan lokasi desa">
            <header><div><strong><MapPin size={16} /> Lokasi awal peta desa</strong><small>Atur titik yang menjadi pusat peta saat halaman peta dibuka. Masukkan koordinat latitude dan longitude dalam derajat desimal.</small></div><div className="bj-popmap-administration-panel__actions"><button type="button" onClick={() => { setShowMapLocationPanel(false); setLocationPickerMode(false); }} aria-label="Tutup pengaturan lokasi"><X size={16} /></button></div></header>
            <form className="bj-popmap-administration-panel__body" onSubmit={(event) => void saveMapLocation(event)}>
              <button type="button" className={"bj-button bj-button--outline" + (locationPickerMode ? " is-active" : "")} onClick={() => { setLocationPickerMode((active) => !active); setLocationPickerPoint(null); setMapLocationError(""); setMapLocationMessage(""); }} disabled={locationPickerBlocked} aria-pressed={locationPickerMode}><MapPin size={14} /> {locationPickerMode ? "Klik titik yang diinginkan di peta…" : "Pilih titik di peta"}</button>
              {locationPickerBlocked && <small>Selesaikan alat gambar atau pengeditan yang sedang aktif sebelum memilih titik lokasi.</small>}
              {locationPickerMode && <small>Geser atau zoom peta ke lokasi yang diinginkan, lalu klik titiknya untuk mengisi koordinat.</small>}
              <label><span>Latitude</span><input type="number" step="0.0000001" min="-90" max="90" value={mapLatitude} onChange={(event) => setMapLatitude(event.target.value)} required /></label>
              <label><span>Longitude</span><input type="number" step="0.0000001" min="-180" max="180" value={mapLongitude} onChange={(event) => setMapLongitude(event.target.value)} required /></label>
              {mapLocationError && <p className="bj-popmap-message is-error" role="alert">{mapLocationError}</p>}
              {mapLocationMessage && <p className="bj-popmap-message is-success" role="status">{mapLocationMessage}</p>}
              <div className="bj-popmap-administration-panel__actions"><button type="submit" className="bj-button bj-button--primary" disabled={mapLocationSaving}>{mapLocationSaving ? <LoaderCircle size={14} className="bj-popmap-spin" /> : <Save size={14} />}{mapLocationSaving ? "Menyimpan..." : "Simpan lokasi"}</button></div>
            </form>
          </section>}

          {showAdministrationLayerPanel && (
            <section id="bj-popmap-administration-panel" className="bj-popmap-administration-panel" aria-label="Parameter administrasi desa">
              <header>
                <div>
                  <strong><ClipboardCheck size={16} /> Parameter administrasi</strong>
                  <small>Pilih kategori untuk mewarnai polygon berdasarkan data per KK, individu, atau langsung per rumah—termasuk rumah yang belum bertaut dengan KK.</small>
                </div>
                <div className="bj-popmap-administration-panel__actions">
                  <button type="button" onClick={() => void loadAdministrationMapCategories()} title="Muat ulang kategori"><RefreshCw size={14} /></button>
                  <button type="button" onClick={() => setShowAdministrationLayerPanel(false)} aria-label="Tutup parameter administrasi"><X size={16} /></button>
                </div>
              </header>
              <div className="bj-popmap-administration-panel__body">
                <label>
                  <span>Kategori yang ditampilkan</span>
                  <select value={selectedAdministrationCategoryId} onChange={(event) => { setSelectedAdministrationCategoryId(event.target.value); if (event.target.value) setSelectedDemographicStatisticId(""); }}>
                    <option value="">Nonaktif — warna standar rumah</option>
                    {administrationMapCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.nama}
                        {category.basis_entitas === "bangunan_rumah_tertaut_kk"
                          ? " · Rumah bertaut KK"
                          : category.basis_entitas === "bangunan_rumah_semua"
                            ? " · Semua rumah"
                            : category.basis_entitas === "kartu_keluarga"
                              ? " · Basis KK"
                              : " · Basis individu"}
                      </option>
                    ))}
                  </select>
                </label>
                {(() => {
                  const selectedCategory = administrationMapCategories.find((item) => item.id === selectedAdministrationCategoryId);
                  const rules = selectedCategory?.konfigurasi_peta?.rules ?? [];
                  const isBinaryCheckbox = rules.some((rule) => rule.value === true)
                    && rules.some((rule) => rule.value === false);
                  return selectedCategory ? (
                    <>
                      {(selectedCategory.berkala || selectedCategory.kode === "pbb") && (
                        <label>
                          <span>Tahun / periode data</span>
                          <input
                            value={administrationLayerPeriod}
                            onChange={(event) => setAdministrationLayerPeriod(event.target.value)}
                            placeholder="Contoh: 2026"
                          />
                        </label>
                      )}
                      <div className="bj-popmap-administration-panel__legend">
                        <strong>Legenda warna</strong>
                        {rules.map((rule, index) => (
                          <div key={selectedCategory.id + "-" + index}>
                            <i style={{ backgroundColor: rule.color }} />
                            <span>{rule.label}</span>
                          </div>
                        ))}
                        {!isBinaryCheckbox && (selectedCategory.konfigurasi_peta?.not_recorded_color ? (
                          <>
                            <div>
                              <i style={{ backgroundColor: selectedCategory.konfigurasi_peta.not_recorded_color }} />
                              <span>Belum didata</span>
                            </div>
                            <div>
                              <i style={{ backgroundColor: selectedCategory.konfigurasi_peta?.fallback_color ?? "#94a3b8" }} />
                              <span>Nilai tidak tercakup aturan</span>
                            </div>
                          </>
                        ) : (
                          <div>
                            <i style={{ backgroundColor: selectedCategory.konfigurasi_peta?.fallback_color ?? "#94a3b8" }} />
                            <span>Belum ada data / belum memenuhi aturan lain</span>
                          </div>
                        ))}
                      </div>
                      <p className="bj-popmap-administration-panel__note">
                        {administrationLayerLoading
                          ? "Memproses warna polygon rumah..."
                          : isBinaryCheckbox
                            ? "Hanya ada dua status: dicentang = Ya/sudah membayar (hijau), tidak dicentang atau belum memiliki record = Tidak/belum membayar (merah). Tidak ada status ketiga."
                            : "Data per KK dipetakan melalui tautan KK–rumah yang aktif. Data berbasis rumah dibaca langsung dari bangunan_id; opsi Semua rumah juga mencakup rumah yang belum bertaut KK."}
                      </p>
                    </>
                  ) : (
                    <p className="bj-popmap-administration-panel__note">
                      {administrationMapCategories.length
                        ? "Pilih salah satu kategori administrasi untuk melihat kondisi rumah."
                        : "Belum ada kategori yang diaktifkan untuk peta. Aktifkan parameter dari halaman Administrasi Terpadu."}
                    </p>
                  );
                })()}
                {administrationLayerError && <p className="bj-popmap-administration-panel__error">{administrationLayerError}</p>}
                <Link href="/perangkat/administrasi-terpadu">Kelola kategori dan aturan warna <ChevronRight size={14} /></Link>
              </div>
            </section>
          )}

          {showDemographicLayerPanel && (
            <section id="bj-popmap-demographic-panel" className="bj-popmap-demographic-panel" aria-label="Statistik demografi peta">
              <header>
                <div>
                  <strong><ChartNoAxesCombined size={16} /> Statistik Demografi</strong>
                  <small>Pilih rumus statistik untuk mewarnai rumah secara otomatis. Panel dapat ditutup; sorotan peta tetap aktif.</small>
                </div>
                <div className="bj-popmap-demographic-panel__actions">
                  <button type="button" onClick={() => void loadDemographicStatistics()} title="Muat ulang statistik"><RefreshCw size={14} /></button>
                  <button type="button" onClick={() => setShowDemographicLayerPanel(false)} aria-label="Tutup statistik demografi"><X size={16} /></button>
                </div>
              </header>
              <div className="bj-popmap-demographic-panel__body">
                <label>
                  <span>Statistik yang disorot</span>
                  <select value={selectedDemographicStatisticId} onChange={(event) => {
                    setSelectedDemographicStatisticId(event.target.value);
                    if (event.target.value) setSelectedAdministrationCategoryId("");
                  }}>
                    <option value="">Nonaktif — warna standar rumah</option>
                    {demographicStatistics.map((statistic) => (
                      <option key={statistic.id} value={statistic.id}>{statistic.nama}</option>
                    ))}
                  </select>
                </label>
                {selectedDemographicStatisticId ? (
                  <>
                    <div className="bj-popmap-demographic-panel__summary">
                      <div><strong>{demographicTotalEntities.toLocaleString("id-ID")}</strong><small>Total entitas</small></div>
                      <div><strong>{demographicUnclassifiedCount.toLocaleString("id-ID")}</strong><small>Belum masuk kategori</small></div>
                    </div>
                    <div className="bj-popmap-demographic-panel__legend">
                      <strong>Legenda dan jumlah</strong>
                      {demographicMapGroups.map((group) => (
                        <div key={group.id}>
                          <i style={{ backgroundColor: group.warna }} />
                          <span>{group.nama}</span>
                          <b>{(demographicGroupCounts[group.id] ?? 0).toLocaleString("id-ID")}</b>
                        </div>
                      ))}
                      {(() => {
                        const stat = demographicStatistics.find((item) => item.id === selectedDemographicStatisticId);
                        return <div>
                          <i style={{ backgroundColor: stat?.warna_tidak_terklasifikasi ?? "#94a3b8" }} />
                          <span>Belum masuk kategori</span>
                          <b>{demographicUnclassifiedCount.toLocaleString("id-ID")}</b>
                        </div>;
                      })()}
                    </div>
                    <p className="bj-popmap-demographic-panel__note">
                      {demographicLayerLoading
                        ? "Menghitung rumus statistik dan memperbarui warna polygon..."
                        : "Perhitungan menggunakan data penduduk, KK, anggota keluarga, dan relasi rumah yang aktif."}
                    </p>
                  </>
                ) : (
                  <p className="bj-popmap-demographic-panel__note">
                    {demographicLayerError || (demographicStatistics.length
                      ? "Pilih salah satu statistik untuk mulai mewarnai rumah."
                      : "Belum ada statistik yang diaktifkan untuk peta. Buat rumus di halaman Statistik Demografi, lalu aktifkan sebagai layer peta.")}
                  </p>
                )}
                {demographicLayerError && selectedDemographicStatisticId && <p className="bj-popmap-demographic-panel__error">{demographicLayerError}</p>}
                <Link href="/perangkat/statistik-demografi">Kelola statistik dan rumus <ChevronRight size={14} /></Link>
              </div>
            </section>
          )}

          {showMapSearchPanel && (
            <section className="bj-popmap-toolbar-search-panel" id="bj-popmap-toolbar-search-panel" aria-label="Pencarian peta kependudukan">
              <div className="bj-public-map-search-panel__heading">
                <div>
                  <strong>Pencarian peta</strong>
                  <small>Cari lokasi umum atau telusuri bangunan, penduduk, dan wilayah desa.</small>
                </div>
                <div className="bj-public-map-search-panel__actions">
                  <button type="button" onClick={resetMapSearch} disabled={!hasBuildingSearchFilter}>
                    <RefreshCw size={13} /> Reset
                  </button>
                  <button type="button" onClick={() => setShowMapSearchPanel(false)} aria-label="Tutup pencarian">
                    <X size={16} />
                  </button>
                </div>
              </div>

              <form className="bj-popmap-location-search" onSubmit={(event) => void searchMapLocations(event)}>
                <label className="bj-public-map-search-field"><span>Cari lokasi</span><input value={locationQuery} onChange={(event) => setLocationQuery(event.target.value)} placeholder="Contoh: Pamarican, Jawa Barat" autoComplete="off" /></label>
                <button type="submit" className="bj-button bj-button--primary" disabled={locationSearchBusy}>{locationSearchBusy ? <LoaderCircle size={14} className="bj-popmap-spin" /> : <Search size={14} />}{locationSearchBusy ? "Mencari..." : "Cari lokasi"}</button>
                {locationSearchError && <p className="bj-popmap-message is-error" role="status">{locationSearchError}</p>}
                {locationResults.length > 0 && <div className="bj-popmap-location-search__results" role="list" aria-label="Hasil pencarian lokasi">{locationResults.map((place) => <button type="button" role="listitem" key={place.place_id} onClick={() => { setMapCenter([Number(place.lat), Number(place.lon)]); setLocationQuery(place.display_name); setLocationResults([]); }}><MapPin size={15} /><span>{place.display_name}</span></button>)}</div>}
                <small className="bj-popmap-location-search__attribution">Hasil lokasi © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small>
              </form>

              <div className="bj-popmap-toolbar-search-grid">
                <label className="bj-public-map-search-field">
                  <span>Kode rumah / alamat</span>
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari kode bangunan atau nama jalan..."
                    autoComplete="off"
                  />
                  <small>Pencarian umum berdasarkan data polygon rumah.</small>
                </label>

                <div className="bj-popmap-name-filter bj-popmap-toolbar-name-filter">
                  <label className="bj-public-map-search-field">
                    <span>Nama penduduk / kepala keluarga</span>
                    <input
                      type="text"
                      value={residentNameSearch}
                      onChange={(event) => {
                        const value = event.target.value;
                        const latestTerm = value.split(",").at(-1)?.trim() ?? "";
                        const hasSearchTerm = value.split(",").some((part) => part.trim().length >= 2);
                        setResidentNameSearch(value);
                        setResidentNameSearchError("");
                        setResidentNameSuggestions([]);
                        setResidentNameSearching(latestTerm.length >= 2);
                        setResidentMatchedBuildingIds(hasSearchTerm ? [] : null);
                        setResidentNameFilterLoading(hasSearchTerm);
                      }}
                      placeholder="Ketik nama, pisahkan beberapa nama dengan koma"
                      autoComplete="off"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-label="Cari nama penduduk dari database kependudukan"
                      aria-controls="bj-popmap-resident-suggestions"
                      aria-expanded={activeResidentNameTerm.length >= 2 && residentNameSuggestions.length > 0}
                    />
                    <small>Setiap nama dicari ulang ke database setelah koma.</small>
                  </label>
                  {residentNameSearching && activeResidentNameTerm.length >= 2 && (
                    <small className="bj-popmap-name-search-status"><LoaderCircle size={12} className="bj-popmap-spin" /> Mencari database kependudukan...</small>
                  )}
                  {residentNameSearchError && <small className="bj-popmap-name-search-error">{residentNameSearchError}</small>}
                  {activeResidentNameTerm.length >= 2 && !residentNameSearching && !residentNameSearchError && residentNameSuggestions.length === 0 && (
                    <small className="bj-popmap-name-search-status">Tidak ada nama yang cocok dengan “{activeResidentNameTerm}”.</small>
                  )}
                  {activeResidentNameTerm.length >= 2 && residentNameSuggestions.length > 0 && (
                    <div className="bj-popmap-name-suggestions" id="bj-popmap-resident-suggestions" role="listbox" aria-label="Saran nama penduduk">
                      {residentNameSuggestions.map((resident) => (
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          key={resident.id}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            const parts = residentNameSearch.split(",");
                            parts[parts.length - 1] = resident.nama_lengkap;
                            setResidentNameSearch(parts.map((part) => part.trim()).filter(Boolean).join(", ") + ", ");
                            setResidentNameSuggestions([]);
                            setResidentNameSearching(false);
                            setResidentNameSearchError("");
                            setResidentMatchedBuildingIds([]);
                            setResidentNameFilterLoading(true);
                          }}
                        >
                          <span><strong>{resident.nama_lengkap}</strong><small>{[resident.dusun, resident.rt ? "RT " + resident.rt : null].filter(Boolean).join(" · ") || "Wilayah belum diisi"}</small></span>
                          <Plus size={14} />
                        </button>
                      ))}
                    </div>
                  )}
                  {hasResidentNameFilter && (
                    <small className="bj-popmap-name-search-status">
                      {residentNameFilterLoading
                        ? "Memetakan nama ke lokasi rumah..."
                        : residentMatchedBuildingIds?.length
                          ? residentMatchedBuildingIds.length.toLocaleString("id-ID") + " rumah terkait nama."
                          : "Tidak ditemukan rumah aktif yang tertaut dengan nama."}
                    </small>
                  )}
                </div>

                <div className="bj-popmap-toolbar-territory">
                  <label className="bj-public-map-search-field">
                    <span>Kategori Dusun</span>
                    <select
                      value={filterDusun}
                      onChange={(event) => {
                        setFilterDusun(event.target.value);
                        setFilterRTs([]);
                        setFilterRw("");
                      }}
                    >
                      <option value="">Semua Dusun</option>
                      {dusunOptions.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                    <small>Pilih Dusun untuk memunculkan RT di wilayah tersebut.</small>
                  </label>
                  <fieldset className="bj-public-map-search-field bj-popmap-toolbar-rt-field">
                    <legend>Wilayah RT <small>(bisa pilih beberapa)</small></legend>
                    <div className="bj-public-map-search-rt-list">
                      {!filterDusun ? (
                        <small>Pilih Dusun terlebih dahulu.</small>
                      ) : rtOptions.length === 0 ? (
                        <small>Belum ada data RT pada Dusun ini.</small>
                      ) : rtOptions.map((rt) => (
                        <label key={rt}>
                          <input
                            type="checkbox"
                            checked={filterRTs.includes(rt)}
                            onChange={(event) => {
                              setFilterRTs((current) => event.target.checked
                                ? [...current, rt]
                                : current.filter((value) => value !== rt));
                              setFilterRw("");
                            }}
                          />
                          <span>RT {rt}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="bj-public-map-search-field">
                    <span>RW</span>
                    <select value={filterRw} onChange={(event) => setFilterRw(event.target.value)}>
                      <option value="">Semua RW</option>
                      {rwOptions.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                </div>

                <fieldset className="bj-public-map-search-field bj-popmap-toolbar-age-field">
                  <legend>Usia kepala keluarga</legend>
                  <div className="bj-public-map-age-range">
                    <label>
                      <span>Minimal</span>
                      <input
                        type="number"
                        min="0"
                        max="120"
                        inputMode="numeric"
                        value={residentHeadAgeMin}
                        onChange={(event) => updateHeadAgeFilter(event.target.value, residentHeadAgeMax)}
                        placeholder="30"
                      />
                    </label>
                    <span className="bj-public-map-age-separator">sampai</span>
                    <label>
                      <span>Maksimal</span>
                      <input
                        type="number"
                        min="0"
                        max="120"
                        inputMode="numeric"
                        value={residentHeadAgeMax}
                        onChange={(event) => updateHeadAgeFilter(residentHeadAgeMin, event.target.value)}
                        placeholder="40"
                      />
                    </label>
                  </div>
                  <small>Usia dihitung dari tanggal lahir kepala KK.</small>
                  {!headAgeRangeValid && <small className="bj-popmap-name-search-error">Rentang harus 0–120 tahun dan minimal tidak boleh melebihi maksimal.</small>}
                  {headAgeFilterLoading && <small className="bj-popmap-name-search-status"><LoaderCircle size={12} className="bj-popmap-spin" /> Menghitung rumah berdasarkan usia...</small>}
                  {headAgeSearchError && <small className="bj-popmap-name-search-error">{headAgeSearchError}</small>}
                </fieldset>
              </div>

              <div className="bj-public-map-search-panel__footer">
                <span>
                  {residentNameFilterLoading || headAgeFilterLoading
                    ? "Pencarian database sedang diproses..."
                    : !headAgeRangeValid
                      ? "Periksa rentang usia kepala keluarga."
                      : visibleBuildings.length.toLocaleString("id-ID") + " polygon memenuhi kombinasi filter."}
                </span>
                {hasBuildingSearchFilter && headAgeRangeValid && visibleBuildings.length > 0 && (
                  <span className="bj-public-map-search-result-key"><i /> Polygon hasil pencarian berwarna ungu</span>
                )}
              </div>
            </section>
          )}

          {canEdit && !isMapboxReferenceMode && (!isFullscreen || showLayerTools) && (
            <section className="bj-popmap-layer-tools bj-popmap-cad">
              <div className="bj-popmap-tools-heading">
                <div><Layers3 size={16} /><strong>Studio digitasi & layer</strong><small>Pengaturan layer, gaya garis, bidang, dan urutan tampilan</small></div>
                <div className="bj-popmap-tools-heading__controls">
                <label className="bj-popmap-spline-toggle">
                  <input type="checkbox" checked={smoothCurves} onChange={(event) => setSmoothCurves(event.target.checked)} />
                  <span>Kurva spline saat menggambar</span>
                </label>
                <label className="bj-popmap-spline-toggle" title="Aktifkan magnet untuk menempelkan titik ke centerline jalan">
                  <input type="checkbox" checked={featureSnapEnabled} onChange={(event) => setFeatureSnapEnabled(event.target.checked)} />
                  <span>Snapping objek</span>
                </label>
                <label className="bj-popmap-layer-number" title="Jarak tangkap magnet pada layar">
                  <span>Jarak snap (px)</span>
                  <input type="number" min="4" max="80" step="1" value={featureSnapDistancePx} disabled={!featureSnapEnabled} onChange={(event) => setFeatureSnapDistancePx(Number(event.target.value))} />
                </label>
                {isFullscreen && <button type="button" className="bj-popmap-tools-close" onClick={() => setShowLayerTools(false)} aria-label="Tutup panel Layer & Tools" title="Tutup panel"><X size={15} /></button>}
              </div>
              </div>

              {riverBuilderOpen && (
                <section className="bj-popmap-road-builder bj-popmap-river-builder">
                  <header>
                    <div><span className="bj-eyebrow">TOOLS DIGITASI SUNGAI</span><strong><Waves size={16} /> Tools Sungai</strong><small>Gambar dua garis tepi secara terpisah. Double-click di ujung setiap garis; sistem membentuk polygon di antara keduanya dengan lebar yang mengikuti alur sungai.</small></div>
                    <button type="button" onClick={() => setRiverBuilderOpen(false)} aria-label="Tutup Tools Sungai"><X size={15} /></button>
                  </header>
                  <div className="bj-popmap-road-builder__grid">
                    <label className="is-wide"><span>Layer sungai tujuan</span>
                      <select value={riverBuilderLayerId} onChange={(event) => selectRiverBuilderLayer(event.target.value)}>
                        <option value="">Pilih layer Sungai</option>
                        {layers.filter((layer) => layer.jenis_fitur === "sungai" && layer.tipe_geometri === "Polygon" && !layers.some((child) => child.parent_layer_id === layer.id)).map((layer) => (
                          <option key={layer.id} value={layer.id}>{layer.parent_layer_id ? "↳ " : ""}{layer.nama} · Polygon</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="bj-popmap-road-topology">
                    <div className="bj-popmap-road-topology__heading"><strong><Waves size={15} /> Presisi garis tepi sungai</strong><small>Snap opsional membantu menyambungkan batas bidang sungai dengan geometri lain yang berdekatan.</small></div>
                    <label className="bj-popmap-road-topology__toggle">
                      <input type="checkbox" checked={featureSnapEnabled} onChange={(event) => setFeatureSnapEnabled(event.target.checked)} />
                      <span><strong>Magnet snapping tepi</strong><small>Aktifkan untuk membantu menyambungkan titik-titik tepi polygon</small></span>
                    </label>
                    <div className="bj-popmap-road-topology__grid">
                      <label><span>Jarak magnet layar (px)</span><input type="number" min="4" max="80" step="1" value={featureSnapDistancePx} onChange={(event) => setFeatureSnapDistancePx(Number(event.target.value))} disabled={!featureSnapEnabled} /></label>
                    </div>
                    <p>Gambar garis tepi pertama, double-click untuk mengakhirinya, lalu gambar garis tepi kedua di sisi berlawanan dan double-click lagi. Sistem menghubungkan kedua ujungnya menjadi polygon; tidak ada centerline atau lebar tetap.</p>
                  </div>
                  <div className="bj-popmap-road-builder__actions">
                    <button type="button" className="bj-button bj-button--primary" onClick={startRiverDrawing} disabled={!riverBuilderLayerId || saving}><Waves size={14} /> Gambar bidang sungai</button>
                  </div>
                  <p className="bj-popmap-editor-hint">Setiap bidang dibuat dari dua garis tepi, bukan polygon satu sapuan. Simpan tiap bidang secara terpisah; pilih beberapa polygon dari layer yang sama untuk <strong>Union / Gabungkan</strong>. Saat edit, vertex perimeter polygon dapat digeser langsung—tanpa centerline.</p>
                  {formError && <p className="bj-popmap-road-builder__error">{formError}</p>}
                </section>
              )}

              {roadBuilderOpen && (
                <section className="bj-popmap-road-builder">
                  <header>
                    <div><span className="bj-eyebrow">TOOLS DIGITASI JALAN</span><strong><Route size={16} /> Jalan Paralel</strong><small>Gambar satu ruas biasa atau aktifkan Jalan double (2 arah) untuk membentuk dua polygon dengan lebar dan jarak terukur.</small></div>
                    <button type="button" onClick={() => setRoadBuilderOpen(false)} aria-label="Tutup Jalan Paralel"><X size={15} /></button>
                  </header>
                  <div className="bj-popmap-road-builder__grid">
                    <label className="is-wide"><span>Layer tujuan (selain Rumah)</span>
                      <select value={roadBuilderLayerId} onChange={(event) => selectRoadBuilderLayer(event.target.value)}>
                        <option value="">Pilih layer jalan / tematik</option>
                        {layers.filter((layer) => layer.jenis_fitur !== "rumah" && !layers.some((child) => child.parent_layer_id === layer.id)).map((layer) => (
                          <option key={layer.id} value={layer.id}>{layer.parent_layer_id ? "↳ " : ""}{layer.nama} · {layer.tipe_geometri}</option>
                        ))}
                      </select>
                    </label>
                    <label><span>Lebar setiap jalur (meter)</span><input type="number" min="0.5" max="100" step="0.1" value={roadBuilderWidthM} onChange={(event) => setRoadBuilderWidthM(Number(event.target.value))} /></label>
                    <label className="bj-popmap-custom-style-toggle is-wide"><input type="checkbox" checked={roadBuilderCurveEnabled} onChange={(event) => setRoadBuilderCurveEnabled(event.target.checked)} /><span><strong>Lengkungkan belokan garis tengah</strong><small>Gunakan titik belokan yang Anda gambar untuk membentuk tikungan beradius sebelum koridor jalan dibuat.</small></span></label>
                    {roadBuilderCurveEnabled && <>
                      <label><span>Diameter kurva (meter)</span><input type="number" min="1" max="200" step="0.5" value={roadBuilderCurveDiameterM} onChange={(event) => setRoadBuilderCurveDiameterM(Number(event.target.value))} /></label>
                      <label><span>Arah belokan yang dilengkungkan</span><select value={roadBuilderCurveSide} onChange={(event) => setRoadBuilderCurveSide(event.target.value as "semua" | "kiri" | "kanan")}><option value="semua">Semua belokan</option><option value="kiri">Belokan kiri saja</option><option value="kanan">Belokan kanan saja</option></select></label>
                    </>}
                    <label className="bj-popmap-custom-style-toggle"><input type="checkbox" checked={roadBuilderDualEnabled} onChange={(event) => setRoadBuilderDualEnabled(event.target.checked)} /><span><strong>Jalan double (2 arah)</strong><small>Buat dua polygon jalan terpisah dari satu garis pandu</small></span></label>
                    {roadBuilderDualEnabled && <label><span>Jarak bersih antar polygon (meter)</span><input type="number" min="0" max="100" step="0.1" value={roadBuilderGapM} onChange={(event) => setRoadBuilderGapM(Number(event.target.value))} /></label>}
                    <label><span>Kapasitas (SMP/jam)</span><input type="number" min="0" step="1" value={roadBuilderCapacity} onChange={(event) => setRoadBuilderCapacity(event.target.value)} placeholder="Opsional" /></label>
                    <label><span>Warna permukaan</span><input type="color" value={roadBuilderFillColor} onChange={(event) => setRoadBuilderFillColor(event.target.value)} /></label>
                    <label><span>Warna garis pinggir</span><input type="color" value={roadBuilderEdgeColor} onChange={(event) => setRoadBuilderEdgeColor(event.target.value)} /></label>
                    <label><span>Ketebalan garis pinggir (px)</span><input type="number" min="1" max="10" step="0.1" value={roadBuilderEdgeWidth} onChange={(event) => setRoadBuilderEdgeWidth(Number(event.target.value))} /></label>
                    <label><span>Warna garis tengah</span><input type="color" value={roadBuilderCenterlineColor} onChange={(event) => setRoadBuilderCenterlineColor(event.target.value)} /></label>
                    <label><span>Ketebalan garis tengah (px)</span><input type="number" min="0.5" max="10" step="0.1" value={roadBuilderCenterlineWidth} onChange={(event) => setRoadBuilderCenterlineWidth(Number(event.target.value))} /></label>
                    <label><span>Jenis garis tengah</span>
                      <select value={roadBuilderLinePattern} onChange={(event) => setRoadBuilderLinePattern(event.target.value)}>
                        <option value="menerus">Menerus</option>
                        <option value="putus_putus">Strip / putus-putus</option>
                        <option value="titik_titik">Titik-titik</option>
                        <option value="campuran">Campuran strip-titik</option>
                        <option value="ganda">Ganda</option>
                        <option value="tanpa">Tanpa garis tengah</option>
                      </select>
                    </label>
                    <label><span>Bentuk ujung koridor</span>
                      <select value={roadBuilderLineCap} onChange={(event) => setRoadBuilderLineCap(event.target.value === "datar" ? "datar" : "bulat")}>
                        <option value="datar">Datar · potongan lurus</option>
                        <option value="bulat">Bulat · setengah lingkaran</option>
                      </select>
                    </label>
                    <label><span>Kurva keluar di simpang</span>
                      <select value={roadJunctionCurveSide} onChange={(event) => setRoadJunctionCurveSide(event.target.value as "none" | "kiri" | "kanan" | "keduanya")}>
                        <option value="none">Tidak ada flare simpang</option>
                        <option value="kiri">Keluar kiri</option>
                        <option value="kanan">Keluar kanan</option>
                        <option value="keduanya">Keluar kiri dan kanan</option>
                      </select>
                    </label>
                    {roadJunctionCurveSide !== "none" && <>
                      <label><span>Ujung garis yang bertemu simpang</span><select value={roadJunctionCurveEnd} onChange={(event) => setRoadJunctionCurveEnd(event.target.value === "awal" ? "awal" : "akhir")}><option value="akhir">Ujung akhir garis</option><option value="awal">Ujung awal garis</option></select></label>
                      <label><span>Diameter / panjang kurva simpang (meter)</span><input type="number" min="1" max="200" step="0.5" value={roadJunctionCurveDiameterM} onChange={(event) => setRoadJunctionCurveDiameterM(Number(event.target.value))} /></label>
                    </>}
                  </div>
                  <p className="bj-popmap-road-builder__hint">Kurva keluar simpang membuat mulut ruas melebar ke luar pada ujung akhir garis pandu, sesuai sisi yang dipilih. Gambar dari ruas cabang menuju tepi jalan utama dan akhiri garis di batas simpang. Diameter menentukan jarak flare di sepanjang ruas dan pelebaran sisi. Pengaturan lengkungkan belokan garis tengah tetap terpisah dan boleh digunakan bersamaan.</p>
                  <div className="bj-popmap-road-topology">
                    <div className="bj-popmap-road-topology__heading"><strong><GitBranch size={15} /> Topologi & presisi jaringan</strong><small>Ruas tetap terpisah sebagai data, sedangkan permukaan yang berhubungan dirender menyatu.</small></div>
                    <label className="bj-popmap-road-topology__toggle">
                      <input type="checkbox" checked={roadSnapEnabled} onChange={(event) => setRoadSnapEnabled(event.target.checked)} />
                      <span><strong>Magnet snapping jalan</strong><small>Snap ke vertex, titik tengah, dan segmen centerline jalan</small></span>
                    </label>
                    <div className="bj-popmap-road-topology__grid">
                      <label><span>Jarak magnet layar (px)</span><input type="number" min="4" max="80" step="1" value={roadSnapDistancePx} onChange={(event) => setRoadSnapDistancePx(Number(event.target.value))} disabled={!roadSnapEnabled} /></label>
                      <label><span>Toleransi koneksi (meter)</span><input type="number" min="0.1" max="10" step="0.1" value={roadSnapToleranceM} onChange={(event) => setRoadSnapToleranceM(Number(event.target.value))} /></label>
                    </div>
                    <div className="bj-popmap-road-topology__stats">
                      <span><strong>{roadNetworkNodes.length.toLocaleString("id-ID")}</strong> node jaringan</span>
                      <span><strong>{roadNetworkNodes.filter((node) => node.jenis_node === "simpang").length.toLocaleString("id-ID")}</strong> simpang</span>
                      <span className={roadNetworkSchemaAvailable ? "is-ready" : "is-pending"}>{roadNetworkSchemaAvailable ? "Topologi aktif" : "Menunggu migrasi topologi"}</span>
                    </div>
                    <p>Ujung ruas yang disnap akan bertaut; perpotongan centerline juga dideteksi sebagai simpang. Jarak magnet dihitung di layar, toleransi koneksi diukur dalam meter.</p>
                  </div>
                  <div className="bj-popmap-road-builder__actions">
                    <button type="button" className="bj-button bj-button--primary" onClick={startRoadParallelDrawing} disabled={!roadBuilderLayerId || !roadSchemaAvailable || saving}><Route size={14} /> {roadBuilderDualEnabled ? "Gambar jalan double" : "Gambar ruas baru"}</button>
                    <button type="button" className="bj-button bj-button--outline" onClick={() => void saveRoadLayerSettings()} disabled={!roadBuilderLayerId || saving}><Save size={14} /> Simpan gaya sub-layer</button>
                    <button type="button" className="bj-button bj-button--outline" onClick={() => setRoadSubLayerFormOpen((value) => !value)}><Plus size={14} /> Sub-layer kustom</button>
                  </div>
                  {roadSubLayerFormOpen && (
                    <form className="bj-popmap-road-builder__custom" onSubmit={(event) => { event.preventDefault(); void createRoadSubLayer(); }}>
                      <label><span>Nama sub-layer baru di bawah Jalan</span><input value={newRoadSubLayerName} onChange={(event) => setNewRoadSubLayerName(event.target.value)} placeholder="Contoh: Jalan Lingkungan / Jalan Beton" required /></label>
                      <button type="submit" className="bj-button bj-button--primary" disabled={saving}><Check size={14} /> {saving ? "Menyimpan..." : "Buat sub-layer"}</button>
                    </form>
                  )}
                  {!roadSchemaAvailable && <p className="bj-popmap-tools-warning">Skema Jalan Paralel belum tersedia. Terapkan migrasi 20261204223938_jalan_paralel_sub_layer.sql pada Supabase.</p>}
                  {formError && <p className="bj-popmap-road-builder__error">{formError}</p>}
                </section>
              )}

              <div className="bj-popmap-layer-list">
                {orderedLayerTree.map((layer) => {
                  const hasChildren = layers.some((child) => child.parent_layer_id === layer.id);
                  const orderedSiblings = orderedLayerTree.filter((item) => (item.parent_layer_id ?? null) === (layer.parent_layer_id ?? null));
                  const siblingIndex = orderedSiblings.findIndex((item) => item.id === layer.id);
                  return (
                  <div className={"bj-popmap-layer-row" + (layer.parent_layer_id ? " is-child" : hasChildren ? " is-group" : "")} key={layer.id}>
                    <label className="bj-popmap-layer-visible" title="Tampilkan/sembunyikan layer">
                      <input type="checkbox" checked={layerVisibility[layer.id] !== false} onChange={(event) => void updateLayerVisibility(layer, event.target.checked)} />
                    </label>
                    <span className="bj-popmap-layer-swatch" style={{ background: layer.warna_area, borderColor: layer.warna_garis }} />
                    <div className="bj-popmap-layer-name">
                      <strong>{layer.nama}</strong>
                      <small>{layer.tipe_geometri === "LineString" ? "Polyline" : layer.tipe_geometri === "Point" ? "Titik" : layer.tipe_geometri === "Text" ? "Teks" : "Polygon"} · {(layer.jenis_fitur === "rumah" ? renderableBuildingCount : elements.filter((item) => item.layer_id === layer.id).length).toLocaleString("id-ID")} objek</small>
                    </div>
                    <div className="bj-popmap-layer-row-actions">
                      <div className="bj-popmap-layer-order">
                        <button type="button" onClick={() => void changeLayerOrder(layer, -1)} disabled={siblingIndex === 0} title="Pindah ke atas">↑</button>
                        <button type="button" onClick={() => void changeLayerOrder(layer, 1)} disabled={siblingIndex === orderedSiblings.length - 1} title="Pindah ke bawah">↓</button>
                      </div>
                      {layer.jenis_fitur !== "rumah" && <button
                        type="button"
                        className="bj-popmap-layer-draw"
                        onClick={() => startFeatureDrawing(layer)}
                        disabled={elementsSchemaMissing}
                        title={"Gambar pada layer " + layer.nama}
                      ><Pencil size={14} /> Gambar</button>}
                      {!layer.bawaan && <button type="button" className="bj-popmap-layer-delete" onClick={() => void deleteCustomLayer(layer)} title="Hapus layer"><Trash2 size={13} /></button>}
                    </div>
                    <details className="bj-popmap-layer-style">
                      <summary>
                        <SlidersHorizontal size={13} />
                        <span>{layer.tipe_geometri === "Text" ? "Gaya teks" : "Gaya & kustomisasi"}</span>
                        <small>{layer.tipe_geometri === "Text" ? "Ukuran dan bobot" : "Warna, garis, opasitas"}</small>
                        <span className="bj-popmap-layer-style__chevron" aria-hidden="true">⌄</span>
                      </summary>
                      <div className="bj-popmap-layer-controls">                      <label className="bj-popmap-layer-color" title="Warna garis">
                        <span>Garis</span>
                        <input type="color" value={layer.warna_garis} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, warna_garis: event.target.value } : item))} onBlur={() => void saveLayerStyle(layer.id)} />
                      </label>
                      {layer.tipe_geometri !== "LineString" && layer.tipe_geometri !== "Text" && <label className="bj-popmap-layer-color" title="Warna isi bidang">
                        <span>Isi</span>
                        <input type="color" value={layer.warna_area} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, warna_area: event.target.value } : item))} onBlur={() => void saveLayerStyle(layer.id)} />
                      </label>}
                      <label className="bj-popmap-layer-number" title="Ketebalan garis">
                        <span>Ketebalan (px)</span>
                        <input type="number" min="1" max="10" step="0.5" value={layer.ketebalan_garis} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, ketebalan_garis: Number(event.target.value) } : item))} onBlur={() => void saveLayerStyle(layer.id)} />
                      </label>
                      <label className="bj-popmap-layer-number" title="Pola garis batas layer">
                        <span>Pola garis</span>
                        <select value={layer.jenis_garis ?? "menerus"} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, jenis_garis: event.target.value } : item))} onBlur={() => void saveLayerStyle(layer.id)}>
                          <option value="menerus">Menerus</option><option value="putus_putus">Putus-putus</option><option value="titik_titik">Titik-titik</option><option value="campuran">Campuran</option><option value="ganda">Ganda</option><option value="tanpa">Tanpa garis</option>
                        </select>
                      </label>
                      <label className="bj-popmap-layer-number" title="Bentuk ujung garis layer">
                        <span>Ujung garis</span>
                        <select value={layer.ujung_garis ?? "bulat"} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, ujung_garis: event.target.value } : item))} onBlur={() => void saveLayerStyle(layer.id)}>
                          <option value="bulat">Bulat</option><option value="datar">Lurus / datar</option>
                        </select>
                      </label>
                      {layer.tipe_geometri === "Text" ? <>
                        <label className="bj-popmap-layer-number" title="Ukuran teks">
                          <span>Ukuran teks (px)</span>
                          <input type="number" min="8" max="48" value={layer.ukuran_teks ?? 13} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, ukuran_teks: Number(event.target.value) } : item))} onBlur={() => void saveLayerStyle(layer.id)} />
                        </label>
                        <label className="bj-popmap-spline-toggle" title="Teks tebal">
                          <input type="checkbox" checked={Boolean(layer.tebal_teks)} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, tebal_teks: event.target.checked } : item))} onBlur={() => void saveLayerStyle(layer.id)} />
                          <span>Tebal</span>
                        </label>
                      </> : layer.tipe_geometri !== "LineString" && <label className="bj-popmap-layer-number" title="Opasitas isi area">
                        <span>Opasitas isi (%)</span>
                        <input type="number" min="0" max="100" step="5" value={Math.round(Math.max(0, Math.min(1, Number(layer.opasitas_area ?? 0))) * 100)} onChange={(event) => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, opasitas_area: Number(event.target.value) / 100 } : item))} onBlur={() => void saveLayerStyle(layer.id)} />
                      </label>}
                      </div>
                    </details>
                    {layer.jenis_fitur === "rumah" && canEdit && (
                      <button type="button" className="bj-button bj-button--outline bj-popmap-layer-apply-houses" onClick={() => void applyHouseLayerStyleToAll(layer.id)} disabled={saving}>
                        <Check size={13} /> {saving ? "Menerapkan..." : "Terapkan gaya ke semua rumah BJ-… (termasuk KK)"}
                      </button>
                    )}
                  </div>
                  );
                })}
                {layerLoadError && <p className="bj-popmap-tools-warning">Layer gagal dimuat: {layerLoadError}</p>}
                {layers.length === 0 && !layerLoadError && !elementsSchemaMissing && <p className="bj-popmap-tools-warning">Belum ada layer untuk desa ini.</p>}
              </div>

              <div className="bj-popmap-cad-actions">
                <button type="button" onClick={() => setLayerFormOpen((value) => !value)}><Plus size={14} /> Tambah layer</button>
                <button type="button" onClick={() => setCoordinateOpen((value) => !value)}><LocateFixed size={14} /> Titik koordinat</button>
                <button type="button" onClick={() => { thematicLayers.forEach((layer) => { if (layerVisibility[layer.id] === false) void updateLayerVisibility(layer, true); }); setElementVisibility({ jalan: true, sungai: true, perkebunan: true, batas_tanah: true, titik_lokasi: true, lainnya: true }); }}>Tampilkan semua</button>
              </div>

              {layerFormOpen && (
                <form className="bj-popmap-layer-create" onSubmit={(event) => { event.preventDefault(); void createCustomLayer(); }}>
                  <strong>Layer baru</strong>
                  <label className="bj-popmap-layer-create__name"><span>Nama layer / sub-layer</span><input value={newLayerName} onChange={(event) => setNewLayerName(event.target.value)} placeholder="Contoh: Bidang Tanah / Batas Dusun II" required /></label>
                  <label><span>Kelompok layer induk (opsional)</span>
                    <select value={newLayerParentId} onChange={(event) => setNewLayerParentId(event.target.value)}>
                      <option value="">Jadikan layer utama</option>
                      {layers.filter((item) => !item.parent_layer_id && item.jenis_fitur !== "rumah").map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}
                    </select>
                  </label>
                  <fieldset className="bj-popmap-layer-type-field">
                    <legend>Jenis objek pada layer</legend>
                    <div className="bj-popmap-layer-type-options">
                      {([
                        ["LineString", "Polyline", "Garis, jalur, sungai, batas memanjang"],
                        ["Polygon", "Polygon", "Bidang, area, fasilitas, lahan"],
                        ["Point", "Titik", "Lokasi fasilitas atau penanda"],
                        ["Text", "Teks / keterangan", "Label tulisan yang ditempatkan pada peta"],
                      ] as const).map(([value, title, description]) => (
                        <label key={value} className={newLayerGeometryType === value ? "is-active" : ""}>
                          <input type="radio" name="new-layer-geometry" value={value} checked={newLayerGeometryType === value} onChange={() => setNewLayerGeometryType(value)} />
                          <span><strong>{title}</strong><small>{description}</small></span>
                        </label>
                      ))}
                    </div>
                    <small>Satu layer memakai satu jenis objek. Rumah tetap dikelola pada layer Rumah khusus; polygon umum disimpan sebagai elemen layer dan tidak dapat ditautkan ke KK.</small>
                  </fieldset>
                  {newLayerGeometryType === "Text" && !textLayerSchemaAvailable && (
                    <p className="bj-popmap-layer-create__notice">Pengaturan teks sudah dapat dipilih, tetapi penyimpanannya menunggu migrasi database layer teks.</p>
                  )}
                  <label><span>{newLayerGeometryType === "Text" ? "Warna teks" : "Warna garis"}</span><input type="color" value={newLayerStroke} onChange={(event) => setNewLayerStroke(event.target.value)} /></label>
                  {newLayerGeometryType !== "LineString" && newLayerGeometryType !== "Text" && <label><span>Warna area</span><input type="color" value={newLayerFill} onChange={(event) => setNewLayerFill(event.target.value)} /></label>}
                  {newLayerGeometryType === "Text" && <>
                    <label><span>Ukuran teks: {newLayerTextSize}px</span><input type="range" min="8" max="32" step="1" value={newLayerTextSize} onChange={(event) => setNewLayerTextSize(Number(event.target.value))} /></label>
                    <label className="bj-popmap-custom-style-toggle"><input type="checkbox" checked={newLayerTextBold} onChange={(event) => setNewLayerTextBold(event.target.checked)} /><span>Teks tebal</span></label>
                  </>}
                  <div className="bj-popmap-layer-create__actions"><button type="submit" className="bj-button bj-button--primary" disabled={newLayerGeometryType === "Text" && !textLayerSchemaAvailable}><Check size={14} /> Buat layer</button><button type="button" className="bj-button bj-button--outline" onClick={() => setLayerFormOpen(false)}>Tutup</button></div>
                </form>
              )}

              {coordinateOpen && (
                <div className="bj-popmap-coordinate-form">
                  <label><span>Nama titik</span><input value={coordinateName} onChange={(event) => setCoordinateName(event.target.value)} placeholder="Contoh: Pos keamanan" /></label>
                  <label><span>Latitude</span><input type="number" step="any" value={coordinateLat} onChange={(event) => setCoordinateLat(event.target.value)} placeholder="-32.23504454080457" /></label>
                  <label><span>Longitude</span><input type="number" step="any" value={coordinateLon} onChange={(event) => setCoordinateLon(event.target.value)} placeholder="115.84578495300977" /></label>
                  <label><span>Keterangan</span><input value={coordinateDescription} onChange={(event) => setCoordinateDescription(event.target.value)} placeholder="Keterangan (opsional)" /></label>
                  <button type="button" className="bj-button bj-button--primary" onClick={prepareCoordinatePoint} disabled={elementsSchemaMissing}>Tinjau titik</button>
                </div>
              )}
            </section>
          )}

          <div className="bj-popmap-map-frame">
            <MapCanvas
              buildings={mapVisibleBuildings}
              elements={visibleElements}
              layers={layers}
              lockedLayerIds={lockedLayerIds}
              roadNetworkNodes={roadNetworkNodes}
              roadMaintenanceSegments={roadMaintenanceRecords}
              elementVisibility={elementVisibility}
              hideHouseIcons={hideHouseIcons}
              elementSelectionMode={elementSelectionMode}
              bulkDeleteSelectionMode={bulkDeleteMode}
              onAreaSelect={handleBulkAreaSelection}
              selectedBuildingId={selectedBuildingId}
              selectedBuildingIds={[...mergeSelection, ...bulkDeleteSelection.filter((item) => item.kind === "building").map((item) => item.id)]}
              movingBuildingId={movingBuildingId}
              geometryEditMode={geometryEditorMode}
              mergePreviewGeometry={mergePreviewGeometry}
              householdHeads={buildingHouseholdHeads}
              householdTerritories={buildingHouseholdTerritories}
              highlightedBuildingIds={highlightedSearchBuildingIds}
              focusBuildingIds={highlightedSearchBuildingIds}
              focusSignal={mapFocusSignal}
              highlightedBuildingColor="#7C3AED"
              highlightedBuildingStrokeColor="#EF4444"
              highlightedBuildingFillOpacity={1}
              draggingHouseholdId={draggingHouseholdId}
              onHouseholdDrop={handleHouseholdDrop}
              selectedElementId={selectedElementId}
              selectedElementIds={[...mergeElementSelection, ...bulkDeleteSelection.filter((item) => item.kind === "element").map((item) => item.id)]}
              initialCenter={mapCenter}
              locationPickerMode={locationPickerMode}
              locationPickerPoint={locationPickerPoint}
              onMapLocationPick={(coordinate) => { setLocationPickerPoint(coordinate); setMapLatitude(coordinate[0].toFixed(7)); setMapLongitude(coordinate[1].toFixed(7)); setLocationPickerMode(false); setMapLocationError(""); setMapLocationMessage("Koordinat terisi dari titik yang dipilih pada peta. Tekan Simpan lokasi untuk menerapkan."); }}
              baseLayer={baseLayer}
              bhumiParcelVisible={bhumiParcelVisible}
              bhumiParcelOpacity={bhumiParcelOpacity}
              onBhumiParcelStatusChange={setBhumiParcelStatus}
              bigAdminBoundariesVisible={bigAdminBoundariesVisible}
              bigAdminBoundariesOpacity={bigAdminBoundariesOpacity}
              onBigAdminBoundariesStatusChange={setBigAdminBoundariesStatus}
              drawSignal={drawSignal}
              rectangleDrawSignal={rectangleDrawSignal}
              drawingTool={drawingTool}
              drawingConstraint={drawConstraint}
              onDrawingMeasurementChange={handleDrawingMeasurementChange}
              onDrawingConstraintConsumed={handleDrawingConstraintConsumed}
              cancelSignal={cancelSignal}
              featureDrawSignal={featureDrawSignal}
              undoSignal={undoSignal}
              smoothCurves={smoothCurves}
              featureDrawConfig={featureDrawConfig}
              onDrawingStateChange={handleDrawingStateChange}
              onExitDrawingTool={exitDrawingTool}
              onDrawVertexCountChange={handleDrawVertexCountChange}
              pendingGeometry={pendingGeometry}
              pendingFeatureGeometry={pendingFeatureGeometry}
              pendingRoadPreview={pendingRoadPreview}
              editingBuildingId={editingBuildingId}
              editedBuildingGeometry={editedGeometry}
              editingElementId={editingElementId}
              editedFeatureGeometry={editedFeatureGeometry}
              roadCutTargetId={roadCutTargetId}
              onRoadCutPoint={handleRoadCutPoint}
              junctionCornerPickMode={junctionCornerPickMode}
              junctionCornerPickPoints={junctionCornerPicks as [number, number][]}
              onJunctionCornerPick={handleJunctionCornerPick}
              junctionFlarePickMode={junctionFlarePickMode}
              junctionFlarePickPoint={junctionFlarePickPoint}
              onJunctionFlarePointPick={handleJunctionFlarePointPick}
              roadSplitPreview={pendingRoadSplit ? {
                firstPolygon: pendingRoadSplit.firstCorridor.polygon as BuildingGeometry,
                secondPolygon: pendingRoadSplit.secondCorridor.polygon as BuildingGeometry,
                firstCenterline: pendingRoadSplit.firstCorridor.centerline,
                secondCenterline: pendingRoadSplit.secondCorridor.centerline,
                cutPoint: pendingRoadSplit.split.cutPoint,
              } : null}
              onSelectBuilding={selectBuilding}
              onClearSelection={clearMapSelection}
              onSelectElement={selectElement}
              onPolygonCreated={handlePolygonCreated}
              onPolygonEdited={handlePolygonEdited}
              onFeatureCreated={handleFeatureCreated}
              onFeatureEdited={handleFeatureEdited}
            />

            {quickPropertiesOpen && quickPropertiesEnabled && selectedElement && (
              <aside
                ref={quickPropertiesRef}
                className="bj-popmap-quick-properties"
                style={{ left: quickPropertiesPosition.x, top: quickPropertiesPosition.y }}
                aria-label="Quick Properties"
                data-map-overlay="true"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
              >
                <header
                  className="bj-popmap-quick-properties__header"
                  onPointerDown={(event) => {
                    if ((event.target as HTMLElement).closest("button")) return;
                    const frame = event.currentTarget.closest(".bj-popmap-map-frame")?.getBoundingClientRect();
                    if (!frame) return;
                    quickPropertiesDragRef.current = {
                      offsetX: event.clientX - frame.left - quickPropertiesPosition.x,
                      offsetY: event.clientY - frame.top - quickPropertiesPosition.y,
                    };
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={(event) => {
                    const drag = quickPropertiesDragRef.current;
                    if (!drag) return;
                    const frame = event.currentTarget.closest(".bj-popmap-map-frame")?.getBoundingClientRect();
                    if (!frame) return;
                    setQuickPropertiesPosition({
                      x: Math.max(8, Math.min(frame.width - 342, event.clientX - frame.left - drag.offsetX)),
                      y: Math.max(8, Math.min(frame.height - 100, event.clientY - frame.top - drag.offsetY)),
                    });
                  }}
                  onPointerUp={() => { quickPropertiesDragRef.current = null; }}
                  onPointerCancel={() => { quickPropertiesDragRef.current = null; }}
                >
                  <div><GripVertical size={16} /><span><small>QUICK PROPERTIES</small><strong>{quickPropertiesName.trim() || "Objek belum dinamai"}</strong></span></div>
                  <button type="button" onClick={() => setQuickPropertiesOpen(false)} aria-label="Tutup Quick Properties"><X size={15} /></button>
                </header>
                <div className="bj-popmap-quick-properties__summary">
                  <div><small>Jenis</small><strong>{selectedElement.jenis_fitur.replaceAll("_", " ")}</strong></div>
                  <div><small>Layer</small><strong>{layers.find((layer) => layer.id === selectedElement.layer_id)?.nama ?? "Tanpa layer"}</strong></div>
                  {measurePolygonArea(selectedElement.bentuk_geojson) !== null && (
                    <div><small>Luas</small><strong>{formatGeometryArea(measurePolygonArea(selectedElement.bentuk_geojson) ?? 0)} · {formatAreaHectares(measurePolygonArea(selectedElement.bentuk_geojson) ?? 0)}</strong></div>
                  )}
                  {(selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson
                    ? measureLineLength(selectedElement.centerline_geojson)
                    : measureLineLength(selectedElement.bentuk_geojson)) !== null && (
                    <div><small>Panjang</small><strong>{formatRoadLength((selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson
                      ? measureLineLength(selectedElement.centerline_geojson)
                      : measureLineLength(selectedElement.bentuk_geojson)) ?? 0)}</strong></div>
                  )}
                  {selectedElement.bentuk_geojson.type === "Point" && (
                    <div><small>Koordinat</small><strong>{selectedElement.bentuk_geojson.coordinates[1].toFixed(6)}, {selectedElement.bentuk_geojson.coordinates[0].toFixed(6)}</strong></div>
                  )}
                </div>
                <div className="bj-popmap-quick-properties__fields">
                  <label><span>Nama objek</span><input value={quickPropertiesName} onChange={(event) => setQuickPropertiesName(event.target.value)} disabled={!canEdit} placeholder="Nama objek" /></label>
                  <div className="bj-popmap-quick-properties__grid">
                    <label><span>Warna garis</span><input type="color" value={quickPropertiesStrokeColor} onChange={(event) => setQuickPropertiesStrokeColor(event.target.value)} disabled={!canEdit} /></label>
                    {(selectedElement.bentuk_geojson.type === "Polygon" || selectedElement.bentuk_geojson.type === "MultiPolygon") && (
                      <label><span>Warna bidang</span><input type="color" value={quickPropertiesFillColor} onChange={(event) => setQuickPropertiesFillColor(event.target.value)} disabled={!canEdit} /></label>
                    )}
                  </div>
                  <label><span>Ketebalan garis: {quickPropertiesStrokeWidth.toLocaleString("id-ID")} px</span><input type="range" min="1" max="10" step="0.5" value={quickPropertiesStrokeWidth} onChange={(event) => setQuickPropertiesStrokeWidth(Number(event.target.value))} disabled={!canEdit} /></label>
                  {(selectedElement.bentuk_geojson.type === "Polygon" || selectedElement.bentuk_geojson.type === "MultiPolygon") && (
                    <label><span>Opasitas bidang: {quickPropertiesFillOpacity}%</span><input type="range" min="0" max="100" step="5" value={quickPropertiesFillOpacity} onChange={(event) => setQuickPropertiesFillOpacity(Number(event.target.value))} disabled={!canEdit} /></label>
                  )}
                  <div className="bj-popmap-quick-properties__grid">
                    <label><span>Pola garis</span><select value={quickPropertiesLinePattern} onChange={(event) => setQuickPropertiesLinePattern(event.target.value)} disabled={!canEdit}><option value="menerus">Menerus</option><option value="putus_putus">Putus-putus</option><option value="titik_titik">Titik-titik</option><option value="campuran">Campuran</option><option value="ganda">Ganda</option><option value="tanpa">Tanpa garis</option></select></label>
                    <label><span>Ujung koridor</span><select value={quickPropertiesLineCap} onChange={(event) => setQuickPropertiesLineCap(event.target.value === "bulat" ? "bulat" : "datar")} disabled={!canEdit}><option value="datar">Datar</option><option value="bulat">Bulat</option></select></label>
                  </div>
                  {selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson && (
                    <>
                      <div className="bj-popmap-quick-properties__grid">
                        <label><span>Warna centerline</span><input type="color" value={quickPropertiesCenterlineColor} onChange={(event) => setQuickPropertiesCenterlineColor(event.target.value)} disabled={!canEdit} /></label>
                        <label><span>Ketebalan centerline</span><input type="number" min="0.5" max="10" step="0.5" value={quickPropertiesCenterlineWidth} onChange={(event) => setQuickPropertiesCenterlineWidth(Number(event.target.value))} disabled={!canEdit} /></label>
                      </div>
                      <label><span>Pola centerline</span><select value={quickPropertiesCenterlinePattern} onChange={(event) => setQuickPropertiesCenterlinePattern(event.target.value)} disabled={!canEdit}><option value="menerus">Menerus</option><option value="putus_putus">Putus-putus</option><option value="titik_titik">Titik-titik</option><option value="campuran">Campuran</option><option value="tanpa">Tanpa garis</option></select></label>
                    </>
                  )}
                </div>
                {quickPropertiesMessage && <p className="bj-popmap-quick-properties__message" role="status">{quickPropertiesMessage}</p>}
                {canEdit && <button type="button" className="bj-button bj-button--primary bj-popmap-quick-properties__save" onClick={() => void saveQuickProperties()} disabled={quickPropertiesSaving}>{quickPropertiesSaving ? "Menyimpan..." : "Simpan properties"}</button>}
              </aside>
            )}

            {(bulkDeleteMode || bulkDeleteSelection.length > 0) && canEdit && (
              <aside className="bj-popmap-bulk-delete-panel" data-map-overlay="true" aria-label="Pilih objek untuk dihapus massal" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
                <header><div><strong><Trash2 size={15} /> Hapus massal</strong><small>{bulkDeleteMode ? "Klik objek satu per satu atau drag kotak pada area kosong peta." : "Daftar pilihan siap diperiksa."}</small></div><button type="button" onClick={() => { setBulkDeleteMode(false); setBulkDeleteSelection([]); setBulkDeleteConfirmOpen(false); }} aria-label="Batalkan hapus massal"><X size={15} /></button></header>
                <div className="bj-popmap-bulk-delete-panel__count">
                  <strong>{bulkDeleteSelection.length.toLocaleString("id-ID")}</strong>
                  <span>{bulkDeleteSelection.filter((item) => item.kind === "building").length} rumah · {bulkDeleteSelection.filter((item) => item.kind === "element").length} objek tematik</span>
                </div>
                {bulkDeleteSelection.length > 0 && <div className="bj-popmap-bulk-delete-panel__list">
                  {bulkDeleteSelection.slice(0, 7).map((target) => {
                    const building = target.kind === "building" ? buildings.find((item) => item.id === target.id) : null;
                    const element = target.kind === "element" ? elements.find((item) => item.id === target.id) : null;
                    return <div key={target.kind + ":" + target.id}><span>{target.kind === "building" ? "Rumah" : element?.jenis_fitur.replaceAll("_", " ") ?? "Objek tematik"}</span><strong>{building?.nama_bangunan || building?.kode_bangunan || element?.nama || "Objek tanpa nama"}</strong><button type="button" onClick={() => setBulkDeleteSelection((current) => current.filter((item) => !(item.kind === target.kind && item.id === target.id)))} aria-label="Keluarkan dari pilihan"><X size={12} /></button></div>;
                  })}
                  {bulkDeleteSelection.length > 7 && <small>+ {bulkDeleteSelection.length - 7} objek lainnya</small>}
                </div>}
                <p>Rumah yang terhapus akan melepaskan tautan KK; data induk KK dan penduduk tidak ikut dihapus.</p>
                {bulkDeleteConfirmOpen ? (
                  <div className="bj-popmap-bulk-delete-panel__confirm"><strong>Hapus {bulkDeleteSelection.length} objek terpilih?</strong><small>Tindakan ini menghapus polygon/elemen terpilih dari peta. Data keluarga tetap aman.</small><div><button type="button" className="bj-button bj-button--outline" onClick={() => setBulkDeleteConfirmOpen(false)} disabled={bulkDeleteRunning}>Batal</button><button type="button" className="bj-popmap-danger-action" onClick={() => void deleteBulkSelected()} disabled={bulkDeleteRunning}>{bulkDeleteRunning ? "Menghapus..." : "Ya, hapus semua"}</button></div></div>
                ) : (
                  <div className="bj-popmap-bulk-delete-panel__actions">
                    {bulkDeleteMode && <button type="button" className="bj-button bj-button--outline" onClick={() => setBulkDeleteMode(false)}>Selesai pilih</button>}
                    <button type="button" className="bj-button bj-button--outline" onClick={() => setBulkDeleteSelection([])} disabled={!bulkDeleteSelection.length || bulkDeleteRunning}>Kosongkan</button>
                    <button type="button" className="bj-popmap-danger-action" onClick={() => { setBulkDeleteMode(false); setBulkDeleteConfirmOpen(true); }} disabled={!bulkDeleteSelection.length || bulkDeleteRunning}>Hapus {bulkDeleteSelection.length} objek</button>
                  </div>
                )}
              </aside>
            )}

            {showKmlImportPanel && (
              <aside className="bj-popmap-kml-panel" aria-label="Impor KML">
                <header>
                  <div><span className="bj-eyebrow">DATA GEOSPASIAL</span><strong><Upload size={16} /> Import KML</strong><small>Impor geometri KML ke layer peta yang dipilih.</small></div>
                  <button type="button" onClick={() => setShowKmlImportPanel(false)} aria-label="Tutup Import KML"><X size={15} /></button>
                </header>
                <label><span>Layer tujuan</span>
                  <select value={kmlTargetLayerId} onChange={(event) => setKmlTargetLayerId(event.target.value)}>
                    <option value="">Pilih layer tujuan</option>
                    {layers.filter((layer) => layer.tipe_geometri !== "Text" && (layer.jenis_fitur !== "rumah" || layer.tipe_geometri === "Polygon")).map((layer) => (
                      <option key={layer.id} value={layer.id}>{layer.nama} · {layer.jenis_fitur === "rumah" ? "Rumah · database bangunan" : layer.jenis_fitur === "jalan" ? "Jalan" : layer.tipe_geometri}</option>
                    ))}
                  </select>
                </label>
                <label className="bj-popmap-kml-panel__file"><span>File KML</span>
                  <input ref={kmlFileInputRef} type="file" accept=".kml,application/vnd.google-earth.kml+xml" onChange={(event) => void importKmlFile(event.target.files?.[0] ?? null)} disabled={kmlImporting || !kmlTargetLayerId} />
                </label>
                <p className="bj-popmap-kml-panel__hint">
                  {layers.find((layer) => layer.id === kmlTargetLayerId)?.jenis_fitur === "rumah"
                    ? "Untuk Rumah, polygon dari Google Earth disimpan ke database Bangunan Rumah sebagai belum diverifikasi. Nama Placemark menjadi nama bangunan, geometri identik yang sudah ada dilewati, dan relasi rumah–KK tidak diubah."
                    : "Untuk layer Jalan, setiap LineString dibuat menjadi koridor sesuai lebar default layer, centerline disimpan, lalu koneksi jaringan disinkronkan."}
                  {" "}Batas file 50 MB / 5.000 fitur.
                </p>
                {kmlImporting && <div className="bj-popmap-panel-loading"><LoaderCircle size={15} className="bj-popmap-spin" /> Membaca dan menyimpan fitur KML...</div>}
                {kmlImportMessage && <p className="bj-popmap-kml-panel__message" role="status">{kmlImportMessage}</p>}
              </aside>
            )}

            {showGeometryStatistics && (
              <aside className="bj-popmap-road-statistics bj-popmap-geometry-statistics" aria-label="Hitung luas dan panjang geometri">
                <header>
                  <div>
                    <span className="bj-eyebrow">PENGUKURAN GEOSPASIAL</span>
                    <strong><Ruler size={16} /> Rekap luas & panjang</strong>
                    <small>Semua bangunan dan elemen peta yang sudah dimuat dihitung berdasarkan geometri tersimpan.</small>
                  </div>
                  <div className="bj-popmap-administration-panel__actions">
                    <button type="button" onClick={() => void loadGeometryStatistics()} title="Hitung ulang semua geometri" disabled={geometryStatisticsLoading}>
                      <RefreshCw size={14} className={geometryStatisticsLoading ? "bj-popmap-spin" : ""} />
                    </button>
                    <button type="button" onClick={() => setShowGeometryStatistics(false)} aria-label="Tutup hitung luas dan panjang"><X size={15} /></button>
                  </div>
                </header>
                <div className="bj-popmap-road-statistics__cards">
                  <article>
                    <small>Total luas polygon</small>
                    <strong>{formatGeometryArea(geometryStatistics.totalAreaM2)}</strong>
                    <small>{formatAreaHectares(geometryStatistics.totalAreaM2)} · {formatAreaSquareKilometers(geometryStatistics.totalAreaM2)}</small>
                  </article>
                  <article>
                    <small>Total panjang garis</small>
                    <strong>{formatRoadLength(geometryStatistics.totalLengthMeters)}</strong>
                    <small>{geometryStatistics.totalLengthMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m</small>
                  </article>
                  <article><small>Polygon terukur</small><strong>{geometryStatistics.polygonCount.toLocaleString("id-ID")}</strong></article>
                  <article><small>Garis terukur</small><strong>{geometryStatistics.lineCount.toLocaleString("id-ID")}</strong></article>
                  <article><small>Geometri perlu diperiksa</small><strong>{geometryStatistics.unmeasuredCount.toLocaleString("id-ID")}</strong></article>
                </div>
                <p className="bj-popmap-kml-panel__hint">
                  Polygon dihitung dalam m², hektare, dan km². Jalan dihitung berdasarkan centerline, bukan luas polygon badan jalan.
                  Hasil ini adalah pengukuran geometri peta, bukan pengukuran kadaster resmi.
                </p>
                {geometryStatisticsLoading && <div className="bj-popmap-panel-loading"><LoaderCircle size={15} className="bj-popmap-spin" /> Memuat seluruh bidang dan garis...</div>}
                {geometryStatisticsError && <p className="bj-popmap-inline-error">{geometryStatisticsError}</p>}
                <section className="bj-popmap-road-statistics__section">
                  <strong>Rekap berdasarkan layer</strong>
                  {geometryStatistics.rows.length ? geometryStatistics.rows.map((row) => (
                    <div className="bj-popmap-road-statistics__row" key={row.key}>
                      <span>
                        <b>{row.layerName}</b>
                        <small>{row.count.toLocaleString("id-ID")} objek · {row.metric === "area" ? "Luas polygon" : "Panjang garis"}</small>
                      </span>
                      <strong>{row.metric === "area" ? formatGeometryArea(row.value) : formatRoadLength(row.value)}</strong>
                    </div>
                  )) : <p className="bj-popmap-kml-panel__hint">Belum ada geometri polygon atau garis yang dapat dihitung.</p>}
                </section>
              </aside>
            )}

            {showRoadStatistics && (
              <aside className="bj-popmap-road-statistics" aria-label="Statistik jalan">
                <header>
                  <div><span className="bj-eyebrow">INVENTARISASI INFRASTRUKTUR</span><strong><ChartNoAxesCombined size={16} /> Statistik jalan</strong><small>Perhitungan panjang berdasarkan centerline tersimpan.</small></div>
                  <button type="button" onClick={() => setShowRoadStatistics(false)} aria-label="Tutup statistik jalan"><X size={15} /></button>
                </header>
                <div className="bj-popmap-road-statistics__cards">
                  <article><small>Total panjang terukur</small><strong>{formatRoadLength(roadStatistics.totalLengthMeters)}</strong></article>
                  <article><small>Total ruas</small><strong>{roadStatistics.count.toLocaleString("id-ID")}</strong></article>
                  <article><small>Tanpa centerline</small><strong>{roadStatistics.missingCenterlineCount.toLocaleString("id-ID")}</strong></article>
                  <article><small>Segmen kebutuhan</small><strong>{roadStatistics.maintenanceCount.toLocaleString("id-ID")}</strong></article>
                  <article><small>Panjang kebutuhan</small><strong>{formatRoadLength(roadStatistics.maintenanceLengthMeters)}</strong></article>
                  <article><small>Belum selesai</small><strong>{roadStatistics.unfinishedMaintenanceCount.toLocaleString("id-ID")}</strong></article>
                </div>
                <section className="bj-popmap-road-statistics__section">
                  <strong>Rekap per layer jalan</strong>
                  {roadStatistics.byLayer.length ? roadStatistics.byLayer.map((item) => (
                    <div className="bj-popmap-road-statistics__row" key={item.name}>
                      <span><b>{item.name}</b><small>{item.count.toLocaleString("id-ID")} ruas{item.missingLength ? " · " + item.missingLength + " belum terukur" : ""}</small></span>
                      <strong>{formatRoadLength(item.lengthMeters)}</strong>
                    </div>
                  )) : <p className="bj-popmap-kml-panel__hint">Belum ada ruas jalan.</p>}
                </section>
                <section className="bj-popmap-road-statistics__section">
                  <strong>Panjang setiap ruas</strong>
                  {roadStatistics.roads.map((road) => (
                    <div className="bj-popmap-road-statistics__row" key={road.id}>
                      <span><b>{road.nama || "Ruas tanpa nama"}</b><small>{road.layerName}{road.widthMeters ? " · Lebar " + Number(road.widthMeters).toLocaleString("id-ID") + " m" : ""}</small></span>
                      <strong>{road.lengthMeters === null ? "Belum terukur" : formatRoadLength(road.lengthMeters)}</strong>
                    </div>
                  ))}
                </section>
                <section className="bj-popmap-road-statistics__section">
                  <strong>Rekap pemeliharaan / pembangunan</strong>
                  {roadMaintenanceRecords.length ? roadMaintenanceRecords.map((record) => {
                    const road = elements.find((item) => item.id === record.ruas_id);
                    return <div className="bj-popmap-road-statistics__row" key={record.id}>
                      <span><b>{road?.nama || "Ruas tidak ditemukan"}</b><small>{record.jenis_kebutuhan === "pembangunan" ? "Pembangunan" : "Pemeliharaan"} · {record.status.replaceAll("_", " ")}</small></span>
                      <strong>{formatRoadLength(Number(record.panjang_meter))}</strong>
                    </div>;
                  }) : <p className="bj-popmap-kml-panel__hint">Belum ada segmen yang ditandai.</p>}
                  {!roadMaintenanceSchemaAvailable && <p className="bj-popmap-tools-warning">Tabel kebutuhan jalan belum tersedia. Terapkan migrasi 20261205120000_peta_jalan_kebutuhan_pemeliharaan.sql.</p>}
                </section>
              </aside>
            )}

            {showBhumiParcelPanel && (
              <aside
                id="bj-popmap-bhumi-parcel-panel"
                className="bj-popmap-layer-visibility-panel bj-popmap-bhumi-panel"
                aria-label="Layer referensi pertanahan BHUMI"
              >
                <header>
                  <div>
                    <strong><Layers3 size={15} /> Layer Referensi Pertanahan</strong>
                    <small>Overlay bidang tanah dari layanan WMS BHUMI ATR/BPN.</small>
                  </div>
                  <button type="button" onClick={() => setShowBhumiParcelPanel(false)} aria-label="Tutup layer referensi pertanahan"><X size={15} /></button>
                </header>
                <div className="bj-popmap-bhumi-panel__body">
                  <label className="bj-popmap-bhumi-panel__toggle">
                    <input
                      type="checkbox"
                      checked={bhumiParcelVisible}
                      onChange={(event) => {
                        setBhumiParcelVisible(event.target.checked);
                        if (!event.target.checked) setBhumiParcelStatus("idle");
                      }}
                    />
                    <span>
                      <strong>Batas Bidang Tanah</strong>
                      <small>BHUMI · Layer Persil</small>
                    </span>
                    <span className={"bj-popmap-bhumi-panel__state" + (bhumiParcelVisible ? " is-active" : "")}>
                      {bhumiParcelVisible ? "Aktif" : "Nonaktif"}
                    </span>
                  </label>
                  <div className="bj-popmap-bhumi-panel__opacity">
                    <div>
                      <label htmlFor="bj-popmap-bhumi-opacity">Transparansi layer</label>
                      <output htmlFor="bj-popmap-bhumi-opacity">{bhumiParcelOpacity}%</output>
                    </div>
                    <input
                      id="bj-popmap-bhumi-opacity"
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={bhumiParcelOpacity}
                      disabled={!bhumiParcelVisible}
                      onChange={(event) => setBhumiParcelOpacity(Number(event.target.value))}
                    />
                    <div className="bj-popmap-bhumi-panel__range-labels"><small>Transparan</small><small>Pekat</small></div>
                  </div>
                  <div className="bj-popmap-bhumi-panel__legend">
                    <strong>Legenda layer</strong>
                    <div>
                      <span aria-hidden="true" />
                      <span>
                        <b>Batas bidang / persil</b>
                        <small>Simbol dan warna mengikuti style dari layanan BHUMI.</small>
                      </span>
                    </div>
                  </div>
                  <div className={"bj-popmap-bhumi-panel__status is-" + bhumiParcelStatus} role="status" aria-live="polite">
                    {bhumiParcelStatus === "loading"
                      ? "Sedang memuat layer dari BHUMI…"
                      : bhumiParcelStatus === "loaded"
                        ? "Respons tile WMS diterima. Periksa apakah garis persil terlihat pada area peta ini."
                        : bhumiParcelStatus === "error"
                          ? "Tile WMS tidak berhasil dimuat. Layanan mungkin membatasi akses dari luar BHUMI."
                          : bhumiParcelVisible
                            ? "Menunggu permintaan tile BHUMI…"
                            : "Layer belum ditampilkan."}
                  </div>
                  <p className="bj-popmap-bhumi-panel__note">
                    Layer ini merupakan referensi visual dari BHUMI. Geometri persil tidak dapat diedit atau disimpan melalui alat gambar rumah.
                  </p>
                  <small className="bj-popmap-bhumi-panel__source">WMS 1.3.0 · remote:ppkt_1118</small>
                </div>
              </aside>
            )}
            {showLayerVisibilityPanel && (
              <aside id="bj-popmap-layer-visibility-panel" className="bj-popmap-layer-visibility-panel" aria-label="Pengaturan tampilan layer">
                <header>
                  <div><strong>Tampilan layer</strong><small>Layer terkunci tidak menerima pilihan mouse atau edit Geoman.</small></div>
                  <button type="button" className="bj-popmap-layer-lock-all" onClick={toggleAllLayerLocks} disabled={!layers.length} title={allLayersLocked ? "Buka semua layer" : "Kunci semua layer"}>
                    {allLayersLocked ? <Unlock size={13} /> : <Lock size={13} />}{allLayersLocked ? "Buka semua" : "Kunci semua"}
                  </button>
                  <button type="button" onClick={() => setShowLayerVisibilityPanel(false)} aria-label="Tutup pengaturan layer"><X size={15} /></button>
                </header>
                <label className="bj-popmap-layer-group-filter">
                  <span>Layer utama</span>
                  <select value={selectedLayerGroupId} onChange={(event) => setLayerGroupFilterId(event.target.value)}>
                    <option value="">Semua layer utama</option>
                    {layerGroupOptions.map((layer) => <option key={layer.id} value={layer.id}>{layer.nama}</option>)}
                  </select>
                  <small>{selectedLayerGroupId ? "Menampilkan layer utama beserta sub-layer di dalamnya." : "Filter ini hanya mengatur tampilan layer; tidak memindahkan objek."}</small>
                </label>
                <div className="bj-popmap-layer-visibility-list">
                  <div className="bj-popmap-layer-visibility-row is-external">
                    <input id="bj-big-admin-boundaries-visible" type="checkbox" checked={bigAdminBoundariesVisible} onChange={(event) => { const visible = event.target.checked; setBigAdminBoundariesVisible(visible); if (!visible) setBigAdminBoundariesStatus("idle"); }} />
                    <span className="bj-popmap-layer-visibility-swatch bj-popmap-layer-visibility-swatch--big" />
                    <label htmlFor="bj-big-admin-boundaries-visible"><strong>Batas Administrasi BIG</strong><small>Batas desa/kelurahan · peta BIG</small></label>
                    <small>{bigAdminBoundariesVisible ? bigAdminBoundariesStatus === "loaded" ? "Tampil" : bigAdminBoundariesStatus === "error" ? "Gagal dimuat" : "Memuat" : "Tersembunyi"}</small>
                    <span aria-hidden="true" />
                    {bigAdminBoundariesVisible && <label className="bj-popmap-big-layer-opacity"><span>Opasitas</span><input type="range" min="10" max="100" step="5" value={bigAdminBoundariesOpacity} onChange={(event) => setBigAdminBoundariesOpacity(Number(event.target.value))} /><small>{bigAdminBoundariesOpacity}%</small></label>}
                  </div>
                  {layerVisibilityItems.map((layer) => {
                    const count = layer.jenis_fitur === "rumah"
                      ? buildings.filter((building) => building.layer_id === layer.id || (!building.layer_id && layer.jenis_fitur === "rumah")).length
                      : elements.filter((element) => element.layer_id === layer.id).length;
                    const isLocked = lockedLayerIds.includes(layer.id);
                    return <div key={layer.id} className={"bj-popmap-layer-visibility-row" + (layer.parent_layer_id ? " is-sublayer" : " is-main-layer") + (isLocked ? " is-locked" : "")}>
                      <input id={`bj-layer-visible-${layer.id}`} type="checkbox" checked={layerVisibility[layer.id] !== false} onChange={(event) => void updateLayerVisibility(layer, event.target.checked)} />
                      <span className="bj-popmap-layer-visibility-swatch" style={{ backgroundColor: layer.warna_garis }} />
                      <label htmlFor={`bj-layer-visible-${layer.id}`}><strong>{layer.parent_layer_id ? "↳ " : ""}{layer.nama}</strong><small>{layer.parent_layer_id ? "Sub-layer" : "Layer utama"} · {count.toLocaleString("id-ID")} objek · {layer.tipe_geometri === "LineString" ? "Polyline" : layer.tipe_geometri === "Polygon" ? "Polygon" : layer.tipe_geometri === "Text" ? "Teks" : "Titik"}</small></label>
                      <small>{isLocked ? "Terkunci" : layerVisibility[layer.id] === false ? "Tersembunyi" : "Tampil"}</small>
                      <button type="button" className="bj-popmap-layer-lock-toggle" onClick={() => toggleLayerLock(layer.id)} aria-label={isLocked ? `Buka kunci layer ${layer.nama}` : `Kunci layer ${layer.nama}`} aria-pressed={isLocked} title={isLocked ? "Buka kunci: izinkan pemilihan dan edit" : "Kunci: abaikan klik pilihan dan edit pada layer ini"}>
                        {isLocked ? <Lock size={14} /> : <Unlock size={14} />}
                      </button>
                    </div>;
                  })}
                  {!layerVisibilityItems.length && <p className="bj-popmap-layer-visibility-empty">Belum ada layer untuk ditampilkan.</p>}
                </div>
                <footer>
                  <button type="button" onClick={() => { layerVisibilityItems.forEach((layer) => { if (layerVisibility[layer.id] === false) void updateLayerVisibility(layer, true); }); }}>Tampilkan pilihan</button>
                  <button type="button" onClick={() => { layerVisibilityItems.forEach((layer) => { if (layerVisibility[layer.id] !== false) void updateLayerVisibility(layer, false); }); }}>Sembunyikan pilihan</button>
                </footer>
              </aside>
            )}
            {canEdit && assignmentOpen && (
              <aside className="bj-popmap-assign-popup" aria-label="Pop-up tautkan KK">
                <header className="bj-popmap-assign-popup__head">
                  <div className="bj-popmap-assign-popup__title"><span><MapPinned size={16} /></span><div><strong>Tautkan Kartu Keluarga</strong><small>Pilih KK berdasarkan wilayah lalu drag-and-drop</small></div></div>
                  <button type="button" onClick={() => { setAssignmentOpen(false); setDraggingHouseholdId(null); }} aria-label="Tutup pop-up tautkan KK"><X size={17} /></button>
                </header>
                <div className="bj-popmap-assign-filters">
                  <label><span>Dusun</span><select value={assignmentDusunFilter} onChange={(event) => { setAssignmentDusunFilter(event.target.value); setAssignmentRwFilter(""); setAssignmentRtFilter(""); }}><option value="">Semua dusun</option>{assignmentDusunOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
                  <label><span>RW</span><select value={assignmentRwFilter} onChange={(event) => { setAssignmentRwFilter(event.target.value); setAssignmentRtFilter(""); }}><option value="">Semua RW</option>{assignmentRwOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
                  <label><span>RT</span><select value={assignmentRtFilter} onChange={(event) => setAssignmentRtFilter(event.target.value)}><option value="">Semua RT</option>{assignmentRtOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
                </div>
                <div className="bj-popmap-assign-search">
                  <label className="bj-popmap-search"><Search size={15} /><input value={residentSearch} onChange={(event) => setResidentSearch(event.target.value)} placeholder="Cari nomor KK / kepala keluarga..." autoComplete="off" /></label>
                </div>
                <div className="bj-popmap-assign-instruction"><GripVertical size={15} /><span>Seret kartu KK ke atas polygon rumah untuk menautkan keluarga tersebut.</span></div>
                {assignmentMessage && <div className="bj-popmap-assign-feedback is-success"><CheckCircle2 size={14} />{assignmentMessage}</div>}
                {residentSearchError && <div className="bj-popmap-assign-feedback is-error"><AlertCircle size={14} />{residentSearchError}</div>}
                <div className="bj-popmap-assign-results">
                  {residentSearching ? <div className="bj-popmap-panel-loading"><LoaderCircle size={17} className="bj-popmap-spin" /> Memuat daftar KK aktif...</div> : visibleAssignmentKks.length ? visibleAssignmentKks.map((household) => (
                    <article
                      className={"bj-popmap-assign-person" + (household.tertaut_bangunan_id ? " is-disabled is-locked" : "") + (draggingHouseholdId === household.household_id ? " is-dragging" : "")}
                      key={household.household_id}
                      draggable={!household.tertaut_bangunan_id}
                      onDragStart={(event) => {
                        if (household.tertaut_bangunan_id) {
                          event.preventDefault();
                          setAssignmentMessage("KK ini terkunci karena sudah tertaut pada " + (buildings.find((item) => item.id === household.tertaut_bangunan_id)?.kode_bangunan ?? "polygon rumah") + ". Lepaskan tautannya terlebih dahulu.");
                          return;
                        }
                        setDraggingHouseholdId(household.household_id);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", household.household_id);
                      }}
                      onDragEnd={() => setDraggingHouseholdId(null)}
                    >
                      <span className="bj-popmap-assign-avatar">{household.nama_lengkap.slice(0, 1).toUpperCase()}</span>
                      <span className="bj-popmap-assign-person__copy">
                        <strong>{household.nama_lengkap}</strong>
                        <small>Nomor KK: {household.nomor_kk}</small>
                        <small>{[household.dusun ? "Dusun " + household.dusun : null, household.rw ? "RW " + household.rw : null, household.rt ? "RT " + household.rt : null].filter(Boolean).join(" · ") || household.alamat || "Alamat KK belum diisi"}</small>
                        {household.tertaut_bangunan_id && <small className="bj-popmap-assign-locked-label"><Lock size={10} /> Sudah tertaut | {buildings.find((item) => item.id === household.tertaut_bangunan_id)?.kode_bangunan ?? "rumah lain"}</small>}
                      </span>
                      <span className="bj-popmap-assign-grip" aria-hidden="true">{household.tertaut_bangunan_id ? <Lock size={14} /> : <GripVertical size={17} />}</span>
                    </article>
                  )) : <div className="bj-popmap-assign-empty"><Users size={20} /><strong>{residentResults.length ? "KK tidak ditemukan" : "Belum ada daftar KK"}</strong><small>{residentResults.length ? "Coba ubah filter Dusun, RW, RT, atau kata pencarian." : "KK aktif akan muncul di sini setelah daftar selesai dimuat."}</small></div>}
                </div>
                <footer className="bj-popmap-assign-footer"><span><span className="bj-popmap-drop-pulse" /> {draggingHouseholdId ? "Lepaskan pada bidang rumah yang disorot" : "KK terkunci setelah tertaut"}</span><small>{visibleAssignmentKks.filter((row) => !row.tertaut_bangunan_id).length} bisa ditautkan | {visibleAssignmentKks.length} tampil</small></footer>
              </aside>
            )}

            {familyPopupOpen && selectedBuilding && (
              <div className="bj-popmap-family-backdrop" onClick={() => { setFamilyPopupOpen(false); setSelectedProfile(null); }}>
                <div className={"bj-popmap-family-layout" + (selectedProfile ? " has-profile" : "")} role="dialog" aria-modal="true" aria-label="Detail keluarga pada rumah" onClick={(event) => event.stopPropagation()}>
                  <section className="bj-popmap-family-popup">
                    <header className="bj-popmap-family-popup__head">
                      <div className="bj-popmap-family-popup__identity">
                        <span className="bj-popmap-family-popup__map-icon"><MapPin size={18} /></span>
                        <div><span className="bj-eyebrow">LOKASI RUMAH · {selectedBuilding.kode_bangunan}</span><h2>Detail keluarga</h2><small>{formatAddress(selectedBuilding)}</small></div>
                      </div>
                      <button type="button" onClick={() => { setFamilyPopupOpen(false); setSelectedProfile(null); }} aria-label="Tutup detail keluarga"><X size={18} /></button>
                    </header>
                    <div className="bj-popmap-family-popup__summary">
                      <span><House size={14} /> {households.length} KK tertaut</span>
                      <span><Users size={14} /> {households.reduce((count, household) => count + (household.anggota_keluarga ?? []).length, 0)} anggota tercatat</span>
                      <button type="button" onClick={() => setShowNik((value) => !value)}>{showNik ? <EyeOff size={13} /> : <Eye size={13} />}{showNik ? "Sembunyikan NIK" : "Tampilkan NIK"}</button>
                    </div>
                    <div className="bj-popmap-family-popup__body">
                    {canEdit && editingHouseholdMasterId === "__new__" && <form className="bj-popmap-master-form bj-popmap-new-master-form" onSubmit={(event) => void saveHouseholdMaster(event)}>
                      <strong>Buat Master Kartu Keluarga Baru</strong>
                      <label><span>Nomor KK *</span><input value={householdMasterForm.nomor_kk} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, nomor_kk: event.target.value.replace(/\D/g, "").slice(0, 16) }))} required maxLength={16} inputMode="numeric" placeholder="16 digit nomor KK" /></label>
                      <label><span>Alamat</span><input value={householdMasterForm.alamat} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, alamat: event.target.value }))} /></label>
                      <div className="bj-popmap-master-grid"><label><span>RT</span><input value={householdMasterForm.rt} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, rt: event.target.value }))} /></label><label><span>RW</span><input value={householdMasterForm.rw} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, rw: event.target.value }))} /></label><label><span>Dusun</span><input value={householdMasterForm.dusun} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, dusun: event.target.value }))} /></label><label><span>Tanggal terbit</span><input type="date" value={householdMasterForm.tanggal_terbit} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, tanggal_terbit: event.target.value }))} /></label></div>
                      {householdMasterError && <div className="bj-popmap-inline-error">{householdMasterError}</div>}
                      <div className="bj-popmap-master-actions"><button type="button" onClick={() => setEditingHouseholdMasterId(null)} disabled={householdMasterSaving}>Batal</button><button type="submit" disabled={householdMasterSaving}>{householdMasterSaving ? "Menyimpan..." : "Buat & tautkan KK"}</button></div>
                    </form>}
                    {canEdit && <button type="button" className="bj-popmap-create-kk-trigger" onClick={() => { setHouseholdMasterForm({ nomor_kk: "", alamat: selectedBuilding.alamat ?? "", rt: selectedBuilding.rt ?? "", rw: selectedBuilding.rw ?? "", dusun: selectedBuilding.dusun ?? "", tanggal_terbit: "" }); setHouseholdMasterError(""); setEditingHouseholdMasterId("__new__"); }}> <Plus size={15} /> Buat Master KK baru di rumah ini</button>}
                      {householdsLoading ? <div className="bj-popmap-panel-loading"><LoaderCircle size={18} className="bj-popmap-spin" /> Memuat semua detail keluarga...</div>
                        : householdError ? <div className="bj-popmap-inline-error">{householdError}</div>
                        : households.length === 0 ? <div className="bj-popmap-family-empty"><span><Users size={24} /></span><strong>Rumah ini belum tertaut dengan KK</strong><p>Buat Master KK baru langsung dari popup ini atau tautkan KK yang sudah terdaftar.</p>{canEdit && <button type="button" className="bj-button bj-button--primary" onClick={() => { setFamilyPopupOpen(false); setAssignmentOpen(true); setSelectedProfile(null); }}> <MapPinned size={14} /> Buka Tautkan KK</button>}</div>
                        : households.map((household) => {
                          const members = [...(household.anggota_keluarga ?? [])].sort((a, b) => (a.nomor_urut ?? 999) - (b.nomor_urut ?? 999));
                          const activeCount = members.filter((member) => member.status_anggota === "aktif").length;
                          return <article className="bj-popmap-family-household" key={household.id}>
  <div className="bj-popmap-family-household__head"><div><span>MASTER KARTU KELUARGA</span><strong>KK {household.nomor_kk}</strong></div><span className="bj-popmap-family-count">{activeCount} anggota aktif</span></div>
  <div className="bj-popmap-family-address"><MapPin size={13} /><span>{formatFullAddress({ alamat_wilayah: household.alamat_wilayah, alamat: household.alamat, rt: household.rt, rw: household.rw, dusun: household.dusun }) || "Alamat KK belum diisi"}</span></div>
  {canEdit && <div className="bj-popmap-master-actions">
    <button type="button" onClick={() => editingHouseholdMasterId === household.id ? setEditingHouseholdMasterId(null) : beginHouseholdMasterEdit(household)}><Pencil size={13} /> {editingHouseholdMasterId === household.id ? "Tutup edit KK" : "Edit data KK"}</button>
    <button type="button" onClick={() => { setFamilyMemberPanelKkId(familyMemberPanelKkId === household.id ? null : household.id); setFamilyMemberMode("search"); setFamilyMemberSearch(""); setFamilyMemberResults([]); setFamilyMemberError(""); setFamilyMemberRelationship("Anak"); }}><Plus size={13} /> Tambah anggota</button>
  </div>}
  {editingHouseholdMasterId === household.id && <form className="bj-popmap-master-form" onSubmit={(event) => void saveHouseholdMaster(event, household)}>
    <strong>Identitas Master KK</strong>
    <label><span>Nomor KK *</span><input value={householdMasterForm.nomor_kk} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, nomor_kk: event.target.value.replace(/\D/g, "").slice(0, 16) }))} required maxLength={16} inputMode="numeric" /></label>
    <label><span>Alamat</span><input value={householdMasterForm.alamat} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, alamat: event.target.value }))} /></label>
    <div className="bj-popmap-master-grid">
      <label><span>RT</span><input value={householdMasterForm.rt} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, rt: event.target.value }))} /></label>
      <label><span>RW</span><input value={householdMasterForm.rw} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, rw: event.target.value }))} /></label>
      <label><span>Dusun</span><input value={householdMasterForm.dusun} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, dusun: event.target.value }))} /></label>
      <label><span>Tanggal terbit</span><input type="date" value={householdMasterForm.tanggal_terbit} onChange={(event) => setHouseholdMasterForm((form) => ({ ...form, tanggal_terbit: event.target.value }))} /></label>
    </div>
    <small>Kepala keluarga dapat diganti melalui aksi Ubah pada anggota keluarga.</small>
    {householdMasterError && <div className="bj-popmap-inline-error">{householdMasterError}</div>}
    <div className="bj-popmap-master-actions"><button type="button" onClick={() => setEditingHouseholdMasterId(null)} disabled={householdMasterSaving}>Batal</button><button type="submit" disabled={householdMasterSaving}>{householdMasterSaving ? "Menyimpan..." : "Simpan Master KK"}</button></div>
  </form>}
  {household.kepala_keluarga && <button type="button" className="bj-popmap-family-headperson" onClick={() => setSelectedProfile(household.kepala_keluarga!)}>
    <span className="bj-popmap-family-person-avatar is-head">{household.kepala_keluarga.nama_lengkap.slice(0, 1).toUpperCase()}</span>
    <span><small>KEPALA KELUARGA</small><strong>{household.kepala_keluarga.nama_lengkap}</strong><small>NIK · {showNik ? household.kepala_keluarga.nik ?? "Belum diisi" : maskNik(household.kepala_keluarga.nik)}</small></span><ChevronRight size={16} />
  </button>}
  <div className="bj-popmap-family-members-heading"><strong>Anggota keluarga</strong><span>{members.length} orang</span></div>
  <div className="bj-popmap-family-members">{members.map((member) => (
    <div className="bj-popmap-popup-member" key={member.id}>
      <button type="button" className="bj-popmap-family-member" onClick={() => { if (member.penduduk) setSelectedProfile(member.penduduk); }} disabled={!member.penduduk}>
        <span className="bj-popmap-family-person-avatar">{(member.penduduk?.nama_lengkap ?? "?").slice(0, 1).toUpperCase()}</span>
        <span className="bj-popmap-family-member__copy"><strong>{member.penduduk?.nama_lengkap ?? "Data penduduk tidak ditemukan"}</strong><small>{roleLabels[member.hubungan_keluarga] ?? member.hubungan_keluarga} · No. {member.nomor_urut ?? "-"}</small></span>
        <span className="bj-popmap-family-member__status">Aktif</span>
      </button>
      {canEdit && member.penduduk && household.kepala_keluarga?.id !== member.penduduk.id && <div className="bj-popmap-popup-member__actions"><button type="button" onClick={() => beginFamilyMemberEdit(member)}><Pencil size={12} /> Ubah</button><button type="button" className="is-danger" onClick={() => { setFamilyMemberRemoveConfirmId(member.id); setFamilyMemberActionError(""); }}><Trash2 size={12} /> Keluarkan</button></div>}
      {editingFamilyMemberId === member.id && <div className="bj-popmap-member-edit">
        <label><span>Hubungan keluarga</span><select value={editingFamilyMemberRelationship} onChange={(event) => setEditingFamilyMemberRelationship(event.target.value)} disabled={familyMemberActionSaving}><option value="kepala keluarga">Kepala keluarga</option><option value="Istri">Istri</option><option value="Suami">Suami</option><option value="Anak">Anak</option><option value="Menantu">Menantu</option><option value="Cucu">Cucu</option><option value="Orang Tua">Orang tua</option><option value="Mertua">Mertua</option><option value="Famili Lain">Famili lain</option><option value="Lainnya">Lainnya</option></select></label>
        <label><span>Nomor urut</span><input type="number" min="1" max="999" value={editingFamilyMemberOrder} onChange={(event) => setEditingFamilyMemberOrder(event.target.value)} disabled={familyMemberActionSaving || editingFamilyMemberRelationship === "kepala keluarga"} /></label>
        <div><button type="button" onClick={() => setEditingFamilyMemberId(null)} disabled={familyMemberActionSaving}>Batal</button><button type="button" onClick={() => void saveFamilyMemberEdit(household, member)} disabled={familyMemberActionSaving}>{familyMemberActionSaving ? "Menyimpan..." : "Simpan perubahan"}</button></div>
      </div>}
      {familyMemberRemoveConfirmId === member.id && member.penduduk && <div className="bj-popmap-member-remove-confirm"><strong>Keluarkan {member.penduduk.nama_lengkap} dari KK?</strong><small>Riwayat keanggotaan tetap disimpan. Data penduduk tidak dihapus.</small><div><button type="button" onClick={() => setFamilyMemberRemoveConfirmId(null)} disabled={familyMemberActionSaving}>Batal</button><button type="button" className="is-danger" onClick={() => void removeFamilyMember(household, member)} disabled={familyMemberActionSaving}>{familyMemberActionSaving ? "Memproses..." : "Ya, keluarkan"}</button></div></div>}
    </div>
  ))}</div>
  {familyMemberPanelKkId === household.id && canEdit && <section className="bj-popmap-add-member bj-popmap-popup-add-member">
    <div className="bj-popmap-add-member-head"><div><span className="bj-eyebrow">KELOLA KEANGGOTAAN</span><strong>KK {household.nomor_kk}</strong></div><button type="button" aria-label="Tutup tambah anggota" onClick={closeFamilyMemberPanel}><X size={16} /></button></div>
    <label className="bj-popmap-add-member-relation"><span>Hubungan keluarga</span><select value={familyMemberRelationship} onChange={(event) => setFamilyMemberRelationship(event.target.value)} disabled={familyMemberSaving}><option value="Anak">Anak</option><option value="Istri">Istri</option><option value="Suami">Suami</option><option value="Menantu">Menantu</option><option value="Cucu">Cucu</option><option value="Orang Tua">Orang tua</option><option value="Mertua">Mertua</option><option value="Famili Lain">Famili lain</option><option value="Lainnya">Lainnya</option></select></label>
    <TabList className="bj-popmap-add-member-tabs" appearance="segmented" label="Mode tambah anggota keluarga"><Tab appearance="segmented" active={familyMemberMode === "search"} onClick={() => setFamilyMemberMode("search")} disabled={familyMemberSaving}>Penduduk terdaftar</Tab><Tab appearance="segmented" active={familyMemberMode === "new"} onClick={() => setFamilyMemberMode("new")} disabled={familyMemberSaving}>Penduduk baru</Tab></TabList>
    {familyMemberMode === "search" ? <><form className="bj-popmap-add-member-search" onSubmit={(event) => void searchResidentsForFamilyMember(event)}><label><span>Nama atau NIK</span><input value={familyMemberSearch} onChange={(event) => setFamilyMemberSearch(event.target.value)} placeholder="Cari nama / 16 digit NIK" /></label><button type="submit" className="bj-button bj-button--outline" disabled={familyMemberSearching || familyMemberSaving}>{familyMemberSearching ? "Mencari..." : "Cari penduduk"}</button></form>
      {familyMemberResults.map((candidate) => <div className="bj-popmap-add-member-result" key={candidate.id}><div><strong>{candidate.nama_lengkap}</strong><small>NIK · {showNik ? candidate.nik ?? "Belum diisi" : maskNik(candidate.nik)}</small></div>{candidate.membershipStatus === "available" ? <button type="button" onClick={() => void addResidentToHousehold(household, candidate.id)} disabled={familyMemberSaving}>Tambahkan</button> : candidate.membershipStatus === "other" ? <button type="button" onClick={() => void addResidentToHousehold(household, candidate.id, true)} disabled={familyMemberSaving}>Pindahkan ke KK ini</button> : <span className="bj-popmap-add-member-status">Sudah di KK ini</span>}</div>)}</>
      : <form className="bj-popmap-add-member-new" onSubmit={(event) => void createResidentForHousehold(event, household)}><label><span>Nama lengkap *</span><input value={newFamilyMemberName} onChange={(event) => setNewFamilyMemberName(event.target.value)} required /></label><div className="bj-popmap-add-member-grid"><label><span>NIK (opsional)</span><input inputMode="numeric" maxLength={16} value={newFamilyMemberNik} onChange={(event) => setNewFamilyMemberNik(event.target.value.replace(/\D/g, ""))} /></label><label><span>Jenis kelamin</span><select value={newFamilyMemberGender} onChange={(event) => setNewFamilyMemberGender(event.target.value)}><option value="">Belum diisi</option><option value="laki_laki">Laki-laki</option><option value="perempuan">Perempuan</option></select></label><label><span>Tempat lahir</span><input value={newFamilyMemberBirthPlace} onChange={(event) => setNewFamilyMemberBirthPlace(event.target.value)} /></label><label><span>Tanggal lahir</span><input type="date" value={newFamilyMemberBirthDate} onChange={(event) => setNewFamilyMemberBirthDate(event.target.value)} /></label></div><label><span>Pekerjaan</span><input value={newFamilyMemberJob} onChange={(event) => setNewFamilyMemberJob(event.target.value)} /></label><button type="submit" className="bj-button bj-button--primary bj-popmap-full-button" disabled={familyMemberSaving}>{familyMemberSaving ? "Menyimpan..." : "Daftarkan & tambahkan"}</button></form>}
    {familyMemberError && <div className="bj-popmap-inline-error">{familyMemberError}</div>}
  </section>}
  {familyMemberActionError && <div className="bj-popmap-inline-error">{familyMemberActionError}</div>}
</article>;
                        })}
                    </div>
                    <footer className="bj-popmap-family-popup__foot">
                      <span><ShieldCheck size={14} /> Data pribadi hanya untuk petugas berwenang</span>
                      <div><button type="button" className="bj-button bj-button--outline" onClick={() => { setFamilyPopupOpen(false); setShowSidePanel(true); setSelectedProfile(null); }}>Kelola rumah</button>{canEdit && <button type="button" className="bj-button bj-button--primary" onClick={() => { setFamilyPopupOpen(false); setAssignmentOpen(true); setSelectedProfile(null); }}><MapPinned size={14} /> Tautkan KK</button>}</div>
                    </footer>
                  </section>
                  {selectedProfile && <aside className="bj-popmap-resident-profile">
                    <header><div><span className="bj-popmap-profile-avatar"><UserRound size={23} /></span><div><span className="bj-eyebrow">PROFIL PENDUDUK</span><h3>{selectedProfile.nama_lengkap}</h3><small>{formatGender(selectedProfile.jenis_kelamin)}</small></div></div><button type="button" onClick={() => setSelectedProfile(null)} aria-label="Tutup detail penduduk"><X size={17} /></button></header>
                    <div className="bj-popmap-resident-profile__body">
                      <div className="bj-popmap-profile-highlight"><span>NOMOR INDUK KEPENDUDUKAN</span><strong>{showNik ? selectedProfile.nik ?? "Belum diisi" : maskNik(selectedProfile.nik)}</strong><button type="button" onClick={() => setShowNik((value) => !value)}>{showNik ? "Sembunyikan" : "Lihat NIK"}</button></div>
                      <div className="bj-popmap-profile-grid">
                        <div><small>Tempat lahir</small><strong>{selectedProfile.tempat_lahir || "Belum diisi"}</strong></div>
                        <div><small>Tanggal lahir</small><strong>{formatResidentDate(selectedProfile.tanggal_lahir)}</strong></div>
                        <div><small>Agama</small><strong>{selectedProfile.agama || "Belum diisi"}</strong></div>
                        <div><small>Status perkawinan</small><strong>{selectedProfile.status_perkawinan || "Belum diisi"}</strong></div>
                        <div><small>Pekerjaan</small><strong>{selectedProfile.pekerjaan || "Belum diisi"}</strong></div>
                        <div><small>Pendidikan terakhir</small><strong>{selectedProfile.pendidikan_terakhir || "Belum diisi"}</strong></div>
                        <div><small>Kewarganegaraan</small><strong>{selectedProfile.kewarganegaraan || "Belum diisi"}</strong></div>
                        <div><small>Status penduduk</small><strong>{selectedProfile.status_penduduk || "Belum diisi"}</strong></div>
                        <div className="is-wide"><small>Alamat</small><strong>{[selectedProfile.alamat, selectedProfile.rt ? "RT " + selectedProfile.rt : null, selectedProfile.rw ? "RW " + selectedProfile.rw : null, selectedProfile.dusun ? "Dusun " + selectedProfile.dusun : null].filter(Boolean).join(", ") || "Belum diisi"}</strong></div>
                        <div><small>Nomor telepon</small><strong>{selectedProfile.nomor_telepon || "Belum diisi"}</strong></div>
                        <div><small>Email</small><strong>{selectedProfile.email || "Belum diisi"}</strong></div>
                      </div>
                    </div>
                  </aside>}
                </div>
              </div>
            )}

            {loading && <div className="bj-popmap-map-overlay"><LoaderCircle size={19} className="bj-popmap-spin" /> Memuat objek bangunan...</div>}

            {elementSelectionMode && mergeElementSelection.length === 0 && (
              <div className="bj-popmap-map-selection bj-popmap-map-selection--elements bj-popmap-select-hint">
                <div><strong>MODE PILIH OBJEK TEMATIK</strong><small>Klik satu atau beberapa objek pada layer yang sama. Nama tidak diperlukan untuk Union.</small></div>
                <button type="button" className="bj-button bj-button--outline" onClick={() => setElementSelectionMode(false)}>Selesai</button>
              </div>
            )}

            {geometryEditorMode && (
              <div className="bj-popmap-map-selection bj-popmap-editor-selection">
                <div>
                  <strong>Mode gambar & edit aktif · {mergeSelection.length} polygon dipilih</strong>
                  <small>
                    {mergeSelection.length === 0
                      ? "Klik satu polygon rumah di peta untuk mengaktifkan Ubah titik, Pindahkan, dan Hapus. Pilih minimal dua polygon untuk Union."
                      : mergeSelection.length === 1
                        ? "Satu polygon dipilih. Ubah titik, Pindahkan, atau Hapus sudah tersedia. Klik polygon lain untuk menambah pilihan Union."
                        : mergeSelection.length + " polygon dipilih. Pratinjau Union tersedia. Polygon tertaut KK tetap mempertahankan relasinya selama edit."}
                  </small>
                </div>
                <button type="button" className="bj-button bj-button--outline" onClick={() => { setMergeSelection([]); setMergePreviewGeometry(null); setPendingBuildingDeleteId(null); }}>Batal pilih</button>
                <button type="button" className="bj-button bj-button--outline" onClick={() => {
                  if (mergeSelection.length !== 1) return;
                  setEditingBuildingId(mergeSelection[0]);
                  setMovingBuildingId(null);
                  setEditedGeometry(null);
                }} disabled={mergeSelection.length !== 1 || saving}>Ubah titik</button>
                <button type="button" className="bj-button bj-button--outline" onClick={() => {
                  if (mergeSelection.length !== 1) return;
                  setEditingBuildingId(mergeSelection[0]);
                  setMovingBuildingId(mergeSelection[0]);
                  setEditedGeometry(null);
                }} disabled={mergeSelection.length !== 1 || saving}>Pindahkan</button>
                <button type="button" className="bj-button bj-button--primary" onClick={() => void previewSelectedBuildings()} disabled={mergeSelection.length < 2 || merging || Boolean(editingBuildingId)}>{merging ? "Memproses..." : "Pratinjau Union"}</button>
                <button type="button" className="bj-popmap-danger-action" onClick={() => setPendingBuildingDeleteId(mergeSelection.length === 1 ? mergeSelection[0] : null)} disabled={mergeSelection.length !== 1 || deletingBuilding}>Hapus</button>
                <button type="button" className="bj-button bj-button--outline" onClick={() => {
                  setGeometryEditorMode(false);
                  setMergeSelection([]);
                  setMergePreviewGeometry(null);
                  setPendingBuildingDeleteId(null);
                  setEditingBuildingId(null);
                  setMovingBuildingId(null);
                  setEditedGeometry(null);
                }} disabled={Boolean(editingBuildingId)}>Keluar mode</button>
              </div>
            )}
            {mergePreviewGeometry && (
              <div className="bj-popmap-map-selection bj-popmap-union-preview">
                <div><strong>Pratinjau Union siap diperiksa</strong><small>Periksa batas luar berwarna hijau. Relasi KK dan polygon asal belum berubah sampai Anda menerapkan hasilnya.</small></div>
                <button type="button" className="bj-button bj-button--outline" onClick={() => setMergePreviewGeometry(null)} disabled={merging}>Batal</button>
                <button type="button" className="bj-button bj-button--primary" onClick={() => void mergeSelectedBuildings()} disabled={merging}>{merging ? "Menyimpan..." : "Terapkan Union"}</button>
              </div>
            )}
            {pendingBuildingDeleteId && (
              <div className="bj-popmap-map-selection bj-popmap-editor-delete-confirm" role="alert">
                <div><strong>Hapus polygon ini?</strong><small>Relasi KK dan record checklist/administrasi yang melekat pada rumah ini ikut dihapus. Data induk KK dan penduduk tetap utuh; penghapusan record administrasi tercatat di riwayat audit.</small></div>
                <button type="button" className="bj-button bj-button--outline" onClick={() => setPendingBuildingDeleteId(null)} disabled={deletingBuilding}>Batal</button>
                <button type="button" className="bj-popmap-danger-action" onClick={() => void deletePolygonById(pendingBuildingDeleteId)} disabled={deletingBuilding}>{deletingBuilding ? "Menghapus..." : "Ya, hapus polygon"}</button>
              </div>
            )}

            {mergeElementSelection.length > 0 && (
              <div className="bj-popmap-map-selection bj-popmap-map-selection--elements">
                <div><strong>{mergeElementSelection.length} objek tematik dipilih</strong><small>Klik objek lain dalam layer yang sama untuk menambah atau mengurangi pilihan. Shift + klik tetap didukung.</small></div>
                <button type="button" className="bj-button bj-button--outline" onClick={() => { setMergeElementSelection([]); setFormError(""); }}>Batal pilih</button>
                <button type="button" className="bj-button bj-button--primary" onClick={() => void mergeSelectedElements()} disabled={mergeElementSelection.length < 2 || mergingElements}>{mergingElements ? "Menggabungkan..." : "Union tanpa nama"}</button>
              </div>
            )}

            {isDrawing && (
              <div className="bj-popmap-draw-card bj-popmap-draw-card--active bj-popmap-cad-toolbar">
                <div className="bj-popmap-cad-toolbar__main">
                  <div className="bj-popmap-cad-toolbar__heading">
                    <strong>{drawShape === "Rectangle" ? "MODE RECTANGLE DINAMIS" : "MODE GAMBAR " + (drawShape === "Line" ? "GARIS" : drawShape === "Polygon" ? "POLYGON PRESISI" : "TITIK")}</strong>
                    {drawShape === "Rectangle"
                      ? <small>{drawVertexCount === 0 ? "Langkah 1/3 · Klik titik awal garis dasar." : drawVertexCount === 1 ? "Langkah 2/3 · Klik ujung garis dasar pada sudut bebas." : "Langkah 3/3 · Gerakkan kursor untuk mengatur lebar, lalu klik untuk selesai."}</small>
                      : <small>{drawVertexCount} titik · Klik peta untuk menambah sudut · Enter menyelesaikan polygon · Esc membatalkan</small>}
                  </div>
                  {drawShape !== "Rectangle" && (
                    <>
                      <div className="bj-popmap-cad-live-dimensions" aria-live="polite">
                        <div><small>JARAK SISI AKTIF</small><strong ref={drawDistanceDisplayRef}>&#8212;</strong></div>
                        <div><small>SUDUT</small><strong ref={drawAngleDisplayRef}>{drawVertexCount >= 2 ? "\u2014" : "Titik ke-3"}</strong></div>
                        <span ref={drawSuggestionDisplayRef} className={drawConstraint ? "is-locked" : ""}>{drawConstraint ? "DIMENSI TERKUNCI" : "Bebas \u00b7 menunggu kursor"}</span>
                      </div>
                      <div className="bj-popmap-cad-dimension-controls">
                        <label><span>Jarak (meter)</span><input type="number" min="0.01" max="10000" step="0.01" inputMode="decimal" value={drawDistanceInput} onChange={(event) => setDrawDistanceInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); applyDrawingConstraint(); } }} placeholder="Contoh 5.94" /></label>
                        <label><span>Sudut (derajat)</span><input type="number" min="0" max="180" step="0.1" inputMode="decimal" value={drawAngleInput} onChange={(event) => setDrawAngleInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); applyDrawingConstraint(); } }} placeholder="Contoh 90" disabled={drawVertexCount < 2} /></label>
                        <button type="button" className="bj-popmap-cad-direction" onClick={() => setDrawConstraintDirection((value) => value === 1 ? -1 : 1)} title="Balik arah putaran sudut">{drawConstraintDirection === 1 ? "↻ Searah jarum jam" : "↺ Berlawanan arah"}</button>
                        <button type="button" className="bj-popmap-cad-lock" onClick={applyDrawingConstraint} disabled={!drawDistanceInput.trim() && !drawAngleInput.trim()}>Kunci dimensi</button>
                        <button type="button" className="bj-popmap-cad-free" onClick={clearDrawingConstraint}>Bebas</button>
                      </div>
                      {drawConstraintError && <small className="bj-popmap-cad-error">{drawConstraintError}</small>}
                      <small className="bj-popmap-cad-help">Isi jarak, sudut, atau keduanya. Kunci berlaku untuk titik berikutnya saja. Saran snap: tegak lurus 90°, sejajar, dan panjang sisi sama.</small>
                    </>
                  )}
                </div>
                <div className="bj-popmap-draw-controls">
                  {drawShape !== "Rectangle" && <button type="button" onClick={() => setUndoSignal((value) => value + 1)} disabled={drawVertexCount <= 1}><Undo2 size={14} /> Undo titik</button>}
                  <button type="button" onClick={cancelDrawing}><X size={14} /> Esc / Batal</button>
                </div>
              </div>
            )}

            {pendingFeatureGeometry && !riverDrawingStage && (
              <div className="bj-popmap-draw-card"><div><strong>Bagian geometri siap disimpan</strong><small>{layers.find((layer) => layer.id === pendingFeatureLayerId)?.nama ?? "Layer peta"} · Simpan tanpa nama, lalu gambar bagian lain dan Union</small></div><button type="button" onClick={cancelDrawing}><X size={15} /> Batalkan</button></div>
            )}
            {pendingGeometry && (
              <div className="bj-popmap-draw-card"><div><strong>Polygon bangunan siap disimpan</strong><small>Blok tujuan: {buildingBlocks.find((block) => block.id === (pendingBuildingBlockId ?? selectedBuildingBlockId))?.nama ?? "Blok rumah"}. Pilih jenis bangunan, lalu lengkapi alamat, RT/RW, dan dusun. Setelah disimpan, mode gambar akan aktif kembali; tekan Esc untuk keluar.</small></div><button type="button" onClick={cancelDrawing}><X size={15} /> Keluar dari mode gambar</button></div>
            )}

            {editingBuildingId && (
              <div className="bj-popmap-draw-card bj-popmap-move-card">
                <div><strong>{movingBuildingId ? "MODE PINDAHKAN POLYGON" : "MODE UBAH BATAS BANGUNAN"}</strong><small>{movingBuildingId ? "Tahan bagian dalam polygon, lalu seret ke posisi baru." : "Geser titik sudut untuk mengubah bentuk polygon."}</small></div>
                <button type="button" className="bj-button bj-button--outline" onClick={() => { setEditingBuildingId(null); setMovingBuildingId(null); setEditedGeometry(null); void handleGeometrySaved(); }} disabled={saving}><X size={14} /> Batal</button>
                <button type="button" className="bj-button bj-button--primary" onClick={() => void saveEditedGeometry()} disabled={!editedGeometry || saving}><Check size={14} /> {saving ? "Menyimpan..." : movingBuildingId ? "Simpan posisi" : "Simpan bentuk"}</button>
              </div>
            )}
            {editingElementId && (
              <div className="bj-popmap-draw-card bj-popmap-road-edit-card">
                <div><strong>{selectedElement?.id === editingElementId && selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson ? "MODE EDIT CENTERLINE RUAS JALAN" : selectedElement?.id === editingElementId && selectedElement.jenis_fitur === "sungai" ? "MODE EDIT GARIS TEPI SUNGAI" : "Mode ubah geometri elemen"}</strong><small>{selectedElement?.id === editingElementId && selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson ? "Klik vertex untuk memilih satu titik. Shift + klik untuk memilih beberapa vertex, lalu tarik salah satu vertex terpilih untuk memindahkan semuanya bersama. Perubahan disimpan sekaligus melalui tombol Hitung ulang & simpan ruas." : selectedElement?.id === editingElementId && selectedElement.jenis_fitur === "sungai" ? "Geser vertex pada perimeter polygon untuk mengubah garis tepi kiri maupun kanan sungai. Tidak ada centerline." : editedFeatureGeometry ? "Perubahan bentuk siap disimpan." : "Geser titik garis atau bidang untuk mengoreksi bentuk."}</small></div>
                {selectedElement?.id === editingElementId && selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson && (
                  <label className="bj-popmap-road-edit-card__width"><span>Lebar ruas (meter)</span><input type="number" min="0.5" max="100" step="0.1" value={roadEditWidthInput} onChange={(event) => setRoadEditWidthInput(event.target.value)} /></label>
                )}
                <button type="button" className="bj-button bj-button--outline" onClick={() => { setEditingElementId(null); setEditedFeatureGeometry(null); void loadElements(); }} disabled={saving}><X size={14} /> Batal edit</button>
                <button type="button" className="bj-button bj-button--primary" onClick={() => void saveEditedFeatureGeometry()} disabled={!editedFeatureGeometry || saving}><Check size={14} /> {saving ? "Menyimpan..." : selectedElement?.jenis_fitur === "jalan" && selectedElement.centerline_geojson ? "Hitung ulang & simpan ruas" : selectedElement?.jenis_fitur === "sungai" ? "Simpan garis tepi sungai" : "Simpan bentuk"}</button>
              </div>
            )}
          </div>

          <div className="bj-popmap-map-foot">
            <span><i className="is-building" /> Bangunan terdaftar</span>
            <span><i className="is-selected" /> Bangunan dipilih</span>
            <small>Gunakan “Pilih tematik” untuk memilih satu/beberapa objek layer lain dan Union · Klik area kosong untuk batal seleksi</small>
          </div>
        </section>

        <aside className={`bj-popmap-side-panel${isFullscreen ? " bj-popmap-side-panel--floating" : ""}`}>
          {isFullscreen && (
            <div className="bj-popmap-side-panel-head bj-popmap-side-panel-head--standalone">
              <div>
                <strong>{selectedBuilding ? "Detail bangunan" : selectedElement ? "Detail elemen" : "Data peta"}</strong>
                <small>{selectedBuilding || selectedElement ? "Objek terpilih" : "Inventarisasi bangunan dan elemen peta"}</small>
              </div>
              <button type="button" onClick={() => setShowSidePanel(false)} aria-label="Tutup panel data"><X size={17} /></button>
            </div>
          )}

          {mergeElementSelection.length > 0 ? (
            <div className="bj-popmap-detail">
              <div className="bj-popmap-detail-heading">
                <button type="button" className="bj-popmap-back" onClick={() => { setMergeElementSelection([]); setFormError(""); }}><ArrowUpRight size={14} /> Batalkan pilihan</button>
                <span className="bj-eyebrow">{mergeElementSelection.length > 1 ? "PENGGABUNGAN OBJEK TEMATIK" : "PEMILIHAN OBJEK TEMATIK"}</span>
                <h2>{mergeElementSelection.length > 1 ? "Union " + mergeElementSelection.length + " objek" : "1 objek dipilih"}</h2>
                <p>{layers.find((layer) => layer.id === elements.find((item) => item.id === mergeElementSelection[0])?.layer_id)?.nama ?? "Layer peta"} · Pilihan harus berasal dari satu layer. Polygon yang bersentuhan akan dilebur; garis akan disambungkan jika ujungnya bertemu.</p>
              </div>
              <div className="bj-popmap-form">
                <div className="bj-popmap-merge-summary"><strong>{mergeElementSelection.length} objek dipilih</strong><small>Semua objek akan dilebur menjadi satu geometri. Hasil Union disimpan tanpa nama; nama bisa ditambahkan belakangan.</small></div>
                {mergeElementSelection.length < 2 && <p className="bj-popmap-editor-hint">Pilih minimal dua objek dari layer yang sama. Klik objek lain pada peta; Shift + klik juga tetap bisa digunakan.</p>}
                {formError && <div className="bj-popmap-inline-error">{formError}</div>}
                <button type="button" className="bj-button bj-button--primary bj-popmap-full-button" onClick={() => void mergeSelectedElements()} disabled={mergeElementSelection.length < 2 || mergingElements}><Check size={15} /> {mergingElements ? "Menggabungkan..." : "Union tanpa nama"}</button>
                <button type="button" className="bj-popmap-secondary-action" onClick={() => { setMergeElementSelection([]); setElementSelectionMode(false); setFormError(""); }} disabled={mergingElements}>Batalkan pilihan</button>
              </div>
            </div>
          ) : pendingGeometry ? (
            <div className="bj-popmap-detail">
              <div className="bj-popmap-detail-heading"><span className="bj-eyebrow">OBJEK BARU</span><h2>Daftarkan bangunan</h2><p>Polygon sudah digambar. Pilih jenis bangunan, kemudian lengkapi keterangan yang sesuai.</p></div>
              <div className="bj-popmap-form">
                <label><span>Jenis bangunan</span>
                  <select value={newBuildingType} onChange={(event) => setNewBuildingType(event.target.value)}>
                    <option value="rumah_tinggal">Rumah tinggal (dapat ditautkan ke KK)</option>
                    <option value="bangunan_umum">Bangunan umum</option>
                    <option value="sekolah">Sekolah / pendidikan</option>
                    <option value="rumah_ibadah">Rumah ibadah</option>
                    <option value="kantor">Kantor / pemerintahan</option>
                    <option value="kesehatan">Fasilitas kesehatan</option>
                    <option value="gudang">Gudang</option>
                    <option value="pabrik">Pabrik / industri</option>
                    <option value="usaha">Bangunan usaha / toko</option>
                    <option value="lainnya">Bangunan lainnya</option>
                  </select>
                </label>
                {newBuildingType !== "rumah_tinggal" && <>
                  <label><span>Nama bangunan *</span><input value={newBuildingName} onChange={(event) => setNewBuildingName(event.target.value)} placeholder="Contoh: SD Negeri Digital" required /></label>
                  <label><span>Fungsi / spesifikasi</span><input value={newBuildingFunction} onChange={(event) => setNewBuildingFunction(event.target.value)} placeholder="Contoh: ruang kelas, gudang pupuk, pabrik pengolahan" /></label>
                  <label><span>Pemilik / pengelola</span><input value={newBuildingOwner} onChange={(event) => setNewBuildingOwner(event.target.value)} placeholder="Instansi / badan usaha / pemilik" /></label>
                  <div className="bj-popmap-form-grid">
                    <label><span>Kapasitas (opsional)</span><input type="number" min="0" step="0.1" value={newBuildingCapacity} onChange={(event) => setNewBuildingCapacity(event.target.value)} placeholder="Misalnya 120" /></label>
                    <label><span>Satuan kapasitas</span><input value={newBuildingCapacityUnit} onChange={(event) => setNewBuildingCapacityUnit(event.target.value)} placeholder="siswa / ton / orang" /></label>
                  </div>
                  <label><span>Catatan teknis bangunan</span><textarea value={newBuildingNote} onChange={(event) => setNewBuildingNote(event.target.value)} rows={2} placeholder="Kondisi, fungsi ruang, atau keterangan lain" /></label>
                </>}
                <label><span>Nama jalan / alamat</span><input value={formAddress} onChange={(event) => setFormAddress(event.target.value)} placeholder="Contoh: Jalan Melati" /></label>
                <div className="bj-popmap-form-grid"><label><span>RT</span><input value={formRt} onChange={(event) => setFormRt(event.target.value)} placeholder="003" /></label><label><span>RW</span><input value={formRw} onChange={(event) => setFormRw(event.target.value)} placeholder="002" /></label></div>
                <label><span>Dusun</span><input value={formDusun} onChange={(event) => setFormDusun(event.target.value)} placeholder="Nama dusun" /></label>
                {formError && <div className="bj-popmap-inline-error">{formError}</div>}
                <button type="button" className="bj-button bj-button--primary bj-popmap-full-button" onClick={() => void saveNewBuilding()} disabled={saving}><Check size={15} /> {saving ? "Menyimpan..." : newBuildingType === "rumah_tinggal" ? "Simpan rumah" : "Simpan bangunan"}</button>
                <button type="button" className="bj-popmap-secondary-action" onClick={cancelDrawing}>Keluar dari mode gambar (Esc)</button>
              </div>
            </div>
          ) : pendingFeatureGeometry ? (
            <div className="bj-popmap-detail">
              <div className="bj-popmap-detail-heading"><button type="button" className="bj-popmap-back" onClick={cancelDrawing}><ArrowUpRight size={14} /> Batalkan objek</button><span className="bj-eyebrow">{featureEditorId ? "EDIT ELEMEN PETA" : "OBJEK PETA BARU"}</span><h2>{featureEditorId ? "Perbarui elemen" : "Simpan elemen peta"}</h2><p>{layers.find((layer) => layer.id === pendingFeatureLayerId)?.nama ?? "Layer"} · Geometri siap disimpan.</p></div>
              <div className="bj-popmap-form">
                {pendingRoadData ? (
                  <>
                    <div className="bj-popmap-merge-summary">
                      <strong>Polygon koridor jalan siap dikonversi</strong>
                      <small>{pendingRoadData.returnRoad ? "Dua polygon terpisah dibuat dari satu garis pandu. Keduanya disimpan sebagai ruas berbeda dan dapat diedit sendiri-sendiri." : "Garis tengah menghasilkan dua sisi offset dan polygon tertutup. Anda masih dapat mengubah lebar sebelum penyimpanan."}</small>
                      <div className="bj-popmap-road-metrics">
                        <span><small>Panjang</small><strong>{pendingRoadData.lengthMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m</strong></span>
                        <span><small>Luas polygon</small><strong>{pendingRoadData.areaSquareMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m²</strong></span>
                        <span><small>Lebar</small><strong>{pendingRoadData.widthMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m</strong></span>
                        {pendingRoadData.returnRoad && <span><small>Jarak antar polygon</small><strong>{(pendingRoadData.gapMeters ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })} m</strong></span>}
                      </div>
                    </div>
                    <label><span>{pendingRoadData.returnRoad ? "Nama pasangan jalan *" : "Nama jalan *"}</span><input value={featureName} onChange={(event) => setFeatureName(event.target.value)} placeholder="Contoh: Jalan Sukarami" required /></label>
                    {pendingRoadData.returnRoad && <p className="bj-popmap-editor-hint">Sistem menyimpan dua objek: “{featureName.trim() || "Nama jalan"} — Arah 1” dan “{featureName.trim() || "Nama jalan"} — Arah 2”. Polygon dan centerline masing-masing dapat diedit mandiri.</p>}
                    <label><span>Keterangan (opsional)</span><input value={featureDescription} onChange={(event) => setFeatureDescription(event.target.value)} placeholder="Nama ruas / lokasi / catatan" /></label>
                    <label><span>Lebar jalan (meter)</span><input type="number" min="0.5" max="100" step="0.1" value={pendingRoadWidthInput} onChange={(event) => setPendingRoadWidthInput(event.target.value)} onBlur={() => rebuildPendingRoadWidth(Number(pendingRoadWidthInput))} /></label>
                    {pendingRoadData.returnRoad && <label><span>Jarak bersih antar polygon (meter)</span><input type="number" min="0" max="100" step="0.1" value={pendingRoadGapInput} onChange={(event) => setPendingRoadGapInput(event.target.value)} onBlur={() => rebuildPendingRoadWidth(Number(pendingRoadWidthInput), Number(pendingRoadGapInput))} /></label>}
                    <div className="bj-popmap-form-grid">
                      <label><span>Warna permukaan</span><input type="color" value={pendingRoadData.fillColor} onChange={(event) => setPendingRoadData((current) => current ? { ...current, fillColor: event.target.value } : current)} /></label>
                      <label><span>Warna garis pinggir</span><input type="color" value={pendingRoadData.edgeColor} onChange={(event) => setPendingRoadData((current) => current ? { ...current, edgeColor: event.target.value } : current)} /></label>
                      <label><span>Warna garis tengah</span><input type="color" value={pendingRoadData.centerlineColor} onChange={(event) => setPendingRoadData((current) => current ? { ...current, centerlineColor: event.target.value } : current)} /></label>
                      <label><span>Ketebalan garis pinggir (px)</span><input type="number" min="1" max="10" step="0.1" value={pendingRoadData.edgeWidth} onChange={(event) => setPendingRoadData((current) => current ? { ...current, edgeWidth: Number(event.target.value) } : current)} /></label>
                      <label><span>Ketebalan garis tengah (px)</span><input type="number" min="0.5" max="10" step="0.1" value={pendingRoadData.centerlineWidth} onChange={(event) => setPendingRoadData((current) => current ? { ...current, centerlineWidth: Number(event.target.value) } : current)} /></label>
                      <label><span>Jenis garis tengah</span>
                        <select value={pendingRoadData.centerlinePattern} onChange={(event) => setPendingRoadData((current) => current ? { ...current, centerlinePattern: event.target.value } : current)}>
                          <option value="menerus">Menerus</option>
                          <option value="putus_putus">Strip / putus-putus</option>
                          <option value="titik_titik">Titik-titik</option>
                          <option value="campuran">Campuran strip-titik</option>
                          <option value="ganda">Ganda</option>
                          <option value="tanpa">Tanpa garis tengah</option>
                        </select>
                      </label>
                      <label><span>Bentuk ujung jalan</span>
                        <select value={pendingRoadData.lineCap} onChange={(event) => setPendingRoadData((current) => current ? { ...current, lineCap: event.target.value === "datar" ? "datar" : "bulat" } : current)}>
                          <option value="bulat">Circle / bulat</option><option value="datar">Lurus / datar</option>
                        </select>
                      </label>
                    </div>
                    <label><span>Kapasitas jalan (SMP/jam)</span><input type="number" min="0" step="1" value={pendingRoadData.capacitySmpHour ?? ""} onChange={(event) => setPendingRoadData((current) => current ? { ...current, capacitySmpHour: event.target.value.trim() ? Number(event.target.value) : null } : current)} placeholder="Opsional" /></label>
                  </>
                ) : <>
                  <label><span>{layers.find((layer) => layer.id === pendingFeatureLayerId)?.tipe_geometri === "Text" ? "Teks pada peta" : "Nama bidang / objek (opsional)"}</span><input value={featureName} onChange={(event) => setFeatureName(event.target.value)} placeholder={layers.find((layer) => layer.id === pendingFeatureLayerId)?.tipe_geometri === "Text" ? "Masukkan teks yang tampil pada peta" : "Kosongkan untuk menyimpan tanpa nama"} required={layers.find((layer) => layer.id === pendingFeatureLayerId)?.tipe_geometri === "Text"} /></label>
                  <label><span>{featureCategory.startsWith("batas_") ? "Keterangan batas / wilayah" : "Keterangan tambahan"}</span><input value={featureDescription} onChange={(event) => setFeatureDescription(event.target.value)} placeholder={featureCategory === "batas_wilayah" ? "Contoh: batas administrasi Sukarami dengan desa tetangga" : featureCategory === "batas_dusun" ? "Contoh: batas Dusun I dan Dusun II" : "Keterangan (opsional)"} /></label>
                  {(pendingFeatureGeometry.type === "Polygon" || pendingFeatureGeometry.type === "MultiPolygon") && <>
                    <label><span>Kategori bidang</span>
                      <select value={featureCategory} onChange={(event) => setFeatureCategory(event.target.value)}>
                        <option value="tanah">Bidang tanah / persil</option>
                        <option value="batas_wilayah">Batas wilayah desa</option>
                        <option value="batas_dusun">Batas dusun</option>
                        <option value="batas_rt">Batas RT</option>
                        <option value="batas_rw">Batas RW</option>
                        <option value="zona">Zona / kawasan</option>
                        <option value="fasilitas_umum">Fasilitas umum</option>
                        <option value="lainnya">Bidang lainnya</option>
                      </select>
                    </label>
                    <div className="bj-popmap-form-grid">
                      <label><span>Nomor / identitas bidang</span><input value={featureIdentifier} onChange={(event) => setFeatureIdentifier(event.target.value)} placeholder="Nomor persil / kode bidang (opsional)" /></label>
                      <label><span>Pemilik / penanggung jawab</span><input value={featureOwner} onChange={(event) => setFeatureOwner(event.target.value)} placeholder="Nama pemilik / instansi" /></label>
                    </div>
                    {featureCategory === "tanah" && <label><span>Riwayat kepemilikan (satu catatan per baris)</span><textarea value={featureHistory} onChange={(event) => setFeatureHistory(event.target.value)} rows={3} placeholder={"Contoh:\nPemilik sebelumnya: ...\nPeralihan tahun ..."} /></label>}
                    <div className="bj-popmap-form-grid">
                      <label><span>Kapasitas / luas guna (opsional)</span><input type="number" min="0" step="0.01" value={featureCapacity} onChange={(event) => setFeatureCapacity(event.target.value)} placeholder="Nilai numerik" /></label>
                      <label><span>Satuan</span><input value={featureCapacityUnit} onChange={(event) => setFeatureCapacityUnit(event.target.value)} placeholder="ha / m² / orang / unit" /></label>
                    </div>
                    {featureCategory.startsWith("batas_") && <p className="bj-popmap-editor-hint">Keterangan batas wilayah disimpan terpisah dari identitas bidang tanah. Nama dan nomor bidang tetap boleh dikosongkan.</p>}
                  </>}
                </>}
                {!pendingRoadData && <>
                  <label className="bj-popmap-custom-style-toggle"><input type="checkbox" checked={customFeatureStyle} onChange={(event) => setCustomFeatureStyle(event.target.checked)} /><span>Gunakan gaya kustom untuk objek ini</span></label>
                  <div className="bj-popmap-form-grid">
                    <label><span>Warna garis</span><input type="color" value={drawStrokeColor} disabled={!customFeatureStyle} onChange={(event) => setDrawStrokeColor(event.target.value)} /></label>
                    {pendingFeatureGeometry.type !== "LineString" && layers.find((layer) => layer.id === pendingFeatureLayerId)?.tipe_geometri !== "Text" && <label><span>Warna bidang</span><input type="color" value={drawFillColor} disabled={!customFeatureStyle} onChange={(event) => setDrawFillColor(event.target.value)} /></label>}
                  </div>
                  <label><span>Ketebalan garis: {drawStrokeWidth}px</span><input type="range" min="1" max="10" step="1" value={drawStrokeWidth} disabled={!customFeatureStyle} onChange={(event) => setDrawStrokeWidth(Number(event.target.value))} /></label>
                  <label><span>Pola garis batas</span>
                        <select value={featureLinePattern} disabled={!customFeatureStyle} onChange={(event) => setFeatureLinePattern(event.target.value)}>
                          <option value="menerus">Menerus</option><option value="putus_putus">Putus-putus</option><option value="titik_titik">Titik-titik</option><option value="campuran">Strip-titik</option><option value="ganda">Ganda</option><option value="tanpa">Tanpa garis</option>
                        </select>
                      </label>
                  <label><span>Ujung garis</span>
                        <select value={featureLineCap} disabled={!customFeatureStyle} onChange={(event) => setFeatureLineCap(event.target.value === "datar" ? "datar" : "bulat")}>
                          <option value="bulat">Bulat / circle</option><option value="datar">Lurus / datar</option>
                        </select>
                      </label>
                  {layers.find((layer) => layer.id === pendingFeatureLayerId)?.tipe_geometri !== "Text" && <label><span>Opasitas bidang: {Math.round(drawFillOpacity * 100)}%</span><input type="range" min="0.05" max="0.9" step="0.05" value={drawFillOpacity} disabled={!customFeatureStyle} onChange={(event) => setDrawFillOpacity(Number(event.target.value))} /></label>}
                </>}
                {pendingFeatureGeometry.type === "Point" && <p className="bj-popmap-editor-hint">Koordinat: {pendingFeatureGeometry.coordinates[1].toFixed(7)}, {pendingFeatureGeometry.coordinates[0].toFixed(7)} (latitude, longitude)</p>}
                {formError && <div className="bj-popmap-inline-error">{formError}</div>}
                <button type="button" className="bj-button bj-button--primary bj-popmap-full-button" onClick={() => void savePendingFeature(false)} disabled={saving}><Check size={15} /> {saving ? "Menyimpan..." : featureEditorId ? "Simpan perubahan" : pendingRoadData ? "Simpan polygon jalan" : layers.find((layer) => layer.id === pendingFeatureLayerId)?.tipe_geometri === "Text" ? "Simpan label teks" : "Simpan bagian tanpa nama"}</button>
                {!featureEditorId && !pendingRoadData && <button type="button" className="bj-button bj-button--outline bj-popmap-full-button" onClick={() => void savePendingFeature(true)} disabled={saving}><Plus size={14} /> Simpan & gambar bagian berikutnya</button>}
                <button type="button" className="bj-popmap-secondary-action" onClick={cancelDrawing}>Batalkan</button>
              </div>
            </div>
          ) : selectedElement ? (
            <div className="bj-popmap-detail">
              <div className="bj-popmap-detail-heading"><button type="button" className="bj-popmap-back" onClick={() => setSelectedElementId(null)}><ArrowUpRight size={14} /> Layer peta</button><span className="bj-eyebrow">DETAIL ELEMEN PETA</span><h2>{selectedElement.nama ?? "Objek belum dinamai"}</h2><p>{layers.find((layer) => layer.id === selectedElement.layer_id)?.nama ?? selectedElement.jenis_fitur.replaceAll("_", " ")}</p>{selectedElement.keterangan && <p>{selectedElement.keterangan}</p>}</div>
              {selectedElement.jenis_fitur === "jalan" && (() => {
                const roadLayer = layers.find((layer) => layer.id === selectedElement.layer_id);
                const roadWidth = selectedElement.lebar_jalan_m ?? roadLayer?.lebar_jalan_m;
                const capacity = selectedElement.kapasitas_smp_jam ?? roadLayer?.kapasitas_smp_jam;
                return (
                  <div className="bj-popmap-road-detail-metrics">
                    <span><small>Lebar jalan</small><strong>{typeof roadWidth === "number" ? roadWidth.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " m" : "—"}</strong></span>
                    <span><small>Kapasitas</small><strong>{typeof capacity === "number" ? capacity.toLocaleString("id-ID") + " SMP/jam" : "Belum diisi"}</strong></span>
                  </div>
                );
              })()}

              {selectedElement.jenis_fitur === "jalan" && canEdit && (
                <section className="bj-popmap-maintenance">
                  <div className="bj-popmap-maintenance__heading">
                    <div>
                      <span className="bj-eyebrow">PEMBAGIAN RUAS</span>
                      <strong><Scissors size={15} /> Potong jalan menjadi dua</strong>
                      <small>Aktifkan alat, lalu klik di mana saja pada badan jalan atau garis tengah. Sistem otomatis memproyeksikan titik ke centerline terdekat dan menampilkan pratinjau dua ruas sebelum disimpan.</small>
                    </div>
                    {roadCutTargetId === selectedElement.id ? (
                      <button type="button" className="bj-button bj-button--outline" onClick={() => { setRoadCutTargetId(null); setPendingRoadSplit(null); }} disabled={roadCutSaving}>
                        <X size={14} /> Batal
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="bj-button bj-button--outline"
                        onClick={() => {
                          setPendingRoadSplit(null);
                          setRoadCutTargetId(selectedElement.id);
                          setFormError("");
                          setFormSuccess("Mode potong aktif. Badan jalan diberi highlight biru; klik di lokasi potongan yang diinginkan.");
                        }}
                        disabled={roadCutSaving || selectedElement.centerline_geojson?.type !== "LineString"}
                      >
                        <Scissors size={14} /> Aktifkan potong
                      </button>
                    )}
                  </div>
                  {roadCutTargetId === selectedElement.id && (
                    <div className="bj-popmap-maintenance__drawing-state" role="status">
                      <p className="bj-popmap-maintenance__drawing-note">
                        MODE POTONG AKTIF — klik di mana saja pada badan jalan yang diberi highlight biru. Titik akan otomatis disnap ke centerline terdekat.
                      </p>
                    </div>
                  )}
                  {selectedElement.centerline_geojson?.type !== "LineString" && (
                    <p className="bj-popmap-kml-panel__hint">Ruas ini belum memiliki centerline LineString tunggal. Buat atau rapikan centerline menjadi satu jalur kontinu sebelum dipotong.</p>
                  )}
                  {pendingRoadSplit?.roadId === selectedElement.id && (
                    <div className="bj-popmap-maintenance__drawing-state" role="status">
                      <strong>PRATINJAU POTONGAN SIAP</strong>
                      <p className="bj-popmap-maintenance__drawing-note">
                        Hijau = bagian 1 ({formatRoadLength(pendingRoadSplit.firstCorridor.lengthMeters)}), oranye = bagian 2 ({formatRoadLength(pendingRoadSplit.secondCorridor.lengthMeters)}). Titik merah menunjukkan lokasi potongan yang sudah disnap ke centerline.
                      </p>
                      <p className="bj-popmap-maintenance__drawing-note">
                        Jarak klik awal ke centerline: {pendingRoadSplit.split.distanceFromClickMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m · Lebar ruas: {pendingRoadSplit.widthMeters.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m
                      </p>
                      <div className="bj-popmap-editor-actions">
                        <button type="button" className="bj-button bj-button--outline" onClick={() => {
                          setPendingRoadSplit(null);
                          setRoadCutTargetId(selectedElement.id);
                          setFormError("");
                          setFormSuccess("Pilih titik baru pada badan jalan yang di-highlight biru.");
                        }} disabled={roadCutSaving}>Pilih titik lain</button>
                        <button type="button" className="bj-button bj-button--outline" onClick={() => {
                          setPendingRoadSplit(null);
                          setFormError("");
                          setFormSuccess("Pratinjau potongan dibatalkan. Geometri jalan belum diubah.");
                        }} disabled={roadCutSaving}>Batal pratinjau</button>
                        <button type="button" className="bj-button bj-button--primary" onClick={() => void applyRoadCutPreview()} disabled={roadCutSaving}>
                          {roadCutSaving ? <LoaderCircle size={14} className="bj-popmap-spin" /> : <Check size={14} />}
                          {roadCutSaving ? "Menyimpan dua ruas..." : "Terapkan potongan"}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
              {selectedElement.jenis_fitur === "jalan" && canEdit && (
                <section className="bj-popmap-maintenance">
                  <div className="bj-popmap-maintenance__heading">
                    <div><span className="bj-eyebrow">KONDISI & RENCANA JALAN</span><strong><Wrench size={15} /> Pemeliharaan / pembangunan</strong><small>Tandai batas awal dan akhir pada ruas ini. Segmen mengikuti lengkung centerline, tidak mengubah geometri jalan utama.</small></div>
                    <button type="button" className="bj-button bj-button--outline" onClick={() => startMaintenanceSegmentDrawing()} disabled={!selectedElement.centerline_geojson || !roadMaintenanceSchemaAvailable || maintenanceDrawing}>
                      <MapPinned size={14} /> Tandai 2 vertex
                    </button>
                  </div>
                  {!roadMaintenanceSchemaAvailable && <p className="bj-popmap-tools-warning">Tabel kebutuhan jalan belum tersedia. Terapkan migrasi peta_jalan_kebutuhan_pemeliharaan.sql.</p>}
                  {roadMaintenanceSchemaAvailable && !roadMaintenanceColorSchemaAvailable && <p className="bj-popmap-kml-panel__hint">Warna bawaan tetap aktif. Untuk menyimpan warna kustom per blok, terapkan migrasi 20261205110000_peta_jalan_kebutuhan_warna.sql.</p>}
                  {!selectedElement.centerline_geojson && <p className="bj-popmap-kml-panel__hint">Ruas ini belum memiliki centerline. Penanda dua vertex memerlukan ruas yang dibuat dari garis tengah.</p>}
                  {maintenanceDrawing && (
                    <div className="bj-popmap-maintenance__drawing-state">
                      <p className="bj-popmap-maintenance__drawing-note">Mode {maintenanceEditingRecordId ? "revisi" : "penandaan"} aktif: klik titik awal dan titik akhir tepat di atas jalan, lalu double-click untuk selesai.</p>
                      <button type="button" className="bj-button bj-button--outline" onClick={cancelMaintenanceSegmentDrawing}>
                        <X size={13} /> Batalkan mode gambar
                      </button>
                    </div>
                  )}
                  {pendingMaintenanceGeometry && maintenanceRoadId === selectedElement.id && (
                    <div className="bj-popmap-maintenance__form">
                      <strong>{maintenanceEditingRecordId ? "Revisi vertex blok" : "Blok baru"} · {formatRoadLength(turfLength({ type: "Feature", properties: {}, geometry: pendingMaintenanceGeometry as LineString }, { units: "kilometers" }) * 1000)}</strong>
                      <p className="bj-popmap-maintenance__drawing-note">Dua batas sudah diproyeksikan ke centerline ruas. Saat disimpan, hanya geometri blok ini yang berubah.</p>
                      <label><span>Jenis kebutuhan</span>
                        <select value={maintenanceKind} onChange={(event) => {
                          const nextKind = event.target.value as RoadMaintenanceKind;
                          setMaintenanceKind(nextKind);
                          setMaintenanceColor(nextKind === "pembangunan" ? "#dc2626" : "#f59e0b");
                        }}>
                          <option value="pemeliharaan">Pemeliharaan / perbaikan</option>
                          <option value="pembangunan">Pembangunan jalan</option>
                        </select>
                      </label>
                      <label><span>Prioritas</span>
                        <select value={maintenancePriority} onChange={(event) => setMaintenancePriority(event.target.value as RoadMaintenancePriority)}>
                          <option value="rendah">Rendah</option><option value="sedang">Sedang</option><option value="tinggi">Tinggi</option>
                        </select>
                      </label>
                      <label className="bj-popmap-maintenance__color-field"><span>Warna blok perbaikan</span>
                        <input type="color" value={maintenanceColor} onChange={(event) => setMaintenanceColor(event.target.value)} disabled={!roadMaintenanceColorSchemaAvailable} />
                        {!roadMaintenanceColorSchemaAvailable && <small>Kolom warna belum tersedia. Terapkan migrasi tambahan warna kebutuhan jalan agar warna kustom dapat disimpan.</small>}
                      </label>
                      <label><span>Keterangan kondisi / rencana pekerjaan</span>
                        <textarea value={maintenanceDescription} onChange={(event) => setMaintenanceDescription(event.target.value)} rows={2} placeholder="Contoh: permukaan berlubang, perlu pengerasan, atau pembangunan lanjutan..." />
                      </label>
                      <div className="bj-popmap-editor-actions">
                        <button type="button" className="bj-button bj-button--outline" onClick={() => {
                          setPendingMaintenanceGeometry(null);
                          setMaintenanceEditingRecordId(null);
                          setMaintenanceRoadId(null);
                          setFormError("");
                        }}>Batal</button>
                        <button type="button" className="bj-button bj-button--primary" onClick={() => void saveRoadMaintenanceSegment()} disabled={maintenanceSaving}>{maintenanceSaving ? "Menyimpan..." : maintenanceEditingRecordId ? "Simpan revisi vertex" : "Simpan kebutuhan jalan"}</button>
                      </div>
                    </div>
                  )}
                  <div className="bj-popmap-maintenance__list">
                    {selectedRoadMaintenance.length ? selectedRoadMaintenance.map((record) => (
                      <article key={record.id}>
                        <div className="bj-popmap-maintenance__list-heading">
                          <strong>{record.jenis_kebutuhan === "pembangunan" ? "Pembangunan" : "Pemeliharaan"}</strong>
                          <b>{formatRoadLength(Number(record.panjang_meter))}</b>
                        </div>
                        <small>Prioritas {record.prioritas} · {record.keterangan || "Tidak ada keterangan"}</small>
                        <label><span>Status penanganan</span>
                          <select value={record.status} onChange={(event) => void updateRoadMaintenanceStatus(record.id, event.target.value as RoadMaintenanceStatus)}>
                            <option value="direncanakan">Direncanakan</option>
                            <option value="dalam_pengerjaan">Dalam pengerjaan</option>
                            <option value="selesai">Selesai</option>
                          </select>
                        </label>
                        <div className="bj-popmap-maintenance__record-actions">
                          <span className="bj-popmap-maintenance__color-swatch" style={{ backgroundColor: record.warna || (record.status === "selesai" ? "#64748b" : record.jenis_kebutuhan === "pembangunan" ? "#dc2626" : "#f59e0b") }} title="Warna blok pada peta" />
                          <button type="button" className="bj-button bj-button--outline" onClick={() => startMaintenanceSegmentDrawing(record)} disabled={maintenanceDrawing || maintenanceDeletingId === record.id}>
                            <Pencil size={13} /> Edit 2 vertex
                          </button>
                          <button type="button" className="bj-button bj-button--danger" onClick={() => void deleteRoadMaintenanceSegment(record.id)} disabled={maintenanceDeletingId === record.id || maintenanceSaving}>
                            {maintenanceDeletingId === record.id ? <LoaderCircle className="bj-popmap-spin" size={13} /> : <Trash2 size={13} />}
                            Hapus blok
                          </button>
                        </div>
                      </article>
                    )) : <p className="bj-popmap-kml-panel__hint">Belum ada segmen kebutuhan yang ditandai pada ruas ini.</p>}
                  </div>
                </section>
              )}
              {selectedElement.kategori_bidang && <div className="bj-popmap-merge-summary"><strong>{selectedElement.kategori_bidang.replaceAll("_", " ")}</strong><small>{selectedElement.nomor_bidang ? "Identitas: " + selectedElement.nomor_bidang + " · " : ""}{selectedElement.pemilik_nama ? "Pemilik: " + selectedElement.pemilik_nama : "Identitas/pemilik belum diisi"}{selectedElement.kapasitas_nilai != null ? " · Kapasitas: " + selectedElement.kapasitas_nilai.toLocaleString("id-ID") + (selectedElement.kapasitas_satuan ? " " + selectedElement.kapasitas_satuan : "") : ""}</small>{(selectedElement.riwayat_kepemilikan?.length ?? 0) > 0 && <small>Riwayat: {selectedElement.riwayat_kepemilikan?.map((entry) => entry.keterangan).filter(Boolean).join(" · ")}</small>}</div>}
              {canEdit && <label className="bj-popmap-editor-hint">Kerapatan hasil: {curveSamples} titik per segmen<input type="range" min="4" max="16" step="2" value={curveSamples} onChange={(event) => setCurveSamples(Number(event.target.value))} /></label>}
              {canEdit && moveLayerOpen && (
                <section className="bj-popmap-address-editor bj-popmap-layer-transfer">
                  <div className="bj-popmap-editor-heading"><div><span className="bj-eyebrow">KLASIFIKASI LAYER</span><h3>Pindahkan objek antar-layer</h3><p className="bj-popmap-editor-hint">Pilih layer tujuan, lalu tekan tombol Pindahkan objek. Perubahan baru disimpan setelah tombol ditekan.</p></div></div>
                  <div className="bj-popmap-form">
                    <div className="bj-popmap-layer-transfer__source"><span>Layer saat ini</span><strong>{selectedElementLayer?.nama ?? "Tanpa layer"}</strong></div>
                    <label className="bj-popmap-custom-style-toggle"><input type="radio" name="move-element-layer-mode" checked={!moveLayerCreateNew} onChange={() => setMoveLayerCreateNew(false)} /><span>Gunakan sub-layer yang sudah ada</span></label>
                    {moveLayerCandidates.length > 0 && !moveLayerCreateNew && (
                      <label><span>Layer tujuan</span><select value={moveLayerTargetId} onChange={(event) => setMoveLayerTargetId(event.target.value)}>
                        <option value="">Pilih layer tujuan</option>
                        {moveLayerCandidates.map((layer) => {
                          const parentName = layer.parent_layer_id ? layers.find((parent) => parent.id === layer.parent_layer_id)?.nama : null;
                          return <option key={layer.id} value={layer.id}>{parentName ? parentName + " › " : ""}{layer.nama}</option>;
                        })}
                      </select></label>
                    )}
                    {moveLayerCandidates.length === 0 && !moveLayerCreateNew && <p className="bj-popmap-kml-panel__hint">Belum ada sub-layer lain yang cocok dengan jenis objek dan geometri ini. Buat sub-layer baru untuk melanjutkan.</p>}
                    <label className="bj-popmap-custom-style-toggle"><input type="radio" name="move-element-layer-mode" checked={moveLayerCreateNew} onChange={() => setMoveLayerCreateNew(true)} /><span>Buat sub-layer baru</span></label>
                    {moveLayerCreateNew && <>
                      <label><span>Kelompok layer utama tujuan</span><select value={moveLayerParentId} onChange={(event) => setMoveLayerParentId(event.target.value)}>
                        <option value="">Pilih kelompok layer utama</option>
                        {moveLayerParentCandidates.map((layer) => <option key={layer.id} value={layer.id}>{layer.nama}</option>)}
                      </select></label>
                      <label><span>Nama sub-layer baru</span><input value={moveLayerNewName} onChange={(event) => setMoveLayerNewName(event.target.value)} placeholder={selectedElement.jenis_fitur === "jalan" ? "Contoh: Jalan Kabupaten" : "Nama kategori layer"} required /></label>
                      <p className="bj-popmap-kml-panel__hint">Sub-layer baru akan dibuat di bawah kelompok yang dipilih dan memakai tipe geometri objek ini.</p>
                    </>}
                    {formError && <div className="bj-popmap-inline-error">{formError}</div>}
                    <div className="bj-popmap-editor-actions">
                      <button type="button" className="bj-button bj-button--outline" onClick={() => setMoveLayerOpen(false)} disabled={moveLayerSaving}>Batal</button>
                      <button type="button" className="bj-button bj-button--primary" onClick={() => void moveSelectedElementToLayer()} disabled={moveLayerSaving || (moveLayerCreateNew ? (!moveLayerParentId || moveLayerNewName.trim().length < 3) : (!moveLayerTargetId || moveLayerCandidates.length === 0))}>
                        {moveLayerSaving ? <LoaderCircle size={14} className="bj-popmap-spin" /> : <ArrowRightLeft size={14} />}
                        {moveLayerSaving ? "Memindahkan..." : moveLayerCreateNew ? "Buat & pindahkan objek" : "Pindahkan objek"}
                      </button>
                    </div>
                  </div>
                </section>
              )}
              {canEdit && selectedElement.jenis_fitur === "jalan" && (
                <section className="bj-popmap-address-editor bj-popmap-layer-transfer">
                  {selectedElement.centerline_geojson?.type === "LineString" && <>
                    <div className="bj-popmap-editor-heading"><div><span className="bj-eyebrow">KURVA KELUAR SIMPANG</span><h3>Pelebaran mulut jalan</h3><p className="bj-popmap-editor-hint">Bentuk lengkung keluar pada ujung centerline yang bertemu jalan utama. Pilih sisi kiri, kanan, atau keduanya, lalu atur panjang flare.</p></div></div>
                    <div className="bj-popmap-form">
                      <label><span>Sisi pelebaran keluar</span><select value={roadJunctionCurveSide} onChange={(event) => setRoadJunctionCurveSide(event.target.value as "none" | "kiri" | "kanan" | "keduanya")}><option value="none">Pilih sisi kurva</option><option value="kiri">Kiri</option><option value="kanan">Kanan</option><option value="keduanya">Kiri dan kanan</option></select></label>
                      <label><span>Ujung centerline pada simpang</span><select value={roadJunctionCurveEnd} onChange={(event) => setRoadJunctionCurveEnd(event.target.value === "awal" ? "awal" : "akhir")}><option value="akhir">Ujung akhir</option><option value="awal">Ujung awal</option></select></label>
                      <label><span>Diameter / panjang flare (meter)</span><input type="number" min="1" max="200" step="0.5" value={roadJunctionCurveDiameterM} onChange={(event) => setRoadJunctionCurveDiameterM(Number(event.target.value))} /></label>
                      <p className="bj-popmap-kml-panel__hint">Tekan Pilih titik tepi simpang, lalu klik pada tepi jalan utama tempat mulut cabang akan bertemu. Titik oranye menandai lokasi potong centerline; garis yang melewati titik itu akan dipangkas sebelum kurva dibentuk.</p>
                      <div className="bj-popmap-editor-actions">
                        <button type="button" className="bj-button bj-button--outline" onClick={() => { if (junctionFlarePickMode) setJunctionFlarePickMode(false); else { setJunctionFlarePickPoint(null); setJunctionFlarePickMode(true); } }} disabled={saving}>{junctionFlarePickMode ? "Batal pilih titik" : "Pilih titik tepi simpang"}</button>
                        <button type="button" className="bj-button bj-button--primary" onClick={() => void applySelectedRoadJunctionFlare()} disabled={saving || roadJunctionCurveSide === "none" || !junctionFlarePickPoint}>{saving ? "Membentuk..." : "Bentuk kurva keluar"}</button>
                      </div>
                      {junctionFlarePickMode && <p className="bj-popmap-editor-hint" role="status">Mode pilih aktif. Klik polygon jalan utama tepat pada tepi tempat cabang berhenti.</p>}
                      {junctionFlarePickPoint && <p className="bj-popmap-editor-hint" role="status">Titik tepi simpang terpilih dan ditandai oranye.</p>}
                    </div>
                  </>}
                  <div className="bj-popmap-editor-heading"><div><span className="bj-eyebrow">GEOMETRI SIMPANG</span><h3>Kurva sudut tepi jalan</h3><p className="bj-popmap-editor-hint">Bulatkan sudut polygon jalan seperti tanda biru. Fitur ini mengubah tepi polygon terpilih; centerline dan alat lengkungkan garis tengah tetap terpisah.</p></div></div>
                  <div className="bj-popmap-form">
                    <label><span>Diameter kurva sudut (meter)</span><input type="number" min="1" max="200" step="0.5" value={junctionCornerDiameterM} onChange={(event) => setJunctionCornerDiameterM(Number(event.target.value))} disabled={junctionCornerSaving} /></label>
                    <label><span>Jumlah sudut yang dibulatkan</span><select value={junctionCornerCount} onChange={(event) => { setJunctionCornerCount(Number(event.target.value) as 1 | 2); setJunctionCornerPicks([]); setJunctionCornerPickMode(false); }} disabled={junctionCornerSaving}><option value={1}>Satu sudut (kiri atau kanan)</option><option value={2}>Dua sudut (kiri dan kanan)</option></select></label>
                    <p className="bj-popmap-kml-panel__hint">Tekan Pilih sudut. Titik-titik vertex akan muncul di tepi jalan; klik titik yang ingin dibulatkan. Satu titik untuk sudut kiri atau kanan, dua titik untuk keduanya. Ujung polygon yang bulat memiliki banyak vertex, jadi pilih titik vertex yang tepat di sudut simpang. Zoom dekat agar mudah memilih.</p>
                    <div className="bj-popmap-editor-actions">
                      <button type="button" className="bj-button bj-button--outline" onClick={() => { if (junctionCornerPickMode) setJunctionCornerPickMode(false); else { setJunctionCornerPicks([]); setJunctionCornerPickMode(true); } setFormError(""); }} disabled={junctionCornerSaving}>{junctionCornerPickMode ? "Selesai memilih" : "Pilih sudut di peta"}</button>
                      <button type="button" className="bj-button bj-button--primary" onClick={() => void saveJunctionCornerCurves()} disabled={junctionCornerSaving || junctionCornerPicks.length !== junctionCornerCount}>{junctionCornerSaving ? "Menyimpan..." : `Bulatkan ${junctionCornerPicks.length}/${junctionCornerCount} sudut`}</button>
                    </div>
                    {junctionCornerPickMode && <p className="bj-popmap-editor-hint" role="status">Mode pilih aktif. Klik {junctionCornerCount} sudut pada polygon jalan terpilih.</p>}
                  </div>
                </section>
              )}
              {canEdit && <div className="bj-popmap-detail-actions">
                <button type="button" className="bj-button bj-button--outline" onClick={openElementLayerMove} disabled={saving || moveLayerSaving}><ArrowRightLeft size={14} /> Pindahkan layer</button>
                <button type="button" className="bj-button bj-button--outline" onClick={editSelectedElement} disabled={saving}><Pencil size={14} /> {selectedElement.nama ? "Ubah atribut" : "Beri nama / identitas"}</button>
                <button type="button" className="bj-button bj-button--outline" onClick={beginElementGeometryEdit} disabled={saving}><Pencil size={14} /> {selectedElement.jenis_fitur === "jalan" && selectedElement.centerline_geojson ? "Ubah centerline & lebar" : selectedElement.jenis_fitur === "sungai" ? "Ubah garis pinggir sungai" : "Ubah bentuk"}</button>
                {selectedElement.bentuk_geojson.type !== "Point" && selectedElement.bentuk_geojson.type !== "MultiPoint" && <button type="button" className="bj-button bj-button--outline" onClick={() => void curveSelectedElement()} disabled={saving}><Waves size={14} /> Perhalus kurva</button>}
                <button type="button" className="bj-popmap-danger-action" onClick={() => setElementDeleteConfirmOpen(true)} disabled={saving}><Trash2 size={14} /> Hapus elemen</button>
              </div>}
              {elementDeleteConfirmOpen && <section className="bj-popmap-delete-confirm" role="alert"><h3>Hapus elemen peta?</h3><p>Elemen <strong>{selectedElement.nama}</strong> akan dihapus dari layer. Data bangunan dan penduduk tidak terpengaruh.</p><div className="bj-popmap-editor-actions"><button type="button" className="bj-button bj-button--outline" onClick={() => setElementDeleteConfirmOpen(false)}>Batal</button><button type="button" className="bj-popmap-danger-action" onClick={() => void deleteSelectedElement()} disabled={saving}>{saving ? "Menghapus..." : "Ya, hapus elemen"}</button></div></section>}
              {formError && <div className="bj-popmap-inline-error">{formError}</div>}
            </div>
          ) : selectedBuilding ? (
            <div className="bj-popmap-detail">
              <div className="bj-popmap-detail-heading"><button type="button" className="bj-popmap-back" onClick={() => setSelectedBuildingId(null)}><ArrowUpRight size={14} /> Daftar bangunan</button><span className="bj-eyebrow">DETAIL OBJEK BANGUNAN</span><h2>{selectedBuilding.nama_bangunan || selectedBuilding.kode_bangunan}</h2><p>{selectedBuilding.jenis_bangunan ? selectedBuilding.jenis_bangunan.replaceAll("_", " ") : "belum diklasifikasikan"} · {formatAddress(selectedBuilding)}</p></div>
              <div className="bj-popmap-merge-summary"><strong>{selectedBuilding.jenis_bangunan === "rumah_tinggal" ? "Rumah tinggal" : selectedBuilding.jenis_bangunan ? selectedBuilding.jenis_bangunan.replaceAll("_", " ") : "Belum diklasifikasikan"}</strong><small>{selectedBuilding.fungsi_bangunan || "Fungsi bangunan belum dirinci"}{selectedBuilding.pemilik_nama ? " · Pengelola: " + selectedBuilding.pemilik_nama : ""}{selectedBuilding.kapasitas_nilai != null ? " · Kapasitas: " + selectedBuilding.kapasitas_nilai.toLocaleString("id-ID") + (selectedBuilding.kapasitas_satuan ? " " + selectedBuilding.kapasitas_satuan : "") : ""}</small></div>
              {canEdit && <section className="bj-popmap-address-editor bj-popmap-building-classification">
                <div className="bj-popmap-editor-heading"><div><span className="bj-eyebrow">KLASIFIKASI OBJEK</span><h3>Jenis & spesifikasi bangunan</h3><p className="bj-popmap-editor-hint">Rumah tinggal dapat ditautkan ke KK. Bangunan nonhunian tidak menerima tautan KK.</p></div></div>
                <div className="bj-popmap-form">
                  <label><span>Jenis bangunan</span><select value={buildingTypeEdit} onChange={(event) => setBuildingTypeEdit(event.target.value)}>
                    <option value="">Belum diklasifikasikan</option><option value="rumah_tinggal">Rumah tinggal</option><option value="bangunan_umum">Bangunan umum</option><option value="sekolah">Sekolah / pendidikan</option><option value="rumah_ibadah">Rumah ibadah</option><option value="kantor">Kantor / pemerintahan</option><option value="kesehatan">Fasilitas kesehatan</option><option value="gudang">Gudang</option><option value="pabrik">Pabrik / industri</option><option value="usaha">Bangunan usaha / toko</option><option value="lainnya">Bangunan lainnya</option>
                  </select></label>
                  {buildingTypeEdit && buildingTypeEdit !== "rumah_tinggal" && <label><span>Nama bangunan *</span><input value={buildingNameEdit} onChange={(event) => setBuildingNameEdit(event.target.value)} placeholder="Nama bangunan / fasilitas" /></label>}
                  <label><span>Fungsi / spesifikasi</span><input value={buildingFunctionEdit} onChange={(event) => setBuildingFunctionEdit(event.target.value)} placeholder="Contoh: ruang kelas, gudang hasil panen, produksi" /></label>
                  <label><span>Pemilik / pengelola</span><input value={buildingOwnerEdit} onChange={(event) => setBuildingOwnerEdit(event.target.value)} placeholder="Nama pemilik / instansi" /></label>
                  <div className="bj-popmap-form-grid">
                    <label><span>Kapasitas</span><input type="number" min="0" step="0.1" value={buildingCapacityEdit} onChange={(event) => setBuildingCapacityEdit(event.target.value)} placeholder="Opsional" /></label>
                    <label><span>Satuan kapasitas</span><input value={buildingCapacityUnitEdit} onChange={(event) => setBuildingCapacityUnitEdit(event.target.value)} placeholder="siswa / ton / orang" /></label>
                  </div>
                  <label><span>Catatan teknis</span><textarea rows={2} value={buildingNoteEdit} onChange={(event) => setBuildingNoteEdit(event.target.value)} placeholder="Keterangan bangunan (opsional)" /></label>
                  {buildingTypeEdit && buildingTypeEdit !== "rumah_tinggal" && <p className="bj-popmap-editor-hint">Jika bangunan ini masih tertaut dengan KK aktif, lepaskan tautannya terlebih dahulu sebelum menyimpan sebagai bangunan nonhunian.</p>}
                  {formError && <div className="bj-popmap-inline-error">{formError}</div>}
                  <button type="button" className="bj-button bj-button--primary" onClick={() => void saveBuildingClassification()} disabled={saving}><Check size={14} /> {saving ? "Menyimpan..." : "Simpan klasifikasi bangunan"}</button>
                </div>
              </section>}
              {canEdit && <div className="bj-popmap-detail-actions">
                <button type="button" className="bj-button bj-button--outline" onClick={() => { setEditedGeometry(null); setMovingBuildingId(null); setEditingBuildingId(selectedBuilding.id); }} disabled={saving}><Pencil size={14} /> Ubah polygon</button>
                <button type="button" className="bj-button bj-button--outline" onClick={() => { setEditedGeometry(null); setEditingBuildingId(selectedBuilding.id); setMovingBuildingId(selectedBuilding.id); }} disabled={saving}><MapPin size={14} /> Pindahkan</button>
                <button type="button" className="bj-button bj-button--outline" onClick={beginAddressEdit} disabled={saving}><Pencil size={14} /> Ubah alamat</button>
                <button type="button" className="bj-popmap-danger-action" onClick={() => { setEditingBuildingId(null); setMovingBuildingId(null); setEditedGeometry(null); setDeleteConfirmOpen(true); setAddressEditorOpen(false); }} disabled={saving || deletingBuilding}><Trash2 size={14} /> Hapus polygon</button>
              </div>}

              {canEdit && <section className="bj-popmap-address-editor bj-popmap-building-style">
                <div className="bj-popmap-editor-heading">
                  <div><span className="bj-eyebrow">GAYA TAMPILAN POLYGON</span><h3>Gaya layer Rumah</h3><p className="bj-popmap-editor-hint">{editingHouseLayerStyle ? "Atur warna dan ketebalan layer Rumah, lalu terapkan ke semua rumah termasuk yang tertaut KK." : customBuildingStyle ? "Polygon ini menggunakan gaya kustom tersendiri." : "Polygon mengikuti warna, ketebalan, dan opasitas layer Rumah. Pengaturan polygon terkunci selama mengikuti layer."}</p></div>
                </div>
                <label className="bj-popmap-custom-style-toggle">
                  <input type="checkbox" checked={customBuildingStyle} onChange={(event) => { setCustomBuildingStyle(event.target.checked); setEditingHouseLayerStyle(false); }} />
                  <span>Gunakan gaya kustom untuk rumah ini</span>
                </label>
                <div className="bj-popmap-form-grid">
                  <label><span>Warna garis</span><input type="color" value={buildingStrokeColor} disabled={!customBuildingStyle && !editingHouseLayerStyle} onChange={(event) => setBuildingStrokeColor(event.target.value)} /></label>
                  <label><span>Warna bidang</span><input type="color" value={buildingFillColor} disabled={!customBuildingStyle && !editingHouseLayerStyle} onChange={(event) => setBuildingFillColor(event.target.value)} /></label>
                </div>
                <label><span>Ketebalan garis: {buildingStrokeWidth}px</span><input type="range" min="1" max="10" step="0.5" value={buildingStrokeWidth} disabled={!customBuildingStyle && !editingHouseLayerStyle} onChange={(event) => setBuildingStrokeWidth(Number(event.target.value))} /></label>
                <label><span>Opasitas bidang: {Math.round(buildingFillOpacity * 100)}%</span><input type="range" min="0.05" max="0.9" step="0.05" value={buildingFillOpacity} disabled={!customBuildingStyle && !editingHouseLayerStyle} onChange={(event) => setBuildingFillOpacity(Number(event.target.value))} /></label>
                <div className="bj-popmap-editor-actions">
                  {editingHouseLayerStyle ? <>
                    <button type="button" className="bj-button bj-button--primary" onClick={() => houseLayer && void applyHouseLayerStyleToAll(houseLayer.id, { warna_garis: buildingStrokeColor, warna_area: buildingFillColor, ketebalan_garis: buildingStrokeWidth, opasitas_area: buildingFillOpacity })} disabled={saving || !houseLayer}><Check size={14} /> {saving ? "Menerapkan..." : "Terapkan ke semua rumah"}</button>
                    <button type="button" className="bj-button bj-button--outline" onClick={() => { setEditingHouseLayerStyle(false); setBuildingStrokeColor(houseLayer?.warna_garis ?? "#263238"); setBuildingFillColor(houseLayer?.warna_area ?? "#36a77a"); setBuildingStrokeWidth(houseLayer?.ketebalan_garis ?? 3); setBuildingFillOpacity(houseLayer?.opasitas_area ?? 0.16); }}>Batal</button>
                  </> : customBuildingStyle ? <>
                    <button type="button" className="bj-button bj-button--primary" onClick={() => void saveBuildingStyle()} disabled={saving}><Check size={14} /> {saving ? "Menyimpan..." : "Simpan gaya polygon ini"}</button>
                    <button type="button" className="bj-button bj-button--outline bj-popmap-full-button" onClick={() => void applyHouseLayerStyleToAll(houseLayer?.id ?? null, { warna_garis: buildingStrokeColor, warna_area: buildingFillColor, ketebalan_garis: buildingStrokeWidth, opasitas_area: buildingFillOpacity })} disabled={saving}><Check size={14} /> Terapkan gaya ke semua rumah BJ-… (termasuk KK)</button>
                    <button type="button" className="bj-button bj-button--outline" onClick={() => { setCustomBuildingStyle(false); setBuildingStrokeColor(houseLayer?.warna_garis ?? "#263238"); setBuildingFillColor(houseLayer?.warna_area ?? "#36a77a"); setBuildingStrokeWidth(houseLayer?.ketebalan_garis ?? 3); setBuildingFillOpacity(houseLayer?.opasitas_area ?? 0.16); }}>Kembalikan ke layer</button>
                  </> : houseLayer ? <button type="button" className="bj-button bj-button--outline" onClick={() => { setBuildingStrokeColor(houseLayer.warna_garis ?? "#263238"); setBuildingFillColor(houseLayer.warna_area ?? "#36a77a"); setBuildingStrokeWidth(houseLayer.ketebalan_garis ?? 3); setBuildingFillOpacity(houseLayer.opasitas_area ?? 0.16); setEditingHouseLayerStyle(true); }}>Ubah gaya layer Rumah</button> : null}
                </div>
              </section>}

              {canEdit && addressEditorOpen && <section className="bj-popmap-address-editor"><div className="bj-popmap-editor-heading"><div><span className="bj-eyebrow">KOREKSI DATA LOKASI</span><h3>Ubah alamat bangunan</h3></div><button type="button" onClick={() => setAddressEditorOpen(false)} aria-label="Tutup editor alamat"><X size={16} /></button></div><div className="bj-popmap-form">
                <label><span>Nama jalan / alamat</span><input value={formAddress} onChange={(event) => setFormAddress(event.target.value)} placeholder="Contoh: Jalan Melati" /></label>
                <div className="bj-popmap-form-grid"><label><span>RT</span><input value={formRt} onChange={(event) => setFormRt(event.target.value)} /></label><label><span>RW</span><input value={formRw} onChange={(event) => setFormRw(event.target.value)} /></label></div>
                <label><span>Dusun</span><input value={formDusun} onChange={(event) => setFormDusun(event.target.value)} /></label>
                <p className="bj-popmap-editor-hint">Perubahan ini hanya memperbarui alamat polygon, tidak mengubah alamat data KK.</p>
                {formError && <div className="bj-popmap-inline-error">{formError}</div>}
                <div className="bj-popmap-editor-actions"><button type="button" className="bj-button bj-button--outline" onClick={() => setAddressEditorOpen(false)}>Batal</button><button type="button" className="bj-button bj-button--primary" onClick={() => void saveBuildingAddress()} disabled={saving}><Check size={14} /> Simpan alamat</button></div>
              </div></section>}

              {canEdit && deleteConfirmOpen && <section className="bj-popmap-delete-confirm" role="alert"><div className="bj-popmap-editor-heading"><div><span className="bj-eyebrow">KONFIRMASI PENGHAPUSAN</span><h3>Hapus polygon rumah ini?</h3></div><Trash2 size={17} /></div><p>Polygon <strong>{selectedBuilding.kode_bangunan}</strong> beserta relasi KK akan dihapus. Data induk KK dan data penduduk tidak ikut dihapus.</p>{formError && <div className="bj-popmap-inline-error">{formError}</div>}<div className="bj-popmap-editor-actions"><button type="button" className="bj-button bj-button--outline" onClick={() => setDeleteConfirmOpen(false)} disabled={deletingBuilding}>Batalkan</button><button type="button" className="bj-popmap-danger-action" onClick={() => void deleteSelectedBuilding()} disabled={deletingBuilding}>{deletingBuilding ? "Menghapus..." : "Ya, hapus polygon"}</button></div></section>}

              {formError && !addressEditorOpen && !deleteConfirmOpen && <div className="bj-popmap-inline-error">{formError}</div>}
              <section className="bj-popmap-family-section" hidden={selectedBuilding.jenis_bangunan !== "rumah_tinggal"}>
                <div className="bj-popmap-section-heading"><div><span className="bj-eyebrow">DATA KEPENDUDUKAN</span><h3>Kartu Keluarga</h3></div><div className="bj-popmap-family-heading-actions"><span>{households.length} KK</span><button type="button" onClick={() => setShowNik((value) => !value)} disabled={households.length === 0} title={showNik ? "Sembunyikan NIK" : "Tampilkan NIK"}>{showNik ? <EyeOff size={13} /> : <Eye size={13} />}{showNik ? "Sembunyikan NIK" : "Tampilkan NIK"}</button></div></div>
                {householdsLoading ? <div className="bj-popmap-panel-loading"><LoaderCircle size={17} className="bj-popmap-spin" /> Memuat data keluarga...</div> : householdError ? <div className="bj-popmap-inline-error">{householdError}</div> : households.length === 0 ? <div className="bj-popmap-empty-family"><Users size={22} /><strong>Belum ada KK terhubung</strong><small>Hubungkan KK yang menempati bangunan ini.</small></div> : (
                  <div className="bj-popmap-household-list">{households.map((household) => {
                    const activeMembers = (household.anggota_keluarga ?? []).filter((member) => member.status_anggota === "aktif");
                    const activeLink = householdLinks.find((link) => link.kartu_keluarga_id === household.id);
                    return <article className="bj-popmap-household-card" key={household.id}>
                      <div className="bj-popmap-household-head"><div><small>NO. KARTU KELUARGA</small><strong>{household.nomor_kk}</strong></div><span>{activeMembers.length} jiwa</span></div>
                      <div className="bj-popmap-head-of-family"><span className="bj-popmap-avatar">{(household.kepala_keluarga?.nama_lengkap ?? "K").slice(0,1).toUpperCase()}</span><div><small>Kepala keluarga</small><strong>{household.kepala_keluarga?.nama_lengkap ?? "Belum ditentukan"}</strong><small>NIK: {showNik ? (household.kepala_keluarga?.nik ?? "Belum diisi") : maskNik(household.kepala_keluarga?.nik)}</small></div></div>
                      <div className="bj-popmap-members"><strong className="bj-popmap-members-title">Anggota keluarga</strong>{activeMembers.map((member) => <div className="bj-popmap-member" key={member.id}><div><strong>{member.penduduk?.nama_lengkap ?? "Data penduduk tidak ditemukan"}</strong><small>{roleLabels[member.hubungan_keluarga] ?? member.hubungan_keluarga}</small></div><span>NIK {showNik ? (member.penduduk?.nik ?? "Belum diisi") : maskNik(member.penduduk?.nik)}</span></div>)}</div>
                      {canEdit && <div className="bj-popmap-add-member-wrap">
                        {familyMemberPanelKkId !== household.id ? (
                          <button type="button" className="bj-popmap-add-member-trigger" onClick={() => {
                            setFamilyMemberPanelKkId(household.id);
                            setFamilyMemberMode("search");
                            setFamilyMemberError("");
                            setFamilyMemberResults([]);
                            setFamilyMemberRelationship("Anak");
                          }}><Plus size={14} /> Tambah anggota keluarga</button>
                        ) : (
                          <section className="bj-popmap-add-member">
                            <div className="bj-popmap-add-member-head">
                              <div><span className="bj-eyebrow">TAMBAH ANGGOTA KK</span><strong>KK {household.nomor_kk}</strong></div>
                              <button type="button" aria-label="Tutup tambah anggota" onClick={closeFamilyMemberPanel}><X size={16} /></button>
                            </div>
                            <label className="bj-popmap-add-member-relation"><span>Hubungan keluarga</span>
                              <select value={familyMemberRelationship} onChange={(event) => setFamilyMemberRelationship(event.target.value)} disabled={familyMemberSaving}>
                                <option value="Anak">Anak</option>
                                <option value="Istri">Istri</option>
                                <option value="Suami">Suami</option>
                                <option value="Menantu">Menantu</option>
                                <option value="Cucu">Cucu</option>
                                <option value="Orang Tua">Orang tua</option>
                                <option value="Mertua">Mertua</option>
                                <option value="Famili Lain">Famili lain</option>
                                <option value="Lainnya">Lainnya</option>
                              </select>
                            </label>
                            <TabList className="bj-popmap-add-member-tabs" appearance="segmented" label="Mode tambah anggota keluarga">
                              <Tab appearance="segmented" active={familyMemberMode === "search"} onClick={() => { setFamilyMemberMode("search"); setFamilyMemberError(""); }} disabled={familyMemberSaving}>Penduduk terdaftar</Tab>
                              <Tab appearance="segmented" active={familyMemberMode === "new"} onClick={() => { setFamilyMemberMode("new"); setFamilyMemberError(""); }} disabled={familyMemberSaving}>Penduduk baru</Tab>
                            </TabList>
                            {familyMemberMode === "search" ? (
                              <>
                                <form className="bj-popmap-add-member-search" onSubmit={(event) => void searchResidentsForFamilyMember(event)}>
                                  <label><span>Nama atau NIK</span><input value={familyMemberSearch} onChange={(event) => setFamilyMemberSearch(event.target.value)} placeholder="Cari nama / 16 digit NIK" /></label>
                                  <button type="submit" className="bj-button bj-button--outline" disabled={familyMemberSearching || familyMemberSaving}>{familyMemberSearching ? "Mencari..." : "Cari penduduk"}</button>
                                </form>
                                {familyMemberResults.length > 0 && <div className="bj-popmap-add-member-results">
                                  {familyMemberResults.map((candidate) => (
                                    <div className="bj-popmap-add-member-result" key={candidate.id}>
                                      <div><strong>{candidate.nama_lengkap}</strong><small>{candidate.jenis_kelamin === "laki_laki" ? "Laki-laki" : candidate.jenis_kelamin === "perempuan" ? "Perempuan" : "Jenis kelamin belum diisi"} · NIK {showNik ? (candidate.nik ?? "Belum diisi") : maskNik(candidate.nik)}</small></div>
                                      {candidate.membershipStatus === "available" ? (
                                        <button type="button" onClick={() => void addResidentToHousehold(household, candidate.id)} disabled={familyMemberSaving}>{familyMemberSaving ? "Menyimpan..." : "Tambahkan"}</button>
                                      ) : <span className="bj-popmap-add-member-status">{candidate.membershipStatus === "same" ? "Sudah di KK ini" : "Aktif di KK lain"}</span>}
                                    </div>
                                  ))}
                                </div>}
                              </>
                            ) : (
                              <form className="bj-popmap-add-member-new" onSubmit={(event) => void createResidentForHousehold(event, household)}>
                                <label><span>Nama lengkap *</span><input value={newFamilyMemberName} onChange={(event) => setNewFamilyMemberName(event.target.value)} required placeholder="Nama sesuai dokumen kependudukan" /></label>
                                <div className="bj-popmap-add-member-grid">
                                  <label><span>NIK (opsional)</span><input inputMode="numeric" maxLength={16} value={newFamilyMemberNik} onChange={(event) => setNewFamilyMemberNik(event.target.value.replace(/\D/g, ""))} placeholder="16 digit NIK" /></label>
                                  <label><span>Jenis kelamin</span><select value={newFamilyMemberGender} onChange={(event) => setNewFamilyMemberGender(event.target.value)}><option value="">Belum diisi</option><option value="laki_laki">Laki-laki</option><option value="perempuan">Perempuan</option></select></label>
                                  <label><span>Tempat lahir</span><input value={newFamilyMemberBirthPlace} onChange={(event) => setNewFamilyMemberBirthPlace(event.target.value)} placeholder="Tempat lahir" /></label>
                                  <label><span>Tanggal lahir</span><input type="date" value={newFamilyMemberBirthDate} onChange={(event) => setNewFamilyMemberBirthDate(event.target.value)} /></label>
                                </div>
                                <label><span>Pekerjaan</span><input value={newFamilyMemberJob} onChange={(event) => setNewFamilyMemberJob(event.target.value)} placeholder="Pekerjaan (opsional)" /></label>
                                <small className="bj-popmap-add-member-note">Alamat dan nomor KK akan mengikuti KK yang dipilih. NIK boleh dikosongkan bila belum tersedia.</small>
                                <button type="submit" className="bj-button bj-button--primary bj-popmap-full-button" disabled={familyMemberSaving}><Plus size={14} /> {familyMemberSaving ? "Menyimpan..." : "Daftarkan & tambahkan"}</button>
                              </form>
                            )}
                            {familyMemberError && <div className="bj-popmap-inline-error">{familyMemberError}</div>}
                          </section>
                        )}
                      </div>}
                      {canEdit && <div className="bj-popmap-household-actions">
                        <button type="button" onClick={() => { if (!activeLink) return; setReplacingLinkId(activeLink.id); setKkSearch(""); setHouseholdError(""); }} disabled={!activeLink || Boolean(kkSavingId)}><RefreshCw size={13} /> Ganti KK</button>
                        <button type="button" className="is-danger" onClick={() => { if (activeLink) void detachHousehold(activeLink.id); }} disabled={!activeLink || Boolean(kkSavingId)}><Trash2 size={13} /> Lepas</button>
                        <button type="button" className="is-permanent" onClick={() => { if (activeLink) setRelationDeleteConfirmId(activeLink.id); }} disabled={!activeLink || Boolean(kkSavingId)}><Trash2 size={13} /> Hapus relasi</button>
                      </div>}
                      {relationDeleteConfirmId === activeLink?.id && <div className="bj-popmap-relation-confirm"><strong>Hapus permanen relasi KK ini?</strong><p>Hanya baris relasi yang dihapus. Data KK dan penduduk tetap tersimpan.</p><div><button type="button" onClick={() => setRelationDeleteConfirmId(null)}>Batal</button><button type="button" className="is-danger" onClick={() => void deleteHouseholdRelationPermanently(activeLink.id)} disabled={Boolean(kkSavingId)}>Hapus relasi</button></div></div>}
                    </article>;
                  })}</div>
                )}
              </section>

              {canEdit && <section className="bj-popmap-link-family"><h3>{replacingLinkId ? "Ganti Kartu Keluarga" : "Hubungkan Kartu Keluarga"}</h3><form onSubmit={(event) => void searchHouseholds(event)}><label className="bj-popmap-search"><Search size={15} /><input value={kkSearch} onChange={(event) => setKkSearch(event.target.value)} placeholder="Cari nomor Kartu Keluarga" /></label><button type="submit" className="bj-button bj-button--outline bj-popmap-full-button" disabled={kkSearching}>{kkSearching ? "Mencari..." : replacingLinkId ? "Cari KK pengganti" : "Cari KK"}</button></form>
                {kkResults.length > 0 && <div className="bj-popmap-kk-results">{kkResults.map((row) => <div key={row.id}><div><strong>{row.nomor_kk}</strong><small>{row.kepala_keluarga?.nama_lengkap ?? "Kepala keluarga belum diisi"}</small></div><button type="button" onClick={() => replacingLinkId ? void replaceHousehold(replacingLinkId, row.id) : void attachHousehold(row.id)} disabled={Boolean(kkSavingId)}>{replacingLinkId ? "Ganti KK" : "Hubungkan"}</button></div>)}</div>}
                {replacingLinkId && <button type="button" className="bj-popmap-secondary-action" onClick={() => { setReplacingLinkId(null); setKkResults([]); setKkSearch(""); }}>Batalkan penggantian KK</button>}
                {householdError && <div className="bj-popmap-inline-error">{householdError}</div>}
              </section>}
              <div className="bj-popmap-audit-note"><ShieldCheck size={15} /><span>Data keluarga hanya ditampilkan untuk petugas berwenang. NIK tersamarkan secara default.</span></div>
            </div>
          ) : (
            <div className="bj-popmap-building-list">
              <div className="bj-popmap-list-heading"><div><span className="bj-eyebrow">INVENTARISASI BANGUNAN</span><h2>Daftar rumah</h2></div><span>{visibleBuildings.length}</span></div>
              {mergeSelection.length > 0 && <section className="bj-popmap-merge-tools"><div><strong>{mergeSelection.length} polygon dipilih</strong><small>Mode gambar & edit memungkinkan pemilihan langsung pada peta tanpa Shift. Pilihan pertama menjadi identitas utama.</small></div><div className="bj-popmap-editor-actions"><button type="button" className="bj-button bj-button--outline" onClick={() => setMergeSelection([])}>Kosongkan</button><button type="button" className="bj-button bj-button--primary" onClick={() => setMergeConfirmOpen(true)} disabled={mergeSelection.length < 2}>Union / Gabungkan</button></div></section>}
              {mergeConfirmOpen && <div className="bj-popmap-relation-confirm"><strong>Union {mergeSelection.length} polygon?</strong><p>Semua area yang overlap atau bersentuhan akan dilebur menjadi batas luar. Garis batas internal yang saling beririsan akan hilang. Pilihan pertama menjadi identitas utama; relasi KK dan riwayatnya dipindahkan.</p><div><button type="button" onClick={() => setMergeConfirmOpen(false)} disabled={merging}>Batal</button><button type="button" className="is-danger" onClick={() => void mergeSelectedBuildings()} disabled={merging}>{merging ? "Menggabungkan..." : "Ya, Union"}</button></div></div>}
              {loading ? <div className="bj-popmap-panel-loading"><LoaderCircle size={18} className="bj-popmap-spin" /> Memuat bangunan...</div> : visibleBuildings.length === 0 ? <div className="bj-popmap-empty-list"><span><Building2 size={25} /></span><strong>{renderableBuildingCount ? "Bangunan tidak ditemukan" : "Belum ada rumah dengan geometri valid"}</strong><p>{renderableBuildingCount ? "Ubah kata kunci atau filter RT/RW." : "Periksa geometri polygon yang bermasalah sebelum menambah rumah baru."}</p>{canEdit && !renderableBuildingCount && <button type="button" className="bj-button bj-button--primary" onClick={() => beginDrawing("Rectangle", selectedBuildingBlockId || null)} disabled={!buildingBlocksSchemaAvailable || !buildingBlocks.some((block) => block.id === selectedBuildingBlockId && block.terlihat)}><Plus size={15} /> Rectangle dinamis</button>}</div> : visibleBuildings.map((building) => (
                <div className="bj-popmap-building-row" key={building.id}>
                  {canEdit && <label className="bj-popmap-merge-check"><input type="checkbox" checked={mergeSelection.includes(building.id)} onChange={(event) => setMergeSelection((current) => event.target.checked ? [...current, building.id] : current.filter((id) => id !== building.id))} /><small>{mergeSelection[0] === building.id ? "Utama" : "Union"}</small></label>}
                  <button type="button" className={"bj-popmap-building-item" + (selectedBuildingId === building.id || mergeSelection.includes(building.id) ? " is-active" : "")} onClick={() => selectBuilding(building.id)}><span className="bj-popmap-building-thumb"><House size={17} /></span><span className="bj-popmap-building-copy"><strong>{building.kode_bangunan}</strong><small>{formatAddress(building)}</small></span><ChevronDown size={16} /></button>
                </div>
              ))}
              {visibleElements.length > 0 && <section className="bj-popmap-element-list"><div className="bj-popmap-list-heading"><div><span className="bj-eyebrow">PETA TEMATIK</span><h2>Elemen peta</h2></div><span>{visibleElements.length}</span></div><p className="bj-popmap-editor-hint bj-popmap-element-union-hint">Gunakan tombol “Pilih tematik”, lalu klik objek di peta atau daftar. Pilih minimal dua objek pada layer yang sama untuk Union.</p>{visibleElements.map((element) => <button type="button" key={element.id} className={"bj-popmap-element-item" + (selectedElementId === element.id || mergeElementSelection.includes(element.id) ? " is-active" : "")} onClick={() => selectElement(element.id)}><span className={"bj-popmap-element-dot layer-" + element.jenis_fitur}>{element.jenis_fitur === "sungai" ? "≈" : element.jenis_fitur === "jalan" ? "—" : element.jenis_fitur === "titik_lokasi" ? "●" : "◇"}</span><span><strong>{element.nama ?? "Objek belum dinamai"}</strong><small>{layers.find((layer) => layer.id === element.layer_id)?.nama ?? element.jenis_fitur.replaceAll("_", " ")}</small></span><ChevronDown size={14} /></button>)}</section>}
            </div>
          )}
          <div className="bj-popmap-side-foot"><span>Petugas aktif</span><strong>{userName}</strong></div>
        </aside>
      </div>

      {!isFullscreen && <p className="bj-popmap-disclaimer">Titik awal peta menggunakan koordinat referensi wilayah. Ketepatan polygon mengikuti resolusi, tanggal, dan kualitas citra satelit yang tersedia.</p>}
    </div>
  );
}
