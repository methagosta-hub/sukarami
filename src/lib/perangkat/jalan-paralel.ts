import { buffer } from "@turf/buffer";
import { lineOffset } from "@turf/line-offset";
import { area } from "@turf/area";
import { length } from "@turf/length";
import type { Feature, LineString, MultiLineString, MultiPolygon, Polygon } from "geojson";

export type RoadLineGeometry = LineString | MultiLineString;
export type RoadPolygonGeometry = Polygon | MultiPolygon;
export type JunctionFlare = { sides: "kiri" | "kanan" | "keduanya"; diameterMeters: number; end?: "awal" | "akhir" };

function trimRoadBoundaryBeforeEnd(coordinates: number[][], distanceFromEnd: number): number[][] {
  let total = 0;
  for (let index = 0; index < coordinates.length - 1; index += 1) total += roadDistanceMeters(coordinates[index], coordinates[index + 1]);
  const target = Math.max(0, total - distanceFromEnd);
  const result = [coordinates[0].slice(0, 2)];
  let accumulated = 0;
  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const segmentLength = roadDistanceMeters(coordinates[index], coordinates[index + 1]);
    if (accumulated + segmentLength >= target) {
      const ratio = segmentLength > 0 ? Math.max(0, Math.min(1, (target - accumulated) / segmentLength)) : 0;
      result.push([
        coordinates[index][0] + (coordinates[index + 1][0] - coordinates[index][0]) * ratio,
        coordinates[index][1] + (coordinates[index + 1][1] - coordinates[index][1]) * ratio,
      ]);
      return result;
    }
    result.push(coordinates[index + 1].slice(0, 2));
    accumulated += segmentLength;
  }
  return result;
}

function cubicCurvePoints(p0: number[], p1: number[], p2: number[], p3: number[], samples = 16): number[][] {
  return Array.from({ length: samples + 1 }, (_, index) => {
    const t = index / samples, mt = 1 - t;
    return [
      mt ** 3 * p0[0] + 3 * mt ** 2 * t * p1[0] + 3 * mt * t ** 2 * p2[0] + t ** 3 * p3[0],
      mt ** 3 * p0[1] + 3 * mt ** 2 * t * p1[1] + 3 * mt * t ** 2 * p2[1] + t ** 3 * p3[1],
    ];
  });
}

