"use client";

import { memo, useEffect, useRef, useState } from "react";
import L from "leaflet";
import union from "@turf/union";
import { MapContainer, ScaleControl, TileLayer, ZoomControl, useMap } from "react-leaflet";
import "@geoman-io/leaflet-geoman-free";
import type { Feature, Geometry } from "geojson";
import { createRoadCorridor, roadLineDashPattern } from "@/lib/perangkat/jalan-paralel";

export type PolygonGeometry = { type: "Polygon"; coordinates: number[][][] };
export type MultiPolygonGeometry = { type: "MultiPolygon"; coordinates: number[][][][] };
export type BuildingGeometry = PolygonGeometry | MultiPolygonGeometry;
export type MapElementKind =
  | "jalan"
  | "sungai"
  | "perkebunan"
  | "batas_tanah"
  | "titik_lokasi"
  | "lainnya";
export type MapElementGeometry =
  | { type: "Point"; coordinates: number[] }
  | { type: "MultiPoint"; coordinates: number[][] }
  | { type: "LineString"; coordinates: number[][] }
  | PolygonGeometry
  | { type: "MultiLineString"; coordinates: number[][][] }
  | MultiPolygonGeometry;
export type MapLayer = {
  id: string;
  kode_layer: string;
  nama: string;
  jenis_fitur: MapElementKind | "rumah";
  tipe_geometri: "LineString" | "Polygon" | "Point" | "Text";
  ukuran_teks?: number | null;
  tebal_teks?: boolean | null;
  parent_layer_id?: string | null;
  lebar_jalan_m?: number | null;
  warna_garis_tengah?: string | null;
  ketebalan_garis_tengah?: number | null;
  jenis_garis_tengah?: string | null;
  kapasitas_smp_jam?: number | null;
  jenis_garis?: string | null;
  ujung_garis?: string | null;
  kapasitas_nilai?: number | null;
  kapasitas_satuan?: string | null;
  warna_garis: string;
  warna_area: string;
  ketebalan_garis: number;
  opasitas_area: number;
  urutan: number;
  terlihat: boolean;
  bawaan: boolean;
};
export type MapElement = {
  id: string;
  layer_id: string | null;
  jenis_fitur: MapElementKind;
  nama: string | null;
  keterangan: string | null;
  bentuk_geojson: MapElementGeometry;
  warna_garis?: string | null;
  warna_area?: string | null;
  ketebalan_garis?: number | null;
  opasitas_area?: number | null;
  centerline_geojson?: MapElementGeometry | null;
  lebar_jalan_m?: number | null;
  warna_garis_tengah?: string | null;
  ketebalan_garis_tengah?: number | null;
  jenis_garis_tengah?: string | null;
  kapasitas_smp_jam?: number | null;
  jenis_garis?: string | null;
  ujung_garis?: string | null;
  kategori_bidang?: string | null;
  nomor_bidang?: string | null;
  pemilik_nama?: string | null;
  riwayat_kepemilikan?: Array<{ keterangan?: string; tanggal?: string; pemilik?: string }> | null;
  atribut_bidang?: Record<string, unknown> | null;
  kapasitas_nilai?: number | null;
  kapasitas_satuan?: string | null;
};
export type MapBuilding = {
  id: string;
  kode_bangunan: string;
  alamat?: string | null;
  rt?: string | null;
  rw?: string | null;
  dusun?: string | null;
  bentuk_geojson: BuildingGeometry;
  status_verifikasi: string;
  layer_id?: string | null;
  blok_id?: string | null;
  warna_garis?: string | null;
  warna_area?: string | null;
  ketebalan_garis?: number | null;
  opasitas_area?: number | null;
  jenis_bangunan?: string | null;
  nama_bangunan?: string | null;
  fungsi_bangunan?: string | null;
  pemilik_nama?: string | null;
  kapasitas_nilai?: number | null;
  kapasitas_satuan?: string | null;
  detail_bangunan?: Record<string, unknown> | null;
  riwayat_kepemilikan?: Array<{ keterangan?: string; tanggal?: string; pemilik?: string }> | null;
};
export type ElementVisibility = Record<MapElementKind, boolean>;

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



export type FeatureDrawConfig = {
  kind: MapElementKind;
  layerId: string;
  geometryType: "LineString" | "Polygon" | "Point";
  smooth: boolean;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  fillOpacity: number;
  roadNetworkSnap?: boolean;
  roadSnapDistancePx?: number;
  snapping?: boolean;
  snapDistancePx?: number;
  hideFirstVertex?: boolean;
  finishOn?: "dblclick";
};

export type RoadMaintenanceMapSegment = {
  id: string;
  jenis_kebutuhan: "pemeliharaan" | "pembangunan";
  status: "direncanakan" | "dalam_pengerjaan" | "selesai";
  warna?: string | null;
  garis_geojson: { type: "LineString"; coordinates: number[][] };
};

export type RoadNetworkNode = {
  id: string;
  posisi_geojson: { type: "Point"; coordinates: number[] };
  jenis_node: "ujung" | "simpang";
  jumlah_ruas: number;
};

type MapHouseholdTerritory = { dusun: string | null; rt: string | null; rw: string | null };
export type MapDrawingConstraint = {
  distanceM: number | null;
  angleDeg: number | null;
  direction: 1 | -1;
};
export type MapDrawingMeasurement = {
  distanceM: number | null;
  angleDeg: number | null;
  suggestion: string | null;
};

type Props = {
  buildings: MapBuilding[];
  elements: MapElement[];
  layers: MapLayer[];
  lockedLayerIds?: string[];
  roadNetworkNodes?: RoadNetworkNode[];
  roadMaintenanceSegments?: RoadMaintenanceMapSegment[];
  elementVisibility: ElementVisibility;
  hideHouseIcons?: boolean;
  elementSelectionMode?: boolean;
  bulkDeleteSelectionMode?: boolean;
  onAreaSelect?: (buildingIds: string[], elementIds: string[]) => void;
  selectedBuildingId: string | null;
  selectedBuildingIds: string[];
  movingBuildingId: string | null;
  geometryEditMode?: boolean;
  mergePreviewGeometry?: BuildingGeometry | null;
  linkedBuildingIds?: string[];
  buildingFillOpacity?: number;
  buildingStrokeColor?: string;
  buildingStrokeWeight?: number;
  highlightedBuildingIds?: string[];
  highlightedBuildingColor?: string;
  highlightedBuildingStrokeColor?: string;
  highlightedBuildingFillOpacity?: number;
  focusBuildingIds?: string[];
  focusSignal?: number;
  householdHeads: Record<string, string[]>;
  householdTerritories?: Record<string, MapHouseholdTerritory[]>;
  draggingHouseholdId: string | null;
  onHouseholdDrop: (buildingId: string | null, householdId: string) => void;
  selectedElementId: string | null;
  selectedElementIds: string[];
  initialCenter: [number, number];
  locationPickerMode?: boolean;
  locationPickerPoint?: [number, number] | null;
  onMapLocationPick?: (coordinate: [number, number]) => void;
  baseLayer: "satellite" | "streets" | "mapbox-satellite";
  bhumiParcelVisible?: boolean;
  bhumiParcelOpacity?: number;
  onBhumiParcelStatusChange?: (status: "idle" | "loading" | "loaded" | "error") => void;
  bigAdminBoundariesVisible?: boolean;
  bigAdminBoundariesOpacity?: number;
  onBigAdminBoundariesStatusChange?: (status: "idle" | "loading" | "loaded" | "error") => void;
  drawSignal: number;
  rectangleDrawSignal: number;
  drawingTool: "Polygon" | "Rectangle" | null;
  drawingConstraint?: MapDrawingConstraint | null;
  onDrawingMeasurementChange?: (measurement: MapDrawingMeasurement | null) => void;
  onDrawingConstraintConsumed?: () => void;
  cancelSignal: number;
  featureDrawSignal: number;
  undoSignal: number;
  smoothCurves: boolean;
  featureDrawConfig: FeatureDrawConfig | null;
  onDrawingStateChange: (active: boolean, shape: string | null) => void;
  onExitDrawingTool: () => void;
  onDrawVertexCountChange: (count: number) => void;
  pendingGeometry: PolygonGeometry | null;
  pendingFeatureGeometry: MapElementGeometry | null;
  pendingRoadPreview?: {
    leftBoundary: MapElementGeometry;
    rightBoundary: MapElementGeometry;
    centerline: MapElementGeometry;
    edgeColor: string;
    fillColor: string;
    edgeWidth: number;
    centerlineColor: string;
    centerlineWidth: number;
    centerlinePattern: string;
    lineCap: "bulat" | "datar";
    returnRoad?: {
      polygon: MapElementGeometry;
      leftBoundary: MapElementGeometry;
      rightBoundary: MapElementGeometry;
      centerline: MapElementGeometry;
    } | null;
  } | null;
  editingBuildingId: string | null;
  editedBuildingGeometry?: BuildingGeometry | null;
  editingElementId: string | null;
  editedFeatureGeometry?: MapElementGeometry | null;
  roadCutTargetId?: string | null;
  onRoadCutPoint?: (roadId: string, coordinate: [number, number]) => void;
  junctionCornerPickMode?: boolean;
  junctionCornerPickPoints?: [number, number][];
  onJunctionCornerPick?: (roadId: string, coordinate: [number, number]) => void;
  junctionFlarePickMode?: boolean;
  junctionFlarePickPoint?: [number, number] | null;
  onJunctionFlarePointPick?: (roadId: string, coordinate: [number, number]) => void;
  roadSplitPreview?: {
    firstPolygon: PolygonGeometry | MultiPolygonGeometry;
    secondPolygon: PolygonGeometry | MultiPolygonGeometry;
    firstCenterline: { type: "LineString"; coordinates: number[][] };
    secondCenterline: { type: "LineString"; coordinates: number[][] };
    cutPoint: number[];
  } | null;
  onSelectBuilding: (id: string, shiftKey?: boolean) => void;
  onClearSelection: () => void;
  onSelectElement: (id: string, shiftKey?: boolean) => void;
  onPolygonCreated: (geometry: PolygonGeometry) => void;
  onPolygonEdited: (id: string, geometry: BuildingGeometry) => void;
  onFeatureCreated: (kind: MapElementKind, geometry: MapElementGeometry) => void;
  onFeatureEdited: (id: string, geometry: MapElementGeometry) => void;
};

type GeomanDrawInstance = {
  _removeLastVertex?: () => void;
  _markers?: L.Marker[];
  _hintMarker?: L.Marker;
  _layer?: L.Polyline;
  enabled?: () => boolean;
};
type GeomanMap = L.Map & {
  pm?: {
    enableDraw: (shape: string, options?: Record<string, unknown>) => void;
    disableDraw: () => void;
    setGlobalOptions?: (options: Record<string, unknown>) => void;
    Draw?: Record<string, GeomanDrawInstance>;
  };
};
type GeomanLayer = L.Layer & {
  pm?: {
    enable: (options?: Record<string, unknown>) => void;
    disable: () => void;
    enabled?: () => boolean;
    enableLayerDrag?: () => void;
    disableLayerDrag?: () => void;
    layerDragEnabled?: () => boolean;
  };
  feature?: Feature<Geometry, { id?: string }>;
  toGeoJSON?: () => Feature<Geometry> | { type: string; features?: Feature<Geometry>[] };
  eachLayer?: (callback: (layer: L.Layer) => void) => void;
};

const elementStyle: Record<MapElementKind, { color: string; fillColor: string }> = {
  jalan: { color: "#d2a34b", fillColor: "#d2a34b" },
  sungai: { color: "#2588c7", fillColor: "#54b4e7" },
  perkebunan: { color: "#4f9b59", fillColor: "#79bc70" },
  batas_tanah: { color: "#d46c42", fillColor: "#ef9b63" },
  titik_lokasi: { color: "#8b5bb7", fillColor: "#a87ccc" },
  lainnya: { color: "#64748b", fillColor: "#94a3b8" },
};

function getGeometryParts(value: unknown): Geometry[] {
  if (!value || typeof value !== "object") return [];
  const item = value as { type?: string; geometry?: Geometry | null; features?: unknown[] };
  if (item.type === "FeatureCollection" && Array.isArray(item.features)) {
    return item.features.flatMap((feature) => getGeometryParts(feature));
  }
  if (item.type === "Feature" && item.geometry) return getGeometryParts(item.geometry);
  if (
    item.type === "Polygon" ||
    item.type === "MultiPolygon" ||
    item.type === "LineString" ||
    item.type === "MultiLineString" ||
    item.type === "Point" ||
    item.type === "MultiPoint"
  ) {
    return [item as Geometry];
  }
  return [];
}

function pointInRing(longitude: number, latitude: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i] ?? [];
    const [xj, yj] = ring[j] ?? [];
    const intersects = (yi > latitude) !== (yj > latitude) &&
      longitude < ((xj - xi) * (latitude - yi)) / ((yj - yi) || Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function buildingContainsPoint(geometry: BuildingGeometry, longitude: number, latitude: number) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some((polygon) => {
    const [outer, ...holes] = polygon;
    if (!outer || !pointInRing(longitude, latitude, outer)) return false;
    return !holes.some((hole) => pointInRing(longitude, latitude, hole));
  });
}

function readBuildingGeometry(layer: GeomanLayer): BuildingGeometry | null {
  const parts = getGeometryParts(layer.toGeoJSON?.());
  const polygons: number[][][][] = [];
  for (const part of parts) {
    if (part.type === "Polygon") polygons.push(part.coordinates as number[][][]);
    if (part.type === "MultiPolygon") polygons.push(...(part.coordinates as number[][][][]));
  }
  if (polygons.length === 0) return null;
  return polygons.length === 1
    ? { type: "Polygon", coordinates: polygons[0] }
    : { type: "MultiPolygon", coordinates: polygons };
}

function smoothPath(points: number[][], closed: boolean, samples = 5): number[][] {
  if (points.length < (closed ? 4 : 3)) return points;
  const source = closed ? points.slice(0, -1) : points;
  if (source.length < (closed ? 3 : 3)) return points;
  const output: number[][] = [];
  const segmentCount = closed ? source.length : source.length - 1;

  const pointAt = (index: number) => {
    if (closed) return source[(index + source.length) % source.length];
    return source[Math.max(0, Math.min(source.length - 1, index))];
  };

  for (let i = 0; i < segmentCount; i += 1) {
    const p0 = pointAt(i - 1);
    const p1 = pointAt(i);
    const p2 = pointAt(i + 1);
    const p3 = pointAt(i + 2);
    for (let step = 0; step < samples; step += 1) {
      const t = step / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      output.push(p1.map((coordinate, axis) => {
        const a = p0[axis] ?? coordinate;
        const b = p1[axis] ?? coordinate;
        const c = p2[axis] ?? coordinate;
        const d = p3[axis] ?? coordinate;
        return 0.5 * (
          2 * b +
          (-a + c) * t +
          (2 * a - 5 * b + 4 * c - d) * t2 +
          (-a + 3 * b - 3 * c + d) * t3
        );
      }));
    }
  }
  if (!closed) output.push(source[source.length - 1]);
  else if (output.length) output.push([...output[0]]);
  return output;
}

function smoothGeometry(geometry: MapElementGeometry): MapElementGeometry {
  if (geometry.type === "LineString") {
    return { ...geometry, coordinates: smoothPath(geometry.coordinates, false) };
  }
  if (geometry.type === "Polygon") {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map((ring) => smoothPath(ring, true)),
    };
  }
  return geometry;
}

