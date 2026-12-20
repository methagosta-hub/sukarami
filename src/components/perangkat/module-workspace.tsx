"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowDownToLine, ArrowUpRight, CircleHelp, Database, FileSearch, Info, RefreshCw,
  Search, ShieldAlert, X, Plus, Pencil, Save, LoaderCircle, CircleAlert,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { HouseholdMembersManager } from "./household-members-manager";
import { AlamatLengkapField } from "@/components/ui/alamat-lengkap-field";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Tab, TabList } from "@/components/ui/tabs";
import { formatFullAddress, hasAnyRegionAddress, isCompleteRegionAddress, parseRegionAddress, serializeRegionAddress } from "@/lib/perangkat/alamat-wilayah";
import type { FormField, FormOption } from "@/lib/perangkat-form-schemas";

type Field = { key: string; label: string; format?: "date" | "age" | "datetime" | "time" | "money" | "boolean" | "percent" | "status" | "json" | "relation_name" | "relation_number" };
type Row = Record<string, unknown>;
type Section = {
  key: string;
  title: string;
  description: string;
  table: string;
  select: string;
  orderBy: string;
  ascending?: boolean;
  filter?: { column: string; value: string };
  exclude?: { column: string; value: string };
  detailHref?: string;
  detailKey?: string;
  loaded: boolean;
  rows: Row[];
  count: number;
  error: string | null;
  columns: Field[];
  formFields: FormField[];
  writeDisabledReason?: string;
};
type Regulation = { label: string; url: string; note: string };
type ChecklistItem = { label: string; state: "tersedia" | "perlu_dilengkapi" | "modul_terpisah"; note: string };
export type ModuleGuide = {
  title: string;
  purpose: string;
  audience: string;
  notFor?: string;
  steps: { title: string; description: string }[];
  nextLinks?: { label: string; href: string; description: string }[];
};
type Props = {
  title: string;
  eyebrow: string;
  description: string;
  sections: Section[];
  note?: string;
  regulations: Regulation[];
  checklist?: ChecklistItem[];
  guide?: ModuleGuide;
  desaId: string;
  penggunaId: string;
  authUserId: string;
  lookups: Record<string, FormOption[]>;
  populationRegions: { dusun: string[]; rw: string[]; rt: string[] };
  canManageHouseholdMembers: boolean;
};

type MutationResult = { error: { message: string } | null };
type RpcResult = { data: unknown; error: { message: string } | null };
type QueryResult = { data: Row | null; error: { message: string } | null };
type RowsQueryResult = { data: Row[] | null; error: { message: string } | null; count: number | null };
type FilterQuery = {
  eq: (column: string, value: string) => FilterQuery;
  neq: (column: string, value: string) => FilterQuery;
  in: (column: string, values: string[]) => FilterQuery;
  order: (column: string, options: { ascending: boolean; nullsFirst?: boolean }) => FilterQuery;
  or: (filters: string) => FilterQuery;
  ilike: (column: string, pattern: string) => FilterQuery;
  range: (from: number, to: number) => Promise<RowsQueryResult>;
  is: (column: string, value: null) => FilterQuery;
  limit: (value: number) => Promise<RowsQueryResult>;
  single: () => Promise<QueryResult>;
};
type UpdateQuery = {
  eq: (column: string, value: string) => UpdateQuery;
  select: (columns: string) => FilterQuery;
};
type RealtimeChannelLike = {
  on: (event: "postgres_changes", filter: { event: "*"; schema: "public"; table: string; filter?: string }, callback: () => void) => RealtimeChannelLike;
  subscribe: () => RealtimeChannelLike;
};
type DynamicClient = {
  from: (table: string) => {
    insert: (values: Row) => Promise<MutationResult>;
    update: (values: Row) => UpdateQuery;
    select: (columns: string, options?: { count?: "exact" | "estimated" }) => FilterQuery;
  };
  rpc: (functionName: string, args: Row) => Promise<RpcResult>;
  channel: (name: string) => RealtimeChannelLike;
  removeChannel: (channel: RealtimeChannelLike) => Promise<unknown>;
};
type PopulationQualitySnapshot = {
  totalResidents: number;
  totalHouseholds: number;
  activeMembers: number;
  missingNik: number;
  invalidNik: number;
  duplicateNikGroups: number;
  nikBirthDateMismatch: number;
  missingResidentKk: number;
  invalidKk: number;
  duplicateKkGroups: number;
  residentsKkWithoutMaster: number;
  residentsWithSameKkNotLinked: number;
  residentsKkAcrossMultipleRecords: number;
  membersWithKkMismatch: number;
  householdsMarkedForVerification: number;
  householdsWithoutActiveMembers: number;
  headsNotActiveMembers: number;
  linkedHouseholds: number;
  unlinkedHouseholds: number;
  householdsWithMultipleHomes: number;
};
type HouseholdHomeLinks = Record<string, string[]>;
function normalizeIdentityNumber(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}
function countDuplicateGroups(values: unknown[]) {
  const frequencies = new Map<string, number>();
  values.forEach((value) => {
    const normalized = normalizeIdentityNumber(value);
    if (normalized) frequencies.set(normalized, (frequencies.get(normalized) ?? 0) + 1);
  });
  return Array.from(frequencies.values()).filter((count) => count > 1).length;
}
function nikMatchesBirthDate(nikValue: unknown, birthValue: unknown, genderValue: unknown) {
  const nik = normalizeIdentityNumber(nikValue);
  const birth = String(birthValue ?? "");
  const gender = String(genderValue ?? "");
  const match = birth.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!/^\d{16}$/.test(nik) || !match || !["laki_laki", "perempuan"].includes(gender)) return true;
  const day = Number(match[3]) + (gender === "perempuan" ? 40 : 0);
  const encodedDate = nik.slice(6, 12);
  const expectedDate = String(day).padStart(2, "0") + match[2] + match[1].slice(-2);
  return encodedDate === expectedDate;
}

const statusLabels: Record<string, string> = {
  draft: "Draft", diajukan: "Diajukan", verifikasi_rt_rw: "Verifikasi RT/RW",
  verifikasi_desa: "Verifikasi desa", perlu_perbaikan: "Perlu perbaikan",
  menunggu_persetujuan: "Menunggu persetujuan", disetujui: "Disetujui", ditolak: "Ditolak",
  pembuatan_dokumen: "Pembuatan dokumen", ditandatangani: "Ditandatangani",
  diterbitkan: "Diterbitkan", selesai: "Selesai", dibatalkan: "Dibatalkan",
  diterima: "Diterima", diverifikasi: "Diverifikasi", ditugaskan: "Ditugaskan",
  ditindaklanjuti: "Ditindaklanjuti", menunggu_pelapor: "Menunggu pelapor",
  diarsipkan: "Diarsipkan", baru: "Baru", diproses: "Diproses", terkirim: "Terkirim",
  konsep: "Konsep", direncanakan: "Direncanakan", persiapan: "Persiapan",
  berjalan: "Berjalan", terhambat: "Terhambat", belum_dimulai: "Belum dimulai",
  ditunda: "Ditunda", rancangan: "Rancangan", ditetapkan: "Ditetapkan", ditutup: "Ditutup",
  terverifikasi: "Terverifikasi", aktif: "Aktif", nonaktif: "Nonaktif",
  cuti: "Cuti", berhenti: "Berhenti", hadir: "Hadir", izin: "Izin", sakit: "Sakit",
  alpa: "Tanpa keterangan", rahasia: "Rahasia", terbatas: "Terbatas", publik: "Publik",
  sudah_tertaut: "Sudah tertaut", belum_tertaut: "Belum tertaut", multi_rumah: "Tertaut ke beberapa rumah", memeriksa: "Memeriksa...", keluar: "Keluar",
  baik: "Baik", rusak_ringan: "Rusak ringan", rusak_berat: "Rusak berat",
};