/** Round only polygon corners picked by the map user, leaving every other edge intact. */
export function roundPolygonCornersAtPoints(
  geometry: RoadPolygonGeometry,
  pickedPoints: number[][],
  diameterMeters: number,
): RoadPolygonGeometry {
  if (!Number.isFinite(diameterMeters) || diameterMeters < 1 || diameterMeters > 200) {
    throw new Error("Diameter sudut harus antara 1 hingga 200 meter.");
  }
  if (!pickedPoints.length) throw new Error("Pilih minimal satu sudut jalan pada peta.");
  const ringsByPolygon = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let roundedCount = 0;
  const updated = ringsByPolygon.map((rings) => rings.map((ring) => {
    if (ring.length < 4) return ring;
    const closed = Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 1e-10;
    const source = (closed ? ring.slice(0, -1) : ring).map((point) => [...point]);
    if (source.length < 3) return ring;
    const ringArea = source.reduce((sum, point, index) => {
      const next = source[(index + 1) % source.length];
      return sum + point[0] * next[1] - next[0] * point[1];
    }, 0) / 2;
    const latitude = source.reduce((sum, point) => sum + point[1], 0) / source.length;
    const sx = 111320 * Math.max(0.01, Math.cos(latitude * Math.PI / 180));
    const sy = 110574;
    const origin = source[0];
    const xy = source.map(([lon, lat]) => [(lon - origin[0]) * sx, (lat - origin[1]) * sy]);
    const chosen = new Set<number>();
    for (const point of pickedPoints) {
      let bestIndex = -1, bestDistance = Number.POSITIVE_INFINITY;
      const px = (point[0] - origin[0]) * sx, py = (point[1] - origin[1]) * sy;
      xy.forEach(([x, y], index) => {
        const distance = Math.hypot(x - px, y - py);
        if (distance < bestDistance && !chosen.has(index)) { bestDistance = distance; bestIndex = index; }
      });
      if (bestIndex >= 0 && bestDistance <= 35) chosen.add(bestIndex);
    }
    if (!chosen.size) return ring;
    roundedCount += chosen.size;
    const result: number[][] = [];
    for (let index = 0; index < source.length; index += 1) {
      const prevIndex = (index - 1 + source.length) % source.length;
      const nextIndex = (index + 1) % source.length;
      const corner = xy[index];
      if (!chosen.has(index)) { result.push(source[index]); continue; }
      const prev = xy[prevIndex], next = xy[nextIndex];
      const ax = prev[0] - corner[0], ay = prev[1] - corner[1];
      const bx = next[0] - corner[0], by = next[1] - corner[1];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      const ux = ax / la, uy = ay / la, vx = bx / lb, vy = by / lb;
      const dot = Math.max(-1, Math.min(1, ux * vx + uy * vy));
      const angle = Math.acos(dot);
      const tangent = Math.min((diameterMeters / 2) / Math.max(Math.tan(angle / 2), 0.000001), la * 0.45, lb * 0.45);
      if (!Number.isFinite(tangent) || tangent < 0.1 || angle < 0.05 || Math.PI - angle < 0.05) { result.push(source[index]); roundedCount -= 1; continue; }
      const start = [corner[0] + ux * tangent, corner[1] + uy * tangent];
      const end = [corner[0] + vx * tangent, corner[1] + vy * tangent];
      const turn = (corner[0] - prev[0]) * (next[1] - corner[1]) - (corner[1] - prev[1]) * (next[0] - corner[0]);
      const isConvex = turn * ringArea > 0;
      const control = isConvex ? corner : [start[0] + end[0] - corner[0], start[1] + end[1] - corner[1]];
      result.push([start[0] / sx + origin[0], start[1] / sy + origin[1]]);
      const samples = 12;
      for (let step = 1; step < samples; step += 1) {
        const t = step / samples, mt = 1 - t;
        const point = [mt * mt * start[0] + 2 * mt * t * control[0] + t * t * end[0], mt * mt * start[1] + 2 * mt * t * control[1] + t * t * end[1]];
        result.push([point[0] / sx + origin[0], point[1] / sy + origin[1]]);
      }
      result.push([end[0] / sx + origin[0], end[1] / sy + origin[1]]);
    }
    if (closed) result.push([...result[0]]);
    return result;
  }));
  if (!roundedCount) throw new Error("Sudut tidak terdeteksi dekat klik. Zoom lebih dekat lalu klik tepat pada sudut polygon jalan.");
  return geometry.type === "Polygon" ? { ...geometry, coordinates: updated[0] } : { ...geometry, coordinates: updated };
}

