"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, BarChart3, Check, ChevronDown, Edit3, Plus, Save, ShieldCheck, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import "./demographic-statistics.css";

import {
  DEMOGRAPHIC_METRICS,
  type DemographicBasis as Basis,
  type DemographicMetric as Metric,
  type DemographicOperator as Operator,
  type DemographicRule as Rule,
  type DemographicGroup,
  type DemographicStatistic,
  type MetricKind,
} from "@/lib/demografi/statistik-demografi";

type StatGroup = DemographicGroup & { statistik_id: string; kode: string };
type Statistic = DemographicStatistic & { kode: string; deskripsi: string | null; aktif: boolean; tampil_di_peta: boolean; urutan: number };
type MetricChoice = { value: string; label: string };

const OPERATORS: { value: Operator; label: string }[] = [
  { value: "kosong", label: "Kosong / belum diisi" },
  { value: "tidak_kosong", label: "Tidak kosong / sudah diisi" },
  { value: "sama_dengan", label: "Sama dengan" },
  { value: "tidak_sama_dengan", label: "Tidak sama dengan" },
  { value: "salah_satu_dari", label: "Salah satu dari nilai" },
  { value: "antara", label: "Di antara angka" },
  { value: "lebih_besar", label: "Lebih besar dari (>)" },
  { value: "minimal", label: "Minimal / ≥" },
  { value: "lebih_kecil", label: "Lebih kecil dari (<)" },
  { value: "maksimal", label: "Maksimal / ≤" },
  { value: "mengandung", label: "Mengandung teks" },
  { value: "tidak_mengandung", label: "Tidak mengandung teks" },
  { value: "diawali", label: "Diawali teks" },
  { value: "sebelum", label: "Tanggal sebelum" },
  { value: "sebelum_atau_pada", label: "Tanggal sebelum atau pada" },
  { value: "sesudah", label: "Tanggal sesudah" },
  { value: "sesudah_atau_pada", label: "Tanggal sesudah atau pada" },
  { value: "rentang_tanggal", label: "Di antara dua tanggal" },
];

