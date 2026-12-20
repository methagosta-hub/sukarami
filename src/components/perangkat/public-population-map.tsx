"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown, ChevronRight, Layers3, LoaderCircle, MapPin, MapPinned, RotateCcw, Search, ShieldCheck, UserRound, Users, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tab, TabList } from "@/components/ui/tabs";
import type { ElementVisibility, MapBuilding } from "./population-map-canvas";

type PublicResidentProfile = {
  id: string;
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

type PublicFamilyMember = {
  id: string;
  hubungan_keluarga: string;
  nomor_urut: number | null;
  status_anggota: string;
  penduduk: PublicResidentProfile | null;
};

type PublicHousehold = {
  id: string;
  nomor_kk: string;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  kepala_keluarga: PublicResidentProfile | null;
  anggota_keluarga: PublicFamilyMember[];
};

type PublicMapBuilding = MapBuilding & {
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  memiliki_kk: boolean;
  households: PublicHousehold[];
};

const INITIAL_CENTER: [number, number] = [-2.73075, 103.85822];
const EMPTY_ELEMENTS: never[] = [];
const EMPTY_LAYERS: never[] = [];
const EMPTY_VISIBILITY: ElementVisibility = {
  jalan: true,
  sungai: true,
  perkebunan: true,
  batas_tanah: true,
  titik_lokasi: true,
  lainnya: true,
};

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

const MapCanvas = dynamic(
  () => import("./population-map-canvas").then((module) => module.PopulationMapCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="bj-public-map-loading">
        <LoaderCircle size={22} className="bj-popmap-spin" />
        Menyiapkan peta interaktif...
      </div>
    ),
  },
);

const noop = () => undefined;
const noopDrop = () => undefined;
const noopSelectElement = () => undefined;
const noopPolygon = () => undefined;
const noopPolygonEdit = () => undefined;
const noopFeature = () => undefined;
const noopFeatureEdit = () => undefined;
const subscribeClientReady = () => () => undefined;
const getClientReady = () => true;
const getServerReady = () => false;

function calculateAge(value: string | null | undefined): number | null {
  if (!value) return null;
  const birthDate = new Date(value + "T00:00:00");
  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDifference = today.getMonth() - birthDate.getMonth();
  if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDate.getDate())) {
    age -= 1;
  }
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

function formatFamilyAddress(household: Pick<PublicHousehold, "alamat" | "rt" | "rw" | "dusun">) {
  return [
    household.alamat,
    household.rt ? "RT " + household.rt : null,
    household.rw ? "RW " + household.rw : null,
    household.dusun ? "Dusun " + household.dusun : null,
  ].filter(Boolean).join(", ") || "Alamat KK belum diisi";
}