/** Round selected bends on a road guide using a metric radius before buffering. */
export function roundRoadCenterline(
  coordinates: number[][],
  diameterMeters: number,
  side: "kiri" | "kanan" | "semua" = "semua",
  samples = 12,
): number[][] {
  if (!isValidLineCoordinates(coordinates)) throw new Error("Garis tengah jalan tidak valid.");
  if (!Number.isFinite(diameterMeters) || diameterMeters < 1 || diameterMeters > 200) {
    throw new Error("Diameter kurva harus antara 1 hingga 200 meter.");
  }
  const origin = coordinates[0];
  const latitude = coordinates.reduce((sum, point) => sum + point[1], 0) / coordinates.length;
  const sx = 111320 * Math.max(0.01, Math.cos(latitude * Math.PI / 180));
  const sy = 110574;
  const xy = coordinates.map(([lon, lat]) => [(lon - origin[0]) * sx, (lat - origin[1]) * sy]);
  const result: number[][] = [[...coordinates[0]]];
  const radius = diameterMeters / 2;
  const count = Math.max(4, Math.min(32, Math.round(samples)));
  for (let i = 1; i < coordinates.length - 1; i += 1) {
    const prev = xy[i - 1], corner = xy[i], next = xy[i + 1];
    const ax = prev[0] - corner[0], ay = prev[1] - corner[1];
    const bx = next[0] - corner[0], by = next[1] - corner[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la < 0.01 || lb < 0.01) continue;
    const ux = ax / la, uy = ay / la, vx = bx / lb, vy = by / lb;
    const dot = Math.max(-1, Math.min(1, ux * vx + uy * vy));
    const angle = Math.acos(dot);
    const cross = uy * vx - ux * vy;
    const isLeft = cross > 0;
    const matchesSide = side === "semua" || (side === "kiri" && isLeft) || (side === "kanan" && !isLeft);
    if (!matchesSide || angle < 0.05 || Math.PI - angle < 0.05) {
      result.push([...coordinates[i]]);
      continue;
    }
    const tangent = Math.min(radius / Math.max(Math.tan(angle / 2), 0.000001), la * 0.45, lb * 0.45);
    if (!Number.isFinite(tangent) || tangent < 0.05) {
      result.push([...coordinates[i]]);
      continue;
    }
    const start = [corner[0] + ux * tangent, corner[1] + uy * tangent];
    const end = [corner[0] + vx * tangent, corner[1] + vy * tangent];
    const startLonLat = [start[0] / sx + origin[0], start[1] / sy + origin[1]];
    const endLonLat = [end[0] / sx + origin[0], end[1] / sy + origin[1]];
    const actualRadius = tangent * Math.tan(angle / 2);
    const bisectorLength = Math.hypot(ux + vx, uy + vy);
    const centerDistance = actualRadius / Math.max(Math.sin(angle / 2), 0.000001);
    const center = [corner[0] + ((ux + vx) / bisectorLength) * centerDistance, corner[1] + ((uy + vy) / bisectorLength) * centerDistance];
    const startAngle = Math.atan2(start[1] - center[1], start[0] - center[0]);
    const endAngle = Math.atan2(end[1] - center[1], end[0] - center[0]);
    let sweep = endAngle - startAngle;
    if (isLeft && sweep < 0) sweep += Math.PI * 2;
    if (!isLeft && sweep > 0) sweep -= Math.PI * 2;
    result.push(startLonLat);
    for (let step = 1; step < count; step += 1) {
      const angleAtStep = startAngle + sweep * step / count;
      const point = [center[0] + actualRadius * Math.cos(angleAtStep), center[1] + actualRadius * Math.sin(angleAtStep)];
      result.push([point[0] / sx + origin[0], point[1] / sy + origin[1]]);
    }
    result.push(endLonLat);
  }
  result.push([...coordinates[coordinates.length - 1]]);
  return result;
}

export type RoadCorridorResult = {
  polygon: RoadPolygonGeometry;
  centerline: LineString;
  leftBoundary: RoadLineGeometry;
  rightBoundary: RoadLineGeometry;
  lengthMeters: number;
  areaSquareMeters: number;
};

