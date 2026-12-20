"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRightLeft, Check, Eye, EyeOff, LoaderCircle, Pencil, Plus, Save,
  Search, Trash2, Users, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tab, TabList } from "@/components/ui/tabs";

type Row = Record<string, unknown>;
type QueryResult = { data: Row[] | null; error: { message: string } | null };
type SingleResult = { data: Row | null; error: { message: string } | null };
type DynamicQuery = {
  select: (columns: string) => DynamicQuery;
  eq: (column: string, value: string | boolean) => DynamicQuery;
  is: (column: string, value: null) => DynamicQuery;
  ilike: (column: string, value: string) => DynamicQuery;
  or: (filters: string) => DynamicQuery;
  in: (column: string, values: string[]) => DynamicQuery;
  order: (column: string, options: { ascending: boolean }) => DynamicQuery;
  range: (from: number, to: number) => Promise<QueryResult>;
  limit: (value: number) => Promise<QueryResult>;
  insert: (value: Row) => DynamicQuery;
  single: () => Promise<SingleResult>;
};
type RealtimeFilter = { event: "*"; schema: "public"; table: string; filter: string };
type RealtimeChannel = {
  on: (event: "postgres_changes", filter: RealtimeFilter, callback: () => void) => RealtimeChannel;
  subscribe: () => RealtimeChannel;
};
type DynamicClient = {
  from: (table: string) => DynamicQuery;
  rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  channel: (name: string) => RealtimeChannel;
  removeChannel: (channel: RealtimeChannel) => Promise<unknown>;
};

type HouseholdSummary = {
  id: string;
  nomor_kk: string;
  kepala_keluarga_id: string | null;
  alamat: string | null;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
};
type Resident = {
  id: string;
  nama_lengkap: string;
  nik: string | null;
  jenis_kelamin: string | null;
  tanggal_lahir: string | null;
  tempat_lahir?: string | null;
  pekerjaan?: string | null;
};
type FamilyMember = {
  id: string;
  penduduk_id: string;
  hubungan_keluarga: string;
  nomor_urut: number | null;
  status_anggota: string;
  penduduk: Resident | null;
};
type FamilyMemberCandidate = Resident & {
  membershipStatus: "available" | "same" | "other";
  otherHouseholdNumber?: string | null;
};

const ADD_RELATIONSHIPS = [
  "Anak", "Istri", "Suami", "Menantu", "Cucu", "Orang Tua", "Mertua", "Famili Lain", "Lainnya",
];
const EDIT_RELATIONSHIPS = ["kepala keluarga", ...ADD_RELATIONSHIPS];