function humanize(value: string) {
  return statusLabels[value] ?? value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function displayValue(value: unknown, format?: Field["format"]) {
  if (value === null || value === undefined || value === "") return "—";
  if (format === "date") {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(date);
  }
  if (format === "age") {
    const birth = new Date(String(value) + "T00:00:00");
    if (Number.isNaN(birth.getTime())) return "—";
    const now = new Date();
    let years = now.getFullYear() - birth.getFullYear();
    const beforeBirthday = now.getMonth() < birth.getMonth()
      || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
    if (beforeBirthday) years -= 1;
    return years < 0 ? "Periksa tanggal" : `${years} tahun`;
  }
  if (format === "datetime") {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
  }
  if (format === "time") {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(date);
  }
  if (format === "money") return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
  if (format === "boolean") return value === true ? "Ya" : value === false ? "Tidak" : String(value);
  if (format === "percent") return String(Number(value).toLocaleString("id-ID")) + "%";
  if (format === "status") return humanize(String(value));
  if (format === "relation_name" || format === "relation_number") {
    const item = Array.isArray(value) ? value[0] : value;
    if (item && typeof item === "object") {
      const related = item as Record<string, unknown>;
      const candidate = format === "relation_name" ? related.nama_lengkap : related.nomor_kk;
      return candidate ? String(candidate) : "—";
    }
    return "—";
  }
  if (Array.isArray(value)) return value.map((item) => String(item)).join(", ");
  if (typeof value === "object") {
    const region = formatFullAddress(value);
    if (region) return region;
    const candidate = value as Record<string, unknown>;
    if (Object.keys(candidate).length === 0 || "province_code" in candidate || "regency_code" in candidate || "village_code" in candidate) return "—";
    return JSON.stringify(value);
  }
  return String(value);
}

function csvCell(value: unknown) {
  const raw = value === null || value === undefined ? "" : Array.isArray(value) ? value.join("; ") : typeof value === "object" ? (formatFullAddress(value) || JSON.stringify(value)) : String(value);
  return "\"" + raw.replaceAll("\"", "\"\"") + "\"";
}

function dateTimeToInput(value: unknown) {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function makeInitialValues(fields: FormField[], row?: Row | null) {
  const values: Record<string, string | boolean> = {};
  for (const field of fields) {
    const current = row?.[field.key];
    if (field.type === "address") {
      values[field.key] = serializeRegionAddress(parseRegionAddress(current));
    } else if (field.type === "checkbox") {
      values[field.key] = current === undefined ? field.defaultValue === true : current === true;
    } else if (current !== undefined && current !== null) {
      values[field.key] = field.type === "datetime-local" ? dateTimeToInput(current) : String(current);
    } else {
      values[field.key] = typeof field.defaultValue === "string" ? field.defaultValue : "";
    }
  }
  return values;
}

function addressCompanions(addressKey: string, available: Set<string>) {
  const candidates: Record<string, { street?: string; rt?: string; rw?: string; dusun?: string }> = {
    alamat_wilayah: { street: ["alamat", "alamat_lokasi"].find((key) => available.has(key)), rt: "rt", rw: "rw", dusun: "dusun" },
    lokasi_wilayah: { street: ["lokasi_usulan", "lokasi"].find((key) => available.has(key)) },
    alamat_asal_wilayah: { street: "alamat_asal", rt: "rt_asal", rw: "rw_asal", dusun: "dusun_asal" },
    alamat_tujuan_wilayah: { street: "alamat_tujuan", rt: "rt_tujuan", rw: "rw_tujuan", dusun: "dusun_tujuan" },
  };
  const found = candidates[addressKey] ?? {};
  return Object.fromEntries(Object.entries(found).filter(([, key]) => typeof key === "string" && available.has(key))) as Record<string, string>;
}

function valueForDatabase(field: FormField, value: string | boolean): unknown {
  if (field.type === "checkbox") return value === true;
  if (field.type === "number") return value === "" ? null : Number(value);
  if (field.type === "array") return String(value).split(",").map((item) => item.trim()).filter(Boolean);
  if (field.type === "json") {
    const raw = String(value).trim();
    return raw ? JSON.parse(raw) : {};
  }
  if (field.type === "datetime-local") return value ? new Date(String(value)).toISOString() : null;
  if (field.type === "address") return parseRegionAddress(value);
  if (typeof value === "string" && value.trim() === "") return null;
  return typeof value === "string" ? value.trim() : value;
}

function RelationSearchField({
  table,
  value,
  desaId,
  label,
  required,
  disabled,
  onChange,
}: {
  table: "penduduk" | "kartu_keluarga";
  value: string;
  desaId: string;
  label: string;
  required: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const client = useMemo(() => createClient() as unknown as DynamicClient, []);
  const [term, setTerm] = useState("");
  const [selectedOption, setSelectedOption] = useState<{ id: string; label: string } | null>(null);
  const [searchResult, setSearchResult] = useState<{
    term: string;
    loading: boolean;
    options: Array<{ value: string; label: string }>;
  }>({ term: "", loading: false, options: [] });
  const searchColumn = table === "penduduk" ? "nama_lengkap" : "nomor_kk";
  const minimumLength = table === "penduduk" ? 2 : 4;
  const searchPlaceholder = table === "penduduk" ? "Ketik nama penduduk, minimal 2 huruf..." : "Ketik nomor KK, minimal 4 digit...";
  const normalizedTerm = term.trim();
  const currentSearch = searchResult.term === normalizedTerm ? searchResult : null;
  const options = currentSearch?.options ?? [];
  const loading = currentSearch?.loading ?? false;

  useEffect(() => {
    let active = true;
    if (!value) return () => { active = false; };
    const loadSelected = async () => {
      const result = await client.from(table).select("id," + searchColumn)
        .eq("desa_id", desaId).eq("id", value).limit(1);
      if (!active) return;
      const row = result.data?.[0];
      setSelectedOption({
        id: value,
        label: row ? String(row[searchColumn] ?? "") : "Relasi tidak ditemukan",
      });
    };
    void loadSelected();
    return () => { active = false; };
  }, [client, desaId, searchColumn, table, value]);

  useEffect(() => {
    let active = true;
    if (normalizedTerm.length < minimumLength) return () => { active = false; };
    const timer = window.setTimeout(() => {
      setSearchResult({ term: normalizedTerm, loading: true, options: [] });
      void (async () => {
        let query = client.from(table).select("id," + searchColumn).eq("desa_id", desaId);
        query = query.ilike(searchColumn, "%" + normalizedTerm + "%");
        const result = await query.order(searchColumn, { ascending: true }).limit(15);
        if (!active) return;
        setSearchResult({
          term: normalizedTerm,
          loading: false,
          options: result.error ? [] : (result.data ?? []).map((row) => ({
            value: String(row.id),
            label: String(row[searchColumn] ?? ""),
          })),
        });
      })();
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [client, desaId, minimumLength, normalizedTerm, searchColumn, table]);

  return (
    <div className="bj-module-relation-search">
      {value && (
        <div className="bj-module-relation-search__selected">
          <span>{selectedOption?.id === value ? selectedOption.label : "Memuat relasi terpilih..."}</span>
          {!disabled && <button type="button" onClick={() => { onChange(""); setTerm(""); }}>Ganti</button>}
        </div>
      )}
      {!value && (
        <>
          <Input
            aria-label={label}
            value={term}
            disabled={disabled}
            required={required}
            placeholder={searchPlaceholder}
            onChange={(event) => setTerm(event.target.value)}
          />
          {loading && <small className="bj-module-relation-search__hint">Mencari data...</small>}
          {options.length > 0 && (
            <div className="bj-module-relation-search__options">
              {options.map((option) => (
                <button type="button" key={option.value} onClick={() => {
                  onChange(option.value);
                  setSelectedOption({ id: option.value, label: option.label });
                  setTerm("");
                }}>
                  {option.label}
                </button>
              ))}
            </div>
          )}
          {!loading && normalizedTerm.length >= minimumLength && options.length === 0 && (
            <small className="bj-module-relation-search__hint">Tidak ada hasil yang cocok.</small>
          )}
        </>
      )}
      {required && !value && <small className="bj-module-relation-search__hint">Pilih satu rekaman yang sudah ada; sistem tidak membuat identitas baru dari isian ini.</small>}
    </div>
  );
}

function FieldHelp({ text }: { text: string }) {
  return (
    <details className="bj-field-help">
      <summary aria-label="Buka petunjuk pengisian" title="Petunjuk pengisian"><Info size={13} /></summary>
      <div role="tooltip">{text}</div>
    </details>
  );
}

export function ModuleWorkspace({
  title, eyebrow, description, sections, note, regulations, checklist, guide, desaId, penggunaId, authUserId, lookups, populationRegions, canManageHouseholdMembers,
}: Props) {
  const router = useRouter();
  const isServiceModule = title === "Standar Pelayanan & SPM";
  const [spmHelpOpen, setSpmHelpOpen] = useState(false);
  const supabase = useMemo(() => createClient() as unknown as DynamicClient, []);
  const [sectionRows, setSectionRows] = useState(sections);
  const [loadingSectionKey, setLoadingSectionKey] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState(sections[0]?.key ?? "");
  const [moduleHelpOpen, setModuleHelpOpen] = useState(false);
  const [moduleInfoOpen, setModuleInfoOpen] = useState(false);
  const [populationQualityOpen, setPopulationQualityOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [initialFormValues, setInitialFormValues] = useState<Record<string, string | boolean>>({});
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Row | null>(null);
  // Shared pagination for every operational module list; Penduduk keeps its
  // richer filter/sort query but uses the same pagination controls.
  const [dataPage, setDataPage] = useState(1);
  const [dataPageSize, setDataPageSize] = useState(50);
  const sectionSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sectionRequestId = useRef(0);
  const [populationPage, setPopulationPage] = useState(1);
  const [populationPageSize, setPopulationPageSize] = useState(50);
  const [populationSort, setPopulationSort] = useState("nama_asc");
  const [populationDusun, setPopulationDusun] = useState("");
  const [populationRw, setPopulationRw] = useState("");
  const [populationRt, setPopulationRt] = useState("");
  const [populationGender, setPopulationGender] = useState("");
  const [populationStatus, setPopulationStatus] = useState("");
  const [populationLoading, setPopulationLoading] = useState(false);
  const populationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const populationRequestId = useRef(0);
  const [populationQuality, setPopulationQuality] = useState<PopulationQualitySnapshot | null>(null);
  const [populationQualityLoading, setPopulationQualityLoading] = useState(false);
  const [populationQualityError, setPopulationQualityError] = useState("");
  const isPopulationModule = title === "Data Kependudukan";
  const [householdHomeLinks, setHouseholdHomeLinks] = useState<HouseholdHomeLinks>({});
  const [householdLinksReady, setHouseholdLinksReady] = useState(false);
  const qualityRequestId = useRef(0);

  const loadPopulationQuality = useCallback(async () => {
    if (title !== "Data Kependudukan" || !populationQualityOpen) return;
    const requestId = ++qualityRequestId.current;
    setPopulationQualityLoading(true);
    setPopulationQualityError("");

    const readAll = async (table: string, columns: string, activeOnly = false) => {
      const rows: Row[] = [];
      for (let from = 0; ; from += 1000) {
        let query = supabase.from(table).select(columns).eq("desa_id", desaId);
        if (table === "bangunan_rumah_kartu_keluarga") query = query.is("berlaku_sampai", null);
        if (activeOnly && table === "anggota_keluarga") {
          query = query.eq("status_anggota", "aktif").is("tanggal_akhir", null);
        }
        const result = await query.range(from, from + 999);
        if (result.error) throw new Error(result.error.message);
        const page = result.data ?? [];
        rows.push(...page);
        if (page.length < 1000) break;
      }
      return rows;
    };

    try {
      const [residents, households, members, activeLinks] = await Promise.all([
        readAll("penduduk", "id,nama_lengkap,nik,nomor_kartu_keluarga,tanggal_lahir,jenis_kelamin"),
        readAll("kartu_keluarga", "id,nomor_kk,kepala_keluarga_id,perlu_verifikasi,status_kk"),
        readAll("anggota_keluarga", "id,kartu_keluarga_id,penduduk_id,hubungan_keluarga,status_anggota,tanggal_akhir", true),
        readAll("bangunan_rumah_kartu_keluarga", "kartu_keluarga_id,bangunan_id,berlaku_sampai"),
      ]);
      if (requestId !== qualityRequestId.current) return;

      const householdById = new Map(households.map((row) => [String(row.id), row]));
      const residentById = new Map(residents.map((row) => [String(row.id), row]));
      const activeMemberPairs = new Set<string>();
      const activeMemberCountByHousehold = new Map<string, number>();
      members.forEach((member) => {
        const householdId = String(member.kartu_keluarga_id ?? "");
        const residentId = String(member.penduduk_id ?? "");
        if (!householdId || !residentId) return;
        activeMemberPairs.add(householdId + "|" + residentId);
        activeMemberCountByHousehold.set(householdId, (activeMemberCountByHousehold.get(householdId) ?? 0) + 1);
      });

      const linksByHousehold = new Map<string, Set<string>>();
      activeLinks.forEach((link) => {
        const householdId = String(link.kartu_keluarga_id ?? "");
        const buildingId = String(link.bangunan_id ?? "");
        if (!householdId || !buildingId) return;
        const existing = linksByHousehold.get(householdId) ?? new Set<string>();
        existing.add(buildingId);
        linksByHousehold.set(householdId, existing);
      });
      const nextHomeLinks: HouseholdHomeLinks = {};
      linksByHousehold.forEach((buildingIds, householdId) => {
        nextHomeLinks[householdId] = Array.from(buildingIds);
      });

      const householdNumberSet = new Set(
        households.map((row) => normalizeIdentityNumber(row.nomor_kk)).filter(Boolean),
      );
      const householdRecordsByNumber = new Map<string, Set<string>>();
      households.forEach((row) => {
        const number = normalizeIdentityNumber(row.nomor_kk);
        if (!number) return;
        const ids = householdRecordsByNumber.get(number) ?? new Set<string>();
        ids.add(String(row.id));
        householdRecordsByNumber.set(number, ids);
      });

      let missingResidentKk = 0;
      let residentsKkWithoutMaster = 0;
      const residentsByKk = new Map<string, number>();
      let nikBirthDateMismatch = 0;
      residents.forEach((row) => {
        const nik = String(row.nik ?? "").trim();
        const kkNumber = normalizeIdentityNumber(row.nomor_kartu_keluarga);
        if (!kkNumber) missingResidentKk += 1;
        else {
          if (!householdNumberSet.has(kkNumber)) residentsKkWithoutMaster += 1;
          residentsByKk.set(kkNumber, (residentsByKk.get(kkNumber) ?? 0) + 1);
        }
        if (nik && /^\d{16}$/.test(nik) && row.tanggal_lahir && row.jenis_kelamin
          && !nikMatchesBirthDate(nik, row.tanggal_lahir, row.jenis_kelamin)) {
          nikBirthDateMismatch += 1;
        }
      });

      let householdsWithoutActiveMembers = 0;
      let headsNotActiveMembers = 0;
      let householdsMarkedForVerification = 0;
      households.forEach((household) => {
        const householdId = String(household.id);
        if ((activeMemberCountByHousehold.get(householdId) ?? 0) === 0) householdsWithoutActiveMembers += 1;
        if (household.perlu_verifikasi === true) householdsMarkedForVerification += 1;
        const headId = String(household.kepala_keluarga_id ?? "");
        if (headId && !activeMemberPairs.has(householdId + "|" + headId)) headsNotActiveMembers += 1;
      });

      let residentsWithSameKkNotLinked = 0;
      residents.forEach((resident) => {
        const number = normalizeIdentityNumber(resident.nomor_kartu_keluarga);
        const masterIds = number ? householdRecordsByNumber.get(number) : undefined;
        if (
          number &&
          (residentsByKk.get(number) ?? 0) > 1 &&
          masterIds?.size === 1 &&
          !activeMemberPairs.has(Array.from(masterIds)[0] + "|" + String(resident.id))
        ) residentsWithSameKkNotLinked += 1;
      });

      let membersWithKkMismatch = 0;
      members.forEach((member) => {
        const person = residentById.get(String(member.penduduk_id ?? ""));
        const household = householdById.get(String(member.kartu_keluarga_id ?? ""));
        const personNumber = normalizeIdentityNumber(person?.nomor_kartu_keluarga);
        const householdNumber = normalizeIdentityNumber(household?.nomor_kk);
        if (personNumber && householdNumber && personNumber !== householdNumber) membersWithKkMismatch += 1;
      });

      const linkedHouseholds = households.filter((household) => (linksByHousehold.get(String(household.id))?.size ?? 0) > 0).length;
      const householdsWithMultipleHomes = households.filter((household) => (linksByHousehold.get(String(household.id))?.size ?? 0) > 1).length;

      setHouseholdHomeLinks(nextHomeLinks);
      setHouseholdLinksReady(true);
      setPopulationQuality({
        totalResidents: residents.length,
        totalHouseholds: households.length,
        activeMembers: members.length,
        missingNik: residents.filter((row) => !String(row.nik ?? "").trim()).length,
        invalidNik: residents.filter((row) => {
          const value = String(row.nik ?? "").trim();
          return Boolean(value) && !/^\d{16}$/.test(value);
        }).length,
        duplicateNikGroups: countDuplicateGroups(residents.map((row) => row.nik)),
        nikBirthDateMismatch,
        missingResidentKk,
        invalidKk: households.filter((row) => !/^\d{16}$/.test(String(row.nomor_kk ?? "").trim())).length,
        duplicateKkGroups: countDuplicateGroups(households.map((row) => row.nomor_kk)),
        residentsKkWithoutMaster,
        residentsWithSameKkNotLinked,
        residentsKkAcrossMultipleRecords: Array.from(residentsByKk.keys()).filter((number) => (householdRecordsByNumber.get(number)?.size ?? 0) > 1).length,
        membersWithKkMismatch,
        householdsMarkedForVerification,
        householdsWithoutActiveMembers,
        headsNotActiveMembers,
        linkedHouseholds,
        unlinkedHouseholds: Math.max(0, households.length - linkedHouseholds),
        householdsWithMultipleHomes,
      });
    } catch (error) {
      if (requestId === qualityRequestId.current) {
        setPopulationQualityError(error instanceof Error ? error.message : "Audit kependudukan belum dapat dimuat.");
      }
    } finally {
      if (requestId === qualityRequestId.current) setPopulationQualityLoading(false);
    }
  }, [desaId, populationQualityOpen, supabase, title]);

  useEffect(() => {
    if (title !== "Data Kependudukan" || !populationQualityOpen) return;
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    if (!populationQuality) void loadPopulationQuality();
    const scheduleReload = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        if (active) void loadPopulationQuality();
      }, 250);
    };
    const channel = supabase
      .channel("kependudukan-quality-sync:" + desaId)
      .on("postgres_changes", { event: "*", schema: "public", table: "penduduk", filter: "desa_id=eq." + desaId }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "kartu_keluarga", filter: "desa_id=eq." + desaId }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "anggota_keluarga", filter: "desa_id=eq." + desaId }, scheduleReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "bangunan_rumah_kartu_keluarga", filter: "desa_id=eq." + desaId }, scheduleReload)
      .subscribe();
    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
      qualityRequestId.current += 1;
    };
  }, [desaId, loadPopulationQuality, populationQuality, populationQualityOpen, supabase, title]);

  const activeSection = sectionRows.find((section) => section.key === activeKey) ?? sectionRows[0];
  const availableFormKeys = new Set((activeSection?.formFields ?? []).map((field) => field.key));
  const addressGroups = (activeSection?.formFields ?? [])
    .filter((field) => field.type === "address")
    .map((field) => ({ field, companions: addressCompanions(field.key, availableFormKeys) }));
  const hiddenAddressManualKeys = new Set(addressGroups.flatMap(({ companions }) => Object.values(companions)));
  const baseDisplayColumns = (activeSection?.columns ?? [])
    .filter((field) => !hiddenAddressManualKeys.has(field.key))
    .map((field) => addressGroups.some((group) => group.field.key === field.key)
      ? { ...field, label: "Alamat lengkap" }
      : field);
  const displayColumns = activeSection?.table === "kartu_keluarga"
    ? [...baseDisplayColumns, { key: "status_tautan_rumah", label: "Tautan rumah", format: "status" as const }]
    : baseDisplayColumns;

  function householdHomeStatus(row: Row) {
    if (!householdLinksReady) return "memeriksa";
    const linkedCount = (householdHomeLinks[String(row.id)] ?? []).length;
    return linkedCount > 1 ? "multi_rumah" : linkedCount === 1 ? "sudah_tertaut" : "belum_tertaut";
  }

  function displayRowValue(row: Row, field: Field) {
    if (field.key === "status_tautan_rumah") return displayValue(householdHomeStatus(row), "status");
    return addressGroups.some((group) => group.field.key === field.key)
      ? addressValueFromRow(row, field.key) || "—"
      : displayValue(row[field.key], field.format);
  }

  function addressValueFromRow(row: Row, key: string) {
    const group = addressGroups.find((item) => item.field.key === key);
    if (!group) return formatFullAddress(row[key]);
    const companions = group.companions;
    return formatFullAddress({
      alamat_wilayah: row[key],
      alamat: companions.street ? row[companions.street] : undefined,
      rt: companions.rt ? row[companions.rt] : undefined,
      rw: companions.rw ? row[companions.rw] : undefined,
      dusun: companions.dusun ? row[companions.dusun] : undefined,
    });
  }

  // Search is applied by Supabase before range pagination so it searches
  // every matching record, not only the currently visible page.
  const visibleRows = activeSection?.rows ?? [];

  const totalRecords = sectionRows.reduce((total, section) => total + section.count, 0);
  const isPopulationSection = activeSection?.table === "penduduk";
  const failedSections = sectionRows.filter((section) => section.error).length;
  const requiredLookupMissing = Boolean(activeSection?.formFields.some((field) =>
    field.required &&
    field.optionsKey &&
    !["penduduk", "kartu_keluarga"].includes(field.optionsKey) &&
    (lookups[field.optionsKey] ?? []).length === 0,
  ));

  async function loadSectionData(
    key: string,
    options: { force?: boolean; page?: number; pageSize?: number; searchTerm?: string } = {},
  ) {
    const section = sectionRows.find((item) => item.key === key);
    const force = options.force === true;
    if (!section || (section.loaded && !force) || (loadingSectionKey === key && !force)) return;

    const page = Math.max(1, options.page ?? dataPage);
    const pageSize = Math.max(1, options.pageSize ?? dataPageSize);
    const searchTerm = (options.searchTerm ?? search).trim();
    const requestId = ++sectionRequestId.current;
    setLoadingSectionKey(key);

    try {
      let query = supabase.from(section.table).select(section.select, { count: "exact" })
        .eq("desa_id", desaId);
      if (section.filter) query = query.eq(section.filter.column, section.filter.value);
      if (section.exclude) query = query.neq(section.exclude.column, section.exclude.value);

      if (searchTerm) {
        const safeTerm = searchTerm.replace(/[,%()\\]/g, " ").replace(/[!*]/g, "").trim();
        if (safeTerm && section.table === "kartu_keluarga") {
          // Search residents by both NIK and full name, then resolve their
          // active family relations so a member's identity can find the KK.
          const residentIds: string[] = [];
          for (let from = 0; ; from += 500) {
            const residentsResult = await supabase.from("penduduk").select("id")
              .eq("desa_id", desaId)
              .or("nama_lengkap.ilike.%"+safeTerm+"%,nik.ilike.%"+safeTerm+"%,nomor_kartu_keluarga.ilike.%"+safeTerm+"%")
              .order("id", { ascending: true })
              .range(from, from + 499);
            if (residentsResult.error) throw new Error(residentsResult.error.message);
            const batch = residentsResult.data ?? [];
            residentIds.push(...batch.map((row) => String(row.id)));
            if (batch.length < 500) break;
          }

          const relatedHouseholdIds = new Set<string>();
          for (let index = 0; index < residentIds.length; index += 500) {
            const memberIds = residentIds.slice(index, index + 500);
            for (let from = 0; ; from += 1000) {
              const [membersResult, headedHouseholds] = await Promise.all([
                supabase.from("anggota_keluarga").select("kartu_keluarga_id")
                  .eq("desa_id", desaId)
                  .eq("status_anggota", "aktif")
                  .is("tanggal_akhir", null)
                  .in("penduduk_id", memberIds)
                  .order("id", { ascending: true })
                  .range(from, from + 999),
                supabase.from("kartu_keluarga").select("id")
                  .eq("desa_id", desaId)
                  .in("kepala_keluarga_id", memberIds)
                  .order("id", { ascending: true })
                  .range(from, from + 999),
              ]);
              if (membersResult.error || headedHouseholds.error) {
                throw new Error(membersResult.error?.message ?? headedHouseholds.error?.message ?? "Relasi keluarga tidak dapat dibaca.");
              }
              const memberBatch = membersResult.data ?? [];
              const headBatch = headedHouseholds.data ?? [];
              memberBatch.forEach((row) => {
                if (row.kartu_keluarga_id) relatedHouseholdIds.add(String(row.kartu_keluarga_id));
              });
              headBatch.forEach((row) => {
                if (row.id) relatedHouseholdIds.add(String(row.id));
              });
              if (memberBatch.length < 1000 && headBatch.length < 1000) break;
            }
          }

          const filters = [
            "nomor_kk.ilike.%"+safeTerm+"%",
            "alamat.ilike.%"+safeTerm+"%",
          ];
          const addressTerm = safeTerm.replace(/^(rt|rw|dusun|desa|kelurahan|kecamatan|kabupaten|kota|provinsi)\s*/i, "").trim();
          const addressPatterns = Array.from(new Set([safeTerm, addressTerm].filter(Boolean)));
          addressPatterns.forEach((term) => {
            filters.push(
              "rt.ilike.%"+term+"%",
              "rw.ilike.%"+term+"%",
              "dusun.ilike.%"+term+"%",
              "alamat_wilayah->>village_name.ilike.%"+term+"%",
              "alamat_wilayah->>district_name.ilike.%"+term+"%",
              "alamat_wilayah->>regency_name.ilike.%"+term+"%",
              "alamat_wilayah->>province_name.ilike.%"+term+"%",
              "alamat_wilayah->>postal_code.ilike.%"+term+"%",
            );
          });
          // Keep the final filter compact: resolve resident IDs to KK IDs in
          // batches above, then search only the related household UUIDs.
          const householdIds = Array.from(relatedHouseholdIds);
          if (householdIds.length) filters.push("id.in.("+householdIds.join(",")+")");
          query = query.or(filters.join(","));
        } else if (safeTerm && section.table === "anggota_keluarga") {
          // Nama penduduk berada pada relasi penduduk, bukan kolom langsung
          // di anggota_keluarga. Cari identitas penduduk terlebih dahulu,
          // lalu cocokkan ID-nya ke relasi anggota keluarga.
          const residentIds: string[] = [];
          for (let from = 0; ; from += 500) {
            const residentResult = await supabase.from("penduduk").select("id")
              .eq("desa_id", desaId)
              .or(
                "nama_lengkap.ilike.%"+safeTerm+"%,nik.ilike.%"+safeTerm+"%,nomor_kartu_keluarga.ilike.%"+safeTerm+"%",
              )
              .order("id", { ascending: true })
              .range(from, from + 499);
            if (residentResult.error) throw new Error(residentResult.error.message);
            const batch = residentResult.data ?? [];
            residentIds.push(...batch.map((row) => String(row.id)));
            if (batch.length < 500) break;
          }

          // Nomor KK juga dicari dari tabel kartu_keluarga agar tetap
          // ditemukan meskipun nomor KK pada master penduduk belum tersinkron.
          const householdIds: string[] = [];
          for (let from = 0; ; from += 500) {
            const householdResult = await supabase.from("kartu_keluarga").select("id")
              .eq("desa_id", desaId)
              .ilike("nomor_kk", "%"+safeTerm+"%")
              .order("id", { ascending: true })
              .range(from, from + 499);
            if (householdResult.error) throw new Error(householdResult.error.message);
            const batch = householdResult.data ?? [];
            householdIds.push(...batch.map((row) => String(row.id)));
            if (batch.length < 500) break;
          }

          // Pertahankan pencarian hubungan keluarga, sekaligus tambahkan
          // nama/NIK penduduk dan nomor KK sebagai jalur pencarian.
          const memberFilters = ["hubungan_keluarga.ilike.%"+safeTerm+"%"];
          if (residentIds.length) memberFilters.push("penduduk_id.in.("+residentIds.join(",")+")");
          if (householdIds.length) memberFilters.push("kartu_keluarga_id.in.("+householdIds.join(",")+")");
          query = query.or(memberFilters.join(","));
        } else if (safeTerm) {
          // Generic module search only uses actual scalar text/status fields;
          // embedded relations and computed address labels are handled above.
          const searchColumns = section.columns
            .filter((field) =>
              /^[a-z_][a-z0-9_]*$/i.test(field.key)
              && !["id", "alamat_wilayah", "status_tautan_rumah"].includes(field.key)
              && !/(^|_)(id|tahun|urut|jumlah|nilai|byte|mb|waktu|mulai|akhir|selesai|pada|terbit)$|^(aktif|wajib|urutan)$/i.test(field.key)
              && !/^tanggal/i.test(field.key)
              && !/_wilayah$/i.test(field.key)
              && (!field.format || field.format === "status"),
            )
            .map((field) => field.key);
          if (searchColumns.length) {
            query = query.or(searchColumns.map((column) => column + ".ilike.%"+safeTerm+"%").join(","));
          }
        }
      }

      const result = await query
        .order(section.orderBy, { ascending: section.ascending ?? false, nullsFirst: false })
        .order("id", { ascending: true })
        .range((page - 1) * pageSize, (page * pageSize) - 1);
      if (result.error) throw new Error(result.error.message);
      if (requestId !== sectionRequestId.current) return;

      const count = result.count ?? result.data?.length ?? 0;
      const totalPages = Math.max(1, Math.ceil(count / pageSize));
      if (page > totalPages) {
        await loadSectionData(key, { force: true, page: totalPages, pageSize, searchTerm });
        return;
      }

      setSectionRows((current) => current.map((item) => item.key === key
        ? { ...item, rows: result.data ?? [], count, error: null, loaded: true }
        : item));
      setDataPage(page);
    } catch (error) {
      if (requestId === sectionRequestId.current) {
        setSectionRows((current) => current.map((item) => item.key === key
          ? { ...item, rows: [], error: error instanceof Error ? error.message : "Data belum dapat dimuat.", loaded: true }
          : item));
      }
    } finally {
      if (requestId === sectionRequestId.current) {
        setLoadingSectionKey((current) => current === key ? null : current);
      }
    }
  }

  function scheduleSectionLoad(
    overrides: { searchTerm?: string; page?: number; pageSize?: number } = {},
  ) {
    if (sectionSearchTimer.current) clearTimeout(sectionSearchTimer.current);
    const page = overrides.page ?? 1;
    setDataPage(page);
    sectionSearchTimer.current = setTimeout(() => {
      void loadSectionData(activeKey, {
        force: true,
        page,
        pageSize: overrides.pageSize ?? dataPageSize,
        searchTerm: overrides.searchTerm ?? search,
      });
    }, 280);
  }

  async function refreshSelectedHouseholdData() {
    const householdSection = sectionRows.find((section) => section.table === "kartu_keluarga");
    if (!householdSection) return;
    const currentSearch = activeKey === householdSection.key ? search : "";
    const currentPage = activeKey === householdSection.key ? dataPage : 1;
    await loadSectionData(householdSection.key, {
      force: true,
      page: currentPage,
      pageSize: dataPageSize,
      searchTerm: currentSearch,
    });
    if (selected?.id) {
      const result = await supabase.from("kartu_keluarga").select(householdSection.select)
        .eq("desa_id", desaId).eq("id", String(selected.id)).single();
      if (!result.error && result.data) setSelected(result.data as Row);
    }
    await loadPopulationQuality();
  }

  async function loadPopulationData(overrides: Partial<{
    search: string; dusun: string; rw: string; rt: string; gender: string; status: string;
    sort: string; page: number; pageSize: number;
  }> = {}) {
    const section = sectionRows.find((item) => item.table === "penduduk");
    if (!section) return;
    const querySearch = (overrides.search ?? search).trim();
    const dusun = overrides.dusun ?? populationDusun;
    const rw = overrides.rw ?? populationRw;
    const rt = overrides.rt ?? populationRt;
    const gender = overrides.gender ?? populationGender;
    const status = overrides.status ?? populationStatus;
    const sort = overrides.sort ?? populationSort;
    const page = Math.max(1, overrides.page ?? populationPage);
    const pageSize = overrides.pageSize ?? populationPageSize;
    const requestId = ++populationRequestId.current;

    setPopulationLoading(true);
    try {
      let query = supabase.from("penduduk").select(section.select, { count: "exact" })
        .eq("desa_id", desaId);
      if (dusun) query = query.eq("dusun", dusun);
      if (rw) query = query.eq("rw", rw);
      if (rt) query = query.eq("rt", rt);
      if (gender) query = query.eq("jenis_kelamin", gender);
      if (status) query = query.eq("status_penduduk", status);

      const safeTerm = querySearch.replace(/[,%()\\]/g, " ").replace(/[!*]/g, "").trim();
      if (safeTerm) {
        // Also match the stored component when staff types its display prefix
        // such as "RT 002", "RW 01", or "Dusun II".
        const addressTerm = ["rt", "rw", "dusun", "desa", "kelurahan", "kecamatan", "kabupaten", "kota", "provinsi"].reduce((value, prefix) => value.replace(new RegExp("^" + prefix + " ", "i"), ""), safeTerm).trim();
        const addressPatterns = Array.from(new Set([safeTerm, addressTerm].filter(Boolean)));
        // Include identity and every searchable part of the stored address.
        // alamat_wilayah is a JSON object from the national region API.
        const addressParts = addressPatterns.flatMap((term) => [
          "alamat.ilike.%"+term+"%",
          "rt.ilike.%"+term+"%",
          "rw.ilike.%"+term+"%",
          "dusun.ilike.%"+term+"%",
          "alamat_wilayah->>village_name.ilike.%"+term+"%",
          "alamat_wilayah->>district_name.ilike.%"+term+"%",
          "alamat_wilayah->>regency_name.ilike.%"+term+"%",
          "alamat_wilayah->>province_name.ilike.%"+term+"%",
          "alamat_wilayah->>postal_code.ilike.%"+term+"%",
        ]);
        query = query.or([
          "nama_lengkap.ilike.%"+safeTerm+"%",
          "nik.ilike.%"+safeTerm+"%",
          "nomor_kartu_keluarga.ilike.%"+safeTerm+"%",
          ...addressParts,
        ].join(","));
      }

      const sorting: Record<string, { column: string; ascending: boolean }> = {
        nama_asc: { column: "nama_lengkap", ascending: true },
        nama_desc: { column: "nama_lengkap", ascending: false },
        umur_tua: { column: "tanggal_lahir", ascending: true },
        umur_muda: { column: "tanggal_lahir", ascending: false },
        nik_asc: { column: "nik", ascending: true },
        kk_asc: { column: "nomor_kartu_keluarga", ascending: true },
        terbaru: { column: "dibuat_pada", ascending: false },
        terlama: { column: "dibuat_pada", ascending: true },
        diperbarui: { column: "diperbarui_pada", ascending: false },
        dusun_asc: { column: "dusun", ascending: true },
        rt_asc: { column: "rt", ascending: true },
        gender_asc: { column: "jenis_kelamin", ascending: true },
        status_asc: { column: "status_penduduk", ascending: true },
      };
      const order = sorting[sort] ?? sorting.nama_asc;
      const result = await query.order(order.column, { ascending: order.ascending, nullsFirst: false })
        .order("id", { ascending: true })
        .range((page - 1) * pageSize, (page * pageSize) - 1);
      if (result.error) throw new Error(result.error.message);
      if (requestId !== populationRequestId.current) return;

      setSectionRows((current) => current.map((item) => item.key === section.key
        ? { ...item, rows: result.data ?? [], count: result.count ?? 0, error: null, loaded: true }
        : item));
      setPopulationPage(page);
    } catch (error) {
      if (requestId === populationRequestId.current) {
        setSectionRows((current) => current.map((item) => item.key === section.key
          ? { ...item, rows: [], error: error instanceof Error ? error.message : "Data penduduk belum dapat dimuat.", loaded: true }
          : item));
      }
    } finally {
      if (requestId === populationRequestId.current) setPopulationLoading(false);
    }
  }

  function schedulePopulationLoad(overrides: Parameters<typeof loadPopulationData>[0] = {}) {
    if (populationTimer.current) clearTimeout(populationTimer.current);
    populationTimer.current = setTimeout(() => {
      void loadPopulationData({ ...overrides, page: 1 });
    }, 320);
  }

  function selectSection(key: string) {
    if (populationTimer.current) clearTimeout(populationTimer.current);
    if (sectionSearchTimer.current) clearTimeout(sectionSearchTimer.current);
    populationRequestId.current += 1;
    sectionRequestId.current += 1;
    setPopulationLoading(false);
    setLoadingSectionKey(null);
    setActiveKey(key);
    setSearch("");
    setSelected(null);
    setFormOpen(false);
    setFormError("");
    setDataPage(1);
    setPopulationPage(1);
    setPopulationDusun("");
    setPopulationRw("");
    setPopulationRt("");
    setPopulationGender("");
    setPopulationStatus("");
    setPopulationSort("nama_asc");
    const target = sectionRows.find((section) => section.key === key);
    if (target?.table === "penduduk") {
      void loadPopulationData({ search: "", dusun: "", rw: "", rt: "", gender: "", status: "", sort: "nama_asc", page: 1 });
    } else if (target) {
      // Always load the selected tab's first page; cached server-side rows are
      // only an initial preview and must never hide the rest of the dataset.
      void loadSectionData(key, { force: true, page: 1, searchTerm: "" });
    }
  }

  function openCreate() {
    if (!activeSection || activeSection.writeDisabledReason) return;
    const initialValues = makeInitialValues(activeSection.formFields);
    setFormMode("create");
    setEditingRecord(null);
    setInitialFormValues(initialValues);
    setFormValues(initialValues);
    setFormError("");
    setFormOpen(true);
  }

  async function openEdit() {
    if (!activeSection || !selected || !activeSection.formFields.length) return;
    setLoadingEdit(true);
    setFormError("");
    try {
      const result = await supabase.from(activeSection.table).select("*")
        .eq("id", String(selected.id)).eq("desa_id", desaId).single();
      if (result.error || !result.data) throw new Error(result.error?.message ?? "Rekaman tidak ditemukan atau akses tidak diizinkan.");
      const initialValues = makeInitialValues(activeSection.formFields, result.data);
      setEditingRecord(result.data);
      setInitialFormValues(initialValues);
      setFormValues(initialValues);
      setFormMode("edit");
      setFormOpen(true);
      setSelected(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Data tidak dapat dibuka untuk diubah.");
    } finally {
      setLoadingEdit(false);
    }
  }

  function closeForm() {
    if (saving) return;
    if (JSON.stringify(formValues) !== JSON.stringify(initialFormValues)
      && !window.confirm("Perubahan pada formulir belum disimpan. Tutup dan buang perubahan ini?")) return;
    setFormOpen(false);
    setEditingRecord(null);
    setFormError("");
  }

  async function saveForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeSection) return;
    setSaving(true);
    setFormError("");
    setFormSuccess("");

    try {
      const payload: Row = { desa_id: desaId };
      for (const field of activeSection.formFields) {
        const fieldValue = formValues[field.key] ?? "";
        if (field.type === "address" && field.required && !isCompleteRegionAddress(fieldValue)) {
          throw new Error("Pilih provinsi, kabupaten/kota, kecamatan, dan desa/kelurahan pada kolom " + field.label + ".");
        }
        if (field.type === "address" && !field.required && hasAnyRegionAddress(fieldValue) && !isCompleteRegionAddress(fieldValue)) {
          throw new Error("Lengkapi seluruh tingkatan wilayah pada kolom " + field.label + " atau kosongkan pilihannya.");
        }
        payload[field.key] = valueForDatabase(field, fieldValue);
      }
      if (activeSection.table === "kolom_formulir_layanan") {
        if (formMode === "edit" && editingRecord?.sumber_template_surat === true) {
          throw new Error("Field yang berasal dari Master Template hanya dapat diubah melalui Master Template Surat.");
        }
        const token = String(payload.nama_kolom ?? "").trim().toLowerCase();
        if (!/^[a-z][a-z0-9_]{0,63}$/.test(token)) {
          throw new Error("Nama token harus diawali huruf kecil dan hanya boleh berisi huruf, angka, serta garis bawah. Contoh: keperluan.");
        }
        payload.nama_kolom = token;
        payload.versi_jenis_layanan_id = null;
        payload.sumber_template_surat = false;
        payload.template_token = null;
      }

      const auditOwnerColumns: Record<string, string> = {
        register_administrasi: "dicatat_oleh",
        surat_masuk: "dicatat_oleh",
        surat_keluar: "dibuat_oleh",
        absensi_perangkat_desa: "dicatat_oleh",
        penugasan_perangkat_desa: "dibuat_oleh",
        progres_pembangunan: "dilaporkan_oleh",
        realisasi_anggaran: "dicatat_oleh",
        mutasi_aset: "dicatat_oleh",
        dokumen_publik: "diunggah_oleh",
        rencana_pembangunan: "dibuat_oleh",
      };
      if (formMode === "create" && auditOwnerColumns[activeSection.table]) {
        payload[auditOwnerColumns[activeSection.table]] = penggunaId;
      }
      if (formMode === "edit" && activeSection.table === "penduduk") {
        // penduduk.diperbarui_oleh references auth.users(id), not public.pengguna(id).
        payload.diperbarui_oleh = authUserId;
      }

      if (activeSection.table === "kartu_keluarga") {
        // KK is intentionally read-only for direct table mutations in RLS.
        // Use the guarded RPC so adding/editing a KK does not require a
        // kepala keluarga or a house polygon.
        const kkPayload: Row = {
          nomor_kk: payload.nomor_kk ?? null,
          kepala_keluarga_id: payload.kepala_keluarga_id ?? null,
          alamat_wilayah: payload.alamat_wilayah ?? {},
          alamat: payload.alamat ?? null,
          rt: payload.rt ?? null,
          rw: payload.rw ?? null,
          dusun: payload.dusun ?? null,
          tanggal_terbit: payload.tanggal_terbit ?? null,
          status_kk: payload.status_kk ?? "aktif",
          perlu_verifikasi: payload.perlu_verifikasi === true,
          catatan_verifikasi: payload.catatan_verifikasi ?? null,
        };
        const result = await supabase.rpc("perangkat_simpan_kartu_keluarga", {
          p_desa_id: desaId,
          p_kartu_keluarga_id: formMode === "edit" ? String(editingRecord?.id ?? "") : null,
          p_payload: kkPayload,
        });
        if (result.error) throw new Error(result.error.message);
        if (!result.data) throw new Error("Supabase tidak mengembalikan identitas KK yang disimpan.");
      } else if (formMode === "create") {
        const result = await supabase.from(activeSection.table).insert(payload);
        if (result.error) throw new Error(result.error.message);
      } else {
        const result = await supabase.from(activeSection.table).update(payload)
          .eq("id", String(editingRecord?.id ?? ""))
          .eq("desa_id", desaId)
          .select("id").single();
        if (result.error) throw new Error(result.error.message);
        if (!result.data?.id) throw new Error("Tidak ada data yang berubah. Periksa izin tulis dan cakupan desa pada Supabase.");
      }

      setFormSuccess(formMode === "create" ? "Data berhasil ditambahkan ke Supabase." : "Perubahan berhasil disimpan ke Supabase.");
      setFormOpen(false);
      setEditingRecord(null);
      if (activeSection.table === "penduduk") await loadPopulationData({ page: 1 });
      else await loadSectionData(activeSection.key, { force: true, page: dataPage });
      router.refresh();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Data belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  }

  function openPopulationTable(table: string) {
    const target = sectionRows.find((section) => section.table === table);
    if (target) selectSection(target.key);
  }

  function handleExport() {
    if (!activeSection) return;
    const headings = displayColumns.map((field) => csvCell(field.label)).join(",");
    const body = visibleRows.map((row) => displayColumns.map((field) => {
      const value = field.key === "status_tautan_rumah"
        ? displayRowValue(row, field)
        : addressGroups.some((group) => group.field.key === field.key)
          ? addressValueFromRow(row, field.key)
          : row[field.key];
      return csvCell(value);
    }).join(","));
    const csv = "\uFEFF" + [headings, ...body].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = activeSection.key + "-" + new Date().toISOString().slice(0, 10) + ".csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      if (activeSection?.table === "penduduk") await loadPopulationData({ page: populationPage });
      else if (activeSection) await loadSectionData(activeSection.key, { force: true, page: dataPage });
      if (title === "Data Kependudukan") await loadPopulationQuality();
      router.refresh();
    } finally {
      setRefreshing(false);
    }
  }

  function renderTablePagination(position: "top" | "bottom") {
    if (!activeSection) return null;
    const page = isPopulationSection ? populationPage : dataPage;
    const pageSize = isPopulationSection ? populationPageSize : dataPageSize;
    const totalPages = Math.max(1, Math.ceil(activeSection.count / pageSize));
    const firstRow = activeSection.count ? (page - 1) * pageSize + 1 : 0;
    const lastRow = Math.min(page * pageSize, activeSection.count);
    const loading = isPopulationSection
      ? populationLoading
      : loadingSectionKey === activeSection.key;

    const goToPage = (nextPage: number) => {
      if (isPopulationSection) {
        void loadPopulationData({ page: nextPage });
      } else {
        void loadSectionData(activeSection.key, { force: true, page: nextPage });
      }
    };

    return (
      <div className={"bj-module-table-foot bj-population-pagination bj-population-pagination--" + position}>
        <span className="bj-population-pagination__summary">
          Menampilkan <strong>{firstRow.toLocaleString("id-ID")}–{lastRow.toLocaleString("id-ID")}</strong> dari <strong>{activeSection.count.toLocaleString("id-ID")}</strong> rekaman
          {search.trim() ? <small> · hasil pencarian</small> : null}
        </span>
        <div className="bj-population-pagination__controls">
          <label>
            <span>Tampilkan</span>
            <select
              aria-label={"Jumlah " + activeSection.title + " per halaman"}
              value={pageSize}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (isPopulationSection) {
                  setPopulationPageSize(value);
                  schedulePopulationLoad({ pageSize: value, page: 1 });
                } else {
                  setDataPageSize(value);
                  scheduleSectionLoad({ page: 1, pageSize: value, searchTerm: search });
                }
              }}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
              <option value={500}>500</option>
            </select>
            <span>baris</span>
          </label>
          <button
            type="button"
            className="bj-population-pagination__edge"
            onClick={() => goToPage(1)}
            disabled={page <= 1 || loading}
            title="Ke halaman pertama"
            aria-label="Ke halaman pertama"
          >Pertama</button>
          <button
            type="button"
            onClick={() => goToPage(page - 1)}
            disabled={page <= 1 || loading}
          >Sebelumnya</button>
          <strong className="bj-population-pagination__current">
            Halaman {page.toLocaleString("id-ID")} dari {totalPages.toLocaleString("id-ID")}
          </strong>
          <button
            type="button"
            onClick={() => goToPage(page + 1)}
            disabled={page >= totalPages || loading}
          >Berikutnya</button>
          <button
            type="button"
            className="bj-population-pagination__edge"
            onClick={() => goToPage(totalPages)}
            disabled={page >= totalPages || loading}
            title="Ke halaman terakhir"
            aria-label="Ke halaman terakhir"
          >Terakhir</button>
        </div>
      </div>
    );
  }

  return (
    <div className={"bj-module-page" + (isServiceModule ? " bj-module-page--service" : "")}>
      <header className="bj-module-header">
        <div className="bj-module-header__copy">
          <span className="bj-eyebrow"><i /> {eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="bj-module-header__actions">
          {title === "Standar Pelayanan & SPM" && <Link href="/perangkat/dashboard" className="bj-button bj-button--primary"><FileSearch size={16} /> Buka Pusat Komando</Link>}
          {isServiceModule && checklist && checklist.length > 0 && <button type="button" className="bj-button bj-button--outline bj-service-spm-help" aria-haspopup="dialog" aria-expanded={spmHelpOpen} onClick={() => setSpmHelpOpen(true)}><CircleHelp size={15} /> Petunjuk pemeriksaan SPM</button>}
          {guide && !isServiceModule && !isPopulationModule && <button type="button" className="bj-button bj-button--outline bj-module-help-trigger" aria-haspopup="dialog" aria-expanded={moduleHelpOpen} onClick={() => setModuleHelpOpen(true)}><CircleHelp size={15} /> Petunjuk halaman</button>}
          {!isServiceModule && <button type="button" className="bj-button bj-button--outline bj-module-info-trigger" aria-haspopup="dialog" aria-expanded={moduleInfoOpen} onClick={() => setModuleInfoOpen(true)}><Info size={15} /> {isPopulationModule ? "Informasi" : "Informasi & akses"}</button>}
          {isPopulationModule && <button type="button" className="bj-button bj-button--outline bj-module-audit-trigger" aria-haspopup="dialog" aria-expanded={populationQualityOpen} onClick={() => setPopulationQualityOpen(true)}><ShieldAlert size={15} /> Audit Data{populationQuality ? ` · ${[populationQuality.missingNik,populationQuality.invalidNik,populationQuality.duplicateNikGroups,populationQuality.nikBirthDateMismatch,populationQuality.invalidKk,populationQuality.duplicateKkGroups,populationQuality.residentsKkWithoutMaster,populationQuality.residentsWithSameKkNotLinked,populationQuality.householdsWithoutActiveMembers,populationQuality.headsNotActiveMembers,populationQuality.membersWithKkMismatch,populationQuality.unlinkedHouseholds,populationQuality.householdsWithMultipleHomes].reduce((sum, count) => sum + count, 0)} Temuan` : ""}</button>}
          {title === "Surat & Arsip" && <><Link href="/perangkat/surat-arsip/buat" className="bj-button bj-button--primary"><Plus size={16} /> Buat surat</Link><Link href="/perangkat/templat-surat" className="bj-button bj-button--outline"><FileSearch size={16} /> Kelola templat</Link></>}
          <button type="button" className="bj-button bj-button--outline bj-module-refresh" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? "bj-spin" : ""} /> Segarkan data
          </button>
        </div>
      </header>

      {isPopulationModule && <div className="bj-population-counters" aria-label="Ringkasan kependudukan">
        <span>Penduduk: <strong>{sectionRows.find((section) => section.table === "penduduk")?.count.toLocaleString("id-ID") ?? "—"}</strong></span>
        <span>KK: <strong>{sectionRows.find((section) => section.table === "kartu_keluarga")?.count.toLocaleString("id-ID") ?? "—"}</strong></span>
        <span>Perlu verifikasi: <strong>{populationQuality?.householdsMarkedForVerification.toLocaleString("id-ID") ?? "—"}</strong></span>
      </div>}

      {guide && moduleHelpOpen && !isServiceModule && (
        <div className="bj-module-help-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModuleHelpOpen(false); }}>
        <section className="bj-module-guide bj-module-help-dialog" role="dialog" aria-modal="true" aria-label={guide.title} onMouseDown={(event) => event.stopPropagation()}>
          <button type="button" className="bj-module-help-close" aria-label="Tutup petunjuk halaman" onClick={() => setModuleHelpOpen(false)}><X size={18} /></button>
          <div className="bj-module-guide__intro">
            <span className="bj-eyebrow"><i /> FUNGSI HALAMAN INI</span>
            <h2>{guide.title}</h2>
            <p>{guide.purpose}</p>
          </div>
          <div className="bj-module-guide__facts">
            <article><small>Siapa yang menggunakan</small><strong>{guide.audience}</strong></article>
            {guide.notFor && <article className="is-not"><small>Jangan gunakan halaman ini untuk</small><strong>{guide.notFor}</strong></article>}
          </div>
          <div className="bj-module-guide__steps">
            {guide.steps.map((step, index) => (
              <article key={step.title}>
                <span>{index + 1}</span>
                <div><strong>{step.title}</strong><p>{step.description}</p></div>
              </article>
            ))}
          </div>
          {guide.nextLinks && guide.nextLinks.length > 0 && (
            <div className="bj-module-guide__links">
              <span>Langkah berikutnya</span>
              {guide.nextLinks.map((item) => <Link href={item.href} key={item.href}><strong>{item.label}</strong><small>{item.description}</small><ArrowUpRight size={15} /></Link>)}
            </div>
          )}
        </section>
        </div>
      )}

      {!isServiceModule && !isPopulationModule && <section className="bj-module-summary">
        <article className="bj-module-summary__primary">
          <span className="bj-module-summary__icon"><Database size={19} /></span>
          <div><strong>{totalRecords.toLocaleString("id-ID")}</strong><span>Rekaman pada modul ini</span></div>
        </article>
        <article><strong>{sectionRows.length}</strong><span>Kelompok data</span></article>
        <article><strong>{sectionRows.filter((section) => section.count > 0).length}</strong><span>Kelompok sudah berisi data</span></article>
        <article className={failedSections ? "is-warning" : "is-ok"}><strong>{failedSections}</strong><span>Kelompok gagal dimuat</span></article>
      </section>}

      {note && !isServiceModule && !isPopulationModule && <aside className="bj-module-note"><ShieldAlert size={18} /><p>{note}</p></aside>}
      {!isServiceModule && !isPopulationModule && <aside className="bj-module-note bj-module-note--security">
        <ShieldAlert size={18} />
        <p><strong>Penggunaan data dan hak akses:</strong> buka data hanya untuk kebutuhan tugas dan akun yang berwenang. Hak akses mengikuti peran serta kebijakan keamanan database. Bila data tidak dapat dibuka atau tindakan ditolak, jangan mencoba mengubah data langsung; minta administrator memeriksa kewenangan dan akses modul.</p>
      </aside>}

      {isPopulationModule && populationQualityOpen && (
        <div className="bj-population-quality-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPopulationQualityOpen(false); }}>
        <section className="bj-population-quality bj-panel" role="dialog" aria-modal="true" aria-labelledby="bj-population-quality-title" onMouseDown={(event) => event.stopPropagation()}>
          <header className="bj-population-quality__header">
            <div>
              <span className="bj-eyebrow">PEMERIKSAAN INTEGRITAS DATABASE</span>
              <h2 id="bj-population-quality-title">Audit Data Kependudukan</h2>
              <p>Temuan dibaca langsung dari Penduduk, Kartu Keluarga, Anggota Keluarga, dan relasi rumah pada peta. Sistem tidak menggabungkan atau mengubah identitas secara otomatis.</p>
            </div>
            <button type="button" className="bj-button bj-button--outline" onClick={() => void loadPopulationQuality()} disabled={populationQualityLoading}>
              <RefreshCw size={15} className={populationQualityLoading ? "bj-spin" : ""} /> Periksa ulang
            </button>
            <button type="button" className="bj-button bj-button--outline" onClick={() => setPopulationQualityOpen(false)}><X size={15} /> Tutup</button>
          </header>
          {populationQualityError && <div className="bj-population-quality__error"><ShieldAlert size={15} /> {populationQualityError}</div>}
          {populationQualityLoading && !populationQuality ? (
            <div className="bj-module-loading"><LoaderCircle size={18} className="bj-spin" /> Memeriksa konsistensi data kependudukan...</div>
          ) : populationQuality ? (
            <>
              <div className="bj-population-quality__stats">
                <article><span>Total penduduk</span><strong>{populationQuality.totalResidents.toLocaleString("id-ID")}</strong><small>Rekaman identitas</small><button type="button" onClick={() => openPopulationTable("penduduk")}>Buka Penduduk <ArrowUpRight size={13} /></button></article>
                <article><span>Total Kartu Keluarga</span><strong>{populationQuality.totalHouseholds.toLocaleString("id-ID")}</strong><small>{populationQuality.householdsMarkedForVerification.toLocaleString("id-ID")} ditandai perlu verifikasi</small><button type="button" onClick={() => openPopulationTable("kartu_keluarga")}>Buka Kartu Keluarga <ArrowUpRight size={13} /></button></article>
                <article><span>Relasi anggota keluarga aktif</span><strong>{populationQuality.activeMembers.toLocaleString("id-ID")}</strong><small>{populationQuality.householdsWithoutActiveMembers.toLocaleString("id-ID")} KK tanpa anggota aktif</small><button type="button" onClick={() => openPopulationTable("anggota_keluarga")}>Buka Anggota Keluarga <ArrowUpRight size={13} /></button></article>
                <article><span>KK tertaut ke rumah di Maps</span><strong>{populationQuality.linkedHouseholds.toLocaleString("id-ID")}</strong><small>{populationQuality.unlinkedHouseholds.toLocaleString("id-ID")} KK belum tertaut</small><button type="button" onClick={() => openPopulationTable("kartu_keluarga")}>Periksa tautan rumah <ArrowUpRight size={13} /></button></article>
              </div>

              <div className="bj-population-quality__groups">
                <section>
                  <div className="bj-population-quality__group-head"><strong>Validasi NIK</strong><button type="button" onClick={() => openPopulationTable("penduduk")}>Lihat penduduk</button></div>
                  <div className="bj-population-quality__issue"><span>NIK kosong</span><strong>{populationQuality.missingNik}</strong></div>
                  <div className="bj-population-quality__issue"><span>Format NIK bukan 16 digit</span><strong>{populationQuality.invalidNik}</strong></div>
                  <div className="bj-population-quality__issue"><span>Grup NIK duplikat</span><strong>{populationQuality.duplicateNikGroups}</strong></div>
                  <div className="bj-population-quality__issue"><span>Indikasi tanggal lahir tidak selaras dengan NIK</span><strong>{populationQuality.nikBirthDateMismatch}</strong></div>
                  <small className="bj-population-quality__hint">Kecocokan tanggal lahir adalah indikator pemeriksaan, bukan bukti bahwa NIK salah. Cocokkan dengan KTP-el/KK sebelum memperbaiki.</small>
                </section>
                <section>
                  <div className="bj-population-quality__group-head"><strong>Validasi Kartu Keluarga</strong><button type="button" onClick={() => openPopulationTable("kartu_keluarga")}>Lihat KK</button></div>
                  <div className="bj-population-quality__issue"><span>Nomor KK bukan 16 digit</span><strong>{populationQuality.invalidKk}</strong></div>
                  <div className="bj-population-quality__issue"><span>Grup nomor KK duplikat</span><strong>{populationQuality.duplicateKkGroups}</strong></div>
                  <div className="bj-population-quality__issue"><span>Nomor KK penduduk belum ditemukan pada master KK</span><strong>{populationQuality.residentsKkWithoutMaster}</strong></div>
                  <div className="bj-population-quality__issue"><span>Penduduk dengan No. KK sama tetapi belum masuk relasi anggota keluarga</span><strong>{populationQuality.residentsWithSameKkNotLinked}</strong></div>
                  <div className="bj-population-quality__issue"><span>KK tanpa anggota aktif</span><strong>{populationQuality.householdsWithoutActiveMembers}</strong></div>
                  <div className="bj-population-quality__issue"><span>Kepala KK belum tercatat sebagai anggota aktif</span><strong>{populationQuality.headsNotActiveMembers}</strong></div>
                  <div className="bj-population-quality__issue"><span>Anggota dengan nomor KK tidak sama dengan master KK</span><strong>{populationQuality.membersWithKkMismatch}</strong></div>
                </section>
                <section>
                  <div className="bj-population-quality__group-head"><strong>Sinkronisasi Peta Kependudukan</strong><button type="button" onClick={() => openPopulationTable("kartu_keluarga")}>Lihat status KK</button></div>
                  <div className="bj-population-quality__issue"><span>KK sudah tertaut ke polygon rumah</span><strong>{populationQuality.linkedHouseholds}</strong></div>
                  <div className="bj-population-quality__issue"><span>KK belum tertaut ke rumah</span><strong>{populationQuality.unlinkedHouseholds}</strong></div>
                  <div className="bj-population-quality__issue"><span>KK tertaut ke lebih dari satu rumah aktif</span><strong>{populationQuality.householdsWithMultipleHomes}</strong></div>
                  <small className="bj-population-quality__hint">Status tautan berdasarkan relasi aktif bangunan_rumah_kartu_keluarga. Perubahan penduduk, KK, anggota keluarga, dan tautan rumah dipantau melalui Supabase Realtime.</small>
                </section>
              </div>
              <div className="bj-population-quality__footer">
                <ShieldAlert size={15} />
                <span>Temuan berfungsi sebagai daftar pemeriksaan. Jangan menyatukan KK, mengganti NIK, atau menghapus relasi hanya berdasarkan kesamaan nomor; verifikasi dokumen sumber terlebih dahulu.</span>
                <small>{populationQualityLoading ? "Memperbarui..." : "Audit diperbarui otomatis saat ada perubahan database"}</small>
              </div>
            </>
          ) : (
            <div className="bj-module-loading">Audit belum tersedia. Tekan Periksa ulang untuk mencoba kembali.</div>
          )}
        </section>
        </div>
      )}

      {checklist && checklist.length > 0 && !isServiceModule && (
        <section className="bj-module-checklist bj-panel">
          <div className="bj-module-section-heading">
            <div><span className="bj-eyebrow">PEMERIKSAAN KELENGKAPAN</span><h2>Komponen standar pelayanan</h2></div>
            <span className="bj-module-section-heading__meta">{checklist.filter((item) => item.state === "tersedia").length} dari {checklist.length} struktur tersedia</span>
          </div>
          <div className="bj-module-checklist__grid">
            {checklist.map((item) => (
              <article key={item.label} className="bj-module-check-item">
                <span className={"bj-module-check-item__status is-" + item.state}>
                  {item.state === "tersedia" ? "Struktur tersedia" : item.state === "modul_terpisah" ? "Modul terpisah" : "Perlu dilengkapi"}
                </span>
                <strong>{item.label}</strong>
                <p>{item.note}</p>
              </article>
            ))}
          </div>
          <p className="bj-module-checklist__foot">Pemeriksaan ini membandingkan struktur kolom yang tersedia di aplikasi dengan unsur standar pelayanan; data operasional pada tabel tetap harus diisi dan diverifikasi. Status terdata bukan pengganti penetapan standar pelayanan melalui keputusan Kepala Desa dan konsultasi hukum/teknis setempat.</p>
        </section>
      )}

      {formSuccess && <div className="bj-form-message bj-form-message--success">{formSuccess}</div>}

      <section className="bj-module-workspace bj-panel">
        <div className="bj-module-section-heading">
          <div><span className="bj-eyebrow">DATA OPERASIONAL</span><h2>Daftar dan pemantauan</h2></div>
          <span className="bj-module-section-heading__meta"><i /> Sinkron dari database</span>
        </div>

        <TabList className="bj-module-tabs" label="Kelompok data">
          {sectionRows.map((section) => (
            <Tab key={section.key} active={activeSection?.key === section.key} badge={section.count.toLocaleString("id-ID")}
              onClick={() => selectSection(section.key)}>{section.title}</Tab>
          ))}
        </TabList>

        {activeSection && (
          <>
            <div className="bj-module-table-toolbar">
              <div><h3>{activeSection.title}</h3><p>{activeSection.description}</p></div>
              <div className="bj-module-table-actions">
                <label className="bj-search"><Search size={16} /><input value={search} onChange={(event) => { const value = event.target.value; setSearch(value); if (isPopulationSection) schedulePopulationLoad({ search: value }); else scheduleSectionLoad({ searchTerm: value, page: 1 }); }} placeholder={isPopulationSection
                    ? "Cari nama, NIK, atau nomor KK..."
                    : activeSection.table === "anggota_keluarga"
                      ? "Cari nama penduduk, NIK, No. KK, atau hubungan..."
                      : "Cari dalam seluruh data..."} /></label>
                <button type="button" className="bj-button bj-button--outline bj-module-export" onClick={handleExport} disabled={visibleRows.length === 0}><ArrowDownToLine size={15} /> Ekspor CSV</button>
                {activeSection.writeDisabledReason ? (
                  <button type="button" className="bj-button bj-button--primary" disabled title={activeSection.writeDisabledReason}><Plus size={15} /> Tambah data</button>
                ) : (
                  <button type="button" className="bj-button bj-button--primary bj-module-add" onClick={openCreate} disabled={!activeSection.formFields.length}>
                    <Plus size={15} /> Tambah data
                  </button>
                )}
              </div>
            </div>
            {activeSection.writeDisabledReason && <div className="bj-module-write-note"><ShieldAlert size={16} /><span>{activeSection.writeDisabledReason}</span></div>}
            {isPopulationSection && (
              <div className="bj-population-filter-bar" aria-label="Filter dan pengurutan penduduk">
                <label>
                  <span>Dusun</span>
                  <select value={populationDusun} onChange={(event) => { const value = event.target.value; setPopulationDusun(value); schedulePopulationLoad({ dusun: value }); }}>
                    <option value="">Semua dusun</option>
                    {populationRegions.dusun.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label>
                  <span>RW</span>
                  <select value={populationRw} disabled={populationRegions.rw.length === 0} onChange={(event) => { const value = event.target.value; setPopulationRw(value); schedulePopulationLoad({ rw: value }); }}>
                    <option value="">{populationRegions.rw.length ? "Semua RW" : "RW belum terdata"}</option>
                    {populationRegions.rw.map((value) => <option key={value} value={value}>RW {value}</option>)}
                  </select>
                </label>
                <label>
                  <span>RT</span>
                  <select value={populationRt} onChange={(event) => { const value = event.target.value; setPopulationRt(value); schedulePopulationLoad({ rt: value }); }}>
                    <option value="">Semua RT</option>
                    {populationRegions.rt.map((value) => <option key={value} value={value}>RT {value}</option>)}
                  </select>
                </label>
                <label>
                  <span>Jenis kelamin</span>
                  <select value={populationGender} onChange={(event) => { const value = event.target.value; setPopulationGender(value); schedulePopulationLoad({ gender: value }); }}>
                    <option value="">Semua</option>
                    <option value="laki_laki">Laki-laki</option>
                    <option value="perempuan">Perempuan</option>
                  </select>
                </label>
                <label>
                  <span>Status</span>
                  <select value={populationStatus} onChange={(event) => { const value = event.target.value; setPopulationStatus(value); schedulePopulationLoad({ status: value }); }}>
                    <option value="">Semua status</option>
                    <option value="aktif">Aktif</option>
                    <option value="pindah">Pindah</option>
                    <option value="meninggal">Meninggal</option>
                    <option value="tidak_diketahui">Tidak diketahui</option>
                  </select>
                </label>
                <label className="is-sort">
                  <span>Urutkan</span>
                  <select value={populationSort} onChange={(event) => { const value = event.target.value; setPopulationSort(value); schedulePopulationLoad({ sort: value }); }}>
                    <option value="nama_asc">Nama A–Z</option>
                    <option value="nama_desc">Nama Z–A</option>
                    <option value="umur_tua">Umur: tertua ke termuda</option>
                    <option value="umur_muda">Umur: termuda ke tertua</option>
                    <option value="nik_asc">NIK: kecil ke besar</option>
                    <option value="kk_asc">Nomor KK: kecil ke besar</option>
                    <option value="terbaru">Paling baru didata</option>
                    <option value="terlama">Paling lama didata</option>
                    <option value="diperbarui">Terakhir diperbarui</option>
                    <option value="dusun_asc">Dusun A–Z</option>
                    <option value="rt_asc">RT kecil ke besar</option>
                    <option value="gender_asc">Jenis kelamin</option>
                    <option value="status_asc">Status penduduk</option>
                  </select>
                </label>
              </div>
            )}
            {formError && !formOpen && <div className="bj-form-message bj-form-message--error">{formError}</div>}

            {loadingSectionKey === activeSection.key || !activeSection.loaded || (isPopulationSection && populationLoading) ? (
              <div className="bj-module-loading"><LoaderCircle size={19} className="bj-spin" /><span>Memuat data kelompok ini...</span></div>
            ) : activeSection.error ? (
              <div className="bj-module-error"><ShieldAlert size={20} /><div><strong>Data belum dapat dimuat</strong><p>{activeSection.error}</p></div></div>
            ) : visibleRows.length === 0 ? (
              <div className="bj-module-empty">
                <span><FileSearch size={25} /></span>
                <strong>{search ? "Data yang dicari tidak ditemukan" : "Belum ada data pada kelompok ini"}</strong>
                <p>{search ? "Coba kata kunci yang lebih umum atau hapus pencarian." : "Mulai isi kelompok data ini dengan tombol Tambah data. Rekaman akan disimpan langsung ke Supabase."}</p>
                {search && <button type="button" className="bj-text-button" onClick={() => { setSearch(""); if (isPopulationSection) schedulePopulationLoad({ search: "" }); else scheduleSectionLoad({ searchTerm: "", page: 1 }); }}>Hapus pencarian</button>}
                {!search && !activeSection.writeDisabledReason && <button type="button" className="bj-button bj-button--primary bj-module-empty__add" onClick={openCreate}><Plus size={15} /> Tambah data pertama</button>}
              </div>
            ) : (
              <>
                {renderTablePagination("top")}
                <div className="bj-module-table-wrap">
                  <table className="bj-module-table">
                    <thead><tr>{displayColumns.map((field) => <th key={field.key}>{field.label}</th>)}<th aria-label="Detail" /></tr></thead>
                    <tbody>
                      {visibleRows.map((row, index) => {
                        const openRow = () => {
                          const routeKey = activeSection.detailKey ?? "id";
                          const routeId = String(row[routeKey] ?? "");
                          if (activeSection.detailHref && routeId) {
                            router.push(activeSection.detailHref.replace(":id", encodeURIComponent(routeId)));
                            return;
                          }
                          setSelected(row);
                        };
                        return (
                        <tr key={String(row.id ?? index)} onClick={openRow} tabIndex={0}
                          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openRow(); } }}>
                          {displayColumns.map((field) => (
                            <td key={field.key} data-label={field.label}>
                              {field.format === "status" ? <span className={"bj-module-status status-" + (field.key === "status_tautan_rumah" ? householdHomeStatus(row) : String(row[field.key] ?? "lainnya"))} title={field.key === "status_tautan_rumah" ? householdHomeStatus(row) : String(row[field.key] ?? "")}>{displayRowValue(row, field)}</span> : displayRowValue(row, field)}
                            </td>
                          ))}
                          <td className="bj-module-table__open" data-label=""><ArrowUpRight size={15} /></td>
                        </tr>
                      ); })}
                    </tbody>
                  </table>
                </div>
                {renderTablePagination("bottom")}
              </>
            )}
          </>
        )}
      </section>

      <section className="bj-module-regulations">
        <details className="bj-module-regulations__details">
          <summary>Landasan dan rujukan · {regulations.length}</summary>
          <div className="bj-module-regulation-list">
            {regulations.map((regulation) => (
              <a href={regulation.url} target="_blank" rel="noreferrer" key={regulation.label}>
                <span><strong>{regulation.label}</strong><small>{regulation.note}</small></span><ArrowUpRight size={16} />
              </a>
            ))}
          </div>
        </details>
      </section>

      {!isServiceModule && moduleInfoOpen && (
        <div className="bj-module-info-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModuleInfoOpen(false); }}>
          <section className="bj-module-info-dialog" role="dialog" aria-modal="true" aria-labelledby="bj-module-info-title" onMouseDown={(event) => event.stopPropagation()}>
            <header><div><span className="bj-eyebrow">KETERANGAN MODUL</span><h2 id="bj-module-info-title">Informasi & akses</h2></div><button type="button" aria-label="Tutup informasi" onClick={() => setModuleInfoOpen(false)}><X size={18} /></button></header>
            {isPopulationModule && guide && <section className="bj-population-info-guide"><h3>{guide.title}</h3><p>{guide.purpose}</p><strong>Siapa yang menggunakan</strong><p>{guide.audience}</p>{guide.notFor && <><strong>Jangan gunakan halaman ini untuk</strong><p>{guide.notFor}</p></>}{guide.steps.map((step, index) => <p key={step.title}><strong>{index + 1}. {step.title}.</strong> {step.description}</p>)}{guide.nextLinks?.map((item) => <Link key={item.href} href={item.href}>{item.label} <ArrowUpRight size={13} /></Link>)}</section>}
            {note && <p className="bj-module-info-dialog__note">{note}</p>}
            <p className="bj-module-info-dialog__security"><ShieldAlert size={16} /><span><strong>Penggunaan data dan hak akses.</strong> Buka data hanya untuk kebutuhan tugas dan akun yang berwenang. Hak akses mengikuti peran serta kebijakan keamanan database. Bila data tidak dapat dibuka atau tindakan ditolak, minta administrator memeriksa kewenangan modul.</span></p>
            <div className="bj-module-info-dialog__refs"><strong>Landasan dan rujukan</strong>{regulations.map((regulation) => <a key={regulation.label} href={regulation.url} target="_blank" rel="noreferrer">{regulation.label}<small>{regulation.note}</small><ArrowUpRight size={14} /></a>)}</div>
          </section>
        </div>
      )}

      {isServiceModule && spmHelpOpen && checklist && (
        <div className="bj-service-spm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSpmHelpOpen(false); }}>
          <section className="bj-service-spm-dialog" role="dialog" aria-modal="true" aria-labelledby="bj-service-spm-title">
            <header><div><span className="bj-eyebrow">PANDUAN PEMERIKSAAN</span><h2 id="bj-service-spm-title">Kelengkapan Standar Pelayanan Minimal</h2></div><button type="button" aria-label="Tutup petunjuk" onClick={() => setSpmHelpOpen(false)}><X size={18} /></button></header>
            {note && <p className="bj-service-spm-dialog__note">{note}</p>}
            <div className="bj-service-spm-dialog__list">{checklist.map((item) => <article key={item.label}><span className={"is-" + item.state}>{item.state === "tersedia" ? "Tersedia" : item.state === "modul_terpisah" ? "Modul terpisah" : "Perlu dilengkapi"}</span><div><strong>{item.label}</strong><p>{item.note}</p></div></article>)}</div>
            <p className="bj-service-spm-dialog__foot">Pemeriksaan ini membandingkan struktur yang tersedia dengan unsur standar pelayanan. Data operasional tetap perlu diisi dan diverifikasi. Status struktur tersedia bukan pengganti penetapan SPM melalui keputusan Kepala Desa.</p>
          </section>
        </div>
      )}

      {selected && activeSection && (
        <div className="bj-module-drawer-backdrop" role="presentation" onClick={() => setSelected(null)}>
          <aside className={"bj-module-drawer" + (activeSection.table === "kartu_keluarga" ? " is-household" : "")} role="dialog" aria-modal="true" aria-label={"Detail " + activeSection.title} onClick={(event) => event.stopPropagation()}>
            <header><div><span className="bj-eyebrow">RINCIAN REKAMAN</span><h2>{activeSection.title}</h2></div><button type="button" aria-label="Tutup detail" onClick={() => setSelected(null)}><X size={19} /></button></header>
            <div className="bj-module-drawer__body">
              {displayColumns.map((field) => (
                <div className="bj-module-detail-field" key={field.key}>
                  <span>{field.label}</span><strong>{displayRowValue(selected, field)}</strong>
                </div>
              ))}
              {activeSection.table === "kartu_keluarga" && (
                <HouseholdMembersManager
                  household={{
                    id: String(selected.id),
                    nomor_kk: String(selected.nomor_kk ?? ""),
                    kepala_keluarga_id: selected.kepala_keluarga_id ? String(selected.kepala_keluarga_id) : null,
                    alamat: typeof selected.alamat === "string" ? selected.alamat : null,
                    rt: typeof selected.rt === "string" ? selected.rt : null,
                    rw: typeof selected.rw === "string" ? selected.rw : null,
                    dusun: typeof selected.dusun === "string" ? selected.dusun : null,
                  }}
                  desaId={desaId}
                  canManage={canManageHouseholdMembers}
                  onDataChanged={refreshSelectedHouseholdData}
                />
              )}
            </div>
            <footer className="bj-module-drawer__actions">
              <span>Informasi dibaca dari tabel <code>{activeSection.table}</code>.</span>
              {activeSection.formFields.length > 0 && (
                activeSection.table === "kolom_formulir_layanan" && selected.sumber_template_surat === true
                  ? <span>Field otomatis dari Master Template. Ubah token/konfigurasinya pada Master Template Surat.</span>
                  : <button type="button" className="bj-button bj-button--primary" onClick={() => void openEdit()} disabled={loadingEdit}>
                      {loadingEdit ? <LoaderCircle className="bj-spin" size={15} /> : <Pencil size={15} />} Ubah data
                    </button>
              )}
            </footer>
          </aside>
        </div>
      )}

      {formOpen && activeSection && (
        <div className="bj-module-form-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}>
          <section className="bj-module-form-modal" role="dialog" aria-modal="true" aria-label={formMode === "create" ? "Tambah data" : "Ubah data"}>
            <header className="bj-module-form-modal__header">
              <div><span className="bj-eyebrow">{formMode === "create" ? "INPUT DATA BARU" : "PERBARUI REKAMAN"}</span><h2>{formMode === "create" ? "Tambah " + activeSection.title : "Ubah " + activeSection.title}</h2></div>
              <IconButton label="Tutup formulir" variant="ghost" onClick={closeForm} disabled={saving} icon={<X size={15} />} />
            </header>
            <form onSubmit={saveForm} className="bj-module-form">
              {requiredLookupMissing && <div className="bj-module-form__warning"><CircleAlert size={17} /><span>Beberapa pilihan relasi belum tersedia. Isi data induknya terlebih dahulu sebelum menyimpan formulir ini.</span></div>}
              <div className="bj-module-form__grid">
                {activeSection.formFields.map((field) => {
                  if (
                    activeSection.table === "jenis_layanan"
                    && field.key === "templat_surat_id"
                    && formValues.gunakan_template_surat !== true
                  ) return null;
                  if (hiddenAddressManualKeys.has(field.key)) return null;

                  const required = field.required || (
                    activeSection.table === "jenis_layanan"
                    && field.key === "templat_surat_id"
                    && formValues.gunakan_template_surat === true
                  );
                  const options = field.optionsKey ? lookups[field.optionsKey] ?? [] : field.options ?? [];
                  const value = formValues[field.key] ?? "";
                  const fieldId = activeSection.key + "-" + field.key;
                  if (field.type === "address") {
                    const companions = addressGroups.find((group) => group.field.key === field.key)?.companions ?? {};
                    const manualField = (slot: string) => activeSection.formFields.find((item) => item.key === companions[slot]);
                    const streetField = manualField("street");
                    return <div className="bj-module-form__field is-wide" key={field.key}>
                      <AlamatLengkapField
                        label="Alamat lengkap"
                        regionValue={parseRegionAddress(value)}
                        onRegionChange={(next) => setFormValues((current) => ({ ...current, [field.key]: serializeRegionAddress(next) }))}
                        streetValue={String(formValues[companions.street ?? ""] ?? "")}
                        onStreetChange={companions.street ? (next) => setFormValues((current) => ({ ...current, [companions.street!]: next })) : undefined}
                        rtValue={String(formValues[companions.rt ?? ""] ?? "")}
                        onRtChange={companions.rt ? (next) => setFormValues((current) => ({ ...current, [companions.rt!]: next })) : undefined}
                        rwValue={String(formValues[companions.rw ?? ""] ?? "")}
                        onRwChange={companions.rw ? (next) => setFormValues((current) => ({ ...current, [companions.rw!]: next })) : undefined}
                        dusunValue={String(formValues[companions.dusun ?? ""] ?? "")}
                        onDusunChange={companions.dusun ? (next) => setFormValues((current) => ({ ...current, [companions.dusun!]: next })) : undefined}
                        showStreet={Boolean(companions.street)} showRt={Boolean(companions.rt)} showRw={Boolean(companions.rw)} showDusun={Boolean(companions.dusun)}
                        required={required} streetRequired={streetField?.required === true} streetLabel={streetField?.label || "Nama jalan"}
                        helpText={field.help || undefined}
                        compact
                      />
                    </div>;
                  }
                  if (field.type === "checkbox") {
                    return <div className="bj-module-form__checkbox-wrap" key={field.key}>
                      <label className="bj-module-form__checkbox" htmlFor={fieldId}>
                        <input id={fieldId} type="checkbox" checked={value === true} onChange={(event) => setFormValues((current) => ({ ...current, [field.key]: event.target.checked }))} />
                        <span><strong>{field.label}</strong></span>
                      </label>
                      {field.help && <FieldHelp text={field.help} />}
                    </div>;
                  }
                  return <div className={"bj-module-form__field" + (field.type === "textarea" || field.type === "json" ? " is-wide" : "")} key={field.key}>
                    <div className="bj-module-form__field-heading">
                      <label htmlFor={fieldId}>{field.label}{required && <i>*</i>}</label>
                      {field.help && <FieldHelp text={field.help} />}
                    </div>
                    {field.type === "textarea" || field.type === "json" ? (
                      <textarea id={fieldId} rows={field.type === "json" ? 3 : 3} required={required} value={String(value)} placeholder={field.placeholder ?? (field.type === "json" ? "{}" : "Tuliskan " + field.label.toLowerCase() + "...")} onChange={(event) => setFormValues((current) => ({ ...current, [field.key]: event.target.value }))} />
                    ) : field.type === "select" && (field.optionsKey === "penduduk" || field.optionsKey === "kartu_keluarga") ? (
                      <RelationSearchField
                        table={field.optionsKey}
                        value={String(value)}
                        desaId={desaId}
                        label={field.label}
                        required={required}
                        disabled={saving}
                        onChange={(next) => setFormValues((current) => ({ ...current, [field.key]: next }))}
                      />
                    ) : field.type === "select" ? (
                      <Select id={fieldId} required={required} value={String(value)} onChange={(event) => setFormValues((current) => ({ ...current, [field.key]: event.target.value }))}>
                        <option value="">Pilih {field.label.toLowerCase()}</option>
                        {options.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
                      </Select>
                    ) : (
                      <Input id={fieldId} type={field.type} required={required} value={String(value)} min={field.min} max={field.max} step={field.step} maxLength={field.maxLength} inputMode={["nik", "nomor_kartu_keluarga", "nomor_kk"].includes(field.key) ? "numeric" : undefined} placeholder={field.placeholder} onChange={(event) => {
                        const raw = event.target.value;
                        const next = ["nik", "nomor_kartu_keluarga", "nomor_kk"].includes(field.key) ? raw.replace(/\D/g, "").slice(0, 16) : raw;
                        setFormValues((current) => ({ ...current, [field.key]: next }));
                      }} />
                    )}
                    {required && field.optionsKey && !["penduduk", "kartu_keluarga"].includes(field.optionsKey) && options.length === 0 && <small className="is-error">Belum ada data pilihan. Tambahkan data induk terlebih dahulu.</small>}
                  </div>;
                })}
              </div>
              {formError && <div className="bj-form-message bj-form-message--error">{formError}</div>}
              <footer className="bj-module-form__footer">
                <span><i>*</i> Wajib diisi. Kolom ID desa dan ID rekaman diatur otomatis.</span>
                <div><Button type="button" variant="secondary" onClick={closeForm} disabled={saving}>Batal</Button>
                  <Button type="submit" variant="primary" disabled={saving || requiredLookupMissing}>
                    {saving ? <LoaderCircle className="bj-spin" size={16} /> : <Save size={16} />} {saving ? "Menyimpan..." : formMode === "create" ? "Simpan ke Supabase" : "Simpan perubahan"}
                  </Button>
                </div>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