function isValidLineCoordinates(coordinates: number[][]) {
  if (coordinates.length < 2) return false;
  let hasLength = false;
  for (let index = 0; index < coordinates.length; index += 1) {
    const point = coordinates[index];
    if (point.length < 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return false;
    if (Math.abs(point[0]) > 180 || Math.abs(point[1]) > 90) return false;
    if (index > 0) {
      const previous = coordinates[index - 1];
      if (Math.hypot(point[0] - previous[0], point[1] - previous[1]) > 1e-10) hasLength = true;
    }
  }
  return hasLength;
}

export function createRoadCorridor(
  coordinates: number[][],
  widthMeters: number,
  capStyle: "bulat" | "datar" = "datar",
  junctionFlare?: JunctionFlare,
): RoadCorridorResult {
  if (!Number.isFinite(widthMeters) || widthMeters < 0.5 || widthMeters > 100) {
    throw new Error("Lebar jalan harus antara 0,5 hingga 100 meter.");
  }
  if (!isValidLineCoordinates(coordinates)) {
    throw new Error("Garis tengah harus memiliki minimal dua titik koordinat yang berbeda dan valid.");
  }
  if (junctionFlare?.end === "awal") {
    const reversed = createRoadCorridor([...coordinates].reverse(), widthMeters, capStyle, { ...junctionFlare, end: "akhir" });
    return { ...reversed, centerline: { type: "LineString", coordinates: coordinates.map((point) => [...point]) } };
  }

  const cleanCoordinates = coordinates.map((point) => [point[0], point[1]]);
  const centerline: LineString = { type: "LineString", coordinates: cleanCoordinates };
  const feature: Feature<LineString> = {
    type: "Feature",
    properties: {},
    geometry: centerline,
  };

  let leftBoundary: RoadLineGeometry;
  let rightBoundary: RoadLineGeometry;
  try {
    leftBoundary = lineOffset(feature, widthMeters / 2000, { units: "kilometers" }).geometry as RoadLineGeometry;
    rightBoundary = lineOffset(feature, -widthMeters / 2000, { units: "kilometers" }).geometry as RoadLineGeometry;
  } catch {
    throw new Error("Garis paralel tidak dapat dibentuk. Periksa titik atau belokan yang terlalu tajam.");
  }

  if (junctionFlare) {
    const { sides, diameterMeters } = junctionFlare;
    if (!Number.isFinite(diameterMeters) || diameterMeters < 1 || diameterMeters > 200) {
      throw new Error("Diameter kurva simpang harus antara 1 hingga 200 meter.");
    }
    if (leftBoundary.type !== "LineString" || rightBoundary.type !== "LineString") {
      throw new Error("Kurva keluar simpang tidak dapat dibentuk pada belokan terlalu tajam. Sederhanakan garis tengah.");
    }
    const depth = diameterMeters;
    const guideLength = coordinates.slice(1).reduce((sum, point, index) => sum + roadDistanceMeters(coordinates[index], point), 0);
    if (depth >= guideLength * 0.75) throw new Error("Diameter kurva terlalu panjang untuk ruas ini. Kurangi diameter atau perpanjang garis menuju simpang.");
    const leftPath = trimRoadBoundaryBeforeEnd(leftBoundary.coordinates as number[][], depth);
    const rightPath = trimRoadBoundaryBeforeEnd(rightBoundary.coordinates as number[][], depth);
    if (leftPath.length < 2 || rightPath.length < 2) throw new Error("Ruas terlalu pendek untuk membentuk kurva keluar. Kurangi diameter kurva simpang.");

    const latitude = cleanCoordinates.reduce((sum, point) => sum + point[1], 0) / cleanCoordinates.length;
    const sx = 111320 * Math.max(0.01, Math.cos(latitude * Math.PI / 180));
    const sy = 110574;
    const origin = cleanCoordinates[cleanCoordinates.length - 1];
    const toLocal = (point: number[]) => [(point[0] - origin[0]) * sx, (point[1] - origin[1]) * sy];
    const toGeo = (point: number[]) => [point[0] / sx + origin[0], point[1] / sy + origin[1]];
    const finalPoint = toLocal(origin);
    const previousPoint = toLocal(cleanCoordinates[cleanCoordinates.length - 2]);
    const tangentLength = Math.hypot(finalPoint[0] - previousPoint[0], finalPoint[1] - previousPoint[1]);
    if (tangentLength < 0.01) throw new Error("Arah ruas terakhir tidak cukup jelas untuk membuat kurva simpang.");
    const tangent = [(finalPoint[0] - previousPoint[0]) / tangentLength, (finalPoint[1] - previousPoint[1]) / tangentLength];
    const normal = [-tangent[1], tangent[0]];
    const halfWidth = widthMeters / 2;
    const leftFront = [finalPoint[0] + normal[0] * (halfWidth + (sides !== "kanan" ? depth : 0)), finalPoint[1] + normal[1] * (halfWidth + (sides !== "kanan" ? depth : 0))];
    const rightFront = [finalPoint[0] - normal[0] * (halfWidth + (sides !== "kiri" ? depth : 0)), finalPoint[1] - normal[1] * (halfWidth + (sides !== "kiri" ? depth : 0))];
    const leftTrim = toLocal(leftPath[leftPath.length - 1]);
    const rightTrim = toLocal(rightPath[rightPath.length - 1]);
    const handle = depth * 0.55;
    const leftCurve = cubicCurvePoints(
      leftTrim,
      [leftTrim[0] + tangent[0] * handle, leftTrim[1] + tangent[1] * handle],
      [leftFront[0] + normal[0] * handle, leftFront[1] + normal[1] * handle],
      leftFront,
    );
    const rightCurve = cubicCurvePoints(
      rightFront,
      [rightFront[0] - normal[0] * handle, rightFront[1] - normal[1] * handle],
      [rightTrim[0] + tangent[0] * handle, rightTrim[1] + tangent[1] * handle],
      rightTrim,
    );
    const ringLocal = [
      ...leftPath.map(toLocal),
      ...leftCurve.slice(1),
      rightFront,
      ...rightCurve.slice(1),
      ...rightPath.slice(0, -1).reverse().map(toLocal),
    ];
    if (capStyle === "bulat") {
      const start = toLocal(cleanCoordinates[0]);
      const second = toLocal(cleanCoordinates[1]);
      const startLength = Math.hypot(second[0] - start[0], second[1] - start[1]);
      const startTangent = [(second[0] - start[0]) / startLength, (second[1] - start[1]) / startLength];
      const startNormal = [-startTangent[1], startTangent[0]];
      for (let step = 1; step <= 16; step += 1) {
        const angle = Math.PI * step / 16;
        ringLocal.push([
          start[0] - startNormal[0] * halfWidth * Math.cos(angle) - startTangent[0] * halfWidth * Math.sin(angle),
          start[1] - startNormal[1] * halfWidth * Math.cos(angle) - startTangent[1] * halfWidth * Math.sin(angle),
        ]);
      }
    }
    const ring = ringLocal.map(toGeo);
    ring.push([...ring[0]]);
    const flaredFeature: Feature<Polygon> = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
    const lengthMeters = length(feature, { units: "kilometers" }) * 1000;
    const areaSquareMeters = area(flaredFeature);
    if (!Number.isFinite(areaSquareMeters) || areaSquareMeters <= 0) throw new Error("Bentuk kurva simpang gagal membentuk bidang jalan valid.");
    return {
      polygon: flaredFeature.geometry,
      centerline,
      leftBoundary,
      rightBoundary,
      lengthMeters,
      areaSquareMeters,
    };
  }

  let buffered: Feature<Polygon | MultiPolygon> | null;
  if (capStyle === "datar") {
    if (leftBoundary.type !== "LineString" || rightBoundary.type !== "LineString") {
      throw new Error("Ujung datar belum dapat dibentuk pada belokan yang terlalu tajam. Kurangi titik belok atau pilih ujung bulat.");
    }
    const left = leftBoundary.coordinates as number[][];
    const right = [...(rightBoundary.coordinates as number[][])].reverse();
    const ring = [...left.map((point) => [...point]), ...right.map((point) => [...point])];
    if (ring.length < 4) throw new Error("Batas koridor tidak cukup untuk membentuk ujung datar.");
    ring.push([...ring[0]]);
    buffered = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
  } else {
    // Turf buffer supplies round end caps when the user chooses them.
    buffered = buffer(feature, widthMeters / 2, { units: "meters", steps: 8 }) as Feature<Polygon | MultiPolygon> | null;
  }
  if (!buffered) throw new Error("Koridor jalan tidak menghasilkan polygon yang valid.");
  const polygon = buffered.geometry;
  if (polygon.type !== "Polygon" && polygon.type !== "MultiPolygon") {
    throw new Error("Koridor jalan tidak menghasilkan polygon yang valid.");
  }

  const lengthMeters = length(feature, { units: "kilometers" }) * 1000;
  const areaSquareMeters = area(buffered);
  if (!Number.isFinite(lengthMeters) || lengthMeters <= 0 || !Number.isFinite(areaSquareMeters) || areaSquareMeters <= 0) {
    throw new Error("Hasil geometri jalan kosong atau tidak valid.");
  }

  return {
    polygon: polygon as RoadPolygonGeometry,
    centerline,
    leftBoundary,
    rightBoundary,
    lengthMeters,
    areaSquareMeters,
  };
}

/**
 * Build two independent carriageways around a guide centerline. `gapMeters` is
 * the clear distance between the nearest polygon edges; the guide line sits at
 * the center of that gap.
 */
export function createParallelRoadPair(
  coordinates: number[][],
  widthMeters: number,
  gapMeters: number,
  capStyle: "bulat" | "datar" = "datar",
  junctionFlare?: JunctionFlare,
): { first: RoadCorridorResult; second: RoadCorridorResult } {
  if (!Number.isFinite(gapMeters) || gapMeters < 0 || gapMeters > 100) {
    throw new Error("Jarak antar jalan harus antara 0 hingga 100 meter.");
  }
  if (!isValidLineCoordinates(coordinates)) {
    throw new Error("Garis pandu harus memiliki minimal dua titik koordinat yang berbeda dan valid.");
  }

  const guide: Feature<LineString> = {
    type: "Feature",
    properties: {},
    geometry: { type: "LineString", coordinates: coordinates.map((point) => [point[0], point[1]]) },
  };
  const offsetMeters = widthMeters / 2 + gapMeters / 2;
  const offsetCoordinates = [offsetMeters, -offsetMeters].map((offset) => {
    const shifted = lineOffset(guide, offset / 1000, { units: "kilometers" }).geometry;
    if (shifted.type !== "LineString") {
      throw new Error("Jalan paralel terputus karena tikungan terlalu tajam. Sederhanakan garis pandu lalu gambar kembali.");
    }
    return shifted.coordinates as number[][];
  });

  return {
    first: createRoadCorridor(offsetCoordinates[0], widthMeters, capStyle, junctionFlare),
    second: createRoadCorridor(offsetCoordinates[1], widthMeters, capStyle, junctionFlare),
  };
}


type RoadCoordinate = number[];

function roadDistanceMeters(a: RoadCoordinate, b: RoadCoordinate): number {
  const earthRadius = 6371008.8;
  const toRadians = (value: number) => value * Math.PI / 180;
  const lat1 = toRadians(a[1]);
  const lat2 = toRadians(b[1]);
  const deltaLat = lat2 - lat1;
  const deltaLon = toRadians(b[0] - a[0]);
  const h = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)));
}