function readElementGeometry(layer: GeomanLayer | null, geometryType: "LineString" | "Polygon" | "Point"): MapElementGeometry | null {
  const parts = getGeometryParts(layer?.toGeoJSON?.());
  if (geometryType === "Point") {
    const points: number[][] = [];
    parts.forEach((part) => {
      if (part.type === "Point") points.push(part.coordinates as number[]);
      if (part.type === "MultiPoint") points.push(...(part.coordinates as number[][]));
    });
    if (points.length === 0) return null;
    return points.length === 1
      ? { type: "Point", coordinates: points[0] }
      : { type: "MultiPoint", coordinates: points };
  }
  if (geometryType === "LineString") {
    const lines: number[][][] = [];
    parts.forEach((part) => {
      if (part.type === "LineString") lines.push(part.coordinates as number[][]);
      if (part.type === "MultiLineString") lines.push(...(part.coordinates as number[][][]));
    });
    if (lines.length === 0) return null;
    return lines.length === 1
      ? { type: "LineString", coordinates: lines[0] }
      : { type: "MultiLineString", coordinates: lines };
  }
  const polygons: number[][][][] = [];
  parts.forEach((part) => {
    if (part.type === "Polygon") polygons.push(part.coordinates as number[][][]);
    if (part.type === "MultiPolygon") polygons.push(...(part.coordinates as number[][][][]));
  });
  if (polygons.length === 0) return null;
  return polygons.length === 1
    ? { type: "Polygon", coordinates: polygons[0] }
    : { type: "MultiPolygon", coordinates: polygons };
}

type CopernicusDemMetadata = {
  bounds: { west: number; south: number; east: number; north: number };
  village_elevation_m: { minimum: number; maximum: number };
};

function VillageBoundaryLayer() {
  const map = useMap();

  useEffect(() => {
    // Reference layers disabled until new village files are configured.
    if (!process.env.NEXT_PUBLIC_VILLAGE_REFERENCE_READY) return;
    const boundaryPaneName = "bj-village-boundary";
    const boundaryPane = map.getPane(boundaryPaneName) ?? map.createPane(boundaryPaneName);
    boundaryPane.style.zIndex = "560";
    boundaryPane.style.pointerEvents = "none";

    // Terrain overlays sit above the basemap but below houses and editable map features.
    const terrainPaneName = "bj-topography";
    const terrainPane = map.getPane(terrainPaneName) ?? map.createPane(terrainPaneName);
    terrainPane.style.zIndex = "350";
    terrainPane.style.pointerEvents = "none";

    const controller = new AbortController();
    let boundaryGroup: L.LayerGroup | null = null;
    let layerControl: L.Control.Layers | null = null;
    let hillshadeLayer: L.ImageOverlay | null = null;
    let elevationLayer: L.ImageOverlay | null = null;
    let elevationLegend: L.Control | null = null;
    let handleOverlayAdd: ((event: L.LayersControlEvent) => void) | null = null;
    let handleOverlayRemove: ((event: L.LayersControlEvent) => void) | null = null;
    let disposed = false;

    Promise.all([
      fetch("/geo/batas-administrasi-bandar-jaya.geojson", {
        signal: controller.signal,
        cache: "force-cache",
      }),
      fetch("/geo/copernicus-glo30-bandar-jaya.json", {
        signal: controller.signal,
        cache: "force-cache",
      }),
    ])
      .then(async ([boundaryResponse, metadataResponse]) => {
        if (!boundaryResponse.ok) {
          throw new Error("Gagal memuat batas administrasi Sukarami.");
        }
        if (!metadataResponse.ok) {
          throw new Error("Gagal memuat metadata topografi Copernicus DEM.");
        }
        const [geojson, metadata] = await Promise.all([
          boundaryResponse.json(),
          metadataResponse.json() as Promise<CopernicusDemMetadata>,
        ]);
        return { geojson, metadata };
      })
      .then(({ geojson, metadata }) => {
        if (disposed) return;

        // A white casing keeps the administrative line readable on both
        // street and satellite basemaps. The layer is deliberately read-only.
        const casingLayer = L.geoJSON(geojson, {
          pane: boundaryPaneName,
          interactive: false,
          style: {
            color: "#ffffff",
            weight: 5,
            opacity: 0.92,
            fill: false,
            lineCap: "round",
            lineJoin: "round",
          },
        });

        const boundaryLayer = L.geoJSON(geojson, {
          pane: boundaryPaneName,
          interactive: false,
          style: {
            color: "#a32845",
            weight: 2.6,
            opacity: 1,
            fill: false,
            dashArray: "9 6",
            lineCap: "round",
            lineJoin: "round",
          },
        });

        boundaryGroup = L.layerGroup([casingLayer, boundaryLayer]).addTo(map);

        const imageBounds = L.latLngBounds(
          [metadata.bounds.south, metadata.bounds.west],
          [metadata.bounds.north, metadata.bounds.east],
        );
        hillshadeLayer = L.imageOverlay(
          "/geo/copernicus-glo30-bandar-jaya-hillshade.png",
          imageBounds,
          { pane: terrainPaneName, opacity: 0.92, interactive: false },
        );
        elevationLayer = L.imageOverlay(
          "/geo/copernicus-glo30-bandar-jaya-elevation.png",
          imageBounds,
          { pane: terrainPaneName, opacity: 0.92, interactive: false },
        );

        const minimumElevation = metadata.village_elevation_m.minimum.toLocaleString("id-ID", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
        const maximumElevation = metadata.village_elevation_m.maximum.toLocaleString("id-ID", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });

        const legendControl = new L.Control({ position: "bottomleft" });
        legendControl.onAdd = () => {
          const container = L.DomUtil.create("div", "bj-dem-elevation-legend");
          container.style.cssText =
            "min-width:156px;padding:9px 11px;border-radius:10px;background:rgba(255,255,255,.94);box-shadow:0 1px 8px rgba(15,23,42,.2);color:#1f2937;font:11px/1.35 Arial,sans-serif;";
          const title = L.DomUtil.create("strong", "", container);
          title.textContent = "Elevasi permukaan";
          title.style.display = "block";
          title.style.marginBottom = "6px";
          const gradient = L.DomUtil.create("div", "", container);
          gradient.style.cssText =
            "height:9px;border-radius:999px;background:linear-gradient(90deg,#23694e 0%,#6e9e66 25%,#cfcc84 50%,#be8f5b 75%,#785344 100%);";
          const labels = L.DomUtil.create("div", "", container);
          labels.style.cssText =
            "display:flex;justify-content:space-between;gap:12px;margin-top:5px;font-variant-numeric:tabular-nums;";
          const low = L.DomUtil.create("span", "", labels);
          low.textContent = minimumElevation + " m";
          const high = L.DomUtil.create("span", "", labels);
          high.textContent = maximumElevation + " m";
          L.DomEvent.disableClickPropagation(container);
          L.DomEvent.disableScrollPropagation(container);
          return container;
        };
        elevationLegend = legendControl;

        const copernicusAttribution =
          '<a href="https://registry.opendata.aws/copernicus-dem/" target="_blank" rel="noreferrer">Copernicus DEM GLO-30 Public</a>';
        map.attributionControl?.addAttribution(copernicusAttribution);

        handleOverlayAdd = (event) => {
          if (event.layer === elevationLayer) elevationLegend?.addTo(map);
        };
        handleOverlayRemove = (event) => {
          if (event.layer === elevationLayer) elevationLegend?.remove();
        };
        map.on("overlayadd", handleOverlayAdd);
        map.on("overlayremove", handleOverlayRemove);

        layerControl = L.control.layers(
          undefined,
          {
            "Batas Administrasi Desa": boundaryGroup,
            "Hillshade — Copernicus GLO-30": hillshadeLayer,
            "Elevasi Permukaan (DSM, ~30 m)": elevationLayer,
          },
          { collapsed: true, position: "topright" },
        ).addTo(map);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("[Peta Digital] Layer referensi gagal dimuat:", error);
      });

    return () => {
      disposed = true;
      controller.abort();
      if (handleOverlayAdd) map.off("overlayadd", handleOverlayAdd);
      if (handleOverlayRemove) map.off("overlayremove", handleOverlayRemove);
      layerControl?.remove();
      elevationLegend?.remove();
      map.attributionControl?.removeAttribution(
        '<a href="https://registry.opendata.aws/copernicus-dem/" target="_blank" rel="noreferrer">Copernicus DEM GLO-30 Public</a>',
      );
      boundaryGroup?.removeFrom(map);
      hillshadeLayer?.removeFrom(map);
      elevationLayer?.removeFrom(map);
    };
  }, [map]);

  return null;
}

