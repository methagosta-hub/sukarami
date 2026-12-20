"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Archive, ArrowDownToLine, BadgeCheck, Check, ChevronDown, CircleAlert, CircleHelp,
  ClipboardCheck, FilePlus2, FileText, HandCoins, Layers3, LoaderCircle,
  MapPinned, Plus, RefreshCw, Save, Search, Settings2, ShieldCheck, Wallet, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tab, TabList } from "@/components/ui/tabs";
import "./administrasi-terpadu.css";

type DbResult = { data: unknown; error: { message: string } | null; count?: number | null };
type DbQuery = PromiseLike<DbResult> & {
  select: (columns: string, options?: { count?: "exact" | "estimated" }) => DbQuery;
  insert: (values: Record<string, unknown> | Record<string, unknown>[]) => DbQuery;
  update: (values: Record<string, unknown>) => DbQuery;
  delete: () => DbQuery;
  eq: (column: string, value: string | number | boolean) => DbQuery;
  in: (column: string, values: string[]) => DbQuery;
  is: (column: string, value: string | null) => DbQuery;
  order: (column: string, options?: { ascending?: boolean }) => DbQuery;
  limit: (count: number) => DbQuery;
  single: () => DbQuery;
  maybeSingle: () => DbQuery;
  range: (from: number, to: number) => DbQuery;
};
type RealtimeChannel = {
  on: (
    event: "postgres_changes",
    filter: { event: "*"; schema: "public"; table: string; filter?: string },
    callback: () => void,
  ) => RealtimeChannel;
  subscribe: () => RealtimeChannel;
};
type DbClient = {
  from: (table: string) => DbQuery;
  channel: (name: string) => RealtimeChannel;
  removeChannel: (channel: RealtimeChannel) => Promise<unknown>;
};

type Category = {
  id: string;
  kode: string;
  nama: string;
  kelompok: string;
  deskripsi: string | null;
  basis_entitas: "kartu_keluarga" | "anggota_keluarga" | "bangunan_rumah_tertaut_kk" | "bangunan_rumah_semua";
  berkala: boolean;
  aktif: boolean;
  tampil_di_peta: boolean;
  konfigurasi_peta: MapConfig;
  urutan: number;
};
type Field = {
  id: string;
  kategori_id: string;
  kunci: string;
  label: string;
  jenis_data: string;
  wajib: boolean;
  pilihan: unknown[];
  petunjuk: string | null;
  nilai_default: unknown;
  urutan: number;
};
type MapRule = { operator: "equals"; value: unknown; label: string; color: string };
type MapConfig = { enabled?: boolean; field_key?: string | null; rules?: MapRule[]; fallback_color?: string; not_recorded_color?: string };
type Household = {
  id: string;
  nomor_kk: string;
  kepala_keluarga_id: string | null;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  nama_kepala: string;
  nik_kepala: string;
};
type Resident = {
  id: string;
  nama_lengkap: string;
  nik: string | null;
  nomor_kartu_keluarga: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  status_penduduk?: string | null;
};
type AdminRecord = {
  id: string;
  kategori_id: string;
  kartu_keluarga_id: string | null;
  penduduk_id: string | null;
  bangunan_id: string | null;
  periode: string;
  kode_referensi: string;
  nilai: Record<string, unknown>;
  status_verifikasi: string;
  catatan: string | null;
  diperbarui_pada: string;
};
type Building = {
  id: string;
  kode_bangunan: string;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  status_verifikasi: string;
  catatan: string | null;
  jumlah_kk_tertaut: number;
  nama_kepala_keluarga: string[];
};
type PbbRow = {
  objek_pajak_id: string;
  kartu_keluarga_id: string;
  nomor_objek_pajak: string;
  tahun_pajak: number;
  pajak_terutang: number;
  total_dibayar: number;
  sisa_tunggakan: number;
  status_pembayaran: "lunas" | "sebagian" | "belum_bayar";
  jumlah_transaksi: number;
};

type Props = {
  desaId: string;
  penggunaId: string;
  canManageCategories: boolean;
  canEditRecords: boolean;
};

const FIELD_TYPES = [
  ["checkbox", "Centang jika Ya"],
  ["number", "Angka"],
  ["currency", "Nominal uang"],
  ["text", "Teks singkat"],
  ["textarea", "Teks panjang"],
  ["select", "Pilihan tunggal"],
  ["multiselect", "Pilihan jamak"],
  ["date", "Tanggal"],
  ["period", "Periode"],
  ["file", "Referensi berkas"],
] as const;

const money = new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat("id-ID");
const today = () => new Date().toISOString().slice(0, 10);

function toRows<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

const DATA_PAGE_SIZE = 1000;

async function fetchPagedRows<T>(createPage: (from: number, to: number) => DbQuery): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += DATA_PAGE_SIZE) {
    const result = await createPage(from, from + DATA_PAGE_SIZE - 1);
    if (result.error) throw new Error(result.error.message);
    const page = toRows<T>(result.data);
    rows.push(...page);
    if (page.length < DATA_PAGE_SIZE) return rows;
  }
}

function normalizeSearch(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("id-ID");
}

function slugify(value: string) {
  return value.toLocaleLowerCase("id-ID").trim()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 78);
}
function display(value: unknown, type?: string) {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "currency") return money.format(Number(value) || 0);
  if (type === "checkbox") return value === true ? "Ya" : "Tidak";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Terjadi kesalahan saat menyimpan data.";
}