function metricOptions(basis: Basis) {
  return DEMOGRAPHIC_METRICS[basis];
}
function allowedOperators(kind: MetricKind): Operator[] {
  const common: Operator[] = ["kosong", "tidak_kosong"];
  if (kind === "number") return [...common, "antara", "sama_dengan", "tidak_sama_dengan", "lebih_besar", "minimal", "lebih_kecil", "maksimal"];
  if (kind === "date") return [...common, "sama_dengan", "tidak_sama_dengan", "sebelum", "sebelum_atau_pada", "sesudah", "sesudah_atau_pada", "rentang_tanggal"];
  if (kind === "boolean") return [...common, "sama_dengan", "tidak_sama_dengan"];
  if (kind === "choice") return [...common, "sama_dengan", "tidak_sama_dengan", "salah_satu_dari"];
  return [...common, "sama_dengan", "tidak_sama_dengan", "mengandung", "tidak_mengandung", "diawali"];
}
function operatorLabel(operator: Operator) {
  return OPERATORS.find((item) => item.value === operator)?.label ?? operator;
}
type PageResult<T> = { data: T[] | null; error: { message: string } | null };
async function readAllPages<T>(build: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const result = await build(from, from + 999);
    if (result.error) throw new Error(result.error.message);
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

function slug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("id-ID")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 78);
}
export function DemographicStatisticsManager({ desaId, penggunaId, canManage }: { desaId: string; penggunaId: string; canManage: boolean }) {
  const db = useMemo(() => createClient(), []);
  const [statistics, setStatistics] = useState<Statistic[]>([]);
  const [groups, setGroups] = useState<StatGroup[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [databaseChoices, setDatabaseChoices] = useState<Partial<Record<Metric, string[]>>>({});

  const [statFormOpen, setStatFormOpen] = useState(false);
  const [statName, setStatName] = useState("");
  const [statDescription, setStatDescription] = useState("");
  const [statBasis, setStatBasis] = useState<Basis>("kartu_keluarga");
  const [statFallback, setStatFallback] = useState("#94a3b8");
  const [statShowOnMap, setStatShowOnMap] = useState(false);
  const [editingStat, setEditingStat] = useState<string | null>(null);

  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupColor, setGroupColor] = useState("#2563eb");
  const [groupLogic, setGroupLogic] = useState<"semua" | "salah_satu">("semua");
  const [rules, setRules] = useState<Rule[]>([{ field: "umur_kepala", operator: "antara", value: 0, value_to: 17 }]);
  const [editingGroup, setEditingGroup] = useState<string | null>(null);

  const selected = statistics.find((item) => item.id === selectedId) ?? null;
  const visibleStatistics = statistics.filter((item) => showArchived || item.aktif);
  const selectedGroups = groups.filter((item) => item.statistik_id === selectedId).sort((a, b) => a.urutan - b.urutan);
  function getMetricChoices(field: Metric): MetricChoice[] {
    const alias: Partial<Record<Metric, Metric>> = {
      jenis_kelamin_kepala: "jenis_kelamin",
      agama_kepala: "agama",
      status_perkawinan_kepala: "status_perkawinan",
      pekerjaan_kepala: "pekerjaan",
      pendidikan_kepala: "pendidikan_terakhir",
      status_penduduk_kepala: "status_penduduk",
    };
    return (databaseChoices[alias[field] ?? field] ?? []).map((value) => ({ value, label: value }));
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [statResult, groupResult] = await Promise.all([
      db.from("statistik_demografi").select("*").eq("desa_id", desaId).order("urutan", { ascending: true }),
      db.from("statistik_demografi_kategori").select("*").eq("desa_id", desaId).order("urutan", { ascending: true }),
    ]);
    if (statResult.error || groupResult.error) {
      setError(statResult.error?.message ?? groupResult.error?.message ?? "Data statistik gagal dimuat.");
      setStatistics([]); setGroups([]);
    } else {
      const statRows = (statResult.data ?? []) as Statistic[];
      setStatistics(statRows);
      setGroups((groupResult.data ?? []) as StatGroup[]);
      setSelectedId((current) => statRows.some((item) => item.id === current) ? current : statRows.find((item) => item.aktif)?.id ?? "");
    }
    if (canManage) {
      try {
        type ChoiceRow = Record<string, string | null>;
        const [residents, households, members, buildings] = await Promise.all([
          readAllPages<ChoiceRow>((from, to) => db.from("penduduk")
            .select("jenis_kelamin,agama,status_perkawinan,pekerjaan,pendidikan_terakhir,kewarganegaraan,golongan_darah,status_penduduk,rt,rw,dusun")
            .eq("desa_id", desaId).order("id", { ascending: true }).range(from, to) as unknown as PromiseLike<PageResult<ChoiceRow>>),
          readAllPages<ChoiceRow>((from, to) => db.from("kartu_keluarga")
            .select("status_kk,rt,rw,dusun").eq("desa_id", desaId)
            .order("id", { ascending: true }).range(from, to) as unknown as PromiseLike<PageResult<ChoiceRow>>),
          readAllPages<ChoiceRow>((from, to) => db.from("anggota_keluarga")
            .select("hubungan_keluarga,status_anggota").eq("desa_id", desaId)
            .order("id", { ascending: true }).range(from, to) as unknown as PromiseLike<PageResult<ChoiceRow>>),
          readAllPages<ChoiceRow>((from, to) => db.from("bangunan_rumah")
            .select("status_verifikasi,rt,rw,dusun").eq("desa_id", desaId)
            .order("id", { ascending: true }).range(from, to) as unknown as PromiseLike<PageResult<ChoiceRow>>),
        ]);
        const uniqueValues = (...values: (string | null | undefined)[]) =>
          [...new Set(values.filter((value): value is string => typeof value === "string" && value.trim().length > 0))]
            .sort((a, b) => a.localeCompare(b, "id"));
        const personValues = (field: string) => uniqueValues(...residents.map((row) => row[field]));
        const householdValues = (field: string) => uniqueValues(...households.map((row) => row[field]));
        const memberValues = (field: string) => uniqueValues(...members.map((row) => row[field]));
        const buildingValues = (field: string) => uniqueValues(...buildings.map((row) => row[field]));
        const territory = (field: string) => uniqueValues(
          ...personValues(field), ...householdValues(field), ...buildingValues(field),
        );
        setDatabaseChoices({
          jenis_kelamin: personValues("jenis_kelamin"),
          agama: personValues("agama"),
          status_perkawinan: personValues("status_perkawinan"),
          pekerjaan: personValues("pekerjaan"),
          pendidikan_terakhir: personValues("pendidikan_terakhir"),
          kewarganegaraan: personValues("kewarganegaraan"),
          golongan_darah: personValues("golongan_darah"),
          status_penduduk: personValues("status_penduduk"),
          status_kk: householdValues("status_kk"),
          hubungan_keluarga: memberValues("hubungan_keluarga"),
          status_anggota_kk: memberValues("status_anggota"),
          status_verifikasi_bangunan: buildingValues("status_verifikasi"),
          rt: territory("rt"), rw: territory("rw"), dusun: territory("dusun"),
        });
      } catch (choiceError) {
        setDatabaseChoices({});
        setError((current) => current || "Daftar pilihan indikator dari database gagal dimuat: " +
          (choiceError instanceof Error ? choiceError.message : "Kesalahan tidak diketahui."));
      }
    }
    setLoading(false);
  }, [db, desaId, canManage]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) void load(); });
    return () => { active = false; };
  }, [load]);

  function resetStatForm() {
    setEditingStat(null); setStatName(""); setStatDescription(""); setStatBasis("kartu_keluarga");
    setStatFallback("#94a3b8"); setStatShowOnMap(false); setStatFormOpen(false);
  }
  function editStatistic(stat: Statistic) {
    setEditingStat(stat.id); setStatName(stat.nama); setStatDescription(stat.deskripsi ?? "");
    setStatBasis(stat.basis_entitas); setStatFallback(stat.warna_tidak_terklasifikasi); setStatShowOnMap(stat.tampil_di_peta); setStatFormOpen(true);
  }
  async function saveStatistic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !statName.trim()) return;
    if (editingStat && selectedGroups.length && selected && selected.basis_entitas !== statBasis) {
      setError("Basis statistik tidak dapat diganti setelah kategori rumus dibuat. Hapus atau buat statistik baru dengan basis yang sesuai.");
      return;
    }
    setSaving(true); setError(""); setNotice("");
    const payload = {
      desa_id: desaId, nama: statName.trim(), deskripsi: statDescription.trim() || null,
      basis_entitas: statBasis, warna_tidak_terklasifikasi: statFallback,
      tampil_di_peta: statShowOnMap,
      diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString(),
      ...(editingStat ? {} : { kode: slug(statName), dibuat_oleh: penggunaId, urutan: statistics.length + 10 }),
    };
    const result = editingStat
      ? await db.from("statistik_demografi").update(payload).eq("desa_id", desaId).eq("id", editingStat)
      : await db.from("statistik_demografi").insert(payload);
    if (result.error) setError(result.error.message);
    else { resetStatForm(); await load(); setNotice(editingStat ? "Definisi statistik diperbarui." : "Statistik baru berhasil dibuat."); }
    setSaving(false);
  }

  function defaultFieldForBasis(basis: Basis): Metric {
    if (basis === "penduduk") return "umur";
    if (basis === "bangunan_rumah") return "jumlah_kk";
    return "umur_kepala";
  }
  function defaultRule(field: Metric): Rule {
    const meta = selected ? metricOptions(selected.basis_entitas).find((item) => item.value === field) : undefined;
    const kind = meta?.kind ?? "number";
    if (kind === "date") return { field, operator: "rentang_tanggal", value: "", value_to: "" };
    if (kind === "number") return { field, operator: "antara", value: 0, value_to: 17 };
    if (kind === "boolean") return { field, operator: "sama_dengan", value: true };
    if (kind === "choice") return { field, operator: "sama_dengan", value: "" };
    return { field, operator: "mengandung", value: "" };
  }
  function resetGroupForm() {
    const defaultField = defaultFieldForBasis(selected?.basis_entitas ?? "kartu_keluarga");
    setEditingGroup(null); setGroupName(""); setGroupColor("#2563eb"); setGroupLogic("semua");
    setRules([defaultRule(defaultField)]); setGroupFormOpen(false);
  }
  function editGroup(group: StatGroup) {
    setEditingGroup(group.id); setGroupName(group.nama); setGroupColor(group.warna);
    setGroupLogic(group.aturan?.logika ?? "semua");
    setRules(group.aturan?.aturan?.length ? group.aturan.aturan : [defaultRule(defaultFieldForBasis(selected?.basis_entitas ?? "kartu_keluarga"))]);
    setGroupFormOpen(true);
  }
  function updateRule(index: number, patch: Partial<Rule>) {
    setRules((current) => current.map((rule, i) => i === index ? { ...rule, ...patch } : rule));
  }

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !selected || !groupName.trim() || !rules.length) return;
    const metrics = metricOptions(selected.basis_entitas);
    const allowed = new Set(metrics.map((item) => item.value));
    if (rules.some((rule) => !allowed.has(rule.field))) {
      setError("Ada indikator yang tidak sesuai dengan unit analisis statistik ini.");
      return;
    }
    for (const rule of rules) {
      const metric = metrics.find((item) => item.value === rule.field);
      if (!metric || !allowedOperators(metric.kind).includes(rule.operator)) {
        setError("Kondisi tidak sesuai dengan tipe indikator '" + (metric?.label ?? rule.field) + "'. Silakan pilih kondisi yang tersedia.");
        return;
      }
      if (["kosong", "tidak_kosong"].includes(rule.operator)) continue;
      if (rule.operator === "antara" || rule.operator === "rentang_tanggal") {
        if (!String(rule.value ?? "").trim() || !String(rule.value_to ?? "").trim()) {
          setError("Lengkapi kedua batas untuk indikator rentang.");
          return;
        }
        const invalidRange = metric.kind === "number"
          ? Number(rule.value_to) < Number(rule.value)
          : String(rule.value_to) < String(rule.value);
        if (invalidRange) {
          setError("Batas akhir harus lebih besar atau sama dengan batas awal.");
          return;
        }
        if (metric.kind === "number" && (!Number.isFinite(Number(rule.value)) || !Number.isFinite(Number(rule.value_to)))) {
          setError("Kedua batas harus berupa angka yang valid.");
          return;
        }
      } else if (metric.kind === "choice") {
        const selectedValues = rule.operator === "salah_satu_dari"
          ? (Array.isArray(rule.value) ? rule.value : [String(rule.value)])
          : [String(rule.value)];
        const options = getMetricChoices(rule.field);
        if (!selectedValues.length || selectedValues.some((value) => !options.some((option) => option.value === value))) {
          setError("Nilai indikator '" + metric.label + "' harus dipilih dari nilai yang tersedia pada database.");
          return;
        }
      } else if (metric.kind === "number") {
        if (!Number.isFinite(Number(rule.value))) {
          setError("Masukkan nilai angka yang valid untuk indikator '" + metric.label + "'.");
          return;
        }
      } else if (metric.kind === "date") {
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(rule.value))) {
          setError("Masukkan tanggal yang valid untuk indikator '" + metric.label + "'.");
          return;
        }
      } else if (metric.kind !== "boolean" && !String(rule.value ?? "").trim()) {
        setError("Nilai kondisi untuk indikator '" + metric.label + "' belum diisi.");
        return;
      }
    }
    setSaving(true); setError(""); setNotice("");
    const payload = {
      desa_id: desaId, statistik_id: selected.id, nama: groupName.trim(), warna: groupColor,
      aturan: { logika: groupLogic, aturan: rules },
      diperbarui_pada: new Date().toISOString(),
      ...(editingGroup ? {} : { kode: slug(groupName), urutan: selectedGroups.length + 10 }),
    };
    const result = editingGroup
      ? await db.from("statistik_demografi_kategori").update(payload).eq("desa_id", desaId).eq("statistik_id", selected.id).eq("id", editingGroup)
      : await db.from("statistik_demografi_kategori").insert(payload);
    if (result.error) setError(result.error.message);
    else { resetGroupForm(); await load(); setNotice(editingGroup ? "Kategori statistik diperbarui." : "Kategori rumus berhasil ditambahkan."); }
    setSaving(false);
  }

  async function toggleArchiveStatistic(stat: Statistic) {
    if (!canManage) return;
    setSaving(true); setError(""); setNotice("");
    const result = await db.from("statistik_demografi").update({
      aktif: !stat.aktif, tampil_di_peta: stat.aktif ? false : stat.tampil_di_peta,
      diperbarui_oleh: penggunaId, diperbarui_pada: new Date().toISOString(),
    }).eq("desa_id", desaId).eq("id", stat.id);
    if (result.error) setError(result.error.message);
    else { await load(); setNotice(stat.aktif ? "Statistik diarsipkan dan disembunyikan dari peta." : "Statistik dipulihkan."); }
    setSaving(false);
  }

  async function deleteStatistic(stat: Statistic) {
    if (!canManage || !window.confirm("Hapus statistik '" + stat.nama + "' beserta seluruh kategori rumusnya? Penghapusan ini tidak dapat dibatalkan.")) return;
    setSaving(true); setError(""); setNotice("");
    // Child categories are removed by ON DELETE CASCADE. No resident, KK, or map records are touched.
    const result = await db.from("statistik_demografi").delete().eq("desa_id", desaId).eq("id", stat.id);
    if (result.error) setError(result.error.message);
    else { if (selectedId === stat.id) setSelectedId(""); await load(); setNotice("Definisi statistik dan kategori rumusnya dihapus. Data kependudukan tetap utuh."); }
    setSaving(false);
  }

  async function deleteGroup(group: StatGroup) {
    if (!canManage || !window.confirm("Hapus kategori rumus '" + group.nama + "'?")) return;
    setSaving(true); setError(""); setNotice("");
    const result = await db.from("statistik_demografi_kategori").delete()
      .eq("desa_id", desaId).eq("statistik_id", group.statistik_id).eq("id", group.id);
    if (result.error) setError(result.error.message);
    else { await load(); setNotice("Kategori statistik dihapus. Statistik lainnya tetap tersimpan."); }
    setSaving(false);
  }

  function setRuleField(index: number, field: Metric) {
    updateRule(index, defaultRule(field));
  }

  function ruleEditor(rule: Rule, index: number) {
    const basis = selected?.basis_entitas ?? "kartu_keluarga";
    const meta = metricOptions(basis).find((item) => item.value === rule.field);
    const choices = meta?.kind === "choice" ? getMetricChoices(rule.field) : [];
    const available = meta ? allowedOperators(meta.kind) : [];
    const operatorIsCompatible = available.includes(rule.operator);
    const currentValues = Array.isArray(rule.value) ? rule.value : [String(rule.value)];
    const invalidCurrentValues = currentValues.filter((value) =>
      value.trim().length > 0 && choices.length > 0 && !choices.some((option) => option.value === value),
    );
    const needsValue = !["kosong", "tidak_kosong"].includes(rule.operator);
    const isRange = rule.operator === "antara" || rule.operator === "rentang_tanggal";
    const updateOperator = (operator: Operator) => {
      const metric = meta?.kind ?? "text";
      let value: string | number | boolean | string[] = Array.isArray(rule.value) ? rule.value[0] ?? "" : rule.value;
      if (operator === "salah_satu_dari") value = Array.isArray(rule.value) ? rule.value : [String(rule.value)];
      else if (operator === "rentang_tanggal" && !String(value).match(/^\d{4}-\d{2}-\d{2}$/)) value = "";
      else if (operator === "antara" && metric === "number" && !Number.isFinite(Number(value))) value = 0;
      const nextIsRange = operator === "antara" || operator === "rentang_tanggal";
      updateRule(index, {
        operator,
        value,
        value_to: nextIsRange ? rule.value_to ?? (metric === "number" ? 17 : "") : undefined,
      });
    };
    return (
      <div className="bj-demostat__rule" key={index}>
        <label><span>Indikator</span><select value={rule.field} onChange={(event) => setRuleField(index, event.target.value as Metric)}>
          {metricOptions(basis).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select><small>{meta?.source}</small></label>
        <label><span>Kondisi</span><select value={rule.operator} onChange={(event) => updateOperator(event.target.value as Operator)}>
          {!operatorIsCompatible && <option value={rule.operator}>⚠ Kondisi lama tidak sesuai ({rule.operator})</option>}
          {available.map((operator) => <option key={operator} value={operator}>{operatorLabel(operator)}</option>)}
        </select></label>
        {needsValue ? (
          <label><span>{isRange ? "Dari" : rule.operator === "salah_satu_dari" ? "Pilih nilai (bisa lebih dari satu)" : "Nilai"}</span>
            {meta?.kind === "boolean"
              ? <select value={String(rule.value)} onChange={(event) => updateRule(index, { value: event.target.value === "true" })}><option value="true">Ya</option><option value="false">Tidak</option></select>
              : meta?.kind === "choice" && rule.operator === "salah_satu_dari"
                ? <select multiple size={Math.min(Math.max(choices.length, 3), 6)} value={currentValues} onChange={(event) => updateRule(index, { value: Array.from(event.currentTarget.selectedOptions, (option) => option.value) })}>
                    {choices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    {invalidCurrentValues.map((value) => <option key={"legacy-" + value} value={value}>⚠ Nilai lama tidak cocok: {value}</option>)}
                  </select>
                : meta?.kind === "choice"
                  ? <select value={String(rule.value)} onChange={(event) => updateRule(index, { value: event.target.value })}>
                      <option value="">Pilih nilai sesuai database</option>
                      {choices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      {invalidCurrentValues.map((value) => <option key={"legacy-" + value} value={value}>⚠ Nilai lama tidak cocok: {value}</option>)}
                    </select>
                  : <input type={meta?.kind === "number" ? "number" : meta?.kind === "date" ? "date" : "text"}
                      value={Array.isArray(rule.value) ? rule.value[0] ?? "" : String(rule.value)}
                      onChange={(event) => updateRule(index, { value: meta?.kind === "number" ? Number(event.target.value) : event.target.value })} />}
          </label>
        ) : <div className="bj-demostat__rule-hint"><span>Kondisi tanpa nilai</span><small>{rule.operator === "kosong" ? "Mencari data yang belum diisi" : "Mencari data yang sudah diisi"}</small></div>}
        {isRange && <label><span>Sampai</span><input type={meta?.kind === "date" ? "date" : "number"} value={String(rule.value_to ?? "")} onChange={(event) => updateRule(index, { value_to: meta?.kind === "number" ? Number(event.target.value) : event.target.value })} /></label>}
        <button type="button" className="bj-demostat__icon-button is-danger" onClick={() => setRules((current) => current.filter((_, i) => i !== index))} disabled={rules.length <= 1} title="Hapus syarat"><X size={15} /></button>
      </div>
    );
  }

  if (loading) return <div className="bj-demostat bj-demostat--loading">Memuat definisi statistik demografi...</div>;

  return (
    <div className="bj-demostat">
      <header className="bj-demostat__hero">
        <div><span className="bj-demostat__eyebrow">ANALITIK KEPENDUDUKAN</span><h1>Statistik Demografi</h1>
          <p>Susun indikator dari data penduduk per NIK, kartu keluarga, keanggotaan keluarga, dan bangunan rumah. Pilih kondisi sesuai tipe data—angka, tanggal, pilihan, teks, atau Ya/Tidak—lalu gunakan hasilnya sebagai warna tematik di Peta Kependudukan.</p>
        </div>
        <div className="bj-demostat__hero-icon"><BarChart3 size={30} /></div>
      </header>

      {error && <div className="bj-demostat__message is-error" role="alert">{error}<button type="button" onClick={() => setError("")}><X size={15} /></button></div>}
      {notice && <div className="bj-demostat__message" role="status"><Check size={15} />{notice}<button type="button" onClick={() => setNotice("")}><X size={15} /></button></div>}

      <section className="bj-demostat__workspace">
        <aside className="bj-demostat__list">
          <div className="bj-demostat__list-head"><div><strong>Definisi statistik</strong><small>{visibleStatistics.length} ditampilkan</small></div>
            {canManage && <button type="button" className="bj-demostat__primary" onClick={() => { resetStatForm(); setStatFormOpen(true); }}><Plus size={15} /> Baru</button>}
          </div>
          <label className="bj-demostat__archive-filter"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} /> Tampilkan arsip</label>
          <div className="bj-demostat__stat-list">
            {visibleStatistics.map((stat) => <button type="button" key={stat.id} className={selectedId === stat.id ? "is-active" : ""} onClick={() => { setSelectedId(stat.id); resetGroupForm(); }}>
              <span className="bj-demostat__stat-symbol"><BarChart3 size={17} /></span>
              <span className="bj-demostat__stat-copy"><strong>{stat.nama}</strong><small>{stat.basis_entitas === "penduduk" ? "Per NIK / penduduk" : stat.basis_entitas === "kartu_keluarga" ? "Per keluarga / KK" : "Per bangunan rumah"} · {groups.filter((item) => item.statistik_id === stat.id).length} kategori</small></span>
              {!stat.aktif && <span className="bj-demostat__archived-badge">Arsip</span>}
              <ChevronDown size={14} />
            </button>)}
            {visibleStatistics.length === 0 && <p className="bj-demostat__empty">Belum ada definisi statistik. Buat statistik pertama untuk mulai menyusun indikator.</p>}
          </div>
        </aside>

        <main className="bj-demostat__detail">
          {!selected ? <>
            {canManage && statFormOpen ? (
              <form className="bj-demostat__form-card" onSubmit={saveStatistic}>
                <div className="bj-demostat__form-title"><strong>Buat statistik pertama</strong><button type="button" onClick={resetStatForm}><X size={16} /></button></div>
                <div className="bj-demostat__form-grid">
                  <label><span>Nama statistik</span><input value={statName} onChange={(event) => setStatName(event.target.value)} required placeholder="Contoh: Kelompok Umur Penduduk" /></label>
                  <label><span>Basis penghitungan</span><select value={statBasis} onChange={(event) => setStatBasis(event.target.value as Basis)}><option value="penduduk">Per penduduk (satu baris per orang/NIK)</option><option value="kartu_keluarga">Per keluarga / KK</option><option value="bangunan_rumah">Per bangunan rumah (satu polygon)</option></select></label>
                  <label className="is-wide"><span>Deskripsi</span><textarea value={statDescription} onChange={(event) => setStatDescription(event.target.value)} rows={2} placeholder="Tujuan statistik dan cakupan penghitungan." /></label>
                  <label><span>Warna untuk belum masuk kategori</span><input type="color" value={statFallback} onChange={(event) => setStatFallback(event.target.value)} /></label>
                  <label className="bj-demostat__map-toggle"><input type="checkbox" checked={statShowOnMap} onChange={(event) => setStatShowOnMap(event.target.checked)} /><span>Aktifkan sebagai layer pilihan di Peta Kependudukan</span></label>
                  {statBasis === "penduduk" && <p className="bj-demostat__basis-hint">Satu baris database dihitung sebagai satu orang. Penduduk yang NIK-nya kosong tetap dihitung dan dapat difilter dengan indikator NIK tersedia / format NIK valid.</p>}
                  {statBasis === "bangunan_rumah" && <p className="bj-demostat__basis-hint">Basis bangunan rumah memerlukan migrasi 20261204033609 di Supabase sebelum definisi ini dapat disimpan.</p>}
                </div>
                <div className="bj-demostat__form-actions"><button type="button" onClick={resetStatForm}>Batal</button><button className="is-primary" type="submit" disabled={saving}><Save size={14} /> Simpan definisi</button></div>
              </form>
            ) : <div className="bj-demostat__empty bj-demostat__empty--large">Pilih statistik di sisi kiri atau buat definisi statistik pertama.</div>}
          </> : <>
            <div className="bj-demostat__detail-head">
              <div><span className="bj-demostat__eyebrow">DEFINISI TERPILIH</span><h2>{selected.nama}</h2><p>{selected.deskripsi || "Belum ada deskripsi."}</p>
                <div className="bj-demostat__meta"><span>{selected.basis_entitas === "penduduk" ? "Basis penduduk / satu baris orang" : selected.basis_entitas === "kartu_keluarga" ? "Basis keluarga / KK" : "Basis bangunan rumah"}</span><span>{selected.aktif ? "Aktif" : "Diarsipkan"}</span><span>{selected.tampil_di_peta ? "Tampil di peta" : "Tidak tampil di peta"}</span></div>
              </div>
              {canManage && <div className="bj-demostat__actions">
                <button type="button" onClick={() => editStatistic(selected)} disabled={!selected.aktif}><Edit3 size={14} /> Ubah</button>
                <button type="button" onClick={() => void toggleArchiveStatistic(selected)} disabled={saving}><Archive size={14} /> {selected.aktif ? "Arsipkan" : "Pulihkan"}</button>
                <button type="button" className="is-danger" onClick={() => void deleteStatistic(selected)} disabled={saving}><Trash2 size={14} /> Hapus</button>
              </div>}
            </div>

            {canManage && statFormOpen && (
              <form className="bj-demostat__form-card" onSubmit={saveStatistic}>
                <div className="bj-demostat__form-title"><strong>{editingStat ? "Ubah definisi statistik" : "Buat statistik baru"}</strong><button type="button" onClick={resetStatForm}><X size={16} /></button></div>
                <div className="bj-demostat__form-grid">
                  <label><span>Nama statistik</span><input value={statName} onChange={(event) => setStatName(event.target.value)} required placeholder="Contoh: Kelompok Umur Penduduk" /></label>
                  <label><span>Basis penghitungan</span><select value={statBasis} onChange={(event) => setStatBasis(event.target.value as Basis)} disabled={Boolean(editingStat && selectedGroups.length)}><option value="penduduk">Per penduduk (satu baris per orang/NIK)</option><option value="kartu_keluarga">Per keluarga / KK</option><option value="bangunan_rumah">Per bangunan rumah (satu polygon)</option></select></label>
                  <label className="is-wide"><span>Deskripsi</span><textarea value={statDescription} onChange={(event) => setStatDescription(event.target.value)} rows={2} placeholder="Tujuan statistik dan cakupan penghitungan." /></label>
                  <label><span>Warna untuk belum masuk kategori</span><input type="color" value={statFallback} onChange={(event) => setStatFallback(event.target.value)} /></label>
                  <label className="bj-demostat__map-toggle"><input type="checkbox" checked={statShowOnMap} onChange={(event) => setStatShowOnMap(event.target.checked)} /><span>Aktifkan sebagai layer pilihan di Peta Kependudukan</span></label>
                  {statBasis === "penduduk" && <p className="bj-demostat__basis-hint">Satu baris database dihitung sebagai satu orang. Penduduk yang NIK-nya kosong tetap dihitung dan dapat difilter dengan indikator NIK tersedia / format NIK valid.</p>}
                  {statBasis === "bangunan_rumah" && <p className="bj-demostat__basis-hint">Basis bangunan rumah memerlukan migrasi 20261204033609 di Supabase sebelum definisi ini dapat disimpan.</p>}
                </div>
                <div className="bj-demostat__form-actions"><button type="button" onClick={resetStatForm}>Batal</button><button className="is-primary" type="submit" disabled={saving}><Save size={14} /> Simpan definisi</button></div>
              </form>
            )}

            <div className="bj-demostat__groups-head">
              <div><h3>Kategori hasil dan rumus</h3><p>Setiap kategori memiliki satu atau lebih syarat. Pilih apakah semua syarat wajib terpenuhi atau cukup salah satu.</p></div>
              {canManage && selected.aktif && <button className="bj-demostat__primary" type="button" onClick={() => { resetGroupForm(); setGroupFormOpen(true); }}><Plus size={15} /> Tambah kategori</button>}
            </div>

            {canManage && groupFormOpen && selected.aktif && (
              <form className="bj-demostat__form-card" onSubmit={saveGroup}>
                <div className="bj-demostat__form-title"><strong>{editingGroup ? "Ubah kategori rumus" : "Kategori statistik baru"}</strong><button type="button" onClick={resetGroupForm}><X size={16} /></button></div>
                <div className="bj-demostat__form-grid">
                  <label><span>Nama kategori</span><input value={groupName} onChange={(event) => setGroupName(event.target.value)} required placeholder="Contoh: Usia 0–17 tahun" /></label>
                  <label><span>Warna polygon</span><input type="color" value={groupColor} onChange={(event) => setGroupColor(event.target.value)} /></label>
                  <label><span>Logika antar syarat</span><select value={groupLogic} onChange={(event) => setGroupLogic(event.target.value as typeof groupLogic)}><option value="semua">Semua syarat (AND)</option><option value="salah_satu">Salah satu syarat (OR)</option></select></label>
                </div>
                <div className="bj-demostat__rules"><div className="bj-demostat__rules-head"><strong>Rumus kategori</strong><button type="button" onClick={() => setRules((current) => [...current, defaultRule(defaultFieldForBasis(selected.basis_entitas))])}><Plus size={13} /> Tambah syarat</button></div>
                  {rules.map((rule, index) => <div key={index}>{index > 0 && <div className="bj-demostat__logic">{groupLogic === "semua" ? "DAN" : "ATAU"}</div>}{ruleEditor(rule, index)}</div>)}
                </div>
                <div className="bj-demostat__form-actions"><button type="button" onClick={resetGroupForm}>Batal</button><button className="is-primary" type="submit" disabled={saving || !rules.length}><Save size={14} /> Simpan rumus</button></div>
              </form>
            )}

            <div className="bj-demostat__category-grid">
              {selectedGroups.map((group, index) => <article key={group.id} className="bj-demostat__category-card">
                <div className="bj-demostat__category-title"><span className="bj-demostat__color" style={{ background: group.warna }} /><div><strong>{group.nama}</strong><small>Prioritas warna #{index + 1}</small></div></div>
                <div className="bj-demostat__formula">
                  <span>{group.aturan.logika === "semua" ? "SEMUA SYARAT" : "SALAH SATU SYARAT"}</span>
                  {group.aturan.aturan.map((rule, ruleIndex) => {
                    const metric = metricOptions(selected.basis_entitas).find((item) => item.value === rule.field);
                    const choices = metric?.kind === "choice" ? getMetricChoices(rule.field) : [];
                    const rawValues = Array.isArray(rule.value) ? rule.value : [String(rule.value)];
                    const invalidValues = choices.length > 0
                      ? rawValues.filter((value) => !choices.some((option) => option.value === value))
                      : [];
                    const valueLabel = ["kosong", "tidak_kosong"].includes(rule.operator)
                      ? ""
                      : rule.operator === "antara" || rule.operator === "rentang_tanggal"
                        ? String(rule.value) + " s.d. " + String(rule.value_to ?? "")
                        : rule.operator === "salah_satu_dari"
                          ? rawValues.map((value) => choices.find((option) => option.value === value)?.label ?? value).join(", ")
                          : metric?.kind === "choice"
                            ? choices.find((option) => option.value === String(rule.value))?.label ?? String(rule.value)
                            : String(rule.value);
                    const compatible = metric ? allowedOperators(metric.kind).includes(rule.operator) : false;
                    return <p key={ruleIndex}>
                      {metric?.label ?? rule.field} — {operatorLabel(rule.operator).toLowerCase()}{valueLabel ? " " + valueLabel : ""}
                      {(!compatible || invalidValues.length > 0) && <strong className="bj-demostat__invalid-value"> ⚠ Perlu diperiksa</strong>}
                    </p>;
                  })}
                </div>
                {canManage && selected.aktif && <div className="bj-demostat__category-actions"><button type="button" onClick={() => editGroup(group)}><Edit3 size={13} /> Ubah rumus</button><button type="button" className="is-danger" onClick={() => void deleteGroup(group)} disabled={saving}><Trash2 size={13} /> Hapus</button></div>}
              </article>)}
              {selectedGroups.length === 0 && <p className="bj-demostat__empty">Belum ada kategori hasil. Tambahkan kelompok pertama dan tentukan rumusnya.</p>}
            </div>
            <div className="bj-demostat__note"><ShieldCheck size={17} /><span>Rumus menghitung dari data terkini. Basis penduduk menghitung satu baris per orang (NIK dapat kosong); basis KK menghitung satu kartu keluarga; basis bangunan menghitung satu polygon rumah. Saat dipetakan, hasil penduduk/KK diteruskan ke bangunan tertaut. Pengubahan atau penghapusan definisi tidak mengubah data sumber. Urutan kategori menentukan prioritas warna jika satu entitas memenuhi lebih dari satu kategori.</span></div>
          </>}
        </main>
      </section>
      {!canManage && <div className="bj-demostat__note"><ShieldCheck size={17} /><span>Anda dapat melihat definisi statistik. Hanya Administrator System yang dapat membuat, mengubah, mengarsipkan, atau menghapus rumus.</span></div>}
    </div>
  );
}