function MapLayers({
  buildings,
  elements,
  layers,
  lockedLayerIds = [],
  roadNetworkNodes = [],
  elementVisibility,
  hideHouseIcons = false,
  elementSelectionMode = false,
  bulkDeleteSelectionMode = false,
  onAreaSelect,
  selectedBuildingId,
  selectedBuildingIds,
  movingBuildingId,
  geometryEditMode = false,
  mergePreviewGeometry,
  linkedBuildingIds = [],
  buildingFillOpacity,
  buildingStrokeColor,
  buildingStrokeWeight,
  highlightedBuildingIds = [],
  highlightedBuildingColor,
  highlightedBuildingStrokeColor,
  highlightedBuildingFillOpacity,
  householdHeads,
  householdTerritories = {},
  draggingHouseholdId,
  onHouseholdDrop,
  selectedElementId,
  selectedElementIds,
  initialCenter,
  drawSignal,
  rectangleDrawSignal,
  drawingTool,
  drawingConstraint,
  onDrawingMeasurementChange,
  onDrawingConstraintConsumed,
  cancelSignal,
  featureDrawSignal,
  undoSignal,
  smoothCurves,
  featureDrawConfig,
  onDrawingStateChange,
  onExitDrawingTool,
  onDrawVertexCountChange,
  pendingGeometry,
  pendingFeatureGeometry,
  pendingRoadPreview,
  editingBuildingId,
  editedBuildingGeometry,
  editingElementId,
  editedFeatureGeometry,
  roadCutTargetId,
  onRoadCutPoint,
  junctionCornerPickMode = false,
  junctionCornerPickPoints = [],
  onJunctionCornerPick,
  junctionFlarePickMode = false,
  junctionFlarePickPoint = null,
  onJunctionFlarePointPick,
  onSelectBuilding,
  onClearSelection,
  onSelectElement,
  onPolygonCreated,
  onPolygonEdited,
  onFeatureCreated,
  onFeatureEdited,
}: Omit<Props, "baseLayer">) {
  const map = useMap();
  const featureGroupRef = useRef<L.FeatureGroup | null>(null);
  const buildingLayersRef = useRef(new Map<string, L.GeoJSON>());
  const elementLayersRef = useRef(new Map<string, L.GeoJSON>());
  const roadSnapLayersRef = useRef(new Map<string, L.Polyline[]>());
  const linkedMarkersRef = useRef(new Map<string, L.Marker>());
  // Geoman emits a click after pointer-up; suppress that one click so a completed
  // drag does not toggle the active polygon out of the editor selection.
  const suppressBuildingClickUntilRef = useRef(new Map<string, number>());
  const selectedRoadVertexElementIdRef = useRef<string | null>(null);
  const selectedRoadVertexIndexesRef = useRef<number[]>([]);
  const suppressRoadVertexClickUntilRef = useRef(0);
  const lastDrawSignal = useRef(0);
  const lastRectangleDrawSignal = useRef(0);
  const lastCancelSignal = useRef(0);
  const lastFeatureDrawSignal = useRef(0);
  const lastUndoSignal = useRef(0);
  const activeDrawShapeRef = useRef<string | null>(null);
  const rectangleCancelRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = map.getContainer();
    const previousCursor = container.style.cursor;
    if (junctionCornerPickMode || junctionFlarePickMode) container.style.cursor = "crosshair";
    return () => { container.style.cursor = previousCursor; };
  }, [junctionCornerPickMode, junctionFlarePickMode, map]);

  useEffect(() => {
    const markers = L.layerGroup().addTo(map);
    junctionCornerPickPoints.forEach(([longitude, latitude], index) => {
      L.circleMarker([latitude, longitude], {
        radius: 7, color: "#ffffff", weight: 2, fillColor: "#2453e6", fillOpacity: 1,
        interactive: false, pane: "markerPane",
      }).addTo(markers).bindTooltip(String(index + 1), { permanent: true, direction: "top", className: "bj-popmap-junction-corner-marker", opacity: 1 });
    });
    return () => { markers.removeFrom(map); };
  }, [junctionCornerPickPoints, map]);

  useEffect(() => {
    if (!junctionFlarePickPoint) return;
    const marker = L.circleMarker([junctionFlarePickPoint[1], junctionFlarePickPoint[0]], {
      radius: 8, color: "#ffffff", weight: 2, fillColor: "#e87922", fillOpacity: 1,
      interactive: false, pane: "markerPane",
    }).addTo(map);
    marker.bindTooltip("Tepi simpang", { permanent: true, direction: "top", className: "bj-popmap-junction-corner-marker", opacity: 1 });
    return () => { marker.removeFrom(map); };
  }, [junctionFlarePickPoint, map]);

  useEffect(() => {
    if (!junctionCornerPickMode || !selectedElementId || !onJunctionCornerPick) return;
    const road = elements.find((element) => element.id === selectedElementId && element.jenis_fitur === "jalan");
    if (!road) return;
    const geometry = road.bentuk_geojson;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates]
      : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    const handles = L.layerGroup().addTo(map);
    let index = 0;
    polygons.forEach((polygon) => polygon.forEach((ring) => {
      const vertices = ring.slice(0, -1);
      vertices.forEach((coordinate, vertexIndex) => {
      const previous = vertices[(vertexIndex - 1 + vertices.length) % vertices.length];
      const next = vertices[(vertexIndex + 1) % vertices.length];
      const scaleX = 111320 * Math.cos(coordinate[1] * Math.PI / 180);
      const incoming = [(coordinate[0] - previous[0]) * scaleX, (coordinate[1] - previous[1]) * 110574];
      const outgoing = [(next[0] - coordinate[0]) * scaleX, (next[1] - coordinate[1]) * 110574];
      const incomingLength = Math.hypot(incoming[0], incoming[1]);
      const outgoingLength = Math.hypot(outgoing[0], outgoing[1]);
      if (incomingLength < 0.01 || outgoingLength < 0.01) return;
      const cosine = Math.max(-1, Math.min(1, (incoming[0] * outgoing[0] + incoming[1] * outgoing[1]) / (incomingLength * outgoingLength)));
      if (Math.acos(cosine) * 180 / Math.PI < 28) return;
      const marker = L.circleMarker([coordinate[1], coordinate[0]], {
        radius: 5, color: "#ffffff", weight: 1.5, fillColor: "#2453e6", fillOpacity: 1,
        pane: "markerPane", bubblingMouseEvents: false,
      }).addTo(handles);
      marker.bindTooltip("Sudut " + (++index), { direction: "top", className: "bj-popmap-junction-corner-marker" });
      marker.on("click", (event) => {
        L.DomEvent.stopPropagation(event);
        onJunctionCornerPick(road.id, [coordinate[0], coordinate[1]]);
      });
      });
    }));
    return () => { handles.removeFrom(map); };
  }, [elements, junctionCornerPickMode, map, onJunctionCornerPick, selectedElementId]);

  useEffect(() => {
    if (!bulkDeleteSelectionMode) return;
    const container = map.getContainer();
    const previousCursor = container.style.cursor;
    const draggingWasEnabled = Boolean(map.dragging?.enabled());
    let startLatLng: L.LatLng | null = null;
    let startPoint: L.Point | null = null;
    let selectionBox: L.Rectangle | null = null;
    let moved = false;
    let activePointerId: number | null = null;

    map.dragging?.disable();
    container.style.cursor = "crosshair";

    const shouldIgnoreTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return Boolean(target.closest(
        "button,input,select,textarea,a,[role=button],.leaflet-control,.leaflet-interactive," +
        "[data-map-overlay=true],.bj-popmap-map-selection,.bj-popmap-kml-panel," +
        ".bj-popmap-road-statistics,.bj-popmap-demographic-panel,.bj-popmap-administration-panel"
      ));
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || shouldIgnoreTarget(event.target)) return;
      const rect = container.getBoundingClientRect();
      startPoint = L.point(event.clientX - rect.left, event.clientY - rect.top);
      startLatLng = map.containerPointToLatLng(startPoint);
      activePointerId = event.pointerId;
      moved = false;
      try { container.setPointerCapture(event.pointerId); } catch { /* optional pointer capture */ }
      event.preventDefault();
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!startPoint || !startLatLng || activePointerId !== event.pointerId) return;
      const rect = container.getBoundingClientRect();
      const currentPoint = L.point(event.clientX - rect.left, event.clientY - rect.top);
      if (startPoint.distanceTo(currentPoint) < 6) return;
      moved = true;
      const currentLatLng = map.containerPointToLatLng(currentPoint);
      const bounds = L.latLngBounds(startLatLng, currentLatLng);
      if (!selectionBox) {
        selectionBox = L.rectangle(bounds, {
          color: "#2563eb",
          weight: 1.5,
          dashArray: "6 4",
          fillColor: "#60a5fa",
          fillOpacity: 0.13,
          interactive: false,
        }).addTo(map);
      } else {
        selectionBox.setBounds(bounds);
      }
      event.preventDefault();
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (activePointerId !== null && event.pointerId !== activePointerId) return;
      if (moved && selectionBox) {
        const bounds = selectionBox.getBounds();
        const buildingIds: string[] = [];
        const elementIds: string[] = [];
        buildingLayersRef.current.forEach((layer, id) => {
          const featureBounds = layer.getBounds();
          if (featureBounds.isValid() && bounds.intersects(featureBounds)) buildingIds.push(id);
        });
        elementLayersRef.current.forEach((layer, id) => {
          const featureBounds = layer.getBounds();
          if (featureBounds.isValid() && bounds.intersects(featureBounds)) elementIds.push(id);
        });
        onAreaSelect?.(buildingIds, elementIds);
      }
      selectionBox?.remove();
      selectionBox = null;
      startLatLng = null;
      startPoint = null;
      activePointerId = null;
      moved = false;
    };

    container.addEventListener("pointerdown", handlePointerDown);
    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("pointerup", handlePointerUp);
    container.addEventListener("pointercancel", handlePointerUp);
    return () => {
      container.removeEventListener("pointerdown", handlePointerDown);
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerup", handlePointerUp);
      container.removeEventListener("pointercancel", handlePointerUp);
      selectionBox?.remove();
      container.style.cursor = previousCursor;
      if (draggingWasEnabled) map.dragging?.enable();
    };
  }, [bulkDeleteSelectionMode, map, onAreaSelect]);

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    const group = L.featureGroup().addTo(map);
    const buildingLayers = buildingLayersRef.current;
    featureGroupRef.current = group;
    map.setView(initialCenter, 17);
    return () => {
      group.removeFrom(map);
      featureGroupRef.current = null;
      buildingLayers.clear();
    };
  }, [initialCenter, map]);

  useEffect(() => {
    if (pendingFeatureGeometry?.type !== "Point") return;
    const [longitude, latitude] = pendingFeatureGeometry.coordinates;
    map.setView([latitude, longitude], Math.max(map.getZoom(), 19), { animate: true });
  }, [map, pendingFeatureGeometry]);

  useEffect(() => {
    const group = featureGroupRef.current;
    if (!group) return;
    roadSnapLayersRef.current.forEach((roadLayers) => roadLayers.forEach((layer) => map.removeLayer(layer)));
    roadSnapLayersRef.current.clear();
    group.clearLayers();
    buildingLayersRef.current.clear();
    elementLayersRef.current.clear();
    linkedMarkersRef.current.clear();

    const orderedLayers = [...layers].sort((left, right) => left.urutan - right.urutan);
    const lockedLayerIdSet = new Set(lockedLayerIds);
    const layerPaneNames = new Map<string, string>();
    const registeredHousePaneName = "bj-registered-house-buildings";
    const registeredHousePane = map.getPane(registeredHousePaneName) ?? map.createPane(registeredHousePaneName);
    // Registered BJ house polygons sit above every configurable map layer,
    // while the marker, tooltip, popup, and editor panes remain visible above them.
    registeredHousePane.style.zIndex = "590";
    registeredHousePane.style.pointerEvents = "auto";
    orderedLayers.forEach((layerConfig, index) => {
      const paneName = "bj-layer-" + layerConfig.id.replace(/[^a-z0-9-]/gi, "");
      const pane = map.getPane(paneName) ?? map.createPane(paneName);
      // Reserve the top vector layer slot for registered BJ houses so changing
      // layer order can never place roads or thematic polygons over them.
      pane.style.zIndex = String(layerConfig.jenis_fitur === "rumah" ? 405 : Math.min(580, 410 + index * 5));
      pane.style.pointerEvents = lockedLayerIdSet.has(layerConfig.id) ? "none" : "auto";
      layerPaneNames.set(layerConfig.id, paneName);
    });
    const houseLayerConfig = layers.find((item) => item.jenis_fitur === "rumah");
    // Draft geometry is the render source while an object is being edited. This
    // prevents a React/Leaflet refresh from restoring the pre-edit database shape.
    const displayElements = elements.map((element) => {
      if (element.id !== editingElementId || !editedFeatureGeometry) return element;
      if (element.jenis_fitur === "jalan" && element.centerline_geojson && editedFeatureGeometry.type === "LineString") {
        const roadLayer = layers.find((item) => item.id === element.layer_id);
        const widthMeters = element.lebar_jalan_m ?? roadLayer?.lebar_jalan_m ?? 4;
        try {
          const corridor = createRoadCorridor(editedFeatureGeometry.coordinates, widthMeters);
          return { ...element, bentuk_geojson: corridor.polygon, centerline_geojson: corridor.centerline };
        } catch {
          return { ...element, centerline_geojson: editedFeatureGeometry };
        }
      }
      return { ...element, bentuk_geojson: editedFeatureGeometry };
    });

    buildings.forEach((building) => {
      if (!isRenderableBuildingGeometry(building.bentuk_geojson)) return;
      // BJ buildings always use the dedicated top pane and Rumah style.
      // A stale or incorrect layer_id must never send a house into the road pane.
      const buildingLayerConfig = houseLayerConfig;
      const buildingLayerId = building.layer_id ?? buildingLayerConfig?.id ?? "";
      // Generic map layer locks must not make registered houses unselectable;
      // house interaction is controlled by the dedicated house-block settings.
      const isLayerLocked = buildingLayerConfig?.jenis_fitur !== "rumah" && lockedLayerIdSet.has(buildingLayerId);
      const buildingPane = registeredHousePaneName;
      const feature: Feature<Geometry, { id: string }> = {
        type: "Feature",
        properties: { id: building.id },
        // Keep the live edited shape visible when this layer group is rebuilt after
        // React receives a Geoman edit/drag callback; DB data is refreshed only on Save.
        geometry: (
          building.id === editingBuildingId && editedBuildingGeometry
            ? editedBuildingGeometry
            : building.bentuk_geojson
        ) as Geometry,
      };
      const isSelected = selectedBuildingIds.includes(building.id) || building.id === selectedBuildingId;
      const linkedHeads = householdHeads[building.id] ?? [];
      const isLinked = linkedHeads.length > 0 || linkedBuildingIds.includes(building.id);
      const isHighlighted = highlightedBuildingIds.includes(building.id);
      const highlightStroke = highlightedBuildingStrokeColor ?? highlightedBuildingColor ?? "#7c3aed";
      const highlightFill = highlightedBuildingColor ?? "#7c3aed";
      const resolvedBuildingFillOpacity = Math.max(0, Math.min(1, Number(
        building.opasitas_area ?? buildingLayerConfig?.opasitas_area ?? buildingFillOpacity ?? 0.16
      )));
      const layer = L.geoJSON(feature, {
        snapIgnore: true,
        pane: buildingPane,
        // During thematic selection, house polygons are visual context only.
        // This lets the underlying thematic feature receive the map click.
        interactive: !elementSelectionMode && !isLayerLocked,
        pmIgnore: isLayerLocked,
        style: {
          // Block level styles are resolved before rendering; layer styles remain fallback.
          color: isSelected ? "#ffb000" : isHighlighted ? highlightStroke : building.warna_garis ?? buildingLayerConfig?.warna_garis ?? buildingStrokeColor ?? "#263238",
          weight: isSelected ? 5 : isHighlighted ? Math.max(buildingStrokeWeight ?? 3, 3) : building.ketebalan_garis ?? buildingLayerConfig?.ketebalan_garis ?? buildingStrokeWeight ?? 3,
          fillColor: isSelected ? "#ffcf40" : isHighlighted ? highlightFill : building.warna_area ?? buildingLayerConfig?.warna_area ?? "#36a77a",
          // Selection changes the outline, but never overrides layer transparency.
          fillOpacity: isHighlighted ? highlightedBuildingFillOpacity ?? 0.44 : resolvedBuildingFillOpacity,
          opacity: 1,
        },
        onEachFeature: (_feature, child) => {
          const editableLayer = child as GeomanLayer;
          editableLayer.feature = feature;
          const leafLayers: L.Layer[] = [];
          if (editableLayer.eachLayer) editableLayer.eachLayer((nested) => leafLayers.push(nested));
          if (leafLayers.length === 0) leafLayers.push(child);

          leafLayers.forEach((leaf) => {
            const path = leaf as GeomanLayer;
            leaf.on("click", (event) => {
              if (isLayerLocked) return;
              if (activeDrawShapeRef.current || drawingTool) return;
              const suppressUntil = suppressBuildingClickUntilRef.current.get(building.id) ?? 0;
              if (Date.now() < suppressUntil) {
                const nativeEvent = (event as L.LeafletMouseEvent).originalEvent;
                if (nativeEvent) {
                  L.DomEvent.stopPropagation(nativeEvent);
                  L.DomEvent.preventDefault(nativeEvent);
                }
                return;
              }
              if (isLinked && !hideHouseIcons && !geometryEditMode) return;
              L.DomEvent.stopPropagation(event);
              onSelectBuilding(building.id, geometryEditMode ? false : Boolean((event as L.LeafletMouseEvent).originalEvent?.shiftKey));
            });
            if (linkedHeads.length) {
              const tooltipContent = document.createElement("div");
              tooltipContent.className = "bj-popmap-map-household-tooltip";
              const marker = document.createElement("span");
              marker.className = "bj-popmap-map-household-tooltip__icon";
              marker.textContent = "⌖";
              const text = document.createElement("span");
              text.className = "bj-popmap-map-household-tooltip__text";
              const title = document.createElement("strong");
              title.textContent = "Kepala keluarga";
              const names = document.createElement("small");
              names.textContent = linkedHeads.join(" · ");
              text.append(title, names);

              const territories = householdTerritories[building.id] ?? [];
              const mapTerritory = [
                building.rt ? "RT " + building.rt : null,
                building.rw ? "RW " + building.rw : null,
                building.dusun ? "Dusun " + building.dusun : null,
              ].filter(Boolean);
              const linkedTerritoryLabels = territories.map((territory) => [
                territory.rt ? "RT " + territory.rt : null,
                territory.rw ? "RW " + territory.rw : null,
                territory.dusun ? "Dusun " + territory.dusun : null,
              ].filter(Boolean).join(" · ")).filter(Boolean);
              const territoryLabel = mapTerritory.length
                ? mapTerritory.join(" · ")
                : Array.from(new Set(linkedTerritoryLabels)).join(" / ");
              if (territoryLabel) {
                const region = document.createElement("small");
                region.textContent = territoryLabel;
                text.append(region);
              }
              tooltipContent.append(marker, text);
              (leaf as L.Layer & { bindTooltip?: (content: HTMLElement, options: L.TooltipOptions) => void })
                .bindTooltip?.(tooltipContent, { sticky: true, direction: "top", opacity: 1, className: "bj-popmap-map-household-tooltip-shell" });
            }
            const captureEditedGeometry = () => {
              const geometry = readBuildingGeometry(editableLayer);
              if (geometry) onPolygonEdited(building.id, geometry);
            };
            leaf.on("pm:edit", captureEditedGeometry);
            leaf.on("pm:markerdragend", captureEditedGeometry);
            path.feature = feature;
          });
        },
      });
      group.addLayer(layer);
      buildingLayersRef.current.set(building.id, layer);
      if (isLinked && !hideHouseIcons) {
        const bounds = layer.getBounds();
        if (bounds.isValid()) {
          const linkedMarker = L.marker(bounds.getCenter(), {
            // The house glyph uses Leaflet's dedicated DOM marker pane.
            pane: "markerPane",
            interactive: !elementSelectionMode && !isLayerLocked,
            bubblingMouseEvents: false,
            keyboard: false,
            riseOnHover: true,
            zIndexOffset: 1000,
            icon: L.divIcon({
              className: "bj-popmap-house-linked-marker-shell",
              html: "<span class='bj-popmap-house-linked-marker' aria-label='Rumah tertaut KK'><svg viewBox='0 0 24 24' aria-hidden='true' focusable='false'><path d='M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5M9.5 21v-6.5h5V21' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg><span class='bj-popmap-house-linked-marker__check' aria-hidden='true'>✓</span></span>",
              iconSize: [24, 24],
              iconAnchor: [12, 12],
            }),
          });
          linkedMarker.on("click", () => onSelectBuilding(building.id, false));
          group.addLayer(linkedMarker);
          linkedMarkersRef.current.set(building.id, linkedMarker);
        }
      }
    });

    // Road surfaces are unioned per layer/style so adjacent or crossing corridors
    // render as one continuous pavement without deleting the source road records.
    const roadSurfaceGroups = new Map<string, {
      layerId: string;
      features: Feature<import("geojson").Polygon | import("geojson").MultiPolygon>[];
      color: string;
      edgeColor: string;
      edgeWidth: number;
      opacity: number;
      order: number;
    }>();
    const allRoadSurfaceFeatures: Feature<import("geojson").Polygon | import("geojson").MultiPolygon>[] = [];
    let globalRoadEdge = { color: "#384b3d", width: 2.4, order: Number.NEGATIVE_INFINITY, pane: "overlayPane" };
    displayElements.forEach((element) => {
      if (element.jenis_fitur !== "jalan" || !element.centerline_geojson || !element.layer_id
        || !elementVisibility.jalan
        || (element.bentuk_geojson.type !== "Polygon" && element.bentuk_geojson.type !== "MultiPolygon")) return;
      const layerConfig = layers.find((item) => item.id === element.layer_id);
      const color = element.warna_area ?? layerConfig?.warna_area ?? elementStyle.jalan.fillColor;
      const edgeColor = element.warna_garis ?? layerConfig?.warna_garis ?? elementStyle.jalan.color;
      const edgeWidth = element.ketebalan_garis ?? layerConfig?.ketebalan_garis ?? 2;
      const opacity = element.opasitas_area ?? layerConfig?.opasitas_area ?? 0.78;
      const key = [element.layer_id, color, edgeColor, edgeWidth, opacity].join("|");
      const groupConfig = roadSurfaceGroups.get(key) ?? {
        layerId: element.layer_id,
        features: [],
        color,
        edgeColor,
        edgeWidth,
        opacity,
        order: layerConfig?.urutan ?? 0,
      };
      const roadSurfaceFeature: Feature<import("geojson").Polygon | import("geojson").MultiPolygon> = {
        type: "Feature",
        properties: {},
        geometry: element.bentuk_geojson as import("geojson").Polygon | import("geojson").MultiPolygon,
      };
      groupConfig.features.push(roadSurfaceFeature);
      allRoadSurfaceFeatures.push(roadSurfaceFeature);
      if ((layerConfig?.urutan ?? 0) >= globalRoadEdge.order) {
        globalRoadEdge = {
          color: edgeColor,
          width: edgeWidth,
          order: layerConfig?.urutan ?? 0,
          pane: layerConfig ? layerPaneNames.get(layerConfig.id) ?? "overlayPane" : "overlayPane",
        };
      }
      roadSurfaceGroups.set(key, groupConfig);
    });
    [...roadSurfaceGroups.values()].sort((a, b) => a.order - b.order).forEach((surface) => {
      const merged = surface.features.length === 1
        ? surface.features[0]
        : union({ type: "FeatureCollection", features: surface.features });
      if (!merged) return;
      const surfacePane = layerPaneNames.get(surface.layerId);
      group.addLayer(L.geoJSON(merged, {
        style: {
          pane: surfacePane,
          color: "transparent",
          weight: 0,
          opacity: 0,
          fillColor: surface.color,
          fillOpacity: surface.opacity,
          lineJoin: "round",
          lineCap: "round",
        },
        interactive: false,
        snapIgnore: true,
      } as L.GeoJSONOptions));
    });
    // Draw one outer casing around every connected road surface, regardless of
    // road class. This removes internal borders at wide-road/small-road junctions.
    if (allRoadSurfaceFeatures.length > 0) {
      const connectedSurface = allRoadSurfaceFeatures.length === 1
        ? allRoadSurfaceFeatures[0]
        : union({ type: "FeatureCollection", features: allRoadSurfaceFeatures });
      if (connectedSurface) group.addLayer(L.geoJSON(connectedSurface, {
        pane: globalRoadEdge.pane,
        style: {
          color: globalRoadEdge.color,
          weight: globalRoadEdge.width,
          opacity: 0.98,
          fillColor: globalRoadEdge.color,
          fillOpacity: 0,
          lineJoin: "round",
          lineCap: "round",
        },
        interactive: false,
        snapIgnore: true,
      } as L.GeoJSONOptions));
    }

    // Junction nodes remain in the topology database for snapping and network analysis,
    // but are deliberately not drawn as circles so connected road corridors look continuous.

    const orderedElements = [...displayElements].sort((left, right) => {
      const leftOrder = layers.find((item) => item.id === left.layer_id)?.urutan ?? 0;
      const rightOrder = layers.find((item) => item.id === right.layer_id)?.urutan ?? 0;
      return leftOrder - rightOrder;
    });
    orderedElements.forEach((element) => {
      if (!elementVisibility[element.jenis_fitur]) return;
      const isSelected = element.id === selectedElementId || selectedElementIds.includes(element.id);
      const layerConfig = layers.find((item) => item.id === element.layer_id);
      const isLayerLocked = lockedLayerIdSet.has(element.layer_id ?? "");
      const palette = {
        color: element.warna_garis ?? layerConfig?.warna_garis ?? elementStyle[element.jenis_fitur].color,
        fillColor: element.warna_area ?? layerConfig?.warna_area ?? elementStyle[element.jenis_fitur].fillColor,
      };
      const elementPane = layerConfig ? layerPaneNames.get(layerConfig.id) : undefined;
      const featureGeometryType = layerConfig?.tipe_geometri === "Text"
        ? "Point"
        : element.bentuk_geojson.type === "LineString" || element.bentuk_geojson.type === "MultiLineString"
          ? "LineString"
          : element.bentuk_geojson.type === "Point" || element.bentuk_geojson.type === "MultiPoint"
            ? "Point"
            : "Polygon";
      const feature: Feature<Geometry, { id: string; kind: MapElementKind }> = {
        type: "Feature",
        properties: { id: element.id, kind: element.jenis_fitur },
        geometry: element.bentuk_geojson as Geometry,
      };
      const isRoadNetworkElement = element.jenis_fitur === "jalan" && Boolean(element.centerline_geojson);
      const isRoadSplitTarget = roadCutTargetId === element.id && element.jenis_fitur === "jalan";
      const featureLayer = L.geoJSON(feature, {
        snapIgnore: true,
        pmIgnore: isLayerLocked,
        pane: elementPane,
        interactive: !isLayerLocked,
        style: {
          color: isSelected ? "#f2c35d" : isRoadSplitTarget ? "#2563eb" : isRoadNetworkElement ? "transparent" : palette.color,
          weight: isSelected ? 6 : isRoadSplitTarget ? 2.5 : isRoadNetworkElement ? 0 : element.ketebalan_garis ?? layerConfig?.ketebalan_garis ?? 4,
          fillColor: isSelected ? "#ffcf40" : isRoadSplitTarget ? "#60a5fa" : palette.fillColor,
          fillOpacity: isSelected ? 0.46 : isRoadSplitTarget ? 0.2 : isRoadNetworkElement ? 0.001 : element.opasitas_area ?? layerConfig?.opasitas_area ?? 0.28,
          opacity: isRoadSplitTarget ? 0.98 : (element.jenis_garis ?? layerConfig?.jenis_garis) === "tanpa" ? 0 : isSelected ? 1 : isRoadNetworkElement ? 0 : 1,
          dashArray: roadLineDashPattern(element.jenis_garis ?? layerConfig?.jenis_garis ?? (element.jenis_fitur === "batas_tanah" ? "putus_putus" : "menerus")),
          lineCap: (element.ujung_garis ?? layerConfig?.ujung_garis) === "bulat" ? "round" : "butt",
          lineJoin: "round",
        },
        pointToLayer: (_feature, latlng) => {
          if (layerConfig?.tipe_geometri === "Text") {
            const rawLabel = element.nama ?? element.keterangan ?? "Teks";
            const safeLabel = rawLabel.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
            const fontSize = Math.max(8, Math.min(48, Number(layerConfig.ukuran_teks ?? 13)));
            const fontWeight = layerConfig.tebal_teks ? 700 : 400;
            return L.marker(latlng, {
              // Text labels use the guaranteed DOM marker pane.
              pane: "markerPane",
              interactive: !isLayerLocked,
              pmIgnore: isLayerLocked,
              keyboard: false,
              bubblingMouseEvents: false,
              riseOnHover: true,
              icon: L.divIcon({
                className: "bj-popmap-text-label-shell",
                html: "<span style=\"display:inline-block;white-space:nowrap;color:" + palette.color + ";font-size:" + fontSize + "px;font-weight:" + fontWeight + ";text-shadow:0 1px 3px rgba(255,255,255,.95);\">" + safeLabel + "</span>",
                iconSize: [0, 0],
                iconAnchor: [0, 0],
              }),
            });
          }
          return L.circleMarker(latlng, {
            radius: isSelected ? 9 : 7,
            color: isSelected ? "#f2c35d" : palette.color,
            fillColor: isSelected ? "#f2c35d" : palette.fillColor,
            fillOpacity: 0.95,
            weight: 2,
            pane: elementPane,
            interactive: !isLayerLocked,
            pmIgnore: isLayerLocked,
          });
        },
      });
      featureLayer.eachLayer((child) => {
        child.on("click", (event) => {
          if (isLayerLocked) return;
          if (activeDrawShapeRef.current || drawingTool) return;
          L.DomEvent.stopPropagation(event);
          const clickEvent = event as L.LeafletMouseEvent;
          if (isRoadSplitTarget && onRoadCutPoint && clickEvent.latlng) {
            onRoadCutPoint(element.id, [clickEvent.latlng.lng, clickEvent.latlng.lat]);
            return;
          }
          if (junctionFlarePickMode && onJunctionFlarePointPick && element.jenis_fitur === "jalan" && clickEvent.latlng) {
            onJunctionFlarePointPick(element.id, [clickEvent.latlng.lng, clickEvent.latlng.lat]);
            return;
          }
          if (junctionCornerPickMode && onJunctionCornerPick && element.jenis_fitur === "jalan" && clickEvent.latlng) {
            onJunctionCornerPick(element.id, [clickEvent.latlng.lng, clickEvent.latlng.lat]);
            return;
          }
          onSelectElement(element.id, Boolean(clickEvent.originalEvent?.shiftKey));
        });
        const captureElementGeometry = () => {
          const geometry = readElementGeometry(featureLayer as unknown as GeomanLayer, featureGeometryType);
          if (geometry) onFeatureEdited(element.id, geometry);
        };
        child.on("pm:edit", captureElementGeometry);
        child.on("pm:markerdragend", captureElementGeometry);
      });
      group.addLayer(featureLayer);
      elementLayersRef.current.set(element.id, featureLayer);

      const centerline = element.centerline_geojson;
      const centerPatternName = element.jenis_garis_tengah ?? layerConfig?.jenis_garis_tengah ?? "putus_putus";
      const centerPattern = roadLineDashPattern(centerPatternName);
      if (element.jenis_fitur === "jalan" && centerline) {
        const centerCoordinates = centerline.type === "LineString"
          ? [centerline.coordinates]
          : centerline.type === "MultiLineString"
            ? centerline.coordinates
            : [];
        const roadCenterlineLayers: L.Polyline[] = [];
        centerCoordinates.forEach((coordinates) => {
          const snapLine = L.polyline(coordinates.map(([longitude, latitude]) => L.latLng(latitude, longitude)), {
            color: isSelected ? "#f2c35d" : element.warna_garis_tengah ?? layerConfig?.warna_garis_tengah ?? "#ffffff",
            weight: isSelected ? 4 : element.ketebalan_garis_tengah ?? layerConfig?.ketebalan_garis_tengah ?? 1.5,
            opacity: centerPatternName === "tanpa" ? 0 : 1,
            dashArray: centerPattern,
            lineCap: (element.ujung_garis ?? layerConfig?.ujung_garis) === "bulat" ? "round" : "butt",
            lineJoin: "round",
            pane: elementPane,
            interactive: !isLayerLocked,
            bubblingMouseEvents: false,
            snapIgnore: false,
            pmIgnore: isLayerLocked,
          } as L.PolylineOptions).addTo(map);
          snapLine.on("click", (event) => {
            if (isLayerLocked) return;
            if (activeDrawShapeRef.current || drawingTool) return;
            L.DomEvent.stopPropagation(event);
            if (roadCutTargetId === element.id && onRoadCutPoint) {
              onRoadCutPoint(element.id, [event.latlng.lng, event.latlng.lat]);
              return;
            }
            onSelectElement(element.id, Boolean(event.originalEvent?.shiftKey));
          });
          roadCenterlineLayers.push(snapLine);

          // Road centerlines use dedicated draggable vertex handles instead of
          // Geoman's single-vertex editor. Shift-click adds/removes vertices from
          // the selection; dragging any selected handle moves the whole selection.
          if (editingElementId === element.id && centerline.type === "LineString") {
            if (selectedRoadVertexElementIdRef.current !== element.id) {
              selectedRoadVertexElementIdRef.current = element.id;
              selectedRoadVertexIndexesRef.current = [];
            }
            let liveCoordinates = coordinates.map((point) => [point[0], point[1]]);
            let dragSnapshot: {
              startPixel: L.Point;
              coordinates: number[][];
              indexes: number[];
            } | null = null;
            const vertexMarkers: L.Marker[] = [];
            const makeVertexIcon = (selected: boolean) => L.divIcon({
              className: "bj-popmap-road-vertex-handle",
              html: "<span style=\"display:block;width:10px;height:10px;border:2px solid #fff;border-radius:50%;background:"
                + (selected ? "#f59e0b" : "#2563eb")
                + ";box-shadow:0 0 0 1px #172554,0 1px 5px rgba(0,0,0,.65);\"></span>",
              iconSize: [16, 16],
              iconAnchor: [8, 8],
            });
            const refreshVertexSelection = () => {
              vertexMarkers.forEach((vertexMarker, vertexIndex) => {
                vertexMarker.setIcon(makeVertexIcon(selectedRoadVertexIndexesRef.current.includes(vertexIndex)));
              });
            };

            coordinates.forEach(([longitude, latitude], vertexIndex) => {
              const vertexMarker = L.marker([latitude, longitude], {
                pane: "markerPane",
                draggable: true,
                keyboard: false,
                bubblingMouseEvents: false,
                riseOnHover: true,
                zIndexOffset: 2500,
                icon: makeVertexIcon(selectedRoadVertexIndexesRef.current.includes(vertexIndex)),
              });
              vertexMarker.on("click", (event) => {
                L.DomEvent.stopPropagation(event);
                if (Date.now() < suppressRoadVertexClickUntilRef.current) return;
                const originalEvent = (event as L.LeafletMouseEvent).originalEvent;
                const current = selectedRoadVertexIndexesRef.current;
                if (originalEvent?.shiftKey) {
                  selectedRoadVertexIndexesRef.current = current.includes(vertexIndex)
                    ? current.filter((index) => index !== vertexIndex)
                    : [...current, vertexIndex].sort((a, b) => a - b);
                } else {
                  selectedRoadVertexIndexesRef.current = [vertexIndex];
                }
                refreshVertexSelection();
              });
              vertexMarker.on("dragstart", () => {
                const current = selectedRoadVertexIndexesRef.current;
                const indexes = current.includes(vertexIndex) ? [...current] : [vertexIndex];
                selectedRoadVertexIndexesRef.current = indexes;
                refreshVertexSelection();
                dragSnapshot = {
                  startPixel: map.project(vertexMarker.getLatLng()),
                  coordinates: liveCoordinates.map((point) => [point[0], point[1]]),
                  indexes,
                };
              });
              vertexMarker.on("drag", () => {
                if (!dragSnapshot) return;
                const delta = map.project(vertexMarker.getLatLng()).subtract(dragSnapshot.startPixel);
                liveCoordinates = dragSnapshot.coordinates.map((point, pointIndex) => {
                  if (!dragSnapshot?.indexes.includes(pointIndex)) return [point[0], point[1]];
                  const origin = map.project(L.latLng(point[1], point[0]));
                  const moved = map.unproject(origin.add(delta));
                  return [moved.lng, moved.lat];
                });
                vertexMarkers.forEach((otherMarker, pointIndex) => {
                  if (pointIndex === vertexIndex) return;
                  const point = liveCoordinates[pointIndex];
                  otherMarker.setLatLng([point[1], point[0]]);
                });
                snapLine.setLatLngs(liveCoordinates.map(([lng, lat]) => [lat, lng]));
              });
              vertexMarker.on("dragend", () => {
                suppressRoadVertexClickUntilRef.current = Date.now() + 500;
                dragSnapshot = null;
                onFeatureEdited(element.id, {
                  type: "LineString",
                  coordinates: liveCoordinates.map((point) => [point[0], point[1]]),
                });
              });
              vertexMarkers.push(vertexMarker);
              group.addLayer(vertexMarker);
            });
          }
        });
        roadSnapLayersRef.current.set(element.id, roadCenterlineLayers);
      }
    });

    if (pendingGeometry) {
      const draftFeature: Feature<Geometry> = {
        type: "Feature",
        properties: {},
        geometry: pendingGeometry as Geometry,
      };
      group.addLayer(L.geoJSON(draftFeature, {
        style: { color: "#f59e0b", weight: 3, dashArray: "7 5", fillColor: "#fbbf24", fillOpacity: 0.22 },
      }));
    }

    if (pendingFeatureGeometry) {
      const draftFeature: Feature<Geometry> = {
        type: "Feature",
        properties: {},
        geometry: pendingFeatureGeometry as Geometry,
      };
      group.addLayer(L.geoJSON(draftFeature, {
        style: pendingRoadPreview ? {
          color: pendingRoadPreview.edgeColor,
          weight: pendingRoadPreview.edgeWidth,
          dashArray: undefined,
          fillColor: pendingRoadPreview.fillColor,
          fillOpacity: 0.78,
          lineJoin: "round",
        } : {
          color: "#f59e0b", weight: 4, dashArray: "7 5", fillColor: "#fbbf24", fillOpacity: 0.2,
        },
        pointToLayer: (_feature, latlng) => L.circleMarker(latlng, {
          radius: 8, color: "#f59e0b", fillColor: "#fbbf24", fillOpacity: 1, weight: 2,
        }),
      }));
    }

    if (pendingRoadPreview) {
      if (pendingRoadPreview.returnRoad) {
        const returnRoadFeature: Feature<Geometry> = {
          type: "Feature",
          properties: { roadPreview: true, roadDirection: 2 },
          geometry: pendingRoadPreview.returnRoad.polygon as Geometry,
        };
        group.addLayer(L.geoJSON(returnRoadFeature, {
          style: {
            color: pendingRoadPreview.edgeColor,
            weight: pendingRoadPreview.edgeWidth,
            fillColor: pendingRoadPreview.fillColor,
            fillOpacity: 0.78,
            lineJoin: "round",
          },
          interactive: false,
        }));
      }
      const roadPreviewStyle = {
        color: pendingRoadPreview.edgeColor,
        weight: pendingRoadPreview.edgeWidth,
        opacity: 0.98,
        lineCap: "round" as const,
        lineJoin: "round" as const,
        dashArray: "7 4",
      };
      const roadPreviewParts = [pendingRoadPreview, ...(pendingRoadPreview.returnRoad ? [pendingRoadPreview.returnRoad] : [])];
      roadPreviewParts.flatMap((road) => [road.leftBoundary, road.rightBoundary]).forEach((geometry) => {
        const boundaryFeature: Feature<Geometry> = {
          type: "Feature",
          properties: { roadPreview: true },
          geometry: geometry as Geometry,
        };
        group.addLayer(L.geoJSON(boundaryFeature, { style: roadPreviewStyle, interactive: false }));
      });
      if (pendingRoadPreview.centerlinePattern !== "tanpa") roadPreviewParts.forEach((road, index) => {
        const centerlinePreviewFeature: Feature<Geometry> = {
          type: "Feature",
          properties: { roadCenterlinePreview: true, roadDirection: index + 1 },
          geometry: road.centerline as Geometry,
        };
        group.addLayer(L.geoJSON(centerlinePreviewFeature, {
          style: {
            color: pendingRoadPreview.centerlineColor,
            weight: pendingRoadPreview.centerlineWidth,
            opacity: 1,
            dashArray: roadLineDashPattern(pendingRoadPreview.centerlinePattern),
            lineCap: pendingRoadPreview.lineCap === "bulat" ? "round" : "butt",
          },
          interactive: false,
        }));
      });
    }

    if (mergePreviewGeometry) {
      const previewFeature: Feature<Geometry> = {
        type: "Feature",
        properties: { preview: true },
        geometry: mergePreviewGeometry as Geometry,
      };
      group.addLayer(L.geoJSON(previewFeature, {
        style: {
          color: "#16834c",
          weight: 5,
          opacity: 1,
          fillColor: "#34d399",
          fillOpacity: 0.28,
          dashArray: "8 5",
        },
        interactive: false,
      }));
    }

    map.fire("bj:linked-markers-updated");
  }, [
    buildings, elements, layers, lockedLayerIds, roadNetworkNodes, elementVisibility, hideHouseIcons, householdHeads, householdTerritories, linkedBuildingIds, onPolygonEdited, onSelectBuilding,
    onSelectElement, pendingGeometry, pendingFeatureGeometry, mergePreviewGeometry,
    selectedBuildingId, selectedBuildingIds, selectedElementId, selectedElementIds, drawingTool, onFeatureEdited, map,
    junctionCornerPickMode, junctionCornerPickPoints, onJunctionCornerPick,
    junctionFlarePickMode, junctionFlarePickPoint, onJunctionFlarePointPick,
    pendingRoadPreview,
    geometryEditMode, elementSelectionMode, editingBuildingId, editedBuildingGeometry, editingElementId, editedFeatureGeometry,
    buildingFillOpacity, buildingStrokeColor, buildingStrokeWeight,
    highlightedBuildingIds, highlightedBuildingColor, highlightedBuildingStrokeColor, highlightedBuildingFillOpacity,
    roadCutTargetId, onRoadCutPoint,
  ]);

  useEffect(() => () => {
    roadSnapLayersRef.current.forEach((roadLayers) => roadLayers.forEach((layer) => map.removeLayer(layer)));
    roadSnapLayersRef.current.clear();
  }, [map]);

  // Smooth magnification for linked house markers around the pointer.
  useEffect(() => {
    const container = map.getContainer();
    const radius = 150;
    let pointerPoint: L.Point | null = null;
    let frame = 0;

    const updateMarkers = () => {
      frame = 0;
      linkedMarkersRef.current.forEach((marker) => {
        const icon = marker.getElement();
        if (!icon) return;

        if (!pointerPoint) {
          icon.style.setProperty("--bj-marker-zoom-scale", "1");
          icon.style.setProperty("--bj-marker-lift", "0px");
          icon.classList.remove("is-nearby", "is-pointer-target");
          return;
        }

        const markerPoint = map.latLngToContainerPoint(marker.getLatLng());
        const distance = markerPoint.distanceTo(pointerPoint);
        const proximity = Math.max(0, 1 - distance / radius);
        const eased = Math.pow(proximity, 1.45);
        const scale = 1 + eased * 0.82;
        const lift = -eased * 2.5;

        icon.style.setProperty("--bj-marker-zoom-scale", scale.toFixed(3));
        icon.style.setProperty("--bj-marker-lift", lift.toFixed(2) + "px");
        icon.classList.toggle("is-nearby", distance < radius);
        icon.classList.toggle("is-pointer-target", distance < 25);
      });
    };

    const scheduleUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateMarkers);
    };
    const handlePointerMove = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerPoint = L.point(event.clientX - rect.left, event.clientY - rect.top);
      scheduleUpdate();
    };
    const handlePointerLeave = () => {
      pointerPoint = null;
      scheduleUpdate();
    };

    container.addEventListener("pointermove", handlePointerMove, { passive: true });
    container.addEventListener("pointerleave", handlePointerLeave, { passive: true });
    map.on("zoomend moveend bj:linked-markers-updated", scheduleUpdate);
    scheduleUpdate();

    return () => {
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      map.off("zoomend moveend bj:linked-markers-updated", scheduleUpdate);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [map]);

  useEffect(() => {
    const container = map.getContainer();
    let highlightedBuildingId: string | null = null;
    const restoreBuilding = (buildingId: string) => {
      const building = buildings.find((item) => item.id === buildingId);
      const layer = buildingLayersRef.current.get(buildingId);
      if (!building || !layer) return;
      const layerConfig = layers.find((item) => item.jenis_fitur === "rumah");
      const resolvedFillOpacity = Math.max(0, Math.min(1, Number(
        building.opasitas_area ?? layerConfig?.opasitas_area ?? 0.16
      )));
      const selected = buildingId === selectedBuildingId || selectedBuildingIds.includes(buildingId);
      layer.setStyle({
        color: selected ? "#ffb000" : building.warna_garis ?? layerConfig?.warna_garis ?? "#263238",
        weight: selected ? 5 : building.ketebalan_garis ?? layerConfig?.ketebalan_garis ?? 3,
        fillColor: selected ? "#ffcf40" : building.warna_area ?? layerConfig?.warna_area ?? "#36a77a",
        fillOpacity: resolvedFillOpacity,
      });
    };
    const targetAt = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      const point = map.containerPointToLatLng(L.point(clientX - rect.left, clientY - rect.top));
      return buildings.find((building) =>
        isRenderableBuildingGeometry(building.bentuk_geojson) && buildingContainsPoint(building.bentuk_geojson, point.lng, point.lat)
      ) ?? null;
    };
    const handleDragOver = (event: DragEvent) => {
      if (!draggingHouseholdId) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      const target = targetAt(event.clientX, event.clientY);
      const nextId = target?.id ?? null;
      if (highlightedBuildingId && highlightedBuildingId !== nextId) restoreBuilding(highlightedBuildingId);
      highlightedBuildingId = nextId;
      if (nextId) {
        buildingLayersRef.current.get(nextId)?.setStyle({
          color: "#079ba1", weight: 6, fillColor: "#a7f3ed", fillOpacity: 0.58,
        });
      }
    };
    const handleDrop = (event: DragEvent) => {
      if (!draggingHouseholdId) return;
      event.preventDefault();
      const target = targetAt(event.clientX, event.clientY);
      if (highlightedBuildingId) restoreBuilding(highlightedBuildingId);
      highlightedBuildingId = null;
      onHouseholdDrop(target?.id ?? null, draggingHouseholdId);
    };
    const handleDragLeave = (event: DragEvent) => {
      if (event.relatedTarget && container.contains(event.relatedTarget as Node)) return;
      if (highlightedBuildingId) restoreBuilding(highlightedBuildingId);
      highlightedBuildingId = null;
    };
    container.addEventListener("dragover", handleDragOver);
    container.addEventListener("drop", handleDrop);
    container.addEventListener("dragleave", handleDragLeave);
    return () => {
      if (highlightedBuildingId) restoreBuilding(highlightedBuildingId);
      container.removeEventListener("dragover", handleDragOver);
      container.removeEventListener("drop", handleDrop);
      container.removeEventListener("dragleave", handleDragLeave);
    };
  }, [buildings, draggingHouseholdId, householdHeads, layers, map, onHouseholdDrop, selectedBuildingId, selectedBuildingIds]);

  useEffect(() => {
    const handleBlankMapClick = (event: L.LeafletMouseEvent) => {
      const target = event.originalEvent?.target;
      if (target instanceof Element && target.closest(".leaflet-interactive")) return;
      onClearSelection();
    };
    map.on("click", handleBlankMapClick);
    return () => { map.off("click", handleBlankMapClick); };
  }, [map, onClearSelection]);

  useEffect(() => {
    const geomanMap = map as GeomanMap;
    geomanMap.pm?.setGlobalOptions?.({ exitModeOnEscape: true, finishOnEnter: true });

    const assistPaneName = "bj-popmap-draw-assist";
    const assistPane = map.getPane(assistPaneName) ?? map.createPane(assistPaneName);
    assistPane.style.zIndex = "680";
    assistPane.style.pointerEvents = "none";
    const assistLayer = L.layerGroup().addTo(map);

    const assistDrawQueue: Array<() => void> = [];
    let assistFrame = 0;
    const scheduleAssistDraw = () => {
      if (assistFrame) return;
      assistFrame = window.requestAnimationFrame(() => {
        assistFrame = 0;
        assistLayer.clearLayers();
        assistDrawQueue.splice(0).forEach((draw) => draw());
      });
    };
    const clearAssist = () => {
      assistDrawQueue.length = 0;
      scheduleAssistDraw();
    };
    // Capture radius in screen pixels: enough to feel magnetic, small enough to stay intentional.
    const magneticRadius = 18;
    const addAssistLine = (from: L.Point, to: L.Point, color: string, dashArray = "6 5", opacity = 0.9) => {
      const latlngs: L.LatLngExpression[] = [map.containerPointToLatLng(from), map.containerPointToLatLng(to)];
      assistDrawQueue.push(() => L.polyline(latlngs, {
        pane: assistPaneName, interactive: false, color, weight: 2, dashArray, opacity,
      }).addTo(assistLayer));
      scheduleAssistDraw();
    };
    const addAssistTag = (point: L.Point, label: string, variant: "angle" | "length" | "match") => {
      const latlng = map.containerPointToLatLng(point);
      assistDrawQueue.push(() => L.marker(latlng, {
        pane: assistPaneName,
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "bj-popmap-assist-tag bj-popmap-assist-tag--" + variant,
          html: "<span>" + label + "</span>",
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      }).addTo(assistLayer));
      scheduleAssistDraw();
    };
    const addAssistTarget = (point: L.Point, matched: boolean) => {
      const latlng = map.containerPointToLatLng(point);
      assistDrawQueue.push(() => L.circleMarker(latlng, {
        pane: assistPaneName,
        interactive: false,
        className: matched ? "bj-popmap-assist-magnetic" : "bj-popmap-assist-target",
        radius: matched ? 8 : 6,
        color: matched ? "#15803d" : "#0f8a9d",
        weight: 2,
        fillColor: "#ffffff",
        fillOpacity: 1,
      }).addTo(assistLayer));
      scheduleAssistDraw();
    };

    const updateVertexCount = () => {
      const shape = activeDrawShapeRef.current;
      const draw = shape ? geomanMap.pm?.Draw?.[shape] : undefined;
      onDrawVertexCountChange(draw?._markers?.length ?? 0);
    };

    const bearingBetween = (from: L.LatLng, to: L.LatLng) => {
      const radians = Math.PI / 180;
      const phi1 = from.lat * radians;
      const phi2 = to.lat * radians;
      const deltaLambda = (to.lng - from.lng) * radians;
      return Math.atan2(
        Math.sin(deltaLambda) * Math.cos(phi2),
        Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda),
      );
    };
    const destinationPoint = (from: L.LatLng, bearing: number, distanceM: number) => {
      const earthRadius = 6371008.8;
      const radians = Math.PI / 180;
      const phi1 = from.lat * radians;
      const lambda1 = from.lng * radians;
      const angularDistance = distanceM / earthRadius;
      const phi2 = Math.asin(
        Math.sin(phi1) * Math.cos(angularDistance)
        + Math.cos(phi1) * Math.sin(angularDistance) * Math.cos(bearing),
      );
      const lambda2 = lambda1 + Math.atan2(
        Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(phi1),
        Math.cos(angularDistance) - Math.sin(phi1) * Math.sin(phi2),
      );
      return L.latLng(phi2 / radians, lambda2 / radians);
    };
    let lastMeasurementKey = "";

    const handleDrawingAssist = (event: L.LeafletMouseEvent) => {
      clearAssist();
      const shape = activeDrawShapeRef.current;
      if (shape !== "Polygon" && shape !== "Line") return;

      const draw = geomanMap.pm?.Draw?.[shape];
      const markers = draw?._markers ?? [];
      const anchorMarker = markers[markers.length - 1];
      if (!anchorMarker) return;

      const previousMarker = markers.length >= 2 ? markers[markers.length - 2] : null;
      const anchorLatLng = anchorMarker.getLatLng();
      const previousLatLng = previousMarker?.getLatLng() ?? null;
      const rawCursorLatLng = event.latlng;

      // Numeric CAD constraints are measured on the globe, then fed back to Geoman's
      // live cursor. Distance-only, angle-only, or combined polar locking is supported.
      if (drawingConstraint && (drawingConstraint.distanceM !== null || drawingConstraint.angleDeg !== null)) {
        const cursorBearing = bearingBetween(anchorLatLng, rawCursorLatLng);
        const constrainedBearing = drawingConstraint.angleDeg !== null && previousLatLng
          ? bearingBetween(previousLatLng, anchorLatLng) + (drawingConstraint.direction * drawingConstraint.angleDeg * Math.PI / 180)
          : cursorBearing;
        const constrainedDistance = drawingConstraint.distanceM ?? map.distance(anchorLatLng, rawCursorLatLng);
        if (constrainedDistance > 0 && Number.isFinite(constrainedDistance)) {
          event.latlng = destinationPoint(anchorLatLng, constrainedBearing, constrainedDistance);
        }
      }

      const anchor = map.latLngToContainerPoint(anchorLatLng);
      const cursor = map.latLngToContainerPoint(event.latlng);
      const previous = previousLatLng ? map.latLngToContainerPoint(previousLatLng) : anchor;
      const previousVector = { x: anchor.x - previous.x, y: anchor.y - previous.y };
      const cursorVector = { x: cursor.x - anchor.x, y: cursor.y - anchor.y };
      const previousLength = Math.hypot(previousVector.x, previousVector.y);
      const cursorLength = Math.hypot(cursorVector.x, cursorVector.y);
      const distanceM = map.distance(anchorLatLng, event.latlng);
      let angleDeg: number | null = null;
      if (previousLatLng && previousLength >= 1 && cursorLength >= 1) {
        const incomingBearing = bearingBetween(previousLatLng, anchorLatLng);
        const outgoingBearing = bearingBetween(anchorLatLng, event.latlng);
        const signedAngle = ((outgoingBearing - incomingBearing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        angleDeg = Math.abs(signedAngle * 180 / Math.PI);
      }

      let suggestion: string | null = drawingConstraint ? "Dimensi dikunci" : null;
      const isNumericallyLocked = Boolean(drawingConstraint && (
        drawingConstraint.distanceM !== null || drawingConstraint.angleDeg !== null
      ));
      const cosine = previousLength >= 8 && cursorLength >= 1
        ? (previousVector.x * cursorVector.x + previousVector.y * cursorVector.y) / (previousLength * cursorLength)
        : 0;
      const acuteAngle = Math.acos(Math.min(1, Math.abs(cosine))) * 180 / Math.PI;
      const perpendicularDeviation = Math.abs(90 - acuteAngle);
      if (!isNumericallyLocked && previousLatLng && perpendicularDeviation <= 17) suggestion = "Saran: tegak lurus 90°";

      const measurementKey = [
        distanceM.toFixed(2),
        angleDeg === null ? "-" : angleDeg.toFixed(1),
        suggestion ?? "",
      ].join("|");
      if (measurementKey !== lastMeasurementKey) {
        lastMeasurementKey = measurementKey;
        onDrawingMeasurementChange?.({ distanceM, angleDeg, suggestion });
      }

      if (previousLength < 8 || cursorLength < 12) {
        // Still show the first segment's live measurement before a turn angle exists.
        addAssistLine(anchor, cursor, isNumericallyLocked ? "#15803d" : "#0f8a9d", isNumericallyLocked ? "7 3" : "4 5", 0.95);
        addAssistTarget(cursor, isNumericallyLocked);
        const firstMidpoint = new L.Point((anchor.x + cursor.x) / 2 + 9, (anchor.y + cursor.y) / 2 - 16);
        const firstDistance = distanceM >= 1 ? distanceM.toFixed(2) + " m" : (distanceM * 100).toFixed(1) + " cm";
        addAssistTag(firstMidpoint, firstDistance, isNumericallyLocked ? "match" : "length");
        return;
      }

      const cosineSafe = Math.max(-1, Math.min(1, cosine));
      const acuteAngleSafe = Math.acos(Math.min(1, Math.abs(cosineSafe))) * 180 / Math.PI;
      const perpendicularDeviationSafe = Math.abs(90 - acuteAngleSafe);
      let magneticPoint: L.Point | null = null;

      // Numeric locks take priority over suggestions; guidance remains available when unlocked.
      if (!isNumericallyLocked && perpendicularDeviationSafe <= 17) {
        let perpendicular = { x: -previousVector.y / previousLength, y: previousVector.x / previousLength };
        const projection = cursorVector.x * perpendicular.x + cursorVector.y * perpendicular.y;
        if (projection < 0) perpendicular = { x: -perpendicular.x, y: -perpendicular.y };
        const projectedLength = Math.abs(projection);
        if (projectedLength >= 12) {
          const markerPoints = markers.map((marker) => map.latLngToContainerPoint(marker.getLatLng()));
          const priorSegmentLengths = markerPoints.slice(1)
            .map((point, index) => point.distanceTo(markerPoints[index]))
            .filter((length) => length >= 12);
          const nearestLength = priorSegmentLengths.reduce<{ value: number; difference: number } | null>((best, length) => {
            const difference = Math.abs(length - projectedLength);
            return !best || difference < best.difference ? { value: length, difference } : best;
          }, null);
          const equalLengthCandidate = Boolean(nearestLength && nearestLength.difference <= magneticRadius);
          const targetLength = equalLengthCandidate && nearestLength ? nearestLength.value : projectedLength;
          const target = new L.Point(
            anchor.x + perpendicular.x * targetLength,
            anchor.y + perpendicular.y * targetLength,
          );
          const distanceToGuide = Math.abs(cursorVector.x * previousVector.x + cursorVector.y * previousVector.y) / previousLength;
          const angleMagnetized = distanceToGuide <= magneticRadius;
          const distanceToDimension = Math.hypot(cursor.x - target.x, cursor.y - target.y);
          const lengthMagnetized = equalLengthCandidate && distanceToDimension <= magneticRadius;
          if (angleMagnetized || lengthMagnetized) magneticPoint = target;
          const guideMatched = angleMagnetized || lengthMagnetized;
          suggestion = lengthMagnetized ? "Saran: panjang sisi sama" : "Saran: tegak lurus 90°";
          addAssistLine(anchor, target, guideMatched ? "#15803d" : "#0f8a9d");
          if (distanceToDimension > 3) addAssistLine(target, cursor, "#0f8a9d", "3 5", 0.45);

          const towardPrevious = { x: (previous.x - anchor.x) / previousLength, y: (previous.y - anchor.y) / previousLength };
          const cornerSize = 13;
          const cornerMark = [
            new L.Point(anchor.x + towardPrevious.x * cornerSize, anchor.y + towardPrevious.y * cornerSize),
            new L.Point(anchor.x + towardPrevious.x * cornerSize + perpendicular.x * cornerSize, anchor.y + towardPrevious.y * cornerSize + perpendicular.y * cornerSize),
            new L.Point(anchor.x + perpendicular.x * cornerSize, anchor.y + perpendicular.y * cornerSize),
          ];
          L.polyline(cornerMark.map((point) => map.containerPointToLatLng(point)), {
            pane: assistPaneName, interactive: false, color: guideMatched ? "#15803d" : "#0f8a9d", weight: 2.5, opacity: 1,
          }).addTo(assistLayer);
          addAssistTag(new L.Point(anchor.x + perpendicular.x * 23, anchor.y + perpendicular.y * 23), "90°", guideMatched ? "match" : "angle");
          const targetLatLng = map.containerPointToLatLng(target);
          const exactLength = map.distance(anchorLatLng, targetLatLng).toFixed(2) + " m";
          addAssistTag(new L.Point((anchor.x + target.x) / 2 + 8, (anchor.y + target.y) / 2 - 14),
            lengthMagnetized ? "Panjang sama · " + exactLength : "Panjang " + exactLength,
            lengthMagnetized ? "match" : "length");
        }
      }

      // Suggest map-axis alignment as in CAD drafting: horizontal and vertical guides.
      if (!isNumericallyLocked && !magneticPoint && cursorLength >= 12) {
        const deltaX = cursor.x - anchor.x;
        const deltaY = cursor.y - anchor.y;
        const horizontalDeviation = Math.atan2(Math.abs(deltaY), Math.abs(deltaX)) * 180 / Math.PI;
        const verticalDeviation = Math.atan2(Math.abs(deltaX), Math.abs(deltaY)) * 180 / Math.PI;
        if (horizontalDeviation <= 6 && Math.abs(deltaY) <= magneticRadius) {
          magneticPoint = new L.Point(cursor.x, anchor.y);
          suggestion = "Saran: garis horizontal";
          addAssistLine(anchor, magneticPoint, "#0f8a9d", "7 4", 0.95);
          addAssistTag(new L.Point(magneticPoint.x + 8, magneticPoint.y - 18), "Horizontal · 0°", "angle");
        } else if (verticalDeviation <= 6 && Math.abs(deltaX) <= magneticRadius) {
          magneticPoint = new L.Point(anchor.x, cursor.y);
          suggestion = "Saran: garis vertikal";
          addAssistLine(anchor, magneticPoint, "#0f8a9d", "7 4", 0.95);
          addAssistTag(new L.Point(magneticPoint.x + 8, magneticPoint.y - 18), "Vertikal · 90°", "angle");
        }
      }

      // For polygon drawing, suggest the previous opposite edge as a parallel/equal-length side.
      if (!isNumericallyLocked && shape === "Polygon" && markers.length >= 3 && !magneticPoint) {
        const markerPoints = markers.map((marker) => map.latLngToContainerPoint(marker.getLatLng()));
        const referenceStart = markerPoints[markerPoints.length - 3];
        const referenceEnd = markerPoints[markerPoints.length - 2];
        const referenceVector = { x: referenceStart.x - referenceEnd.x, y: referenceStart.y - referenceEnd.y };
        const referenceLength = Math.hypot(referenceVector.x, referenceVector.y);
        if (referenceLength >= 12) {
          const referenceUnit = { x: referenceVector.x / referenceLength, y: referenceVector.y / referenceLength };
          const forwardProjection = cursorVector.x * referenceUnit.x + cursorVector.y * referenceUnit.y;
          const directionCosine = forwardProjection / cursorLength;
          const directionDeviation = Math.acos(Math.max(-1, Math.min(1, directionCosine))) * 180 / Math.PI;
          if (forwardProjection > 0 && directionDeviation <= 17) {
            const target = new L.Point(anchor.x + referenceUnit.x * referenceLength, anchor.y + referenceUnit.y * referenceLength);
            const remaining = Math.hypot(cursor.x - target.x, cursor.y - target.y);
            const matched = remaining <= magneticRadius;
            if (matched) magneticPoint = target;
            suggestion = matched ? "Saran: sisi sejajar dan sama panjang" : "Saran: sejajarkan sisi";
            addAssistLine(anchor, target, matched ? "#15803d" : "#0f8a9d", "7 4", 0.95);
            addAssistTarget(target, matched);
            addAssistTag(new L.Point(target.x + 9, target.y - 19), matched ? "Sejajar · sama panjang" : "Sejajarkan sisi", matched ? "match" : "length");
          }
        }
      }

      if (magneticPoint) event.latlng = map.containerPointToLatLng(magneticPoint);
      const finalCursorPoint = map.latLngToContainerPoint(event.latlng);
      const finalDistance = map.distance(anchorLatLng, event.latlng);
      const finalDistanceLabel = finalDistance >= 1
        ? finalDistance.toFixed(2) + " m"
        : (finalDistance * 100).toFixed(1) + " cm";
      addAssistLine(anchor, finalCursorPoint, isNumericallyLocked ? "#15803d" : magneticPoint ? "#15803d" : "#0f8a9d",
        isNumericallyLocked ? "7 3" : "4 5", 0.95);
      addAssistTarget(finalCursorPoint, isNumericallyLocked || Boolean(magneticPoint));
      const finalAngle = previousLatLng
        ? Math.abs((((bearingBetween(anchorLatLng, event.latlng) - bearingBetween(previousLatLng, anchorLatLng) + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 180 / Math.PI)
        : null;
      const finalMidpoint = new L.Point((anchor.x + finalCursorPoint.x) / 2 + 9, (anchor.y + finalCursorPoint.y) / 2 - 16);
      addAssistTag(finalMidpoint, finalDistanceLabel + (finalAngle === null ? "" : " · " + finalAngle.toFixed(1) + "°"),
        isNumericallyLocked || Boolean(magneticPoint) ? "match" : "length");
      const finalKey = [finalDistance.toFixed(2), finalAngle === null ? "-" : finalAngle.toFixed(1), suggestion ?? ""].join("|");
      if (finalKey !== lastMeasurementKey) {
        lastMeasurementKey = finalKey;
        onDrawingMeasurementChange?.({ distanceM: finalDistance, angleDeg: finalAngle, suggestion });
      }
    };

    const handleDrawingClick = (event: L.LeafletMouseEvent) => {
      const shape = activeDrawShapeRef.current;
      if (shape !== "Polygon" && shape !== "Line") return;
      const draw = geomanMap.pm?.Draw?.[shape];
      const markers = draw?._markers ?? [];
      const clickPoint = map.latLngToContainerPoint(event.latlng);
      const finishMarkers = shape === "Polygon" ? [markers[0]] : [markers[0], markers[markers.length - 1]];
      // Do not interfere with Geoman's click-on-start/end-to-finish gesture.
      if (finishMarkers.some((marker) =>
        marker && map.latLngToContainerPoint(marker.getLatLng()).distanceTo(clickPoint) <= magneticRadius
      )) return;
      handleDrawingAssist(event);
    };

    const handleDrawStart = (event: { shape?: string }) => {
      activeDrawShapeRef.current = event.shape ?? null;
      clearAssist();
      onDrawingStateChange(true, activeDrawShapeRef.current);
      updateVertexCount();
    };
    const handleDrawEnd = () => {
      activeDrawShapeRef.current = null;
      clearAssist();
      lastMeasurementKey = "";
      onDrawingMeasurementChange?.(null);
      onDrawingStateChange(false, null);
      onDrawVertexCountChange(0);
      map.getContainer().classList.remove("bj-popmap-drawing");
    };
    const handleVertexAdded = () => {
      const currentShape = activeDrawShapeRef.current;
      const currentDraw = currentShape ? geomanMap.pm?.Draw?.[currentShape] : undefined;
      const fixedVertexCount = currentDraw?._markers?.length ?? 0;
      if (fixedVertexCount >= 2 && drawingConstraint && (drawingConstraint.distanceM !== null || drawingConstraint.angleDeg !== null)) {
        onDrawingConstraintConsumed?.();
      }
      lastMeasurementKey = "";
      onDrawingMeasurementChange?.(null);
      updateVertexCount();
    };
    const handleVertexRemoved = () => updateVertexCount();
    map.on("pm:drawstart", handleDrawStart);
    map.on("pm:drawend", handleDrawEnd);
    map.on("pm:vertexadded", handleVertexAdded);
    map.on("pm:vertexremoved", handleVertexRemoved);
    map.on("mousemove", handleDrawingAssist);
    map.on("click", handleDrawingClick);
    return () => {
      map.off("pm:drawstart", handleDrawStart);
      map.off("pm:drawend", handleDrawEnd);
      map.off("pm:vertexadded", handleVertexAdded);
      map.off("pm:vertexremoved", handleVertexRemoved);
      map.off("mousemove", handleDrawingAssist);
      map.off("click", handleDrawingClick);
      if (assistFrame) window.cancelAnimationFrame(assistFrame);
      assistFrame = 0;
      assistDrawQueue.length = 0;
      assistLayer.remove();
    };
  }, [
    map,
    drawingConstraint,
    onDrawVertexCountChange,
    onDrawingStateChange,
    onDrawingMeasurementChange,
    onDrawingConstraintConsumed,
  ]);

  useEffect(() => {
    const handleCreate = (event: { layer: GeomanLayer; shape?: string }) => {
      const geometry = getGeometryParts(event.layer.toGeoJSON?.())[0];
      map.getContainer().classList.remove("bj-popmap-drawing");
      map.removeLayer(event.layer);
      if (!geometry) return;
      if (!featureDrawConfig && event.shape === "Polygon" && geometry.type === "Polygon") {
        const buildingGeometry = (smoothCurves ? smoothGeometry(geometry as PolygonGeometry) : geometry) as PolygonGeometry;
        onPolygonCreated(buildingGeometry);
        return;
      }
      if (!featureDrawConfig) return;
      let featureGeometry = geometry as MapElementGeometry;
      if (featureDrawConfig.smooth) featureGeometry = smoothGeometry(featureGeometry);
      onFeatureCreated(featureDrawConfig.kind, featureGeometry);
    };

    map.on("pm:create", handleCreate);
    return () => {
      map.off("pm:create", handleCreate);
    };
  }, [featureDrawConfig, map, onFeatureCreated, onPolygonCreated, smoothCurves]);

  useEffect(() => {
    if (drawSignal <= 0 || drawSignal === lastDrawSignal.current) return;
    lastDrawSignal.current = drawSignal;
    const geomanMap = map as GeomanMap;
    geomanMap.pm?.disableDraw();
    geomanMap.pm?.enableDraw("Polygon", {
      snappable: true,
      snapDistance: 18,
      allowSelfIntersection: false,
      finishOnEnter: true,
      pathOptions: { color: "#172b24", weight: 4, opacity: 1, fillColor: "#60a5fa", fillOpacity: 0.12 },
    });
    map.getContainer().classList.add("bj-popmap-drawing");
  }, [drawSignal, map]);

  useEffect(() => {
    if (rectangleDrawSignal <= 0 || rectangleDrawSignal === lastRectangleDrawSignal.current) return;
    lastRectangleDrawSignal.current = rectangleDrawSignal;
    const geomanMap = map as GeomanMap;
    geomanMap.pm?.disableDraw();

    const container = map.getContainer();
    const previewGroup = L.layerGroup().addTo(map);
    // Drawing must not lock map navigation: pan and zoom remain enabled.
    // Store fixed corners as geographic coordinates so they survive map movement/zoom.
    let stage: "start" | "baseline" | "width" = "start";
    let startLatLng: L.LatLng | null = null;
    let endLatLng: L.LatLng | null = null;
    let lastCursorPoint: L.Point | null = null;
    let stopped = false;

    const toLatLng = (point: L.Point) => map.containerPointToLatLng(point);
    const addTag = (point: L.Point, label: string) => {
      L.marker(toLatLng(point), {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "bj-popmap-rectangle-tag-shell",
          html: "<span>" + label + "</span>",
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      }).addTo(previewGroup);
    };
    const rectanglePoints = (cursor: L.Point) => {
      if (!startLatLng || !endLatLng) return null;
      const startPoint = map.latLngToContainerPoint(startLatLng);
      const endPoint = map.latLngToContainerPoint(endLatLng);
      const dx = endPoint.x - startPoint.x;
      const dy = endPoint.y - startPoint.y;
      const length = Math.hypot(dx, dy);
      if (length < 8) return null;
      const normal = { x: -dy / length, y: dx / length };
      const signedWidth = (cursor.x - startPoint.x) * normal.x + (cursor.y - startPoint.y) * normal.y;
      if (Math.abs(signedWidth) < 6) return null;
      const offset = { x: normal.x * signedWidth, y: normal.y * signedWidth };
      return [
        startPoint,
        endPoint,
        L.point(endPoint.x + offset.x, endPoint.y + offset.y),
        L.point(startPoint.x + offset.x, startPoint.y + offset.y),
      ];
    };
    const renderPreview = (cursorLatLng: L.LatLng) => {
      previewGroup.clearLayers();
      lastCursorPoint = map.latLngToContainerPoint(cursorLatLng);
      if (!startLatLng || !lastCursorPoint) return;

      const startPoint = map.latLngToContainerPoint(startLatLng);
      const cursor = lastCursorPoint;

      if (stage === "baseline") {
        previewGroup.addLayer(L.polyline([startLatLng, cursorLatLng], {
          color: "#0f8a9d", weight: 2.5, dashArray: "8 5", opacity: 0.95, interactive: false,
        }));
        const distance = map.distance(startLatLng, cursorLatLng);
        const angle = Math.atan2(-(cursor.y - startPoint.y), cursor.x - startPoint.x) * 180 / Math.PI;
        const midpoint = L.point((startPoint.x + cursor.x) / 2, (startPoint.y + cursor.y) / 2);
        addTag(midpoint, distance.toFixed(1) + " m · " + angle.toFixed(1) + "°");
        return;
      }

      if (stage !== "width" || !endLatLng) return;
      const endPoint = map.latLngToContainerPoint(endLatLng);
      const corners = rectanglePoints(cursor);
      previewGroup.addLayer(L.polyline([startLatLng, endLatLng], {
        color: "#0f8a9d", weight: 2, dashArray: "6 4", opacity: 0.95, interactive: false,
      }));
      if (!corners) return;
      const ring = [...corners, corners[0]].map((point) => toLatLng(point));
      previewGroup.addLayer(L.polygon(ring, {
        color: "#15803d", weight: 2.5, dashArray: "7 4", opacity: 1,
        fillColor: "#34d399", fillOpacity: 0.2, interactive: false,
      }));
      const baseLength = map.distance(startLatLng, endLatLng);
      const widthLength = map.distance(startLatLng, ring[3]);
      const angle = Math.atan2(-(endPoint.y - startPoint.y), endPoint.x - startPoint.x) * 180 / Math.PI;
      const center = L.point(
        corners.reduce((total, point) => total + point.x, 0) / corners.length,
        corners.reduce((total, point) => total + point.y, 0) / corners.length,
      );
      addTag(center, "P " + baseLength.toFixed(1) + " m · L " + widthLength.toFixed(1) + " m · " + angle.toFixed(1) + "°");
    };

    const handleMove = (event: L.LeafletMouseEvent) => renderPreview(event.latlng);
    const handleViewportChange = () => {
      if (lastCursorPoint) renderPreview(map.containerPointToLatLng(lastCursorPoint));
    };
    const handleClick = (event: L.LeafletMouseEvent) => {
      const point = map.latLngToContainerPoint(event.latlng);
      if (stage === "start") {
        startLatLng = event.latlng;
        stage = "baseline";
        onDrawVertexCountChange(1);
        renderPreview(event.latlng);
        return;
      }
      if (stage === "baseline") {
        if (!startLatLng || map.latLngToContainerPoint(startLatLng).distanceTo(point) < 8) return;
        endLatLng = event.latlng;
        stage = "width";
        onDrawVertexCountChange(2);
        renderPreview(event.latlng);
        return;
      }
      const corners = rectanglePoints(point);
      if (!corners) return;
      const ring = [...corners, corners[0]].map((corner) => {
        const latlng = toLatLng(corner);
        return [latlng.lng, latlng.lat];
      });
      const geometry: PolygonGeometry = {
        type: "Polygon",
        coordinates: [ring],
      };
      stopDrawing(true);
      onPolygonCreated(geometry);
    };

    function stopDrawing(notify: boolean) {
      if (stopped) return;
      stopped = true;
      map.off("mousemove", handleMove);
      map.off("click", handleClick);
      map.off("move zoom", handleViewportChange);
      previewGroup.removeFrom(map);
      container.classList.remove("bj-popmap-drawing");
      rectangleCancelRef.current = null;
      if (activeDrawShapeRef.current === "Rectangle") activeDrawShapeRef.current = null;
      if (notify) {
        onDrawingStateChange(false, null);
        onDrawVertexCountChange(0);
      }
    }

    rectangleCancelRef.current = () => stopDrawing(true);
    activeDrawShapeRef.current = "Rectangle";
    container.classList.add("bj-popmap-drawing");
    onDrawingStateChange(true, "Rectangle");
    onDrawVertexCountChange(0);
    map.on("mousemove", handleMove);
    map.on("click", handleClick);
    map.on("move zoom", handleViewportChange);

    return () => stopDrawing(false);
  }, [map, onDrawVertexCountChange, onDrawingStateChange, onPolygonCreated, rectangleDrawSignal]);

  useEffect(() => {
    if (featureDrawSignal <= 0 || featureDrawSignal === lastFeatureDrawSignal.current || !featureDrawConfig) return;
    lastFeatureDrawSignal.current = featureDrawSignal;
    const geomanMap = map as GeomanMap;
    geomanMap.pm?.disableDraw();
    const shape =
      featureDrawConfig.geometryType === "Point"
        ? "Marker"
        : featureDrawConfig.geometryType === "LineString"
          ? "Line"
          : "Polygon";
    const snappingEnabled = featureDrawConfig.snapping ?? featureDrawConfig.roadNetworkSnap ?? true;
    const hideFirstRoadVertex = (event: { shape?: string; marker?: L.Marker }) => {
      if (!featureDrawConfig.hideFirstVertex || event.shape !== "Line" || !event.marker) return;
      event.marker.setOpacity(0);
      map.off("pm:vertexadded", hideFirstRoadVertex);
    };
    map.on("pm:vertexadded", hideFirstRoadVertex);
    geomanMap.pm?.enableDraw(shape, {
      snappable: snappingEnabled,
      snapDistance: featureDrawConfig.snapDistancePx ?? featureDrawConfig.roadSnapDistancePx ?? 18,
      snapMiddle: snappingEnabled,
      snapSegment: snappingEnabled,
      snapVertex: snappingEnabled,
      allowSelfIntersection: false,
      ...(featureDrawConfig.finishOn ? { finishOn: featureDrawConfig.finishOn } : {}),
      finishOnEnter: !featureDrawConfig.finishOn,
      tooltips: !featureDrawConfig.finishOn,
      continueDrawing: false,
      pathOptions: {
        color: featureDrawConfig.strokeColor,
        weight: featureDrawConfig.strokeWidth,
        opacity: 1,
        fillColor: featureDrawConfig.fillColor,
        fillOpacity: featureDrawConfig.fillOpacity,
      },
    });
    map.getContainer().classList.add("bj-popmap-drawing");
    return () => { map.off("pm:vertexadded", hideFirstRoadVertex); };
  }, [featureDrawSignal, featureDrawConfig, map]);

  useEffect(() => {
    if (undoSignal <= 0 || undoSignal === lastUndoSignal.current) return;
    lastUndoSignal.current = undoSignal;
    const shape = activeDrawShapeRef.current;
    if (!shape) return;
    const draw = (map as GeomanMap).pm?.Draw?.[shape];
    if (!draw?._removeLastVertex || (draw._markers?.length ?? 0) <= 1) return;
    draw._removeLastVertex();
    onDrawVertexCountChange(Math.max(0, (draw._markers?.length ?? 0)));
  }, [map, onDrawVertexCountChange, undoSignal]);

  useEffect(() => {
    const geomanMap = map as GeomanMap;
    const handleDrawingKeyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!drawingTool && !activeDrawShapeRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        if (activeDrawShapeRef.current === "Rectangle") {
          rectangleCancelRef.current?.();
        } else if (activeDrawShapeRef.current) {
          geomanMap.pm?.disableDraw();
          map.getContainer().classList.remove("bj-popmap-drawing");
          activeDrawShapeRef.current = null;
          onDrawingStateChange(false, null);
          onDrawVertexCountChange(0);
        }
        if (drawingTool) onExitDrawingTool();
        return;
      }
      if (!activeDrawShapeRef.current) return;
      const target = event.target as HTMLElement | null;
      const isTyping = target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if (isTyping) return;
      if (activeDrawShapeRef.current !== "Rectangle" && (event.key === "Backspace" || (event.key.toLowerCase() === "z" && (event.ctrlKey || event.metaKey)))) {
        event.preventDefault();
        const shape = activeDrawShapeRef.current;
        const draw = shape ? geomanMap.pm?.Draw?.[shape] : undefined;
        if (draw?._removeLastVertex && (draw._markers?.length ?? 0) > 1) {
          draw._removeLastVertex();
          onDrawVertexCountChange(draw._markers?.length ?? 0);
        }
      }
    };
    window.addEventListener("keydown", handleDrawingKeyboard, true);
    return () => window.removeEventListener("keydown", handleDrawingKeyboard, true);
  }, [drawingTool, map, onDrawVertexCountChange, onDrawingStateChange, onExitDrawingTool]);

  useEffect(() => {
    if (cancelSignal <= 0 || cancelSignal === lastCancelSignal.current) return;
    lastCancelSignal.current = cancelSignal;
    (map as GeomanMap).pm?.disableDraw();
    rectangleCancelRef.current?.();
    map.getContainer().classList.remove("bj-popmap-drawing");
    buildingLayersRef.current.forEach((layer) => {
      layer.eachLayer((child) => (child as GeomanLayer).pm?.disable());
    });
  }, [cancelSignal, map]);

  useEffect(() => {
    // Always leave every building layer out of Geoman edit/drag mode before enabling the active target.
    buildingLayersRef.current.forEach((layer) => {
      layer.eachLayer((child) => {
        const geomanChild = child as GeomanLayer;
        geomanChild.pm?.disable();
      });
    });

    const mapContainer = map.getContainer();
    if (movingBuildingId) {
      mapContainer.classList.add("bj-popmap-moving");
      const movingGroup = buildingLayersRef.current.get(movingBuildingId);
      const movingChildren: GeomanLayer[] = [];
      movingGroup?.eachLayer((child) => movingChildren.push(child as GeomanLayer));
      const movingPath = movingChildren.find((candidate) => Boolean(candidate.pm?.enableLayerDrag)) ?? null;

      // Leaflet-Geoman's LayerGroup API supports edit, but drag is a vector-layer API.
      // Enable drag on the actual Polygon/Path child, not on the wrapping L.GeoJSON group.
      movingPath?.pm?.enableLayerDrag?.();
      const onDragEnd = () => {
        // Ignore the trailing Leaflet click following this drag. Keep a short
        // window so the editor selection and move mode survive consecutive moves.
        suppressBuildingClickUntilRef.current.set(movingBuildingId, Date.now() + 650);
        const geometry = movingGroup
          ? readBuildingGeometry(movingGroup as unknown as GeomanLayer)
          : movingPath ? readBuildingGeometry(movingPath) : null;
        if (geometry) onPolygonEdited(movingBuildingId, geometry);
      };
      movingPath?.on("pm:dragend", onDragEnd);

      return () => {
        movingPath?.off("pm:dragend", onDragEnd);
        if (movingPath?.pm?.layerDragEnabled?.()) movingPath.pm.disableLayerDrag?.();
        mapContainer.classList.remove("bj-popmap-moving");
      };
    }

    mapContainer.classList.remove("bj-popmap-moving");
    if (!editingBuildingId) return;

    const editableGroup = buildingLayersRef.current.get(editingBuildingId);
    let enabledCount = 0;
    editableGroup?.eachLayer((child) => {
      const editablePath = child as GeomanLayer;
      if (!editablePath.pm) return;
      editablePath.pm.enable({ allowSelfIntersection: false, snappable: true });
      if (editablePath.pm.enabled?.()) enabledCount += 1;
    });
    mapContainer.classList.toggle("bj-popmap-editing", enabledCount > 0);

    return () => {
      editableGroup?.eachLayer((child) => (child as GeomanLayer).pm?.disable());
      mapContainer.classList.remove("bj-popmap-editing");
    };
  }, [buildings, editingBuildingId, editedBuildingGeometry, movingBuildingId, selectedBuildingId, onPolygonEdited, map]);

  useEffect(() => {
    elementLayersRef.current.forEach((layer) => {
      layer.eachLayer((child) => (child as GeomanLayer).pm?.disable());
    });
    roadSnapLayersRef.current.forEach((roadLayers) => {
      roadLayers.forEach((layer) => (layer as unknown as GeomanLayer).pm?.disable());
    });
    if (!editingElementId) {
      selectedRoadVertexElementIdRef.current = null;
      selectedRoadVertexIndexesRef.current = [];
      return;
    }

    const element = elements.find((item) => item.id === editingElementId);
    if (element?.jenis_fitur === "jalan" && element.centerline_geojson) {
      // Road centerlines are edited through our multi-vertex handles above.
      // Do not enable Geoman on the same line, which would create a second set
      // of handles and can reset the line to the saved geometry after pointer-up.
      selectedRoadVertexElementIdRef.current = editingElementId;
      map.getContainer().classList.add("bj-popmap-editing");
      return () => map.getContainer().classList.remove("bj-popmap-editing");
    }

    const editable = elementLayersRef.current.get(editingElementId);
    editable?.eachLayer((child) => (child as GeomanLayer).pm?.enable({ allowSelfIntersection: false }));
  }, [elements, editingElementId, editedFeatureGeometry, selectedElementId, onFeatureEdited, map]);

  return null;
}

const MemoizedMapLayers = memo(MapLayers);

function MapLocationPicker({ active, point, onPick }: { active: boolean; point: [number, number] | null; onPick: (coordinate: [number, number]) => void }) {
  const map = useMap();
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    const container = map.getContainer();
    const previousCursor = container.style.cursor;
    if (active) container.style.cursor = "crosshair";
    const handleClick = (event: L.LeafletMouseEvent) => {
      if (active) onPickRef.current([event.latlng.lat, event.latlng.lng]);
    };
    map.on("click", handleClick);
    const marker = point ? L.circleMarker(point, {
      radius: 8,
      color: "#ffffff",
      weight: 3,
      fillColor: "#dc2626",
      fillOpacity: 1,
      bubblingMouseEvents: false,
    }).addTo(map) : null;
    marker?.bindTooltip("Titik lokasi desa", { direction: "top", offset: [0, -8] });
    return () => {
      map.off("click", handleClick);
      if (active) container.style.cursor = previousCursor;
      marker?.remove();
    };
  }, [active, map, point]);

  return null;
}