export function AdministrasiTerpadu({ desaId, penggunaId, canManageCategories, canEditRecords }: Props) {
  const db = useMemo(() => createClient() as unknown as DbClient, []);
  const [tab, setTab] = useState<"ringkasan" | "pendataan" | "pbb" | "kategori">("ringkasan");
  const [categories, setCategories] = useState<Category[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [records, setRecords] = useState<AdminRecord[]>([]);
  const [pbbRows, setPbbRows] = useState<PbbRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("Semua kelompok");
  const [editorTargetId, setEditorTargetId] = useState("");
  const [editorPeriod, setEditorPeriod] = useState(String(new Date().getFullYear()));
  const [recordPeriod, setRecordPeriod] = useState(String(new Date().getFullYear()));
  const [editorReference, setEditorReference] = useState("");
  const [editorValues, setEditorValues] = useState<Record<string, unknown>>({});
  const [pendingCheckboxChanges, setPendingCheckboxChanges] = useState<Record<string, boolean>>({});
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [showArchivedCategories, setShowArchivedCategories] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryGroup, setCategoryGroup] = useState("Lainnya");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [categoryBasis, setCategoryBasis] = useState<Category["basis_entitas"]>("kartu_keluarga");
  const [categoryPeriodic, setCategoryPeriodic] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState("checkbox");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [mapFieldKey, setMapFieldKey] = useState("");
  const [mapFocusValue, setMapFocusValue] = useState("true");
  const [mapFocusLabel, setMapFocusLabel] = useState("Memenuhi kategori");
  const [mapFocusColor, setMapFocusColor] = useState("#16a34a");
  const [mapFallbackColor, setMapFallbackColor] = useState("#dc2626");
  const [mapNotRecordedColor, setMapNotRecordedColor] = useState("#94a3b8");
  const [pbbFormOpen, setPbbFormOpen] = useState(false);
  const [pbbHouseholdId, setPbbHouseholdId] = useState("");
  const [pbbNop, setPbbNop] = useState("");
  const [pbbYear, setPbbYear] = useState(String(new Date().getFullYear()));
  const [pbbFilterYear, setPbbFilterYear] = useState(String(new Date().getFullYear()));
  const [pbbDue, setPbbDue] = useState("");
  const [paymentObject, setPaymentObject] = useState<PbbRow | null>(null);
  const [paymentDate, setPaymentDate] = useState(today());
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentNote, setPaymentNote] = useState("");

  const activeCategories = categories.filter((item) => item.aktif);
  const dataCategories = activeCategories.filter((item) => item.kode !== "pbb");
  const categoryScope = tab === "kategori"
    ? categories.filter((item) => item.aktif || (canManageCategories && showArchivedCategories))
    : dataCategories;
  const activeCategory = categoryScope.find((item) => item.id === selectedCategoryId) ?? categoryScope[0] ?? null;
  const activeFields = useMemo(() => {
    const scope = tab === "kategori"
      ? categories.filter((item) => item.aktif || (canManageCategories && showArchivedCategories))
      : categories.filter((item) => item.aktif && item.kode !== "pbb");
    const current = scope.find((item) => item.id === selectedCategoryId) ?? scope[0] ?? null;
    return fields.filter((field) => field.kategori_id === current?.id);
  }, [fields, categories, tab, selectedCategoryId, canManageCategories, showArchivedCategories]);
  const peopleById = useMemo(() => new Map(residents.map((person) => [person.id, person])), [residents]);
  const householdsById = useMemo(() => new Map(households.map((item) => [item.id, item])), [households]);
  const buildingsById = useMemo(() => new Map(buildings.map((item) => [item.id, item])), [buildings]);
  const activeBasis = activeCategory?.basis_entitas ?? "kartu_keluarga";
  const usesBuildingBasis = activeBasis === "bangunan_rumah_tertaut_kk" || activeBasis === "bangunan_rumah_semua";
  const targetRows: (Household | Resident | Building)[] = activeBasis === "anggota_keluarga"
    ? residents
    : usesBuildingBasis
      ? buildings.filter((item) => activeBasis === "bangunan_rumah_semua" || item.jumlah_kk_tertaut > 0)
      : households;
  const recordsByTarget = useMemo(() => {
    const result = new Map<string, AdminRecord[]>();
    const scope = tab === "kategori"
      ? categories.filter((item) => item.aktif || (canManageCategories && showArchivedCategories))
      : categories.filter((item) => item.aktif && item.kode !== "pbb");
    const current = scope.find((item) => item.id === selectedCategoryId) ?? scope[0] ?? null;
    const useIndividual = current?.basis_entitas === "anggota_keluarga";
    const useBuilding = current?.basis_entitas === "bangunan_rumah_tertaut_kk" || current?.basis_entitas === "bangunan_rumah_semua";
    for (const row of records) {
      if (current?.berkala && row.periode !== recordPeriod) continue;
      const key = useBuilding ? row.bangunan_id : useIndividual ? row.penduduk_id : row.kartu_keluarga_id;
      if (!key) continue;
      const existing = result.get(key) ?? [];
      existing.push(row);
      result.set(key, existing);
    }
    return result;
  }, [records, categories, tab, selectedCategoryId, recordPeriod, canManageCategories, showArchivedCategories]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [categoryResult, fieldResult, kkSourceRows, allResidentRows, memberRows, buildingSourceRows, buildingLinks, pbbResult] = await Promise.all([
        db.from("kategori_administrasi").select("*").eq("desa_id", desaId).order("urutan", { ascending: true }),
        db.from("field_kategori_administrasi").select("*").eq("desa_id", desaId).eq("aktif", true).order("urutan", { ascending: true }),
        fetchPagedRows<Record<string, unknown>>((from, to) => db.from("kartu_keluarga")
          .select("id, nomor_kk, kepala_keluarga_id, alamat, rt, rw, dusun")
          .eq("desa_id", desaId).eq("status_kk", "aktif")
          .order("nomor_kk", { ascending: true }).order("id", { ascending: true }).range(from, to)),
        fetchPagedRows<Resident>((from, to) => db.from("penduduk")
          .select("id, nama_lengkap, nik, nomor_kartu_keluarga, rt, rw, dusun, status_penduduk")
          .eq("desa_id", desaId)
          .order("nama_lengkap", { ascending: true }).order("id", { ascending: true }).range(from, to)),
        fetchPagedRows<Record<string, unknown>>((from, to) => db.from("anggota_keluarga")
          .select("penduduk_id, kartu_keluarga_id, hubungan_keluarga")
          .eq("desa_id", desaId).eq("status_anggota", "aktif").is("tanggal_akhir", null)
          .order("penduduk_id", { ascending: true }).range(from, to)),
        fetchPagedRows<Record<string, unknown>>((from, to) => db.from("bangunan_rumah")
          .select("id,kode_bangunan,alamat,rt,rw,dusun,status_verifikasi,catatan")
          .eq("desa_id", desaId)
          .order("kode_bangunan", { ascending: true }).order("id", { ascending: true }).range(from, to)),
        fetchPagedRows<Record<string, unknown>>((from, to) => db.from("bangunan_rumah_kartu_keluarga")
          .select("bangunan_id,kartu_keluarga_id")
          .eq("desa_id", desaId).is("berlaku_sampai", null)
          .order("bangunan_id", { ascending: true }).range(from, to)),
        db.from("rekap_pbb").select("*").eq("desa_id", desaId).order("tahun_pajak", { ascending: false }).limit(3000),
      ]);
      for (const result of [categoryResult, fieldResult, pbbResult]) {
        if (result.error) throw new Error(result.error.message);
      }
      const categoryRows = toRows<Category>(categoryResult.data);
      const residentMap = new Map(allResidentRows.map((person) => [person.id, person]));
      const headByHouseholdId = new Map<string, string>();
      for (const member of memberRows) {
        const householdId = member.kartu_keluarga_id ? String(member.kartu_keluarga_id) : "";
        const residentId = member.penduduk_id ? String(member.penduduk_id) : "";
        if (householdId && residentId && normalizeSearch(member.hubungan_keluarga) === "kepala keluarga") {
          headByHouseholdId.set(householdId, residentId);
        }
      }
      const residentIdsInActiveFamilies = new Set<string>([
        ...memberRows.map((row) => String(row.penduduk_id)),
        ...kkSourceRows.map((row) => row.kepala_keluarga_id ? String(row.kepala_keluarga_id) : "").filter(Boolean),
      ]);
      const residentRows = allResidentRows.filter((person) =>
        person.status_penduduk === "aktif" && residentIdsInActiveFamilies.has(person.id)
      );
      const kkRows = kkSourceRows.map((row) => {
        const id = String(row.id);
        const headId = row.kepala_keluarga_id ? String(row.kepala_keluarga_id) : headByHouseholdId.get(id) ?? null;
        const head = headId ? residentMap.get(headId) : null;
        return {
          id,
          nomor_kk: String(row.nomor_kk ?? ""),
          kepala_keluarga_id: headId,
          alamat: row.alamat ? String(row.alamat) : null,
          rt: row.rt ? String(row.rt) : null,
          rw: row.rw ? String(row.rw) : null,
          dusun: row.dusun ? String(row.dusun) : null,
          nama_kepala: head?.nama_lengkap ?? "Kepala keluarga belum ditautkan",
          nik_kepala: head?.nik ?? "",
        } satisfies Household;
      });
      const activeHouseholdIds = new Set(kkRows.map((row) => row.id));
      const householdsByIdForBuildings = new Map(kkRows.map((row) => [row.id, row]));
      const buildingHouseholdCounts = new Map<string, number>();
      const buildingHouseholdNames = new Map<string, string[]>();
      const buildingHouseholdTerritories = new Map<string, { rt: Set<string>; rw: Set<string>; dusun: Set<string> }>();
      for (const link of buildingLinks) {
        const buildingId = String(link.bangunan_id ?? "");
        const householdId = String(link.kartu_keluarga_id ?? "");
        if (!buildingId || !activeHouseholdIds.has(householdId)) continue;
        buildingHouseholdCounts.set(buildingId, (buildingHouseholdCounts.get(buildingId) ?? 0) + 1);
        const household = householdsByIdForBuildings.get(householdId);
        const headName = household?.nama_kepala;
        if (headName && headName !== "Kepala keluarga belum ditautkan") {
          const names = buildingHouseholdNames.get(buildingId) ?? [];
          if (!names.includes(headName)) names.push(headName);
          buildingHouseholdNames.set(buildingId, names);
        }
        if (household) {
          const region = buildingHouseholdTerritories.get(buildingId) ?? {
            rt: new Set<string>(),
            rw: new Set<string>(),
            dusun: new Set<string>(),
          };
          if (household.rt) region.rt.add(household.rt);
          if (household.rw) region.rw.add(household.rw);
          if (household.dusun) region.dusun.add(household.dusun);
          buildingHouseholdTerritories.set(buildingId, region);
        }
      }
      const buildingRows: Building[] = buildingSourceRows.map((row) => {
        const buildingId = String(row.id);
        const linkedRegion = buildingHouseholdTerritories.get(buildingId);
        return {
          id: buildingId,
          kode_bangunan: String(row.kode_bangunan ?? ""),
          alamat: row.alamat ? String(row.alamat) : null,
          rt: row.rt ? String(row.rt) : linkedRegion?.rt.size ? Array.from(linkedRegion.rt).join(" / ") : null,
          rw: row.rw ? String(row.rw) : linkedRegion?.rw.size ? Array.from(linkedRegion.rw).join(" / ") : null,
          dusun: row.dusun ? String(row.dusun) : linkedRegion?.dusun.size ? Array.from(linkedRegion.dusun).join(" / ") : null,
          status_verifikasi: String(row.status_verifikasi ?? ""),
          catatan: row.catatan ? String(row.catatan) : null,
          jumlah_kk_tertaut: buildingHouseholdCounts.get(buildingId) ?? 0,
          nama_kepala_keluarga: buildingHouseholdNames.get(buildingId) ?? [],
        };
      });
      setCategories(categoryRows);
      setFields(toRows<Field>(fieldResult.data));
      setHouseholds(kkRows);
      setResidents(residentRows);
      setBuildings(buildingRows);
      setPbbRows(toRows<PbbRow>(pbbResult.data));
      setSelectedCategoryId((current) => categoryRows.some((item) => item.id === current && item.aktif && item.kode !== "pbb") ? current : (categoryRows.find((item) => item.aktif && item.kode !== "pbb") ?? categoryRows.find((item) => item.aktif) ?? null)?.id ?? "");
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [db, desaId]);

  const loadCategoryRecords = useCallback(async (category: Category | null) => {
    if (!category) {
      setRecords([]);
      return;
    }
    const result = await db.from("data_administrasi").select("*")
      .eq("desa_id", desaId).eq("kategori_id", category.id)
      .order("diperbarui_pada", { ascending: false }).limit(5000);
    if (result.error) throw new Error(result.error.message);
    setRecords(toRows<AdminRecord>(result.data));
  }, [db, desaId]);

  useEffect(() => {
    void Promise.resolve().then(() => { void loadAll(); });
  }, [loadAll]);

  useEffect(() => {
    const refreshAdministrationBuildings = () => { void loadAll(); };
    const channel = db.channel("administrasi-buildings-" + desaId)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "bangunan_rumah",
        filter: "desa_id=eq." + desaId,
      }, refreshAdministrationBuildings)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "bangunan_rumah_kartu_keluarga",
        filter: "desa_id=eq." + desaId,
      }, refreshAdministrationBuildings)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "kartu_keluarga",
        filter: "desa_id=eq." + desaId,
      }, refreshAdministrationBuildings)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "penduduk",
        filter: "desa_id=eq." + desaId,
      }, refreshAdministrationBuildings)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "anggota_keluarga",
        filter: "desa_id=eq." + desaId,
      }, refreshAdministrationBuildings)
      .subscribe();

    return () => { void db.removeChannel(channel); };
  }, [db, desaId, loadAll]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => loadCategoryRecords(activeCategory)).catch((loadError) => {
      if (active) setError(errorMessage(loadError));
    });
    return () => { active = false; };
  }, [activeCategory, loadCategoryRecords]);

  useEffect(() => {
    if (!activeCategory) return;
    const config = activeCategory.konfigurasi_peta ?? {};
    const rules = config.rules ?? [];
    const first = rules[0];
    void Promise.resolve().then(() => {
      setMapFieldKey(config.field_key ?? activeFields[0]?.kunci ?? "");
      setMapFocusValue(first?.value === true ? "true" : first?.value === false ? "false" : String(first?.value ?? "true"));
      setMapFocusLabel(first?.label ?? "Memenuhi kategori");
      setMapFocusColor(first?.color ?? "#16a34a");
      setMapFallbackColor(rules[1]?.color ?? config.fallback_color ?? "#dc2626");
      setMapNotRecordedColor(config.not_recorded_color ?? "#94a3b8");
    });
  }, [activeCategory, activeFields]);

  const filteredTargets = useMemo(() => {
    const term = normalizeSearch(search);
    return targetRows.filter((row) => {
      const regionFilter = groupFilter === "Semua kelompok" || ("dusun" in row && row.dusun === groupFilter);
      if (!regionFilter) return false;
      if (!term) return true;
      if ("kode_bangunan" in row) {
        return [row.kode_bangunan, row.alamat, row.status_verifikasi, row.rt, row.rw, row.dusun, ...row.nama_kepala_keluarga]
          .some((value) => normalizeSearch(value).includes(term));
      }
      if ("nomor_kk" in row) {
        return [row.nomor_kk, row.nama_kepala, row.alamat, row.rt, row.rw, row.dusun]
          .some((value) => normalizeSearch(value).includes(term));
      }
      return [row.nama_lengkap, row.nik, row.nomor_kartu_keluarga, row.rt, row.rw, row.dusun]
        .some((value) => normalizeSearch(value).includes(term));
    });
  }, [targetRows, search, groupFilter]);
  const recordedEntityCount = recordsByTarget.size;
  const missingEntityCount = Math.max(0, targetRows.length - recordedEntityCount);
  const categoryFieldStats = useMemo(() => activeFields.map((field) => {
    const values = Array.from(recordsByTarget.values())
      .map((items) => items[0]?.nilai?.[field.kunci])
      .filter((value) => value !== undefined && value !== null && value !== "");
    if (field.jenis_data === "checkbox") {
      // Checkbox is binary: missing value/record is treated as Tidak (false).
      const yes = targetRows.filter((target) => recordsByTarget.get(target.id)?.[0]?.nilai?.[field.kunci] === true).length;
      const no = Math.max(0, targetRows.length - yes);
      return { id: field.id, label: field.label, metric: `${yes} Ya · ${no} Tidak`, filled: targetRows.length, countLabel: "entitas dinilai" };
    }
    if (field.jenis_data === "number" || field.jenis_data === "currency") {
      const total = values.reduce<number>((sum, value) => sum + (Number(value) || 0), 0);
      return { id: field.id, label: field.label, metric: field.jenis_data === "currency" ? money.format(total) : number.format(total), filled: values.length, countLabel: "entri terisi" };
    }
    return { id: field.id, label: field.label, metric: `${values.length} terisi`, filled: values.length, countLabel: "entri terisi" };
  }), [activeFields, recordsByTarget, targetRows]);
  const pbbFilteredRows = pbbRows.filter((row) => row.tahun_pajak === Number(pbbFilterYear));
  const totalTax = pbbFilteredRows.reduce((sum, row) => sum + Number(row.pajak_terutang || 0), 0);
  const totalPaid = pbbFilteredRows.reduce((sum, row) => sum + Number(row.total_dibayar || 0), 0);
  const totalArrears = pbbFilteredRows.reduce((sum, row) => sum + Number(row.sisa_tunggakan || 0), 0);
  const unpaidCount = pbbFilteredRows.filter((row) => row.status_pembayaran !== "lunas").length;
  const dusunOptions = Array.from(new Set([...households.map((item) => item.dusun), ...buildings.map((item) => item.dusun)].filter(Boolean))) as string[];

  async function reloadAfterSave(message: string) {
    await loadAll();
    if (activeCategory) await loadCategoryRecords(activeCategory);
    setNotice(message);
    setError("");
  }

  function openEditor(targetId: string) {
    const matching = (recordsByTarget.get(targetId) ?? [])[0] ?? null;
    setEditorTargetId(targetId);
    setEditingRecordId(matching?.id ?? null);
    setEditorPeriod(matching?.periode || recordPeriod);
    setEditorReference(matching?.kode_referensi || "");
    const values: Record<string, unknown> = {};
    for (const field of activeFields) {
      values[field.kunci] = matching?.nilai?.[field.kunci] ?? field.nilai_default ?? (field.jenis_data === "checkbox" ? false : field.jenis_data === "multiselect" ? [] : "");
    }
    const stagedCheckbox = activeFields.find((field) => field.jenis_data === "checkbox");
    const stagedKey = activeCategory ? activeCategory.id + "::" + targetId : "";
    if (stagedCheckbox && Object.prototype.hasOwnProperty.call(pendingCheckboxChanges, stagedKey)) {
      values[stagedCheckbox.kunci] = pendingCheckboxChanges[stagedKey];
    }
    setEditorValues(values);
    setError("");
    setNotice("");
  }

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCategory || !editorTargetId) return;
    setSaving(true);
    setError("");
    try {
      const payload: Record<string, unknown> = {
        desa_id: desaId,
        kategori_id: activeCategory.id,
        kartu_keluarga_id: activeCategory.basis_entitas === "kartu_keluarga" ? editorTargetId : null,
        penduduk_id: activeCategory.basis_entitas === "anggota_keluarga" ? editorTargetId : null,
        bangunan_id: activeCategory.basis_entitas.startsWith("bangunan_rumah") ? editorTargetId : null,
        periode: activeCategory.berkala ? editorPeriod.trim() : "",
        kode_referensi: editorReference.trim(),
        nilai: editorValues,
        status_verifikasi: "terverifikasi",
        diperbarui_oleh: penggunaId,
      };
      const result = editingRecordId
        ? await db.from("data_administrasi").update(payload).eq("id", editingRecordId).eq("desa_id", desaId)
        : await db.from("data_administrasi").insert({ ...payload, dibuat_oleh: penggunaId });
      if (result.error) throw new Error(result.error.message);
      const savedTargetId = editorTargetId;
      setEditorTargetId("");
      setPendingCheckboxChanges((current) => {
        const next = { ...current };
        delete next[activeCategory.id + "::" + savedTargetId];
        return next;
      });
      await reloadAfterSave("Data administrasi berhasil disimpan.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  function stageQuickCheckbox(targetId: string, field: Field, checked: boolean) {
    if (!activeCategory || !canEditRecords) return;
    const key = activeCategory.id + "::" + targetId;
    const matching = (recordsByTarget.get(targetId) ?? [])[0] ?? null;
    const savedValue = matching?.nilai?.[field.kunci] === true;
    setPendingCheckboxChanges((current) => {
      const next = { ...current };
      if (checked === savedValue) delete next[key];
      else next[key] = checked;
      return next;
    });
    setError("");
    setNotice("");
  }

  async function saveQuickCheckboxes() {
    if (!activeCategory || !canEditRecords) return;
    const checkboxField = activeFields.find((field) => field.jenis_data === "checkbox");
    if (!checkboxField) return;
    const prefix = activeCategory.id + "::";
    const pendingEntries = Object.entries(pendingCheckboxChanges)
      .filter(([key]) => key.startsWith(prefix)) as [string, boolean][];
    if (pendingEntries.length === 0) return;

    for (const [key] of pendingEntries) {
      const targetId = key.slice(prefix.length);
      const matching = (recordsByTarget.get(targetId) ?? [])[0] ?? null;
      const missingRequiredField = activeFields.find((requiredField) => {
        if (!requiredField.wajib || requiredField.id === checkboxField.id) return false;
        const value = matching?.nilai?.[requiredField.kunci];
        return value === null || value === undefined || value === ""
          || (Array.isArray(value) && value.length === 0);
      });
      if (missingRequiredField) {
        openEditor(targetId);
        setNotice("Lengkapi field wajib (“" + missingRequiredField.label + "”) pada formulir, lalu simpan. Checklist yang dipilih tetap dipertahankan.");
        return;
      }
    }

    setSaving(true);
    setError("");
    setNotice("");
    const savedKeys: string[] = [];
    try {
      for (const [key, checked] of pendingEntries) {
        const targetId = key.slice(prefix.length);
        const matching = (recordsByTarget.get(targetId) ?? [])[0] ?? null;
        const values = { ...(matching?.nilai ?? {}), [checkboxField.kunci]: checked };
        const payload: Record<string, unknown> = {
          desa_id: desaId,
          kategori_id: activeCategory.id,
          kartu_keluarga_id: activeCategory.basis_entitas === "kartu_keluarga" ? targetId : null,
          penduduk_id: activeCategory.basis_entitas === "anggota_keluarga" ? targetId : null,
          bangunan_id: activeCategory.basis_entitas.startsWith("bangunan_rumah") ? targetId : null,
          periode: activeCategory.berkala ? recordPeriod.trim() : "",
          kode_referensi: matching?.kode_referensi ?? "",
          nilai: values,
          status_verifikasi: "terverifikasi",
          diperbarui_oleh: penggunaId,
        };
        const result = matching
          ? await db.from("data_administrasi").update(payload).eq("id", matching.id).eq("desa_id", desaId)
          : await db.from("data_administrasi").insert({ ...payload, dibuat_oleh: penggunaId });
        if (result.error) {
          const target = buildingsById.get(targetId);
          const targetName = target ? "Rumah " + target.kode_bangunan : targetId;
          throw new Error(targetName + ": " + result.error.message);
        }
        savedKeys.push(key);
      }
      setPendingCheckboxChanges((current) => {
        const next = { ...current };
        savedKeys.forEach((key) => delete next[key]);
        return next;
      });
      await reloadAfterSave(savedKeys.length + " checklist berhasil disimpan.");
    } catch (saveError) {
      setPendingCheckboxChanges((current) => {
        const next = { ...current };
        savedKeys.forEach((key) => delete next[key]);
        return next;
      });
      if (savedKeys.length > 0) {
        await loadAll();
        await loadCategoryRecords(activeCategory);
        setNotice(savedKeys.length + " checklist berhasil disimpan sebelum terjadi kendala. Perubahan yang tersisa masih tertahan dan belum disimpan.");
      }
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function activateDefaultChecklist() {
    if (!activeCategory || !activeCategory.aktif || !canManageCategories) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const existingResult = await db.from("field_kategori_administrasi")
        .select("id,kunci,jenis_data,aktif")
        .eq("desa_id", desaId)
        .eq("kategori_id", activeCategory.id)
        .order("urutan", { ascending: true });
      if (existingResult.error) throw new Error(existingResult.error.message);
      const existingFields = toRows<{ id: string; kunci: string; jenis_data: string; aktif: boolean }>(existingResult.data);
      const currentCheckbox = existingFields.find((field) => field.aktif && field.jenis_data === "checkbox");
      if (currentCheckbox) {
        await loadAll();
        setNotice("Field checklist sudah tersedia dan telah dimuat ulang.");
        return;
      }
      const usedKeys = new Set(existingFields.map((field) => field.kunci));
      let key = "checklist";
      let suffix = 2;
      while (usedKeys.has(key)) {
        key = "checklist_" + suffix;
        suffix += 1;
      }
      const result = await db.from("field_kategori_administrasi").insert({
        desa_id: desaId,
        kategori_id: activeCategory.id,
        kunci: key,
        label: "Checklist",
        jenis_data: "checkbox",
        wajib: false,
        pilihan: [],
        nilai_default: false,
        petunjuk: "Centang jika data pada kategori ini sudah terpenuhi.",
        urutan: existingFields.length + 10,
      });
      if (result.error) throw new Error(result.error.message);
      await loadAll();
      await loadCategoryRecords(activeCategory);
      setNotice("Checklist berhasil diaktifkan. Kolom centang sekarang tersedia pada setiap rumah.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!categoryName.trim()) return;
    setSaving(true);
    setError("");
    try {
      const kode = slugify(categoryName);
      const result = await db.from("kategori_administrasi").insert({
        desa_id: desaId,
        kode,
        nama: categoryName.trim(),
        kelompok: categoryGroup.trim() || "Lainnya",
        deskripsi: categoryDescription.trim() || null,
        basis_entitas: categoryBasis,
        berkala: categoryPeriodic,
        tampil_di_peta: categoryBasis.startsWith("bangunan_rumah"),
        dibuat_oleh: penggunaId,
        diperbarui_oleh: penggunaId,
        urutan: categories.length + 10,
      });
      if (result.error) throw new Error(result.error.message);
      setCategoryName("");
      setCategoryDescription("");
      setCategoryFormOpen(false);
      await loadAll();
      setNotice("Kategori baru berhasil dibuat.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function addField(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCategory || !newFieldLabel.trim()) return;
    setSaving(true);
    setError("");
    try {
      const options = ["select", "multiselect"].includes(newFieldType)
        ? newFieldOptions.split(",").map((value) => value.trim()).filter(Boolean)
        : [];
      const result = await db.from("field_kategori_administrasi").insert({
        desa_id: desaId,
        kategori_id: activeCategory.id,
        kunci: slugify(newFieldLabel).replaceAll("-", "_"),
        label: newFieldLabel.trim(),
        jenis_data: newFieldType,
        wajib: newFieldRequired,
        pilihan: options,
        urutan: activeFields.length + 10,
      });
      if (result.error) throw new Error(result.error.message);
      setNewFieldLabel("");
      setNewFieldOptions("");
      setNewFieldRequired(false);
      await loadAll();
      setNotice("Field kategori berhasil ditambahkan.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function archiveField(field: Field) {
    if (!canManageCategories) return;
    setSaving(true);
    try {
      const result = await db.from("field_kategori_administrasi").update({ aktif: false }).eq("id", field.id).eq("desa_id", desaId);
      if (result.error) throw new Error(result.error.message);
      await loadAll();
      setNotice("Field dinonaktifkan. Data historisnya tetap tersimpan.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function archiveCategory(category: Category) {
    if (!canManageCategories || !category.aktif) return;
    if (!window.confirm("Arsipkan kategori '" + category.nama + "'? Kategori akan disembunyikan dari pendataan dan peta, tetapi seluruh record dan rumusnya tetap aman.")) return;
    setSaving(true); setError(""); setNotice("");
    const config = category.konfigurasi_peta ?? {};
    const result = await db.from("kategori_administrasi").update({
      aktif: false,
      tampil_di_peta: false,
      konfigurasi_peta: { ...config, enabled: false },
      diperbarui_oleh: penggunaId,
    }).eq("desa_id", desaId).eq("id", category.id);
    if (result.error) setError(result.error.message);
    else {
      setSelectedCategoryId((current) => current === category.id
        ? (categories.find((item) => item.aktif && item.id !== category.id && item.kode !== "pbb")?.id ?? "")
        : current);
      await loadAll();
      setNotice("Kategori diarsipkan. Data historis tetap tersimpan dan kategori tidak lagi muncul di pendataan atau peta.");
    }
    setSaving(false);
  }

  async function restoreCategory(category: Category) {
    if (!canManageCategories || category.aktif) return;
    setSaving(true); setError(""); setNotice("");
    const result = await db.from("kategori_administrasi").update({
      aktif: true,
      diperbarui_oleh: penggunaId,
    }).eq("desa_id", desaId).eq("id", category.id);
    if (result.error) setError(result.error.message);
    else { await loadAll(); setNotice("Kategori berhasil dipulihkan. Aktifkan kembali layer peta bila diperlukan."); }
    setSaving(false);
  }

  async function deleteCategory(category: Category) {
    if (!canManageCategories) return;
    setSaving(true); setError(""); setNotice("");
    // Guard FK RESTRICT before attempting delete; historical records are never cascaded away.
    const existing = await db.from("data_administrasi").select("id").eq("desa_id", desaId).eq("kategori_id", category.id).limit(1);
    if (existing.error) {
      setError(existing.error.message);
      setSaving(false);
      return;
    }
    if (toRows<{ id: string }>(existing.data).length) {
      setError("Kategori masih memiliki data pendataan. Kategori tidak dapat dihapus permanen; gunakan Arsipkan agar record historis tetap aman.");
      setSaving(false);
      return;
    }
    if (!window.confirm("Hapus kategori '" + category.nama + "' secara permanen beserta definisi field-nya? Tidak ada data pendataan yang akan dihapus.")) {
      setSaving(false);
      return;
    }
    const result = await db.from("kategori_administrasi").delete().eq("desa_id", desaId).eq("id", category.id);
    if (result.error) setError(result.error.message);
    else {
      setSelectedCategoryId((current) => current === category.id
        ? (categories.find((item) => item.id !== category.id && item.aktif && item.kode !== "pbb")?.id ?? "")
        : current);
      await loadAll();
      setNotice("Kategori dihapus. Definisi field ikut terhapus melalui relasi CASCADE; data kependudukan tetap aman.");
    }
    setSaving(false);
  }

  async function saveMapConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCategory || !activeCategory.aktif || !mapFieldKey) return;
    setSaving(true);
    try {
      const field = activeFields.find((item) => item.kunci === mapFieldKey);
      const isCheckboxField = field?.jenis_data === "checkbox";
      const isHouseBasedCategory = activeCategory.basis_entitas.startsWith("bangunan_rumah");
      const isPbbChecklist = activeCategory.kode === "pembayaran_pbb";
      const focusValue: unknown = isCheckboxField
        ? mapFocusValue === "true"
        : ["number", "currency"].includes(field?.jenis_data ?? "") ? Number(mapFocusValue) : mapFocusValue;
      const yesLabel = isPbbChecklist ? "Sudah membayar" : "Ya";
      const noLabel = isPbbChecklist ? "Belum membayar" : "Tidak";
      const rules: MapRule[] = [{
        operator: "equals",
        value: focusValue,
        label: isCheckboxField
          ? focusValue === true ? yesLabel : noLabel
          : mapFocusLabel.trim() || "Memenuhi kategori",
        color: mapFocusColor,
      }];
      if (isCheckboxField) {
        rules.push({
          operator: "equals",
          value: !Boolean(focusValue),
          label: focusValue === true ? noLabel : yesLabel,
          color: mapFallbackColor,
        });
      }
      const config: MapConfig = {
        enabled: true,
        field_key: mapFieldKey,
        rules,
        fallback_color: activeCategory.konfigurasi_peta?.fallback_color ?? "#94a3b8",
        ...(isCheckboxField && !isHouseBasedCategory ? { not_recorded_color: mapNotRecordedColor } : {}),
      };
      const result = await db.from("kategori_administrasi").update({
        tampil_di_peta: true,
        konfigurasi_peta: config,
        diperbarui_oleh: penggunaId,
      }).eq("id", activeCategory.id).eq("desa_id", desaId);
      if (result.error) throw new Error(result.error.message);
      await loadAll();
      setNotice("Aturan visualisasi GIS kategori berhasil disimpan. Layer akan dibaca oleh Peta Kependudukan.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategoryMap(enabled: boolean) {
    if (!activeCategory || !activeCategory.aktif) return;
    setSaving(true);
    try {
      const current = activeCategory.konfigurasi_peta ?? {};
      const result = await db.from("kategori_administrasi").update({
        tampil_di_peta: enabled,
        konfigurasi_peta: { ...current, enabled },
        diperbarui_oleh: penggunaId,
      }).eq("id", activeCategory.id).eq("desa_id", desaId);
      if (result.error) throw new Error(result.error.message);
      await loadAll();
      setNotice(enabled ? "Parameter kategori diaktifkan untuk peta." : "Parameter kategori dinonaktifkan dari peta.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function createPbbObject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pbbHouseholdId || !pbbNop.trim() || !pbbDue) return;
    setSaving(true);
    try {
      const result = await db.from("objek_pajak_pbb").insert({
        desa_id: desaId,
        kartu_keluarga_id: pbbHouseholdId,
        nomor_objek_pajak: pbbNop.trim(),
        tahun_pajak: Number(pbbYear),
        pajak_terutang: Number(pbbDue),
        dibuat_oleh: penggunaId,
        diperbarui_oleh: penggunaId,
      });
      if (result.error) throw new Error(result.error.message);
      setPbbFormOpen(false);
      setPbbNop("");
      setPbbDue("");
      await reloadAfterSave("Objek pajak PBB berhasil ditambahkan.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function createPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentObject || !paymentAmount || Number(paymentAmount) <= 0) return;
    setSaving(true);
    try {
      const result = await db.from("pembayaran_pbb").insert({
        desa_id: desaId,
        objek_pajak_id: paymentObject.objek_pajak_id,
        tanggal_bayar: paymentDate,
        jumlah_bayar: Number(paymentAmount),
        catatan: paymentNote.trim() || null,
        dibuat_oleh: penggunaId,
      });
      if (result.error) throw new Error(result.error.message);
      setPaymentObject(null);
      setPaymentAmount("");
      setPaymentNote("");
      await reloadAfterSave("Pembayaran PBB berhasil dicatat.");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    const rows = [
      ["Kategori", "Entitas", "Nomor KK / NIK", "Nama", "Periode", "Referensi", ...activeFields.map((field) => field.label)],
      ...records.map((record) => {
        const household = record.kartu_keluarga_id ? householdsById.get(record.kartu_keluarga_id) : null;
        const person = record.penduduk_id ? peopleById.get(record.penduduk_id) : null;
        const building = record.bangunan_id ? buildingsById.get(record.bangunan_id) : null;
        return [
          activeCategory?.nama ?? "",
          activeCategory?.basis_entitas === "anggota_keluarga" ? "Anggota keluarga" : activeCategory?.basis_entitas.startsWith("bangunan_rumah") ? "Bangunan rumah" : "KK",
          household?.nomor_kk ?? person?.nik ?? building?.kode_bangunan ?? "",
          household?.nama_kepala ?? person?.nama_lengkap ?? building?.alamat ?? "",
          record.periode,
          record.kode_referensi,
          ...activeFields.map((field) => {
            const value = record.nilai?.[field.kunci];
            return Array.isArray(value) ? value.join("; ") : String(value ?? "");
          }),
        ];
      }),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map((cell) => "\"" + String(cell ?? "").replaceAll("\"", "\"\"") + "\"").join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "rekap-" + (activeCategory?.kode ?? "administrasi") + ".csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportPbbCsv() {
    const rows = [
      ["Kepala Keluarga", "Nomor KK", "NOP", "Tahun Pajak", "Pajak Terutang", "Total Dibayar", "Sisa Tunggakan", "Status Pembayaran", "Jumlah Transaksi"],
      ...pbbFilteredRows.map((row) => {
        const household = householdsById.get(row.kartu_keluarga_id);
        return [
          household?.nama_kepala ?? "",
          household?.nomor_kk ?? "",
          row.nomor_objek_pajak,
          row.tahun_pajak,
          row.pajak_terutang,
          row.total_dibayar,
          row.sisa_tunggakan,
          row.status_pembayaran,
          row.jumlah_transaksi,
        ];
      }),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map((cell) => "\"" + String(cell ?? "").replaceAll("\"", "\"\"") + "\"").join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "rekap-pbb-" + pbbFilterYear + ".csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const selectedTarget = activeCategory?.basis_entitas === "anggota_keluarga"
    ? peopleById.get(editorTargetId)
    : activeCategory?.basis_entitas.startsWith("bangunan_rumah")
      ? buildingsById.get(editorTargetId)
      : householdsById.get(editorTargetId);
  const quickCheckboxCandidate = activeFields.find((field) => field.jenis_data === "checkbox") ?? null;
  const quickCheckboxField = quickCheckboxCandidate;
  const pendingCheckboxPrefix = activeCategory ? activeCategory.id + "::" : "";
  const pendingCheckboxCount = Object.keys(pendingCheckboxChanges)
    .filter((key) => pendingCheckboxPrefix && key.startsWith(pendingCheckboxPrefix)).length;
  return (
    <div className="bj-at">
      <div className="bj-at__hero">
        <div className="bj-at__hero-copy">
          <span className="bj-at__eyebrow"><Layers3 size={14} /> PUSAT DATA ADMINISTRASI</span>
          <h1>Administrasi Desa Terpadu</h1>
        </div>
        <div className="bj-at__hero-actions">
          <details className="bj-at__help">
            <summary><CircleHelp size={15} /> Bantuan</summary>
            <div className="bj-at__help-panel"><strong>Administrasi Desa Terpadu</strong><p>Kelola data administrasi keluarga dan penduduk dalam satu sistem. Setiap kategori dapat direkap, dilaporkan, dan disiapkan sebagai parameter peta.</p></div>
          </details>
          <Link href="/perangkat/peta-kependudukan" className="bj-at__button bj-at__button--light"><MapPinned size={16} /> Peta Kependudukan</Link>
          <button type="button" className="bj-at__button bj-at__button--soft" onClick={() => void loadAll()} disabled={loading}><RefreshCw size={16} className={loading ? "bj-at__spin" : ""} /> Perbarui data</button>
        </div>
      </div>

      {(error || notice) && (
        <div className={"bj-at__notice " + (error ? "is-error" : "is-success")}>
          {error ? <CircleAlert size={17} /> : <BadgeCheck size={17} />}
          <span>{error || notice}</span>
          <button type="button" aria-label="Tutup pesan" onClick={() => { setError(""); setNotice(""); }}><X size={16} /></button>
        </div>
      )}

      <TabList className="bj-at__tabs" label="Bagian Administrasi Desa">
        {([
          ["ringkasan", "Ringkasan", ClipboardCheck],
          ["pendataan", "Pendataan", FileText],
          ["pbb", "PBB", Wallet],
          ["kategori", "Manajemen Kategori", Settings2],
        ] as const).map(([key, label, Icon]) => (
          <Tab key={key} active={tab === key} icon={<Icon size={15} />} onClick={() => { setTab(key); setError(""); setNotice(""); }}>{label}</Tab>
        ))}
      </TabList>

      {loading ? (
        <div className="bj-at__loading"><LoaderCircle size={25} className="bj-at__spin" /> Memuat data administrasi...</div>
      ) : (
        <>
          {tab === "ringkasan" && (
            <section className="bj-at__section">
              <div className="bj-at__section-heading">
                <div><span className="bj-at__eyebrow">GAMBARAN UMUM</span><h2>Ikhtisar administrasi desa</h2><p>Ringkasan dibangun dari data KK, penduduk, kategori, dan transaksi PBB yang sudah dicatat.</p></div>
                <button type="button" className="bj-at__button bj-at__button--outline" onClick={() => setTab("pendataan")}><FilePlus2 size={16} /> Mulai pendataan</button>
              </div>
              <div className="bj-at__metrics">
                <article><span>Kartu Keluarga Aktif</span><strong>{number.format(households.length)}</strong><small>Basis pendataan rumah tangga</small></article>
                <article><span>Penduduk Aktif</span><strong>{number.format(residents.length)}</strong><small>Basis pendataan individu</small></article>
                <article><span>Kategori Aktif</span><strong>{number.format(categories.length)}</strong><small>{categories.filter((item) => item.tampil_di_peta).length} disiapkan untuk peta</small></article>
                <article><span>Data Administrasi</span><strong>{number.format(records.length)}</strong><small>Pada kategori yang sedang dipilih</small></article>
              </div>
              <div className="bj-at__grid bj-at__grid--two">
                <article className="bj-at__card">
                  <div className="bj-at__card-title"><div><span className="bj-at__eyebrow">MONITORING PBB</span><h3>Posisi pajak {pbbFilterYear}</h3></div><Wallet size={20} /></div>
                  <div className="bj-at__pbb-totals"><div><small>Pajak terutang</small><strong>{money.format(totalTax)}</strong></div><div><small>Sudah dibayar</small><strong>{money.format(totalPaid)}</strong></div><div><small>Sisa tunggakan</small><strong className="is-danger">{money.format(totalArrears)}</strong></div></div>
                  <div className="bj-at__progress"><span style={{ width: totalTax > 0 ? Math.min(100, totalPaid / totalTax * 100) + "%" : "0%" }} /></div>
                  <div className="bj-at__card-foot"><span>{pbbFilteredRows.length} objek pajak tercatat</span><strong>{totalTax > 0 ? Math.round(totalPaid / totalTax * 100) : 0}% terbayar</strong></div>
                  <button type="button" className="bj-at__text-link" onClick={() => setTab("pbb")}>Buka rekapitulasi PBB <ChevronDown size={14} /></button>
                </article>
                <article className="bj-at__card">
                  <div className="bj-at__card-title"><div><span className="bj-at__eyebrow">KEGIATAN PENDATAAN</span><h3>Kelengkapan kategori</h3></div><ClipboardCheck size={20} /></div>
                  <div className="bj-at__category-list">
                    {categories.filter((category) => category.kode !== "pbb").slice(0, 5).map((category) => {
                      const categoryFields = fields.filter((field) => field.kategori_id === category.id);
                      return <button type="button" key={category.id} onClick={() => { setSelectedCategoryId(category.id); setTab("pendataan"); }}>
                        <span><strong>{category.nama}</strong><small>{category.kelompok} · {categoryFields.length} field</small></span>
                        <ChevronDown size={15} />
                      </button>;
                    })}
                    {categories.length === 0 && <p>Belum ada kategori aktif.</p>}
                  </div>
                </article>
              </div>
              <div className="bj-at__privacy"><ShieldCheck size={17} /> Data administrasi, PBB, dan bantuan sosial hanya ditampilkan kepada perangkat yang memiliki hak akses. Rekap publik tidak mengambil data pribadi dari modul ini.</div>
            </section>
          )}

          {tab === "pendataan" && (
            <section className="bj-at__section">
              <div className="bj-at__section-heading">
                <div><span className="bj-at__eyebrow">INPUT & PEMUTAKHIRAN</span><h2>Pendataan administrasi</h2><p>Pilih kategori, lalu isi data per KK, per individu, atau langsung per bangunan rumah sesuai basis kategori.</p></div>
                <div className="bj-at__section-actions">
                  {quickCheckboxField && canEditRecords && pendingCheckboxCount > 0 && (
                    <button type="button" className="bj-at__button bj-at__button--primary" onClick={() => void saveQuickCheckboxes()} disabled={saving}>
                      <Save size={16} /> {saving ? "Menyimpan..." : "Simpan checklist (" + pendingCheckboxCount + ")"}
                    </button>
                  )}
                  <button type="button" className="bj-at__button bj-at__button--outline" onClick={exportCsv} disabled={!activeCategory}><ArrowDownToLine size={16} /> Ekspor CSV</button>
                </div>
              </div>
              <div className="bj-at__toolbar">
                <label className="bj-at__select-wrap"><span>Kategori administrasi</span><select value={activeCategory?.id ?? ""} onChange={(event) => { setSelectedCategoryId(event.target.value); setEditorTargetId(""); }}>
                  {dataCategories.map((category) => <option key={category.id} value={category.id}>{category.nama}</option>)}
                </select></label>
                {activeCategory?.berkala && <label className="bj-at__select-wrap bj-at__select-wrap--small"><span>Periode data</span><input value={recordPeriod} onChange={(event) => setRecordPeriod(event.target.value)} placeholder="Contoh: 2026" /></label>}
                <label className="bj-at__search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, nomor KK, kode rumah, RT, atau Dusun..." /></label>
                <label className="bj-at__select-wrap bj-at__select-wrap--small"><span>Wilayah</span><select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}><option>Semua kelompok</option>{dusunOptions.map((dusun) => <option key={dusun}>{dusun}</option>)}</select></label>
              </div>
              {activeCategory && (
                <>
                  <div className="bj-at__field-stats">
                    {categoryFieldStats.map((item) => <article key={item.id}><span>{item.label}</span><strong>{item.metric}</strong><small>{number.format(item.filled)} {item.countLabel}</small></article>)}
                    {categoryFieldStats.length === 0 && <p>Statistik akan muncul setelah kategori memiliki field.</p>}
                  </div>
                  <div className="bj-at__summary-strip">
                    <div><span>Basis pendataan</span><strong>{activeCategory.basis_entitas === "kartu_keluarga" ? "Kartu Keluarga" : activeCategory.basis_entitas === "anggota_keluarga" ? "Anggota keluarga" : activeCategory.basis_entitas === "bangunan_rumah_tertaut_kk" ? "Rumah yang sudah bertaut dengan KK" : "Semua rumah, bertaut atau belum"}</strong></div>
                    {!quickCheckboxField && <>
                      <div><span>Sudah memiliki data</span><strong>{number.format(recordedEntityCount)} dari {number.format(targetRows.length)}</strong></div>
                      <div><span>Belum didata</span><strong className={missingEntityCount ? "is-danger" : "is-success"}>{number.format(missingEntityCount)}</strong></div>
                    </>}
                    <div><span>Periode</span><strong>{activeCategory.berkala ? recordPeriod : "Tidak berkala"}</strong></div>
                  </div>
                  <div className="bj-at__table-wrap">
                    <table className="bj-at__table">
                      <thead><tr><th>{activeCategory.basis_entitas === "kartu_keluarga" ? "Kepala keluarga / KK" : activeCategory.basis_entitas === "anggota_keluarga" ? "Nama penduduk" : "Bangunan rumah"}</th><th>Wilayah</th><th><span>{quickCheckboxField?.label ?? "Checklist belum diatur"}</span>{!quickCheckboxField && canManageCategories && <button type="button" className="bj-at__small-button" onClick={() => void activateDefaultChecklist()} disabled={saving}>Aktifkan checklist</button>}</th>{!quickCheckboxField && <><th>Status data</th><th>Ringkasan</th></>}<th /></tr></thead>
                      <tbody>
                        {filteredTargets.map((target) => {
                          const targetId = target.id;
                          const targetRecords = recordsByTarget.get(targetId) ?? [];
                          const latest = targetRecords[0];
                          const isBuilding = "kode_bangunan" in target;
                          const isHousehold = "nomor_kk" in target;
                          const title = isBuilding ? "Rumah " + target.kode_bangunan : isHousehold ? target.nama_kepala : target.nama_lengkap;
                          const subtitle = isBuilding
                            ? [
                              target.nama_kepala_keluarga.length
                                ? "Kepala keluarga: " + target.nama_kepala_keluarga.join(" / ")
                                : target.jumlah_kk_tertaut > 0
                                  ? "Kepala keluarga belum ditentukan"
                                  : "Belum bertaut dengan KK",
                              target.alamat || "Alamat belum diisi",
                              target.jumlah_kk_tertaut + " KK tertaut",
                            ].join(" · ")
                            : isHousehold ? "No. KK " + target.nomor_kk : "NIK " + (target.nik || "belum tersedia");
                          const valuesSummary = latest ? activeFields.slice(0, 2).map((field) => field.label + ": " + display(latest.nilai?.[field.kunci], field.jenis_data)).join(" · ") : "Belum ada isian kategori";
                          const pendingCheckboxKey = activeCategory.id + "::" + targetId;
                          const hasPendingCheckbox = Object.prototype.hasOwnProperty.call(pendingCheckboxChanges, pendingCheckboxKey);
                          const quickCheckboxChecked = quickCheckboxField
                            ? hasPendingCheckbox
                              ? pendingCheckboxChanges[pendingCheckboxKey]
                              : latest?.nilai?.[quickCheckboxField.kunci] === true
                            : false;
                          return <tr key={targetId}>
                            <td><strong>{title}</strong><small>{subtitle}</small></td>
                            <td><span>{target.dusun || "Dusun —"}</span><small>RT {target.rt || "—"} / RW {target.rw || "—"}</small></td>
                            <td>
                              {quickCheckboxField ? (
                                <>
                                  <label className="bj-at__quick-check">
                                    <input
                                      type="checkbox"
                                      checked={quickCheckboxChecked}
                                      disabled={!canEditRecords || saving}
                                      aria-label={"Centang jika " + quickCheckboxField.label + " bernilai Ya"}
                                      onChange={(event) => stageQuickCheckbox(targetId, quickCheckboxField, event.target.checked)}
                                    />
                                    <span>Centang jika Ya</span>
                                  </label>
                                  <small className="bj-at__quick-check-status">Status: {quickCheckboxChecked ? "Ya" : "Tidak"}{hasPendingCheckbox ? " · Belum disimpan" : ""}</small>
                                </>
                              ) : "—"}
                            </td>
                            {!quickCheckboxField && <>
                              <td>{latest ? <span className="bj-at__status is-done"><Check size={13} /> Tercatat</span> : <span className="bj-at__status is-pending">Belum didata</span>}</td>
                              <td><span className="bj-at__summary-text">{valuesSummary}</span>{latest?.periode ? <small>Periode: {latest.periode}</small> : null}</td>
                            </>}
                            <td><button type="button" className="bj-at__small-button" onClick={() => openEditor(targetId)} disabled={!canEditRecords}>{latest ? "Ubah data" : "Isi data"}</button></td>
                          </tr>;
                        })}
                        {filteredTargets.length === 0 && <tr><td colSpan={quickCheckboxField ? 4 : 6} className="bj-at__empty">Tidak ada data yang cocok dengan pencarian.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {!activeCategory && <div className="bj-at__empty-panel">Belum ada kategori administrasi aktif. Administrator System dapat membuat kategori terlebih dahulu.</div>}
            </section>
          )}

          {tab === "pbb" && (
            <section className="bj-at__section">
              <div className="bj-at__section-heading">
                <div><span className="bj-at__eyebrow">PAJAK BUMI DAN BANGUNAN</span><h2>Rekapitulasi PBB</h2><p>Catat objek pajak per KK, pembayaran bertahap, dan pantau sisa tunggakan setiap tahun pajak.</p></div>
                <div className="bj-at__section-actions"><label className="bj-at__select-wrap bj-at__year-filter"><span>Tahun pajak</span><input type="number" min="1900" max="2200" value={pbbFilterYear} onChange={(event) => setPbbFilterYear(event.target.value)} /></label><button type="button" className="bj-at__button bj-at__button--outline" onClick={exportPbbCsv}><ArrowDownToLine size={16} /> Ekspor CSV</button>{canEditRecords && <button type="button" className="bj-at__button bj-at__button--primary" onClick={() => setPbbFormOpen((value) => !value)}><Plus size={16} /> Tambah objek pajak</button>}</div>
              </div>
              <div className="bj-at__metrics bj-at__metrics--pbb">
                <article><span>Objek pajak</span><strong>{number.format(pbbFilteredRows.length)}</strong><small>SPPT tahun {pbbFilterYear}</small></article>
                <article><span>Sudah lunas</span><strong>{number.format(pbbFilteredRows.filter((row) => row.status_pembayaran === "lunas").length)}</strong><small>Objek pajak lunas</small></article>
                <article><span>Belum lunas</span><strong className="is-danger">{number.format(unpaidCount)}</strong><small>Termasuk pembayaran sebagian</small></article>
                <article><span>Total tunggakan</span><strong className="is-danger">{money.format(totalArrears)}</strong><small>Akumulasi sisa pembayaran</small></article>
              </div>
              {pbbFormOpen && (
                <form className="bj-at__form-card" onSubmit={createPbbObject}>
                  <div className="bj-at__form-heading"><div><h3>Objek pajak baru</h3><p>Setiap NOP dicatat sebagai objek pajak tersendiri.</p></div><button type="button" onClick={() => setPbbFormOpen(false)} aria-label="Tutup"><X size={18} /></button></div>
                  <div className="bj-at__form-grid">
                    <label><span>Pemilik / KK</span><select value={pbbHouseholdId} onChange={(event) => setPbbHouseholdId(event.target.value)} required><option value="">Pilih kepala keluarga</option>{households.map((item) => <option key={item.id} value={item.id}>{item.nama_kepala} · {item.nomor_kk}</option>)}</select></label>
                    <label><span>Nomor objek pajak (NOP)</span><input value={pbbNop} onChange={(event) => setPbbNop(event.target.value)} placeholder="Masukkan NOP" required /></label>
                    <label><span>Tahun pajak</span><input type="number" min="1900" max="2200" value={pbbYear} onChange={(event) => setPbbYear(event.target.value)} required /></label>
                    <label><span>Pajak terutang (Rp)</span><input type="number" min="0" step="1" value={pbbDue} onChange={(event) => setPbbDue(event.target.value)} placeholder="Contoh: 250000" required /></label>
                  </div>
                  <div className="bj-at__form-actions"><button type="button" className="bj-at__button bj-at__button--outline" onClick={() => setPbbFormOpen(false)}>Batal</button><button type="submit" className="bj-at__button bj-at__button--primary" disabled={saving}><Save size={15} /> Simpan objek pajak</button></div>
                </form>
              )}
              <div className="bj-at__table-wrap">
                <table className="bj-at__table">
                  <thead><tr><th>Wajib pajak / NOP</th><th>Tahun</th><th>Pajak terutang</th><th>Dibayar</th><th>Tunggakan</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {pbbFilteredRows.map((row) => {
                      const household = householdsById.get(row.kartu_keluarga_id);
                      const statusLabel = row.status_pembayaran === "lunas" ? "Lunas" : row.status_pembayaran === "sebagian" ? "Sebagian" : "Belum bayar";
                      return <tr key={row.objek_pajak_id}>
                        <td><strong>{household?.nama_kepala ?? "KK tidak ditemukan"}</strong><small>NOP {row.nomor_objek_pajak} · {household?.nomor_kk ?? "—"}</small></td>
                        <td>{row.tahun_pajak}</td><td>{money.format(Number(row.pajak_terutang))}</td><td>{money.format(Number(row.total_dibayar))}<small>{row.jumlah_transaksi} transaksi</small></td>
                        <td className={Number(row.sisa_tunggakan) > 0 ? "is-danger" : "is-success"}>{money.format(Number(row.sisa_tunggakan))}</td>
                        <td><span className={"bj-at__status " + (row.status_pembayaran === "lunas" ? "is-done" : row.status_pembayaran === "sebagian" ? "is-partial" : "is-pending")}>{statusLabel}</span></td>
                        <td>{canEditRecords && row.status_pembayaran !== "lunas" ? <button type="button" className="bj-at__small-button" onClick={() => setPaymentObject(row)}>Catat bayar</button> : "—"}</td>
                      </tr>;
                    })}
                    {pbbFilteredRows.length === 0 && <tr><td colSpan={7} className="bj-at__empty">Belum ada objek pajak PBB untuk tahun {pbbFilterYear}. Tambahkan NOP dan nilai pajaknya untuk mulai melakukan rekapitulasi.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="bj-at__privacy"><HandCoins size={17} /> Status lunas dihitung dari total transaksi pembayaran dibandingkan pajak terutang. Pembayaran sebagian tidak dianggap lunas.</div>
            </section>
          )}

          {tab === "kategori" && (
            <section className="bj-at__section">
              <div className="bj-at__section-heading">
                <div><span className="bj-at__eyebrow">KONFIGURASI SISTEM</span><h2>Manajemen kategori administrasi</h2><p>Administrator System dapat membuat kategori dan menambah jenis field tanpa membuat tabel database baru.</p></div>
                {canManageCategories && <button type="button" className="bj-at__button bj-at__button--primary" onClick={() => setCategoryFormOpen((value) => !value)}><Plus size={16} /> Kategori baru</button>}
              </div>
              {categoryFormOpen && (
                <form className="bj-at__form-card" onSubmit={createCategory}>
                  <div className="bj-at__form-heading"><div><h3>Buat kategori administrasi</h3><p>Pilih entitas yang menjadi dasar pendataan: KK, individu, rumah yang sudah bertaut dengan KK, atau seluruh rumah termasuk yang belum tertaut.</p></div><button type="button" onClick={() => setCategoryFormOpen(false)} aria-label="Tutup"><X size={18} /></button></div>
                  <div className="bj-at__form-grid">
                    <label><span>Nama kategori</span><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Contoh: Kepemilikan Sertifikat Tanah" required /></label>
                    <label><span>Kelompok</span><input value={categoryGroup} onChange={(event) => setCategoryGroup(event.target.value)} placeholder="Contoh: Pertanahan" /></label>
                    <label><span>Basis pendataan</span><select value={categoryBasis} onChange={(event) => setCategoryBasis(event.target.value as typeof categoryBasis)}><option value="kartu_keluarga">Kartu Keluarga / Rumah tangga</option><option value="anggota_keluarga">Anggota keluarga / Individu</option><option value="bangunan_rumah_tertaut_kk">Rumah yang sudah bertaut dengan KK</option><option value="bangunan_rumah_semua">Semua rumah, bertaut atau belum</option></select></label>
                    <label className="bj-at__checkbox-label"><input type="checkbox" checked={categoryPeriodic} onChange={(event) => setCategoryPeriodic(event.target.checked)} /><span>Data memiliki periode / tahun pencatatan</span></label>
                    <label className="bj-at__field-full"><span>Deskripsi (opsional)</span><textarea value={categoryDescription} onChange={(event) => setCategoryDescription(event.target.value)} rows={2} placeholder="Tujuan dan penjelasan singkat kategori..." /></label>
                  </div>
                  <div className="bj-at__form-actions"><button type="button" className="bj-at__button bj-at__button--outline" onClick={() => setCategoryFormOpen(false)}>Batal</button><button type="submit" className="bj-at__button bj-at__button--primary" disabled={saving}><Save size={15} /> Simpan kategori</button></div>
                </form>
              )}
              <div className="bj-at__category-layout">
                <div className="bj-at__category-picker">
                  {canManageCategories && <label className="bj-at__archive-filter"><input type="checkbox" checked={showArchivedCategories} onChange={(event) => {
                    const visible = event.target.checked;
                    setShowArchivedCategories(visible);
                    if (!visible && activeCategory && !activeCategory.aktif) setSelectedCategoryId(activeCategories[0]?.id ?? "");
                  }} /><span>Tampilkan kategori arsip</span></label>}
                  {categories.filter((category) => category.aktif || (canManageCategories && showArchivedCategories)).map((category) => <button type="button" key={category.id} onClick={() => setSelectedCategoryId(category.id)} className={category.id === activeCategory?.id ? "is-active" : ""}>
                    <span className="bj-at__category-icon"><Layers3 size={18} /></span><span><strong>{category.nama}</strong><small>{category.kelompok} · {category.basis_entitas === "kartu_keluarga" ? "Per KK" : category.basis_entitas === "anggota_keluarga" ? "Per individu" : category.basis_entitas === "bangunan_rumah_tertaut_kk" ? "Rumah bertaut KK" : "Semua rumah"}</small></span>{!category.aktif && <span className="bj-at__tag is-muted">Arsip</span>}<ChevronDown size={15} />
                  </button>)}
                  {categories.filter((category) => category.aktif || (canManageCategories && showArchivedCategories)).length === 0 && <p className="bj-at__empty-inline">{categories.length ? "Tidak ada kategori arsip yang ditampilkan." : "Belum ada kategori. Buat kategori pertama untuk mulai membangun pendataan."}</p>}
                </div>
                {activeCategory && (
                  <div className="bj-at__category-detail">
                    <div className="bj-at__category-detail-head">
                      <div><span className="bj-at__eyebrow">KONFIGURASI KATEGORI</span><h3>{activeCategory.nama}</h3><p>{activeCategory.deskripsi || "Belum ada deskripsi kategori."}</p></div>
                      <div className="bj-at__category-admin-actions">
                        <span className={"bj-at__tag " + (activeCategory.aktif ? "" : "is-muted")}>{activeCategory.aktif ? "Aktif" : "Diarsipkan"}</span>
                        <span className="bj-at__tag">{activeCategory.basis_entitas === "kartu_keluarga" ? "Basis KK" : activeCategory.basis_entitas === "anggota_keluarga" ? "Basis individu" : activeCategory.basis_entitas === "bangunan_rumah_tertaut_kk" ? "Rumah bertaut KK" : "Semua rumah"}</span>
                        {canManageCategories && (activeCategory.aktif
                          ? <button type="button" onClick={() => void archiveCategory(activeCategory)} disabled={saving}><Archive size={14} /> Arsipkan</button>
                          : <button type="button" onClick={() => void restoreCategory(activeCategory)} disabled={saving}><RefreshCw size={14} /> Pulihkan</button>)}
                        {canManageCategories && <button type="button" className="is-danger" onClick={() => void deleteCategory(activeCategory)} disabled={saving}><X size={14} /> Hapus</button>}
                      </div>
                    </div>
                    {!activeCategory.aktif && <div className="bj-at__privacy"><Archive size={17} /> Kategori ini diarsipkan. Tidak tampil pada pendataan aktif maupun layer peta. Record historis tetap tersimpan; pulihkan kategori untuk mengaktifkannya kembali.</div>}
                    <div className="bj-at__fields">
                      <div className="bj-at__fields-head"><strong>Field kategori</strong><span>{activeFields.length} field aktif</span></div>
                      {activeFields.map((field) => <div className="bj-at__field-row" key={field.id}><div><strong>{field.label}</strong><small>{FIELD_TYPES.find((item) => item[0] === field.jenis_data)?.[1] ?? field.jenis_data}{field.wajib ? " · Wajib" : ""}</small></div>{canManageCategories && <button type="button" onClick={() => void archiveField(field)} title="Nonaktifkan field"><Archive size={15} /></button>}</div>)}
                      {activeFields.length === 0 && <p className="bj-at__empty-inline">Belum ada field dinamis pada kategori ini.</p>}
                    </div>
                    {canManageCategories && activeCategory.aktif && (
                      <form className="bj-at__add-field" onSubmit={addField}>
                        <strong>Tambah field baru</strong>
                        <div className="bj-at__form-grid">
                          <label><span>Nama field</span><input value={newFieldLabel} onChange={(event) => setNewFieldLabel(event.target.value)} placeholder="Contoh: Nomor sertifikat" required /></label>
                          <label><span>Jenis data</span><select value={newFieldType} onChange={(event) => setNewFieldType(event.target.value)}>{FIELD_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                          {["select", "multiselect"].includes(newFieldType) && <label className="bj-at__field-full"><span>Daftar pilihan (pisahkan dengan koma)</span><input value={newFieldOptions} onChange={(event) => setNewFieldOptions(event.target.value)} placeholder="Pilihan A, Pilihan B, Pilihan C" required /></label>}
                          <label className="bj-at__checkbox-label"><input type="checkbox" checked={newFieldRequired} onChange={(event) => setNewFieldRequired(event.target.checked)} /><span>Wajib diisi</span></label>
                        </div>
                        <div className="bj-at__form-actions"><button type="submit" className="bj-at__button bj-at__button--primary" disabled={saving}><Plus size={15} /> Tambahkan field</button></div>
                      </form>
                    )}
                    {activeCategory.aktif && <form className="bj-at__map-config" onSubmit={saveMapConfig}>
                      <div className="bj-at__fields-head"><div><strong><MapPinned size={16} /> Visualisasi GIS</strong><span>Aturan warna polygon rumah berdasarkan nilai kategori.</span></div><label className="bj-at__switch"><input type="checkbox" checked={activeCategory.tampil_di_peta} onChange={(event) => void toggleCategoryMap(event.target.checked)} disabled={!canManageCategories || saving} /><span /></label></div>
                      {activeCategory.kode === "pbb" ? (
                        <div className="bj-at__pbb-map-rules">
                          <p>Parameter PBB memakai hasil perhitungan pada tab PBB. Status lunas, pembayaran sebagian, dan belum bayar sudah memiliki warna tematik khusus.</p>
                          {(activeCategory.konfigurasi_peta?.rules ?? []).map((rule, index) => (
                            <div key={activeCategory.id + "-pbb-rule-" + index}><i style={{ backgroundColor: rule.color }} /><span>{rule.label}</span></div>
                          ))}
                          <small>Ubah nominal atau transaksi melalui tab PBB. Aktif/nonaktif layer diatur dengan sakelar di atas.</small>
                        </div>
                      ) : canManageCategories ? (
                        <>
                          <div className="bj-at__form-grid">
                            <label><span>Field penentu warna</span><select value={mapFieldKey} onChange={(event) => { const nextField = activeFields.find((field) => field.kunci === event.target.value); setMapFieldKey(event.target.value); setMapFocusValue("true"); setMapFocusLabel(nextField?.jenis_data === "checkbox" ? activeCategory.kode === "pembayaran_pbb" ? "Sudah membayar" : "Ya" : "Memenuhi kategori"); }}><option value="">Pilih field</option>{activeFields.map((field) => <option key={field.id} value={field.kunci}>{field.label}</option>)}</select></label>
                            <label><span>Nilai yang disorot</span>{activeFields.find((field) => field.kunci === mapFieldKey)?.jenis_data === "checkbox" ? <select value={mapFocusValue} onChange={(event) => { setMapFocusValue(event.target.value); setMapFocusLabel(event.target.value === "true" ? activeCategory.kode === "pembayaran_pbb" ? "Sudah membayar" : "Ya" : activeCategory.kode === "pembayaran_pbb" ? "Belum membayar" : "Tidak"); }}><option value="true">{activeCategory.kode === "pembayaran_pbb" ? "Sudah membayar" : "Ya"} (dicentang)</option><option value="false">{activeCategory.kode === "pembayaran_pbb" ? "Belum membayar" : "Tidak"} (tidak dicentang)</option></select> : <input value={mapFocusValue} onChange={(event) => setMapFocusValue(event.target.value)} placeholder="Nilai yang disorot" />}</label>
                            {activeFields.find((field) => field.kunci === mapFieldKey)?.jenis_data !== "checkbox" && <label><span>Label kondisi</span><input value={mapFocusLabel} onChange={(event) => setMapFocusLabel(event.target.value)} /></label>}
                            <label><span>Warna kondisi disorot</span><input type="color" value={mapFocusColor} onChange={(event) => setMapFocusColor(event.target.value)} /></label>
                            {activeFields.find((field) => field.kunci === mapFieldKey)?.jenis_data === "checkbox" && <>
                              <label><span>Warna kondisi sebaliknya</span><input type="color" value={mapFallbackColor} onChange={(event) => setMapFallbackColor(event.target.value)} /></label>
                              {!activeCategory.basis_entitas.startsWith("bangunan_rumah") && <label><span>Warna belum didata</span><input type="color" value={mapNotRecordedColor} onChange={(event) => setMapNotRecordedColor(event.target.value)} /></label>}
                            </>}
                          </div>
                          <div className="bj-at__form-actions"><button type="submit" className="bj-at__button bj-at__button--primary" disabled={saving || !mapFieldKey}><Save size={15} /> Simpan aturan peta</button><span className="bj-at__hint">Layer hanya untuk peta internal yang berhak mengakses data.</span></div>
                        </>
                      ) : null}
                    </form>}
                  </div>
                )}
              </div>
              {!canManageCategories && <div className="bj-at__privacy"><ShieldCheck size={17} /> Anda dapat melihat kategori dan field, tetapi hanya Administrator System yang dapat mengubah konfigurasi.</div>}
            </section>
          )}
        </>
      )}

      {editorTargetId && activeCategory && (
        <div className="bj-at__modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorTargetId(""); }}>
          <form className="bj-at__modal" onSubmit={saveRecord}>
            <div className="bj-at__modal-head"><div><span className="bj-at__eyebrow">FORMULIR PENDATAAN</span><h2>{selectedTarget && "kode_bangunan" in selectedTarget ? "Rumah " + selectedTarget.kode_bangunan : selectedTarget && "nama_kepala" in selectedTarget ? selectedTarget.nama_kepala : selectedTarget?.nama_lengkap}</h2><p>{activeCategory.nama}</p></div><button type="button" onClick={() => setEditorTargetId("")} aria-label="Tutup"><X size={19} /></button></div>
            {activeCategory.berkala && <label><span>Periode / tahun pencatatan</span><input value={editorPeriod} onChange={(event) => setEditorPeriod(event.target.value)} placeholder="Contoh: 2026" required /></label>}
            <label><span>Kode referensi (opsional)</span><input value={editorReference} onChange={(event) => setEditorReference(event.target.value)} placeholder="Untuk membedakan beberapa entri pada periode sama" /></label>
            <div className="bj-at__dynamic-fields">
              {activeFields.map((field) => (
                <label key={field.id}>
                  <span>{field.label}{field.wajib ? " *" : ""}</span>
                  {field.jenis_data === "checkbox" ? (
                    <span className="bj-at__checkbox-label"><input type="checkbox" checked={editorValues[field.kunci] === true} onChange={(event) => setEditorValues((values) => ({ ...values, [field.kunci]: event.target.checked }))} /><span>Centang jika Ya</span></span>
                  ) : field.jenis_data === "textarea" ? (
                    <textarea rows={3} value={String(editorValues[field.kunci] ?? "")} onChange={(event) => setEditorValues((values) => ({ ...values, [field.kunci]: event.target.value }))} required={field.wajib} />
                  ) : field.jenis_data === "select" ? (
                    <select value={String(editorValues[field.kunci] ?? "")} onChange={(event) => setEditorValues((values) => ({ ...values, [field.kunci]: event.target.value }))} required={field.wajib}><option value="">Pilih {field.label.toLowerCase()}</option>{field.pilihan.map((option) => <option key={String(option)} value={String(option)}>{String(option)}</option>)}</select>
                  ) : field.jenis_data === "multiselect" ? (
                    <select multiple value={Array.isArray(editorValues[field.kunci]) ? editorValues[field.kunci] as string[] : []} onChange={(event) => setEditorValues((values) => ({ ...values, [field.kunci]: Array.from(event.target.selectedOptions).map((option) => option.value) }))}>{field.pilihan.map((option) => <option key={String(option)} value={String(option)}>{String(option)}</option>)}</select>
                  ) : (
                    <input
                      type={field.jenis_data === "number" || field.jenis_data === "currency" ? "number" : field.jenis_data === "date" ? "date" : "text"}
                      step={field.jenis_data === "currency" ? "1" : "any"}
                      min={field.jenis_data === "number" || field.jenis_data === "currency" ? "0" : undefined}
                      value={String(editorValues[field.kunci] ?? "")}
                      onChange={(event) => setEditorValues((values) => ({ ...values, [field.kunci]: field.jenis_data === "number" || field.jenis_data === "currency" ? (event.target.value === "" ? "" : Number(event.target.value)) : event.target.value }))}
                      required={field.wajib}
                      placeholder={field.petunjuk ?? ""}
                    />
                  )}
                  {field.jenis_data === "checkbox" ? <small>{field.petunjuk || "Jika tidak dicentang, nilai akan tersimpan sebagai Tidak."}</small> : field.petunjuk ? <small>{field.petunjuk}</small> : null}
                </label>
              ))}
              {activeFields.length === 0 && <p className="bj-at__empty-inline">Kategori ini belum memiliki field. Administrator System perlu menambahkan field pada Manajemen Kategori.</p>}
            </div>
            <div className="bj-at__modal-actions"><button type="button" className="bj-at__button bj-at__button--outline" onClick={() => setEditorTargetId("")}>Batal</button><button type="submit" className="bj-at__button bj-at__button--primary" disabled={saving || activeFields.length === 0}><Save size={15} /> {saving ? "Menyimpan..." : "Simpan pendataan"}</button></div>
          </form>
        </div>
      )}

      {paymentObject && (
        <div className="bj-at__modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentObject(null); }}>
          <form className="bj-at__modal bj-at__modal--compact" onSubmit={createPayment}>
            <div className="bj-at__modal-head"><div><span className="bj-at__eyebrow">TRANSAKSI PBB</span><h2>Catat pembayaran</h2><p>NOP {paymentObject.nomor_objek_pajak} · Tahun {paymentObject.tahun_pajak}</p></div><button type="button" onClick={() => setPaymentObject(null)} aria-label="Tutup"><X size={19} /></button></div>
            <label><span>Tanggal pembayaran</span><input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required /></label>
            <label><span>Jumlah dibayar (Rp)</span><input type="number" min="1" step="1" max={Number(paymentObject.sisa_tunggakan)} value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} placeholder="Masukkan nominal pembayaran" required /></label>
            <label><span>Catatan (opsional)</span><textarea rows={2} value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} /></label>
            <div className="bj-at__payment-remaining"><span>Sisa sebelum pembayaran</span><strong>{money.format(Number(paymentObject.sisa_tunggakan))}</strong></div>
            <div className="bj-at__modal-actions"><button type="button" className="bj-at__button bj-at__button--outline" onClick={() => setPaymentObject(null)}>Batal</button><button type="submit" className="bj-at__button bj-at__button--primary" disabled={saving || Number(paymentAmount) > Number(paymentObject.sisa_tunggakan)}><Save size={15} /> Simpan pembayaran</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