function relationLabel(value: string) {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function maskNik(value: string | null | undefined, show: boolean) {
  const nik = String(value ?? "").trim();
  if (!nik) return "Belum diisi";
  if (show) return nik;
  if (nik.length <= 8) return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  return nik.slice(0, 4) + "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" + nik.slice(-4);
}

export function HouseholdMembersManager({
  household,
  desaId,
  canManage,
  onDataChanged,
}: {
  household: HouseholdSummary;
  desaId: string;
  canManage: boolean;
  onDataChanged?: () => void | Promise<void>;
}) {
  const db = useMemo(() => createClient() as unknown as DynamicClient, []);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showNik, setShowNik] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<"search" | "new">("search");
  const [relationship, setRelationship] = useState("Anak");
  const [searchTerm, setSearchTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState<FamilyMemberCandidate[]>([]);
  const [pendingMove, setPendingMove] = useState<FamilyMemberCandidate | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingRelationship, setEditingRelationship] = useState("");
  const [editingOrder, setEditingOrder] = useState("1");
  const [removeConfirmId, setRemoveConfirmId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newNik, setNewNik] = useState("");
  const [newGender, setNewGender] = useState("");
  const [newBirthPlace, setNewBirthPlace] = useState("");
  const [newBirthDate, setNewBirthDate] = useState("");
  const [newJob, setNewJob] = useState("");
  const onDataChangedRef = useRef(onDataChanged);
  useEffect(() => {
    onDataChangedRef.current = onDataChanged;
  }, [onDataChanged]);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const rows: FamilyMember[] = [];
      for (let from = 0; ; from += 500) {
        const result = await db.from("anggota_keluarga")
          .select("id,penduduk_id,kartu_keluarga_id,hubungan_keluarga,nomor_urut,tanggal_mulai,tanggal_akhir,status_anggota,penduduk:penduduk!anggota_keluarga_penduduk_id_fkey(id,nama_lengkap,nik,jenis_kelamin,tanggal_lahir,tempat_lahir,pekerjaan)")
          .eq("desa_id", desaId)
          .eq("kartu_keluarga_id", household.id)
          .eq("status_anggota", "aktif")
          .is("tanggal_akhir", null)
          .order("nomor_urut", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + 499);
        if (result.error) throw new Error(result.error.message);
        const page = (result.data ?? []) as unknown as FamilyMember[];
        rows.push(...page);
        if (page.length < 500) break;
      }
      setMembers(rows);
    } catch (error) {
      setMembers([]);
      setLoadError(error instanceof Error ? error.message : "Anggota keluarga tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [db, desaId, household.id]);

  useEffect(() => {
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        if (!active) return;
        void loadMembers();
        void onDataChangedRef.current?.();
      }, 250);
    };
    void Promise.resolve().then(() => loadMembers());
    const channel = db.channel("kk-members-sync:" + desaId + ":" + household.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "anggota_keluarga", filter: "desa_id=eq." + desaId }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "penduduk", filter: "desa_id=eq." + desaId }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "kartu_keluarga", filter: "desa_id=eq." + desaId }, refresh)
      .subscribe();
    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      void db.removeChannel(channel);
    };
  }, [db, desaId, household.id, loadMembers]);

  function resetAddPanel() {
    setAddOpen(false);
    setAddMode("search");
    setRelationship("Anak");
    setSearchTerm("");
    setCandidates([]);
    setPendingMove(null);
    setActionError("");
    setNewName("");
    setNewNik("");
    setNewGender("");
    setNewBirthPlace("");
    setNewBirthDate("");
    setNewJob("");
  }

  async function saveMembership(residentId: string, allowMove: boolean) {
    if (!canManage || saving) return;
    setSaving(true);
    setActionError("");
    const result = await db.rpc("peta_tambah_anggota_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household.id,
      p_penduduk_id: residentId,
      p_hubungan_keluarga: relationship,
      p_pindahkan: allowMove,
    });
    if (result.error || !result.data) {
      setActionError(result.error?.message ?? "Keanggotaan keluarga gagal disimpan.");
      setSaving(false);
      return;
    }
    setSuccessMessage((allowMove ? "Anggota berhasil dipindahkan ke " : "Anggota berhasil ditambahkan ke ") + "KK " + household.nomor_kk + ".");
    setPendingMove(null);
    setCandidates([]);
    setSearchTerm("");
    setSaving(false);
    resetAddPanel();
    await loadMembers();
    await onDataChangedRef.current?.();
  }

  async function searchResidents(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = searchTerm.trim();
    if (term.length < 3) {
      setActionError("Masukkan minimal 3 karakter nama atau NIK.");
      return;
    }
    const safeTerm = term.replace(/[,%()_*]/g, " ").replace(/\s+/g, " ").trim();
    if (safeTerm.length < 3) {
      setActionError("Kata pencarian minimal 3 karakter.");
      return;
    }

    setSearching(true);
    setActionError("");
    setCandidates([]);
    setPendingMove(null);
    const residentResult = await db.from("penduduk")
      .select("id,nama_lengkap,nik,jenis_kelamin,tanggal_lahir,tempat_lahir,pekerjaan")
      .eq("desa_id", desaId)
      .eq("status_penduduk", "aktif")
      .or("nama_lengkap.ilike.%" + safeTerm + "%,nik.ilike.%" + safeTerm + "%")
      .order("nama_lengkap", { ascending: true })
      .limit(15);
    if (residentResult.error) {
      setActionError(residentResult.error.message);
      setSearching(false);
      return;
    }
    const residents = (residentResult.data ?? []) as unknown as Resident[];
    if (!residents.length) {
      setActionError("Penduduk tidak ditemukan. Gunakan tab Penduduk baru untuk mendaftarkan identitas baru.");
      setSearching(false);
      return;
    }

    const residentIds = residents.map((resident) => resident.id);
    const [membershipResult, headResult] = await Promise.all([
      db.from("anggota_keluarga").select("penduduk_id,kartu_keluarga_id")
        .eq("desa_id", desaId)
        .eq("status_anggota", "aktif")
        .is("tanggal_akhir", null)
        .in("penduduk_id", residentIds)
        .limit(1000),
      db.from("kartu_keluarga").select("id,kepala_keluarga_id")
        .eq("desa_id", desaId)
        .eq("status_kk", "aktif")
        .in("kepala_keluarga_id", residentIds)
        .limit(1000),
    ]);
    if (membershipResult.error || headResult.error) {
      setActionError(membershipResult.error?.message ?? headResult.error?.message ?? "Relasi keluarga tidak dapat diperiksa.");
      setSearching(false);
      return;
    }

    const memberships = (membershipResult.data ?? []) as Array<{ penduduk_id: string; kartu_keluarga_id: string }>;
    const headedHouseholds = (headResult.data ?? []) as Array<{ id: string; kepala_keluarga_id: string }>;
    const otherHouseholdIds = Array.from(new Set([
      ...memberships.filter((row) => row.kartu_keluarga_id !== household.id).map((row) => row.kartu_keluarga_id),
      ...headedHouseholds.filter((row) => row.id !== household.id).map((row) => row.id),
    ]));
    const otherHouseholdNumbers = new Map<string, string>();
    if (otherHouseholdIds.length) {
      const householdResult = await db.from("kartu_keluarga").select("id,nomor_kk")
        .eq("desa_id", desaId)
        .in("id", otherHouseholdIds)
        .limit(1000);
      if (householdResult.error) {
        setActionError(householdResult.error.message);
        setSearching(false);
        return;
      }
      (householdResult.data ?? []).forEach((row) => otherHouseholdNumbers.set(String(row.id), String(row.nomor_kk ?? "")));
    }

    const nextCandidates: FamilyMemberCandidate[] = residents.map((resident) => {
      const currentMembership = memberships.find((row) => row.penduduk_id === resident.id && row.kartu_keluarga_id === household.id);
      const otherMembership = memberships.find((row) => row.penduduk_id === resident.id && row.kartu_keluarga_id !== household.id);
      const currentHead = household.kepala_keluarga_id === resident.id;
      const otherHead = headedHouseholds.find((row) => row.kepala_keluarga_id === resident.id && row.id !== household.id);
      const otherHouseholdId = otherMembership?.kartu_keluarga_id ?? otherHead?.id;
      return {
        ...resident,
        membershipStatus: currentMembership || currentHead ? "same" : otherHouseholdId ? "other" : "available",
        otherHouseholdNumber: otherHouseholdId ? otherHouseholdNumbers.get(otherHouseholdId) ?? null : null,
      };
    });
    setCandidates(nextCandidates);
    setSearching(false);
    if (nextCandidates.every((candidate) => candidate.membershipStatus === "same")) {
      setActionError("Semua hasil sudah menjadi anggota aktif KK ini.");
    }
  }

  async function createNewResident(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || saving) return;
    const name = newName.trim();
    const nik = newNik.replace(/\D/g, "");
    if (name.length < 3) {
      setActionError("Nama lengkap minimal 3 karakter.");
      return;
    }
    if (newNik.trim() && nik.length !== 16) {
      setActionError("NIK harus terdiri dari 16 digit. Kosongkan bila penduduk belum memiliki NIK.");
      return;
    }
    setSaving(true);
    setActionError("");
    const inserted = await db.from("penduduk").insert({
      desa_id: desaId,
      nama_lengkap: name,
      nik: nik || null,
      jenis_kelamin: newGender || null,
      tempat_lahir: newBirthPlace.trim() || null,
      tanggal_lahir: newBirthDate || null,
      pekerjaan: newJob.trim() || null,
      nomor_kartu_keluarga: household.nomor_kk,
      alamat: household.alamat,
      rt: household.rt,
      rw: household.rw,
      dusun: household.dusun,
      kewarganegaraan: "WNI",
      status_penduduk: "aktif",
    }).select("id").single();
    if (inserted.error || !inserted.data?.id) {
      setActionError(inserted.error?.message ?? "Penduduk baru gagal disimpan.");
      setSaving(false);
      return;
    }
    const membership = await db.rpc("peta_tambah_anggota_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household.id,
      p_penduduk_id: String(inserted.data.id),
      p_hubungan_keluarga: relationship,
      p_pindahkan: false,
    });
    if (membership.error || !membership.data) {
      setActionError(membership.error?.message ?? "Penduduk tersimpan, tetapi relasi KK gagal dibuat. Periksa data dan tambahkan kembali dari Penduduk terdaftar.");
      setSaving(false);
      return;
    }
    setSuccessMessage(name + " berhasil didaftarkan dan ditambahkan ke KK " + household.nomor_kk + ".");
    setSaving(false);
    resetAddPanel();
    await loadMembers();
    await onDataChangedRef.current?.();
  }

  function beginMemberEdit(member: FamilyMember) {
    setEditingMemberId(member.id);
    setEditingRelationship(member.hubungan_keluarga);
    setEditingOrder(String(member.nomor_urut ?? 1));
    setRemoveConfirmId(null);
    setActionError("");
  }

  async function saveMemberEdit(member: FamilyMember) {
    if (!canManage || saving || !member.penduduk) return;
    const order = Number(editingOrder);
    if (!Number.isInteger(order) || order < 1 || order > 999) {
      setActionError("Nomor urut harus berupa angka 1 sampai 999.");
      return;
    }
    setSaving(true);
    setActionError("");
    const result = await db.rpc("peta_ubah_hubungan_anggota_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household.id,
      p_penduduk_id: member.penduduk.id,
      p_hubungan_keluarga: editingRelationship,
      p_nomor_urut: order,
    });
    if (result.error) {
      setActionError(result.error.message);
      setSaving(false);
      return;
    }
    setSuccessMessage("Hubungan keluarga " + member.penduduk.nama_lengkap + " berhasil diperbarui.");
    setEditingMemberId(null);
    setSaving(false);
    await loadMembers();
    await onDataChangedRef.current?.();
  }

  async function removeMember(member: FamilyMember) {
    if (!canManage || saving || !member.penduduk) return;
    setSaving(true);
    setActionError("");
    const result = await db.rpc("peta_keluarkan_anggota_kk", {
      p_desa_id: desaId,
      p_kartu_keluarga_id: household.id,
      p_penduduk_id: member.penduduk.id,
    });
    if (result.error) {
      setActionError(result.error.message);
      setSaving(false);
      return;
    }
    setSuccessMessage(member.penduduk.nama_lengkap + " dikeluarkan dari KK. Riwayat keanggotaan tetap tersimpan.");
    setRemoveConfirmId(null);
    setEditingMemberId(null);
    setSaving(false);
    await loadMembers();
    await onDataChangedRef.current?.();
  }

  const activeMembers = members.filter((member) => member.status_anggota === "aktif");
  const headMissingFromMembership = Boolean(
    household.kepala_keluarga_id &&
    !activeMembers.some((member) => member.penduduk?.id === household.kepala_keluarga_id),
  );

  return (
    <section className="bj-kk-members">
      <div className="bj-kk-members__heading">
        <div>
          <span className="bj-eyebrow">DATA KEANGGOTAAN KK</span>
          <h3><Users size={17} /> Anggota Keluarga <span>{activeMembers.length}</span></h3>
          <p>Relasi anggota dibaca langsung dari database yang sama dengan Peta Kependudukan.</p>
        </div>
        <button type="button" className="bj-kk-members__nik-toggle" onClick={() => setShowNik((value) => !value)} disabled={activeMembers.length === 0}>
          {showNik ? <EyeOff size={13} /> : <Eye size={13} />}
          {showNik ? "Sembunyikan NIK" : "Tampilkan NIK"}
        </button>
      </div>

      {headMissingFromMembership && (
        <div className="bj-kk-members__notice">
          Kepala keluarga pada master KK belum tercatat sebagai anggota aktif. Periksa kembali relasi anggota sebelum mengubah kepala keluarga.
        </div>
      )}
      {loading ? (
        <div className="bj-kk-members__loading"><LoaderCircle size={17} className="bj-popmap-spin" /> Memuat anggota keluarga...</div>
      ) : loadError ? (
        <div className="bj-kk-members__error">{loadError}</div>
      ) : activeMembers.length === 0 ? (
        <div className="bj-kk-members__empty"><Users size={22} /><strong>Belum ada anggota aktif</strong><span>Tambahkan penduduk ke KK ini untuk membentuk relasi keluarga.</span></div>
      ) : (
        <div className="bj-kk-members__list">
          {activeMembers.map((member) => {
            const person = member.penduduk;
            const isHead = Boolean(person?.id && person.id === household.kepala_keluarga_id);
            const isEditing = editingMemberId === member.id;
            const relationOptions = EDIT_RELATIONSHIPS.includes(member.hubungan_keluarga)
              ? EDIT_RELATIONSHIPS
              : [...EDIT_RELATIONSHIPS, member.hubungan_keluarga];
            return (
              <article className="bj-kk-members__item" key={member.id}>
                <div className="bj-kk-members__person">
                  <span className="bj-kk-members__avatar">{(person?.nama_lengkap ?? "?").slice(0, 1).toUpperCase()}</span>
                  <div>
                    <strong>{person?.nama_lengkap ?? "Data penduduk tidak ditemukan"}</strong>
                    <small>{isHead ? "Kepala keluarga" : relationLabel(member.hubungan_keluarga)} · No. urut {member.nomor_urut ?? "—"}</small>
                    <small>NIK: {maskNik(person?.nik, showNik)}</small>
                  </div>
                </div>
                {canManage && person && !isHead && !isEditing && (
                  <div className="bj-kk-members__item-actions">
                    <button type="button" onClick={() => beginMemberEdit(member)} disabled={saving} aria-label={"Ubah hubungan " + person.nama_lengkap}><Pencil size={14} /> Ubah</button>
                    <button type="button" className="is-danger" onClick={() => { setRemoveConfirmId(member.id); setEditingMemberId(null); setActionError(""); }} disabled={saving} aria-label={"Keluarkan " + person.nama_lengkap}><Trash2 size={14} /> Keluarkan</button>
                  </div>
                )}
                {canManage && person && isHead && (
                  <span className="bj-kk-members__head-label">Kepala KK</span>
                )}
                {isEditing && person && (
                  <div className="bj-kk-members__edit">
                    <label><span>Hubungan keluarga</span>
                      <select value={editingRelationship} onChange={(event) => setEditingRelationship(event.target.value)} disabled={saving}>
                        {relationOptions.map((option) => <option value={option} key={option}>{relationLabel(option)}</option>)}
                      </select>
                    </label>
                    <label><span>Nomor urut</span><input type="number" min={1} max={999} value={editingOrder} onChange={(event) => setEditingOrder(event.target.value)} disabled={saving} /></label>
                    <div><button type="button" className="bj-kk-members__cancel" onClick={() => setEditingMemberId(null)} disabled={saving}>Batal</button><button type="button" onClick={() => void saveMemberEdit(member)} disabled={saving}><Save size={13} /> Simpan</button></div>
                  </div>
                )}
                {removeConfirmId === member.id && person && (
                  <div className="bj-kk-members__confirm" role="alert">
                    <strong>Keluarkan {person.nama_lengkap} dari KK ini?</strong>
                    <p>Data penduduk tidak dihapus. Sistem akan menutup riwayat keanggotaan dan mengosongkan nomor KK pada profil jika masih cocok.</p>
                    <div><button type="button" className="bj-kk-members__cancel" onClick={() => setRemoveConfirmId(null)} disabled={saving}>Batal</button><button type="button" className="is-danger" onClick={() => void removeMember(member)} disabled={saving}>{saving ? "Memproses..." : "Ya, keluarkan"}</button></div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {canManage && (
        <div className="bj-kk-members__add-wrap">
          {!addOpen ? (
            <button type="button" className="bj-kk-members__add-trigger" onClick={() => { setAddOpen(true); setActionError(""); setSuccessMessage(""); }}>
              <Plus size={15} /> Tambah anggota keluarga
            </button>
          ) : (
            <section className="bj-kk-members__add-panel">
              <div className="bj-kk-members__add-heading">
                <div><span className="bj-eyebrow">TAMBAH ANGGOTA KK</span><strong>KK {household.nomor_kk}</strong></div>
                <button type="button" aria-label="Tutup tambah anggota" onClick={resetAddPanel} disabled={saving}><X size={16} /></button>
              </div>
              <label className="bj-kk-members__field"><span>Hubungan keluarga</span>
                <select value={relationship} onChange={(event) => setRelationship(event.target.value)} disabled={saving}>
                  {ADD_RELATIONSHIPS.map((option) => <option value={option} key={option}>{option}</option>)}
                </select>
              </label>
              <TabList className="bj-kk-members__mode" appearance="segmented" label="Mode tambah anggota keluarga">
                <Tab appearance="segmented" active={addMode === "search"} onClick={() => { setAddMode("search"); setActionError(""); }} disabled={saving}>Penduduk terdaftar</Tab>
                <Tab appearance="segmented" active={addMode === "new"} onClick={() => { setAddMode("new"); setActionError(""); }} disabled={saving}>Penduduk baru</Tab>
              </TabList>

              {addMode === "search" ? (
                <>
                  <form className="bj-kk-members__search" onSubmit={(event) => void searchResidents(event)}>
                    <label><span>Nama atau NIK</span><input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Cari nama / 16 digit NIK" /></label>
                    <button type="submit" className="bj-button bj-button--outline" disabled={searching || saving}>{searching ? <LoaderCircle size={14} className="bj-spin" /> : <Search size={14} />} Cari</button>
                  </form>
                  {candidates.length > 0 && (
                    <div className="bj-kk-members__candidates">
                      {candidates.map((candidate) => (
                        <div className="bj-kk-members__candidate" key={candidate.id}>
                          <div><strong>{candidate.nama_lengkap}</strong><small>{candidate.jenis_kelamin === "laki_laki" ? "Laki-laki" : candidate.jenis_kelamin === "perempuan" ? "Perempuan" : "Jenis kelamin belum diisi"} · NIK {maskNik(candidate.nik, showNik)}</small></div>
                          {candidate.membershipStatus === "available" ? (
                            <button type="button" onClick={() => void saveMembership(candidate.id, false)} disabled={saving}>{saving ? "Menyimpan..." : "Tambahkan"}</button>
                          ) : candidate.membershipStatus === "same" ? (
                            <span>Sudah di KK ini</span>
                          ) : (
                            <button type="button" className="is-move" onClick={() => setPendingMove(candidate)} disabled={saving}><ArrowRightLeft size={13} /> Pindahkan</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {pendingMove && (
                    <div className="bj-kk-members__confirm" role="alert">
                      <strong>Pindahkan {pendingMove.nama_lengkap} ke KK ini?</strong>
                      <p>Keanggotaan aktif pada KK {pendingMove.otherHouseholdNumber ?? "lain"} akan ditutup terlebih dahulu. Lanjutkan hanya jika perpindahan memang benar.</p>
                      <div><button type="button" className="bj-kk-members__cancel" onClick={() => setPendingMove(null)} disabled={saving}>Batal</button><button type="button" onClick={() => void saveMembership(pendingMove.id, true)} disabled={saving}>{saving ? "Memindahkan..." : "Ya, pindahkan"}</button></div>
                    </div>
                  )}
                </>
              ) : (
                <form className="bj-kk-members__new-form" onSubmit={(event) => void createNewResident(event)}>
                  <label><span>Nama lengkap *</span><input value={newName} onChange={(event) => setNewName(event.target.value)} required placeholder="Nama sesuai dokumen kependudukan" /></label>
                  <div className="bj-kk-members__new-grid">
                    <label><span>NIK (opsional)</span><input inputMode="numeric" maxLength={16} value={newNik} onChange={(event) => setNewNik(event.target.value.replace(/\D/g, ""))} placeholder="16 digit NIK" /></label>
                    <label><span>Jenis kelamin</span><select value={newGender} onChange={(event) => setNewGender(event.target.value)}><option value="">Belum diisi</option><option value="laki_laki">Laki-laki</option><option value="perempuan">Perempuan</option></select></label>
                    <label><span>Tempat lahir</span><input value={newBirthPlace} onChange={(event) => setNewBirthPlace(event.target.value)} placeholder="Tempat lahir" /></label>
                    <label><span>Tanggal lahir</span><input type="date" value={newBirthDate} onChange={(event) => setNewBirthDate(event.target.value)} /></label>
                  </div>
                  <label><span>Pekerjaan</span><input value={newJob} onChange={(event) => setNewJob(event.target.value)} placeholder="Pekerjaan (opsional)" /></label>
                  <small>Alamat dan nomor KK akan mengikuti Master KK ini. NIK boleh dikosongkan bila belum tersedia.</small>
                  <button type="submit" className="bj-button bj-button--primary" disabled={saving}><Plus size={14} /> {saving ? "Menyimpan..." : "Daftarkan & tambahkan"}</button>
                </form>
              )}
              {actionError && <div className="bj-kk-members__error">{actionError}</div>}
            </section>
          )}
        </div>
      )}

      {successMessage && <div className="bj-kk-members__success"><Check size={14} /> {successMessage}</div>}
      {actionError && !addOpen && <div className="bj-kk-members__error">{actionError}</div>}
      {!canManage && <p className="bj-kk-members__readonly">Anda dapat melihat anggota keluarga, tetapi tidak memiliki hak untuk mengubah relasinya.</p>}
      <p className="bj-kk-members__audit">Perubahan mengikuti prosedur yang sama dengan Maps. Anggota yang dikeluarkan tetap tersimpan dalam riwayat keanggotaan.</p>
    </section>
  );
}