function SearchMapFocus({
  buildings,
  focusBuildingIds,
  focusSignal,
}: {
  buildings: MapBuilding[];
  focusBuildingIds: string[];
  focusSignal: number;
}) {
  const map = useMap();
  const lastFocusSignal = useRef(0);

  useEffect(() => {
    if (focusSignal <= 0 || focusSignal === lastFocusSignal.current) return;
    lastFocusSignal.current = focusSignal;
    if (focusBuildingIds.length === 0) return;

    const targetIds = new Set(focusBuildingIds);
    const matches = buildings.filter((building) => targetIds.has(building.id) && isRenderableBuildingGeometry(building.bentuk_geojson));
    if (matches.length === 0) return;

    const bounds = L.latLngBounds([]);
    matches.forEach((building) => {
      const buildingBounds = L.geoJSON(building.bentuk_geojson as Geometry).getBounds();
      if (buildingBounds.isValid()) bounds.extend(buildingBounds);
    });
    if (!bounds.isValid()) return;

    if (matches.length === 1) {
      map.flyTo(bounds.getCenter(), 20, { animate: true, duration: 1.15 });
      return;
    }

    const maxZoom = matches.length <= 5 ? 19 : matches.length <= 15 ? 18 : 16;
    map.flyToBounds(bounds, {
      padding: [84, 84],
      maxZoom,
      animate: true,
      duration: 1.25,
    });
  }, [buildings, focusBuildingIds, focusSignal, map]);

  return null;
}