function nearestRoadStation(line: number[][], point: number[]) {
  let accumulated = 0;
  let best = { distance: Number.POSITIVE_INFINITY, station: 0 };
  for (let index = 0; index < line.length - 1; index += 1) {
    const a = line[index];
    const b = line[index + 1];
    const meanLatitude = ((a[1] + b[1] + point[1]) / 3) * Math.PI / 180;
    const scaleX = 111320 * Math.cos(meanLatitude);
    const scaleY = 110574;
    const ax = a[0] * scaleX;
    const ay = a[1] * scaleY;
    const bx = b[0] * scaleX;
    const by = b[1] * scaleY;
    const px = point[0] * scaleX;
    const py = point[1] * scaleY;
    const dx = bx - ax;
    const dy = by - ay;
    const denominator = dx * dx + dy * dy;
    const ratio = denominator > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / denominator)) : 0;
    const distance = Math.hypot((px - (ax + dx * ratio)), (py - (ay + dy * ratio)));
    const segmentLength = roadDistanceMeters(a, b);
    const station = accumulated + segmentLength * ratio;
    if (distance < best.distance) best = { distance, station };
    accumulated += segmentLength;
  }
  return { ...best, totalLength: accumulated };
}

function roadCoordinateAtStation(line: number[][], station: number): number[] {
  let accumulated = 0;
  for (let index = 0; index < line.length - 1; index += 1) {
    const a = line[index];
    const b = line[index + 1];
    const segmentLength = roadDistanceMeters(a, b);
    if (accumulated + segmentLength >= station || index === line.length - 2) {
      const ratio = segmentLength > 0 ? Math.max(0, Math.min(1, (station - accumulated) / segmentLength)) : 0;
      return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
    }
    accumulated += segmentLength;
  }
  return [...line[line.length - 1]];
}