export function PublicPopulationMap({ onClose }: { onClose: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [buildings, setBuildings] = useState<PublicMapBuilding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [baseLayer, setBaseLayer] = useState<"satellite" | "streets" | "mapbox-satellite">("satellite");
  const mapboxSatelliteAvailable = Boolean(process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim());
  const [searchOpen, setSearchOpen] = useState(false);
  const [nameQuery, setNameQuery] = useState("");
  const [selectedRTs, setSelectedRTs] = useState<string[]>([]);
  const [minHeadAge, setMinHeadAge] = useState("");
  const [maxHeadAge, setMaxHeadAge] = useState("");
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<PublicResidentProfile | null>(null);
  const portalReady = useSyncExternalStore(subscribeClientReady, getClientReady, getServerReady);
  const overlayRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;

    async function loadPublicMap() {
      setLoading(true);
      setError("");
      const { data, error: queryError } = await supabase.rpc("get_public_population_map");

      if (!active) return;

      if (queryError) {
        setBuildings([]);
        setError(
          "Data peta publik belum tersedia. Periksa penerapan migrasi peta publik pada database.",
        );
      } else {
        const rows = Array.isArray(data) ? (data as unknown as PublicMapBuilding[]) : [];
        setBuildings(rows.filter((row) =>
          Boolean(row?.id && row?.kode_bangunan && row?.bentuk_geojson?.type),
        ));
      }
      setLoading(false);
    }

    void loadPublicMap();
    return () => {
      active = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (!portalReady) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousDocumentOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    closeButtonRef.current?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousDocumentOverflow;
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [portalReady]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (selectedProfile) {
          setSelectedProfile(null);
          return;
        }
        if (selectedBuildingId) {
          setSelectedBuildingId(null);
          return;
        }
        onClose();
        return;
      }

      if (event.key !== "Tab") return;

      const dialog = overlayRef.current;
      if (!dialog) return;

      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) =>
        element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length > 0,
      );

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];
      const active = document.activeElement;

      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
      } else if (
        event.shiftKey &&
        (active === first || active === dialog || !dialog.contains(active))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last || active === dialog || !dialog.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, selectedProfile, selectedBuildingId]);

  const selectedBuilding = buildings.find((item) => item.id === selectedBuildingId) ?? null;
  const linkedBuildingIds = useMemo(
    () => buildings.filter((item) => item.memiliki_kk).map((item) => item.id),
    [buildings],
  );
  const availableRTs = useMemo(() => {
    const values = buildings.flatMap((building) => [
      building.rt,
      ...building.households.map((household) => household.rt),
    ]);
    return Array.from(new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value))))
      .sort((left, right) => left.localeCompare(right, "id-ID", { numeric: true }));
  }, [buildings]);
  const nameSuggestions = useMemo(() => {
    const values = buildings.flatMap((building) => building.households.flatMap((household) => [
      household.kepala_keluarga?.nama_lengkap ?? "",
      ...household.anggota_keluarga.map((member) => member.penduduk?.nama_lengkap ?? ""),
    ]));
    return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)))
      .sort((left, right) => left.localeCompare(right, "id-ID", { sensitivity: "base" }));
  }, [buildings]);
  const nameSearchTerms = useMemo(
    () => nameQuery.split(/[;,]/).map((term) => term.trim().toLocaleLowerCase("id-ID")).filter(Boolean),
    [nameQuery],
  );
  const minimumAge = minHeadAge.trim() === "" ? null : Number(minHeadAge);
  const maximumAge = maxHeadAge.trim() === "" ? null : Number(maxHeadAge);
  const ageFilterActive = minimumAge !== null || maximumAge !== null;
  const ageRangeValid = [minimumAge, maximumAge].every((age) =>
    age === null || (Number.isInteger(age) && age >= 0 && age <= 120),
  ) && (minimumAge === null || maximumAge === null || minimumAge <= maximumAge);
  const isSearchActive = nameSearchTerms.length > 0 || selectedRTs.length > 0 || ageFilterActive;
  const matchedBuildingIds = useMemo(() => {
    if (!isSearchActive || !ageRangeValid) return [];

    return buildings.filter((building) => {
      const households = building.households ?? [];
      if (households.length === 0) {
        return nameSearchTerms.length === 0 &&
          !ageFilterActive &&
          selectedRTs.includes((building.rt ?? "").trim());
      }

      return households.some((household) => {
        const householdRT = (household.rt ?? building.rt ?? "").trim();
        if (selectedRTs.length > 0 && !selectedRTs.includes(householdRT)) return false;

        if (nameSearchTerms.length > 0) {
          const residentNames = [
            household.kepala_keluarga?.nama_lengkap ?? "",
            ...household.anggota_keluarga.map((member) => member.penduduk?.nama_lengkap ?? ""),
          ].map((name) => name.toLocaleLowerCase("id-ID"));
          if (!nameSearchTerms.some((term) => residentNames.some((name) => name.includes(term)))) {
            return false;
          }
        }

        if (ageFilterActive) {
          const age = calculateAge(household.kepala_keluarga?.tanggal_lahir);
          if (age === null) return false;
          if (minimumAge !== null && age < minimumAge) return false;
          if (maximumAge !== null && age > maximumAge) return false;
        }

        return true;
      });
    }).map((building) => building.id);
  }, [
    ageFilterActive, ageRangeValid, buildings, maximumAge, minimumAge,
    nameSearchTerms, isSearchActive, selectedRTs,
  ]);

  const resetSearch = useCallback(() => {
    setNameQuery("");
    setSelectedRTs([]);
    setMinHeadAge("");
    setMaxHeadAge("");
  }, []);

  const selectBuilding = useCallback((id: string) => {
    setSelectedProfile(null);
    setSelectedBuildingId(id);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedProfile(null);
    setSelectedBuildingId(null);
  }, []);

  if (!portalReady) return null;

  return createPortal(
    <section ref={overlayRef} tabIndex={-1} className="bj-public-map-overlay" role="dialog" aria-modal="true" aria-label="Peta Interaktif Desa Sukarami">
      <header className="bj-public-map-header">
        <div className="bj-public-map-brand">
          <span className="bj-public-map-brand__icon"><MapPinned size={21} /></span>
          <div>
            <strong>Peta Interaktif</strong>
            <small>Desa Sukarami · Kecamatan Sekayu</small>
          </div>
        </div>
        <div className="bj-public-map-header__right">
          <span className="bj-public-map-readonly"><ShieldCheck size={14} /> Tampilan publik · hanya lihat</span>
          <button ref={closeButtonRef} type="button" className="bj-public-map-close" onClick={onClose} aria-label="Tutup peta">
            <X size={19} />
            <span>Tutup peta</span>
          </button>
        </div>
      </header>

      <div className="bj-public-map-toolbar">
        <div className="bj-public-map-toolbar__controls">
          <TabList className="bj-popmap-layer-switch" appearance="segmented" label="Jenis peta">
            <Tab appearance="segmented" active={baseLayer === "satellite"} icon={<Layers3 size={15} />} onClick={() => setBaseLayer("satellite")}>Esri Satelit</Tab>
            <Tab appearance="segmented" active={baseLayer === "streets"} icon={<MapPin size={15} />} onClick={() => setBaseLayer("streets")}>Peta Jalan</Tab>
            <Tab appearance="segmented" active={baseLayer === "mapbox-satellite"} icon={<Layers3 size={15} />} onClick={() => setBaseLayer("mapbox-satellite")} disabled={!mapboxSatelliteAvailable}
              title={mapboxSatelliteAvailable ? "Mapbox Satellite — tampilan referensi" : "Tambahkan NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN untuk mengaktifkan"}>
              {mapboxSatelliteAvailable ? "Mapbox" : "Mapbox (token)"}
            </Tab>
          </TabList>
          <button
            type="button"
            className={"bj-public-map-search-toggle" + (searchOpen ? " is-open" : "") + (isSearchActive ? " has-filter" : "")}
            aria-expanded={searchOpen}
            aria-controls="bj-public-map-search-panel"
            onClick={() => setSearchOpen((value) => !value)}
          >
            <Search size={15} />
            Pencarian
            {isSearchActive && <span className="bj-public-map-search-badge">{ageRangeValid ? matchedBuildingIds.length : 0}</span>}
            <ChevronDown size={14} className="bj-public-map-search-chevron" />
          </button>
        </div>
        <span className="bj-public-map-count">
          {loading
            ? "Memuat objek..."
            : isSearchActive
              ? ageRangeValid
                ? matchedBuildingIds.length.toLocaleString("id-ID") + " rumah cocok"
                : "Rentang usia tidak valid"
              : buildings.length.toLocaleString("id-ID") + " rumah terpetakan"}
        </span>
      </div>

      {searchOpen && (
        <section className="bj-public-map-search-panel" id="bj-public-map-search-panel" aria-label="Filter pencarian rumah">
          <div className="bj-public-map-search-panel__heading">
            <div>
              <strong>Filter rumah dan keluarga</strong>
              <small>Kombinasikan nama, beberapa RT, dan rentang usia kepala keluarga.</small>
            </div>
            <div className="bj-public-map-search-panel__actions">
              <button type="button" onClick={resetSearch} disabled={!isSearchActive}>
                <RotateCcw size={13} /> Reset
              </button>
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Tutup pencarian">
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="bj-public-map-search-grid">
            <label className="bj-public-map-search-field bj-public-map-search-field--name">
              <span>Nama penduduk / kepala keluarga</span>
              <input
                type="text"
                list="bj-public-map-resident-names"
                value={nameQuery}
                onChange={(event) => setNameQuery(event.target.value)}
                placeholder="Ketik nama, pisahkan beberapa nama dengan koma"
                autoComplete="off"
              />
              <datalist id="bj-public-map-resident-names">
                {nameSuggestions.map((name) => <option key={name} value={name} />)}
              </datalist>
              <small>Nama dapat dicari sebagian. Gunakan koma untuk beberapa nama.</small>
            </label>

            <fieldset className="bj-public-map-search-field bj-public-map-search-field--rt">
              <legend>Wilayah RT <small>(bisa pilih lebih dari satu)</small></legend>
              <div className="bj-public-map-search-rt-list">
                {availableRTs.length === 0 ? (
                  <small>Data RT belum tersedia.</small>
                ) : availableRTs.map((rt) => (
                  <label key={rt}>
                    <input
                      type="checkbox"
                      checked={selectedRTs.includes(rt)}
                      onChange={(event) => setSelectedRTs((current) =>
                        event.target.checked ? [...current, rt] : current.filter((value) => value !== rt)
                      )}
                    />
                    <span>RT {rt}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="bj-public-map-search-field bj-public-map-search-field--age">
              <legend>Usia kepala keluarga</legend>
              <div className="bj-public-map-age-range">
                <label>
                  <span>Minimal</span>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    inputMode="numeric"
                    value={minHeadAge}
                    onChange={(event) => setMinHeadAge(event.target.value)}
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
                    value={maxHeadAge}
                    onChange={(event) => setMaxHeadAge(event.target.value)}
                    placeholder="40"
                  />
                </label>
              </div>
              <small>Contoh: 30–40 tahun. Usia dihitung dari tanggal lahir kepala keluarga.</small>
            </fieldset>
          </div>

          <div className="bj-public-map-search-panel__footer">
            <span>
              {isSearchActive
                ? ageRangeValid
                  ? matchedBuildingIds.length.toLocaleString("id-ID") + " rumah memenuhi kombinasi filter."
                  : "Periksa kembali rentang usia. Nilai harus 0–120 dan usia minimal tidak boleh melebihi maksimal."
                : "Belum ada filter aktif. Semua polygon memakai warna garis sesuai pengaturan layer."}
            </span>
            {isSearchActive && ageRangeValid && matchedBuildingIds.length > 0 && (
              <span className="bj-public-map-search-result-key"><i /> Highlight hasil pencarian</span>
            )}
          </div>
        </section>
      )}

      <div className="bj-public-map-viewport">
        <MapCanvas
          buildings={buildings}
          elements={EMPTY_ELEMENTS}
          layers={EMPTY_LAYERS}
          elementVisibility={EMPTY_VISIBILITY}
          selectedBuildingId={selectedBuildingId}
          selectedBuildingIds={[]}
          movingBuildingId={null}
          householdHeads={{}}
          linkedBuildingIds={linkedBuildingIds}
          buildingFillOpacity={0.6}
          buildingStrokeColor="#F4C430"
          buildingStrokeWeight={4}
          highlightedBuildingIds={ageRangeValid ? matchedBuildingIds : []}
          highlightedBuildingColor="#7C3AED"
          highlightedBuildingFillOpacity={0.44}
          draggingHouseholdId={null}
          onHouseholdDrop={noopDrop}
          selectedElementId={null}
          selectedElementIds={[]}
          initialCenter={INITIAL_CENTER}
          baseLayer={baseLayer}
          drawSignal={0}
          rectangleDrawSignal={0}
          drawingTool={null}
          cancelSignal={0}
          featureDrawSignal={0}
          undoSignal={0}
          smoothCurves={false}
          featureDrawConfig={null}
          onDrawingStateChange={noop}
          onExitDrawingTool={noop}
          onDrawVertexCountChange={noop}
          pendingGeometry={null}
          pendingFeatureGeometry={null}
          editingBuildingId={null}
          editingElementId={null}
          onSelectBuilding={selectBuilding}
          onClearSelection={clearSelection}
          onSelectElement={noopSelectElement}
          onPolygonCreated={noopPolygon}
          onPolygonEdited={noopPolygonEdit}
          onFeatureCreated={noopFeature}
          onFeatureEdited={noopFeatureEdit}
        />

        {loading && (
          <div className="bj-public-map-status">
            <LoaderCircle size={19} className="bj-popmap-spin" />
            Memuat data peta desa...
          </div>
        )}
        {!loading && error && <div className="bj-public-map-error">{error}</div>}
        {!loading && !error && buildings.length === 0 && (
          <div className="bj-public-map-status">Belum ada bangunan terverifikasi yang dapat ditampilkan.</div>
        )}

        {selectedBuilding && (
          <div className="bj-popmap-family-backdrop bj-public-map-popup-layer" onClick={clearSelection}>
            <div className={"bj-popmap-family-layout" + (selectedProfile ? " has-profile" : "")} role="dialog" aria-modal="true" aria-label="Detail keluarga pada rumah" onClick={(event) => event.stopPropagation()}>
              <section className="bj-popmap-family-popup">
                <header className="bj-popmap-family-popup__head">
                  <div className="bj-popmap-family-popup__identity">
                    <span className="bj-popmap-family-popup__map-icon"><MapPin size={18} /></span>
                    <div>
                      <span className="bj-eyebrow">LOKASI RUMAH · {selectedBuilding.kode_bangunan}</span>
                      <h2>Detail keluarga</h2>
                      <small>{formatFamilyAddress(selectedBuilding)}, Desa Sukarami</small>
                    </div>
                  </div>
                  <button type="button" onClick={clearSelection} aria-label="Tutup detail keluarga"><X size={18} /></button>
                </header>
                <div className="bj-popmap-family-popup__summary">
                  <span><MapPinned size={14} /> {selectedBuilding.households.length} KK tertaut</span>
                  <span><Users size={14} /> {selectedBuilding.households.reduce((count, household) => count + household.anggota_keluarga.length, 0)} anggota tercatat</span>
                  <span className="bj-public-map-no-nik"><ShieldCheck size={13} /> NIK tidak ditampilkan</span>
                </div>
                <div className="bj-popmap-family-popup__body">
                  {selectedBuilding.households.length === 0 ? (
                    <div className="bj-popmap-family-empty">
                      <span><Users size={24} /></span>
                      <strong>Rumah ini belum tertaut dengan KK</strong>
                      <p>Belum ada Kartu Keluarga aktif yang terhubung dengan lokasi rumah ini.</p>
                    </div>
                  ) : selectedBuilding.households.map((household) => {
                    const members = [...household.anggota_keluarga].sort(
                      (a, b) => (a.nomor_urut ?? 999) - (b.nomor_urut ?? 999),
                    );
                    const activeCount = members.filter((member) => member.status_anggota === "aktif").length;
                    return (
                      <article className="bj-popmap-family-household" key={household.id}>
                        <div className="bj-popmap-family-household__head">
                          <div><span>DATA KARTU KELUARGA</span><strong>KK {household.nomor_kk}</strong></div>
                          <span className="bj-popmap-family-count">{activeCount} aktif · {members.length} total</span>
                        </div>
                        <div className="bj-popmap-family-address">
                          <MapPin size={13} />
                          <span>{formatFamilyAddress(household)}</span>
                        </div>
                        {household.kepala_keluarga && (
                          <button
                            type="button"
                            className="bj-popmap-family-headperson"
                            onClick={() => setSelectedProfile(household.kepala_keluarga)}
                          >
                            <span className="bj-popmap-family-person-avatar is-head">
                              {household.kepala_keluarga.nama_lengkap.slice(0, 1).toUpperCase()}
                            </span>
                            <span>
                              <small>KEPALA KELUARGA</small>
                              <strong>{household.kepala_keluarga.nama_lengkap}</strong>
                              <small>Identitas penduduk · NIK tidak dipublikasikan</small>
                            </span>
                            <ChevronRight size={16} />
                          </button>
                        )}
                        <div className="bj-popmap-family-members-heading">
                          <strong>Anggota keluarga</strong><span>{members.length} orang</span>
                        </div>
                        <div className="bj-popmap-family-members">
                          {members.map((member) => (
                            <button
                              type="button"
                              className="bj-popmap-family-member"
                              key={member.id}
                              onClick={() => { if (member.penduduk) setSelectedProfile(member.penduduk); }}
                              disabled={!member.penduduk}
                            >
                              <span className="bj-popmap-family-person-avatar">
                                {(member.penduduk?.nama_lengkap ?? "?").slice(0, 1).toUpperCase()}
                              </span>
                              <span className="bj-popmap-family-member__copy">
                                <strong>{member.penduduk?.nama_lengkap ?? "Data penduduk tidak ditemukan"}</strong>
                                <small>{roleLabels[member.hubungan_keluarga] ?? member.hubungan_keluarga}</small>
                              </span>
                              <span className={"bj-popmap-family-member__status" + (member.status_anggota !== "aktif" ? " is-inactive" : "")}>
                                {member.status_anggota === "aktif" ? "Aktif" : member.status_anggota === "meninggal" ? "Meninggal" : "Keluar"}
                              </span>
                              <ChevronRight size={15} />
                            </button>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
                <footer className="bj-popmap-family-popup__foot">
                  <span><ShieldCheck size={14} /> Identitas keluarga tampil tanpa nomor NIK</span>
                  <div><button type="button" className="bj-button bj-button--outline" onClick={clearSelection}>Tutup detail</button></div>
                </footer>
              </section>

              {selectedProfile && (
                <aside className="bj-popmap-resident-profile">
                  <header>
                    <div>
                      <span className="bj-popmap-profile-avatar"><UserRound size={23} /></span>
                      <div>
                        <span className="bj-eyebrow">PROFIL PENDUDUK</span>
                        <h3>{selectedProfile.nama_lengkap}</h3>
                        <small>{formatGender(selectedProfile.jenis_kelamin)}</small>
                      </div>
                    </div>
                    <button type="button" onClick={() => setSelectedProfile(null)} aria-label="Tutup detail penduduk"><X size={17} /></button>
                  </header>
                  <div className="bj-popmap-resident-profile__body">
                    <div className="bj-popmap-profile-highlight bj-public-map-profile-privacy">
                      <span>IDENTITAS PENDUDUK</span>
                      <strong>Nomor NIK tidak ditampilkan pada halaman publik</strong>
                    </div>
                    <div className="bj-popmap-profile-grid">
                      <div><small>Tempat lahir</small><strong>{selectedProfile.tempat_lahir || "Belum diisi"}</strong></div>
                      <div><small>Tanggal lahir</small><strong>{formatResidentDate(selectedProfile.tanggal_lahir)}</strong></div>
                      <div><small>Agama</small><strong>{selectedProfile.agama || "Belum diisi"}</strong></div>
                      <div><small>Status perkawinan</small><strong>{selectedProfile.status_perkawinan || "Belum diisi"}</strong></div>
                      <div><small>Pekerjaan</small><strong>{selectedProfile.pekerjaan || "Belum diisi"}</strong></div>
                      <div><small>Pendidikan terakhir</small><strong>{selectedProfile.pendidikan_terakhir || "Belum diisi"}</strong></div>
                      <div><small>Kewarganegaraan</small><strong>{selectedProfile.kewarganegaraan || "Belum diisi"}</strong></div>
                      <div><small>Status penduduk</small><strong>{selectedProfile.status_penduduk || "Belum diisi"}</strong></div>
                      <div className="is-wide">
                        <small>Alamat</small>
                        <strong>{[
                          selectedProfile.alamat,
                          selectedProfile.rt ? "RT " + selectedProfile.rt : null,
                          selectedProfile.rw ? "RW " + selectedProfile.rw : null,
                          selectedProfile.dusun ? "Dusun " + selectedProfile.dusun : null,
                        ].filter(Boolean).join(", ") || "Belum diisi"}</strong>
                      </div>
                      <div><small>Nomor telepon</small><strong>{selectedProfile.nomor_telepon || "Belum diisi"}</strong></div>
                      <div><small>Email</small><strong>{selectedProfile.email || "Belum diisi"}</strong></div>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          </div>
        )}
      </div>
    </section>,
    document.body,
  );
}