const BHUMI_PARCEL_WMS_URL = "https://bhumi.atrbpn.go.id/api/public/wms/52";
const BHUMI_PARCEL_WMS_LAYER = "remote:ppkt_1118";
const BHUMI_ATTRIBUTION = '<a href="https://bhumi.atrbpn.go.id/" target="_blank" rel="noreferrer">BHUMI ATR/BPN</a>';
const BIG_ADMIN_BOUNDARY_EXPORT_URL = "https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/export";
const BIG_ADMIN_BOUNDARY_ATTRIBUTION = '<a href="https://geoservices.big.go.id/portal/apps/webappviewer/index.html?id=49bda2cefd3f4b92aa726300bcdb40f7" target="_blank" rel="noreferrer">Batas administrasi BIG</a>';

function BigAdminBoundariesOverlay({
  visible,
  opacity,
  onStatusChange,
}: {
  visible: boolean;
  opacity: number;
  onStatusChange?: (status: "idle" | "loading" | "loaded" | "error") => void;
}) {
  const map = useMap();
  const layerRef = useRef<L.ImageOverlay | null>(null);

  useEffect(() => {
    if (!visible) {
      onStatusChange?.("idle");
      return;
    }

    const paneName = "bj-big-admin-boundaries";
    const pane = map.getPane(paneName) ?? map.createPane(paneName);
    // Keep BIG boundary lines above basemaps and below village editing geometry.
    pane.style.zIndex = "385";
    pane.style.pointerEvents = "none";

    let requestId = 0;
    let disposed = false;
    const renderCurrentExtent = () => {
      if (disposed) return;
      const size = map.getSize();
      if (size.x < 1 || size.y < 1) return;
      const bounds = map.getBounds();
      const crs = map.options.crs ?? L.CRS.EPSG3857;
      const southwest = crs.project(bounds.getSouthWest());
      const northeast = crs.project(bounds.getNorthEast());
      const params = new URLSearchParams({
        bbox: [southwest.x, southwest.y, northeast.x, northeast.y].map((value) => value.toFixed(3)).join(","),
        bboxSR: "3857",
        imageSR: "3857",
        size: `${Math.min(4096, Math.max(256, Math.ceil(size.x)))},${Math.min(4096, Math.max(256, Math.ceil(size.y)))}`,
        dpi: "96",
        format: "png32",
        transparent: "true",
        layers: "show:0",
        f: "image",
      });
      const id = ++requestId;
      const candidate = L.imageOverlay(`${BIG_ADMIN_BOUNDARY_EXPORT_URL}?${params.toString()}`, bounds, {
        pane: paneName,
        opacity: Math.max(0, Math.min(100, opacity)) / 100,
        interactive: false,
        crossOrigin: false,
      });
      onStatusChange?.("loading");
      candidate.once("load", () => {
        if (disposed || id !== requestId) {
          candidate.remove();
          return;
        }
        layerRef.current?.remove();
        layerRef.current = candidate;
        onStatusChange?.("loaded");
      });
      candidate.once("error", () => {
        candidate.remove();
        if (!disposed && id === requestId) onStatusChange?.("error");
      });
      candidate.addTo(map);
    };

    map.attributionControl?.addAttribution(BIG_ADMIN_BOUNDARY_ATTRIBUTION);
    map.on("moveend resize", renderCurrentExtent);
    renderCurrentExtent();
    return () => {
      disposed = true;
      requestId += 1;
      map.off("moveend resize", renderCurrentExtent);
      layerRef.current?.remove();
      layerRef.current = null;
      map.attributionControl?.removeAttribution(BIG_ADMIN_BOUNDARY_ATTRIBUTION);
    };
  }, [map, onStatusChange, visible]);

  useEffect(() => {
    layerRef.current?.setOpacity(Math.max(0, Math.min(100, opacity)) / 100);
  }, [opacity]);

  return null;
}