/**
 * Return the curved centerline portion bounded by two clicked map coordinates.
 * The endpoints are projected to the nearest point on the selected centerline.
 */
export function sliceRoadCenterlineBetweenPoints(
  centerline: { type: "LineString" | "MultiLineString"; coordinates: number[][] | number[][][] },
  startPoint: number[],
  endPoint: number[],
): { type: "LineString"; coordinates: number[][] } {
  const lines = centerline.type === "LineString"
    ? [centerline.coordinates as number[][]]
    : centerline.coordinates as number[][][];
  let selected: { line: number[][]; startStation: number; endStation: number; score: number } | null = null;

  for (const line of lines) {
    if (line.length < 2) continue;
    const start = nearestRoadStation(line, startPoint);
    const end = nearestRoadStation(line, endPoint);
    const score = start.distance + end.distance;
    if (!selected || score < selected.score) {
      selected = { line, startStation: start.station, endStation: end.station, score };
    }
  }

  if (!selected) throw new Error("Centerline ruas tidak memiliki garis yang dapat dipakai.");
  if (selected.score > 120) throw new Error("Titik batas terlalu jauh dari centerline ruas terpilih. Zoom lebih dekat lalu pilih dua titik tepat di atas jalan.");
  if (Math.abs(selected.startStation - selected.endStation) < 0.5) {
    throw new Error("Dua titik batas terlalu berdekatan. Pilih titik awal dan akhir yang berbeda.");
  }

  const from = Math.min(selected.startStation, selected.endStation);
  const to = Math.max(selected.startStation, selected.endStation);
  const coordinates: number[][] = [roadCoordinateAtStation(selected.line, from)];
  let accumulated = 0;
  for (let index = 0; index < selected.line.length - 1; index += 1) {
    accumulated += roadDistanceMeters(selected.line[index], selected.line[index + 1]);
    if (accumulated > from && accumulated < to) coordinates.push([...selected.line[index + 1]]);
  }
  coordinates.push(roadCoordinateAtStation(selected.line, to));

  const compact = coordinates.filter((point, index) =>
    index === 0 || roadDistanceMeters(point, coordinates[index - 1]) > 0.01
  );
  if (compact.length < 2) throw new Error("Segmen yang dipilih terlalu pendek untuk disimpan.");
  return { type: "LineString", coordinates: compact };
}