function BhumiParcelOverlay({
  visible,
  opacity,
  onStatusChange,
}: {
  visible: boolean;
  opacity: number;
  onStatusChange?: (status: "idle" | "loading" | "loaded" | "error") => void;
}) {
  const map = useMap();
  const layerRef = useRef<L.TileLayer | null>(null);

  useEffect(() => {
    if (!visible) {
      onStatusChange?.("idle");
      return;
    }

    const paneName = "bj-bhumi-parcel";
    const pane = map.getPane(paneName) ?? map.createPane(paneName);
    // Above satellite imagery, but below editable village geometry and Geoman handles.
    pane.style.zIndex = "360";
    pane.style.pointerEvents = "none";

    let hasLoadedTile = false;
    const layer = L.tileLayer.wms(BHUMI_PARCEL_WMS_URL, {
      layers: BHUMI_PARCEL_WMS_LAYER,
      styles: "",
      format: "image/png",
      transparent: true,
      version: "1.3.0",
      crs: L.CRS.EPSG3857,
      tileSize: 512,
      pane: paneName,
      uppercase: true,
      updateWhenZooming: false,
      keepBuffer: 2,
      maxZoom: 24,
    });
    // BHUMI's own GetMap requests include these additional GeoServer parameters.
    // Keep CRS from Leaflet's WMS 1.3.0 request and send SRS as in the source request.
    layer.setParams({ TILED: true, SRS: "EPSG:3857" } as unknown as Parameters<typeof layer.setParams>[0]);

    const handleLoading = () => onStatusChange?.("loading");
    const handleTileLoad = () => {
      hasLoadedTile = true;
      onStatusChange?.("loaded");
    };
    const handleTileError = () => {
      if (!hasLoadedTile) onStatusChange?.("error");
    };

    layer.on("loading", handleLoading);
    layer.on("tileload", handleTileLoad);
    layer.on("tileerror", handleTileError);
    layerRef.current = layer;
    map.attributionControl?.addAttribution(BHUMI_ATTRIBUTION);
    onStatusChange?.("loading");
    layer.addTo(map);

    return () => {
      layer.off("loading", handleLoading);
      layer.off("tileload", handleTileLoad);
      layer.off("tileerror", handleTileError);
      layer.remove();
      map.attributionControl?.removeAttribution(BHUMI_ATTRIBUTION);
      if (layerRef.current === layer) layerRef.current = null;
    };
  }, [map, visible, onStatusChange]);

  useEffect(() => {
    layerRef.current?.setOpacity(Math.max(0, Math.min(100, opacity)) / 100);
  }, [opacity, visible]);

  return null;
}

function MapboxTileFallbackNotice() {
  const map = useMap();

  useEffect(() => {
    const notice = new L.Control({ position: "topright" });
    notice.onAdd = () => {
      const container = L.DomUtil.create("div", "bj-mapbox-tile-fallback");
      container.setAttribute("role", "status");
      container.textContent =
        "Tile Mapbox tidak dapat dimuat. Esri Satellite ditampilkan sementara. Periksa akses dan batas penggunaan Mapbox.";
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.disableScrollPropagation(container);
      return container;
    };
    notice.addTo(map);
    return () => {
      notice.remove();
    };
  }, [map]);

  return null;
}


function RoadSplitPreviewOverlay({ preview }: {
  preview: {
    firstPolygon: PolygonGeometry | MultiPolygonGeometry;
    secondPolygon: PolygonGeometry | MultiPolygonGeometry;
    firstCenterline: { type: "LineString"; coordinates: number[][] };
    secondCenterline: { type: "LineString"; coordinates: number[][] };
    cutPoint: number[];
  } | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!preview) return;
    const paneName = "bj-road-split-preview";
    const pane = map.getPane(paneName) ?? map.createPane(paneName);
    pane.style.zIndex = "675";
    pane.style.pointerEvents = "none";
    const group = L.layerGroup().addTo(map);

    const addCorridor = (
      polygon: PolygonGeometry | MultiPolygonGeometry,
      centerline: { type: "LineString"; coordinates: number[][] },
      color: string,
    ) => {
      group.addLayer(L.geoJSON({
        type: "Feature",
        properties: {},
        geometry: polygon as Geometry,
      } as Feature<Geometry>, {
        pane: paneName,
        style: {
          color,
          weight: 2.5,
          opacity: 1,
          fillColor: color,
          fillOpacity: 0.4,
          lineJoin: "round",
          lineCap: "round",
        },
        interactive: false,
      }));
      group.addLayer(L.polyline(
        centerline.coordinates.map((point) => [point[1], point[0]] as L.LatLngExpression),
        { pane: paneName, color: "#ffffff", weight: 7, opacity: 0.95, lineCap: "round", lineJoin: "round", interactive: false },
      ));
      group.addLayer(L.polyline(
        centerline.coordinates.map((point) => [point[1], point[0]] as L.LatLngExpression),
        { pane: paneName, color, weight: 3, opacity: 1, lineCap: "round", lineJoin: "round", interactive: false },
      ));
    };

    addCorridor(preview.firstPolygon, preview.firstCenterline, "#16a34a");
    addCorridor(preview.secondPolygon, preview.secondCenterline, "#f59e0b");
    if (preview.cutPoint.length >= 2) {
      group.addLayer(L.circleMarker([preview.cutPoint[1], preview.cutPoint[0]], {
        pane: paneName,
        radius: 8,
        color: "#ffffff",
        weight: 3,
        fillColor: "#dc2626",
        fillOpacity: 1,
        interactive: false,
      }));
    }

    return () => { group.removeFrom(map); };
  }, [map, preview]);

  return null;
}