export function roadLineDashPattern(pattern: string): string | undefined {
  switch (pattern) {
    case "putus_putus": return "12 8";
    case "titik_titik": return "1 7";
    case "campuran": return "12 5 2 5";
    case "ganda": return "10 5";
    case "tanpa": return undefined;
    case "menerus":
    default: return undefined;
  }
}


export type RoadCenterlineSplitResult = {
  first: LineString;
  second: LineString;
  cutPoint: number[];
  distanceFromClickMeters: number;
  firstLengthMeters: number;
  secondLengthMeters: number;
};

/**
 * Split a continuous road LineString at the nearest point to a map click.
 * The clicked point is projected onto the real centerline and existing vertices
 * on both sides are preserved. MultiLineString is intentionally not accepted:
 * disconnected roads must be split as separate records first.
 */
export function splitRoadCenterlineAtPoint(
  centerline: LineString,
  clickedPoint: number[],
  maxSnapDistanceMeters = 35,
): RoadCenterlineSplitResult {
  if (centerline.type !== "LineString" || !Array.isArray(centerline.coordinates) || centerline.coordinates.length < 2) {
    throw new Error("Potong jalan hanya mendukung centerline LineString yang kontinu.");
  }
  if (!Array.isArray(clickedPoint) || clickedPoint.length < 2
    || !Number.isFinite(clickedPoint[0]) || !Number.isFinite(clickedPoint[1])
    || Math.abs(clickedPoint[0]) > 180 || Math.abs(clickedPoint[1]) > 90) {
    throw new Error("Titik potong tidak memiliki koordinat yang valid.");
  }

  const line = centerline.coordinates.map((point) => [...point]);
  const nearest = nearestRoadStation(line, clickedPoint);
  const snapLimit = Number.isFinite(maxSnapDistanceMeters)
    ? Math.max(5, Math.min(80, maxSnapDistanceMeters))
    : 35;
  if (!Number.isFinite(nearest.distance) || nearest.distance > snapLimit) {
    throw new Error(
      "Titik klik berada " + (Number.isFinite(nearest.distance) ? nearest.distance.toFixed(1) : "—")
      + " m dari centerline. Batas snapping untuk lebar ruas ini " + snapLimit.toFixed(1)
      + " m. Pastikan Anda mengklik badan jalan yang benar.",
    );
  }
  if (nearest.station < 1 || nearest.totalLength - nearest.station < 1) {
    throw new Error("Titik potong terlalu dekat dengan ujung jalan. Pilih posisi minimal 1 meter dari kedua ujung.");
  }

  const interpolateCoordinate = (a: number[], b: number[], ratio: number): number[] => {
    const dimensions = Math.min(a.length, b.length);
    return Array.from({ length: dimensions }, (_, index) => a[index] + (b[index] - a[index]) * ratio);
  };
  const pushUnique = (target: number[][], point: number[]) => {
    if (!target.length || roadDistanceMeters(target[target.length - 1], point) > 0.01) {
      target.push([...point]);
    }
  };

  const before: number[][] = [[...line[0]]];
  const after: number[][] = [];
  const epsilon = 0.01;
  let accumulated = 0;

  for (let index = 0; index < line.length - 1; index += 1) {
    const a = line[index];
    const b = line[index + 1];
    const segmentLength = roadDistanceMeters(a, b);
    const segmentStart = accumulated;
    const segmentEnd = accumulated + segmentLength;

    if (segmentEnd < nearest.station - epsilon) {
      pushUnique(before, b);
    } else if (segmentEnd <= nearest.station + epsilon) {
      pushUnique(before, b);
      pushUnique(after, b);
    } else if (segmentStart >= nearest.station - epsilon) {
      pushUnique(after, a);
      pushUnique(after, b);
    } else {
      const ratio = segmentLength > 0
        ? Math.max(0, Math.min(1, (nearest.station - segmentStart) / segmentLength))
        : 0;
      const cutPoint = interpolateCoordinate(a, b, ratio);
      pushUnique(before, cutPoint);
      pushUnique(after, cutPoint);
      pushUnique(after, b);
    }

    accumulated = segmentEnd;
  }

  if (before.length < 2 || after.length < 2) {
    throw new Error("Hasil potongan tidak menghasilkan dua ruas yang valid.");
  }

  const first: LineString = { type: "LineString", coordinates: before };
  const second: LineString = { type: "LineString", coordinates: after };
  const firstLengthMeters = length({ type: "Feature", properties: {}, geometry: first }, { units: "kilometers" }) * 1000;
  const secondLengthMeters = length({ type: "Feature", properties: {}, geometry: second }, { units: "kilometers" }) * 1000;

  return {
    first,
    second,
    cutPoint: [...after[0]],
    distanceFromClickMeters: nearest.distance,
    firstLengthMeters,
    secondLengthMeters,
  };
}