function RoadMaintenanceOverlay({ segments }: { segments: RoadMaintenanceMapSegment[] }) {
  const map = useMap();

  useEffect(() => {
    const paneName = "bj-road-maintenance-overlay";
    const pane = map.getPane(paneName) ?? map.createPane(paneName);
    // Place maintenance marks above every thematic road/land layer, while
    // keeping Leaflet tooltips and popups above the marks.
    pane.style.zIndex = "640";
    pane.style.pointerEvents = "auto";

    const group = L.layerGroup().addTo(map);
    segments.forEach((segment) => {
      const coordinates = segment.garis_geojson?.coordinates;
      if (!coordinates || coordinates.length < 2) return;
      const latlngs = coordinates.map((point) => [point[1], point[0]] as L.LatLngExpression);
      const color = segment.warna?.trim()
        || (segment.status === "selesai"
          ? "#64748b"
          : segment.jenis_kebutuhan === "pembangunan"
            ? "#dc2626"
            : "#f59e0b");

      // A light casing separates the maintenance segment from the road fill
      // so its custom color remains visible on every basemap and road style.
      group.addLayer(L.polyline(latlngs, {
        pane: paneName,
        color: "#ffffff",
        weight: 12,
        opacity: 0.96,
        lineCap: "round",
        lineJoin: "round",
        interactive: false,
      }));

      const line = L.polyline(
        latlngs,
        {
          pane: paneName,
          color,
          weight: segment.status === "selesai" ? 7 : 9,
          opacity: 1,
          dashArray: segment.status === "selesai" ? "7 7" : undefined,
          lineCap: "round",
          lineJoin: "round",
          interactive: true,
          bubblingMouseEvents: false,
        },
      );
      const tooltip = document.createElement("div");
      tooltip.className = "bj-popmap-maintenance-tooltip";
      const title = document.createElement("strong");
      title.textContent = segment.jenis_kebutuhan === "pembangunan" ? "Kebutuhan pembangunan" : "Kebutuhan pemeliharaan";
      const detail = document.createElement("small");
      detail.textContent = segment.status === "selesai"
        ? "Selesai"
        : segment.status === "dalam_pengerjaan" ? "Dalam pengerjaan" : "Direncanakan";
      tooltip.append(title, detail);
      line.bindTooltip(tooltip, { sticky: true, direction: "top", opacity: 1 });
      group.addLayer(line);
    });
    return () => { group.removeFrom(map); };
  }, [map, segments]);

  return null;
}


export function PopulationMapCanvas(props: Props) {
  const { baseLayer } = props;
  const satellite = baseLayer === "satellite";
  const mapboxSatellite = baseLayer === "mapbox-satellite";
  const mapboxAccessToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() ?? "";
  const [mapboxTileFailedFor, setMapboxTileFailedFor] = useState<string | null>(null);
  const mapboxFailureHandledFor = useRef<string | null>(null);
  const mapboxSourceKey = mapboxSatellite ? mapboxAccessToken : "";
  const mapboxTileFailed = Boolean(mapboxSourceKey) && mapboxTileFailedFor === mapboxSourceKey;

  return (
    <MapContainer
      center={props.initialCenter}
      zoom={24}
      minZoom={3}
      maxZoom={24}
      scrollWheelZoom
      touchZoom
      zoomControl={false}
      className="bj-popmap-leaflet"
      // SVG avoids Leaflet Canvas redraws against a disposed 2D context during
      // Next.js client refreshes and basemap switches.
      preferCanvas={false}
    >
      {mapboxSatellite && mapboxAccessToken && !mapboxTileFailed ? (
        <TileLayer
          key="mapbox-satellite"
          url={"https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}@2x.jpg90?access_token=" + encodeURIComponent(mapboxAccessToken)}
          attribution='&copy; <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noreferrer">Mapbox</a> &copy; <a href="https://www.maxar.com/" target="_blank" rel="noreferrer">Maxar</a>'
          maxNativeZoom={16}
          maxZoom={24}
          updateWhenZooming={false}
          keepBuffer={4}
          eventHandlers={{
            tileerror: () => {
              // A single failed tile is enough to activate the Esri fallback.
              // Suppress repeated reports while the remaining Mapbox tiles fail.
              if (mapboxFailureHandledFor.current === mapboxSourceKey) return;
              mapboxFailureHandledFor.current = mapboxSourceKey;
              console.warn("[Peta Digital] Tile Mapbox tidak tersedia. Esri Satellite digunakan sementara.");
              setMapboxTileFailedFor(mapboxSourceKey);
            },
          }}
        />
      ) : satellite || mapboxSatellite ? (
        <TileLayer
          key="satellite"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
          maxNativeZoom={18}
          maxZoom={24}
          updateWhenZooming={false}
          keepBuffer={4}
        />
      ) : (
        <TileLayer
          key="streets"
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
          maxNativeZoom={19}
          maxZoom={24}
          updateWhenZooming={false}
          keepBuffer={4}
        />
      )}
      {mapboxTileFailed && <MapboxTileFallbackNotice />}
      <BhumiParcelOverlay
        visible={props.bhumiParcelVisible ?? false}
        opacity={props.bhumiParcelOpacity ?? 80}
        onStatusChange={props.onBhumiParcelStatusChange}
      />
      <BigAdminBoundariesOverlay
        visible={props.bigAdminBoundariesVisible ?? false}
        opacity={props.bigAdminBoundariesOpacity ?? 85}
        onStatusChange={props.onBigAdminBoundariesStatusChange}
      />
      <VillageBoundaryLayer />
      <ZoomControl position="bottomright" />
      <ScaleControl position="bottomleft" imperial={false} />
      <SearchMapFocus
        buildings={props.buildings}
        focusBuildingIds={props.focusBuildingIds ?? []}
        focusSignal={props.focusSignal ?? 0}
      />
      <MapLocationPicker
        active={props.locationPickerMode ?? false}
        point={props.locationPickerPoint ?? null}
        onPick={props.onMapLocationPick ?? (() => undefined)}
      />
      <MemoizedMapLayers {...props} />
      <RoadMaintenanceOverlay segments={props.roadMaintenanceSegments ?? []} />
      <RoadSplitPreviewOverlay preview={props.roadSplitPreview ?? null} />
    </MapContainer>
  );
}
