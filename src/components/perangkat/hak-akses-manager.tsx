"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CirclePlus, KeyRound, LoaderCircle, Plus, Search, ShieldCheck, Trash2, UserRound, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tab, TabList } from "@/components/ui/tabs";

type Role = { id: string; kode_peran: string; nama_peran: string; uraian: string | null; aktif: boolean };
type Permission = { id: string; kode_hak: string; modul: string; nama_hak: string; uraian: string | null };
type User = { id: string; nama_lengkap: string; email_resmi: string | null; status_akun: string };
type RolePermission = { id: string; peran_id: string; hak_akses_id: string };
type UserRole = { id: string; pengguna_id: string; peran_id: string; aktif: boolean };
type DataState = "loading" | "ready" | "error";

export function HakAksesManager({ desaId }: { desaId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [rolePermissions, setRolePermissions] = useState<RolePermission[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [selectedRole, setSelectedRole] = useState("");
  const [selectedUser, setSelectedUser] = useState("");
  const [selectedUserRole, setSelectedUserRole] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState<DataState>("loading");
  const [busyKey, setBusyKey] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    const [roleRes, permissionRes, mappingRes, userRes, userRoleRes] = await Promise.all([
      supabase.from("peran").select("id,kode_peran,nama_peran,uraian,aktif").order("nama_peran"),
      supabase.from("hak_akses").select("id,kode_hak,modul,nama_hak,uraian").order("modul").order("nama_hak"),
      supabase.from("peran_hak_akses").select("id,peran_id,hak_akses_id"),
      supabase.from("pengguna").select("id,nama_lengkap,email_resmi,status_akun").order("nama_lengkap"),
      supabase.from("pengguna_peran").select("id,pengguna_id,peran_id,aktif").eq("aktif", true),
    ]);

    const failed = [roleRes.error, permissionRes.error, mappingRes.error, userRes.error, userRoleRes.error].find(Boolean);
    if (failed) {
      setError(failed?.message ?? "Data hak akses belum dapat dimuat.");
      setLoading("error");
      return;
    }

    const roleData = (roleRes.data ?? []) as Role[];
    setRoles(roleData);
    setPermissions((permissionRes.data ?? []) as Permission[]);
    setRolePermissions((mappingRes.data ?? []) as RolePermission[]);
    setUsers((userRes.data ?? []) as User[]);
    setUserRoles((userRoleRes.data ?? []) as UserRole[]);
    setSelectedRole((current) => current || roleData[0]?.id || "");
    setLoading("ready");
  }, [supabase]);

  // Memuat data secara asinkron; pembaruan state terjadi setelah permintaan Supabase selesai.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadData(); }, [loadData]);

  const selectedRoleData = roles.find((role) => role.id === selectedRole);
  const selectedUserData = users.find((user) => user.id === selectedUser);
  const selectedUserIsActive = selectedUserData?.status_akun === "aktif";
  const assignedPermissionIds = new Set(rolePermissions.filter((item) => item.peran_id === selectedRole).map((item) => item.hak_akses_id));
  const visiblePermissions = permissions.filter((permission) => {
    const query = search.trim().toLowerCase();
    return !query || permission.nama_hak.toLowerCase().includes(query) || permission.modul.toLowerCase().includes(query) || permission.kode_hak.toLowerCase().includes(query);
  });
  const permissionGroups = visiblePermissions.reduce<Record<string, Permission[]>>((groups, permission) => {
    (groups[permission.modul] ??= []).push(permission);
    return groups;
  }, {});

  async function togglePermission(permission: Permission, checked: boolean) {
    if (!selectedRole) return;
    const key = `hak-${permission.id}`;
    setBusyKey(key);
    setError("");
    setMessage("");

    if (checked) {
      const { data, error: insertError } = await supabase
        .from("peran_hak_akses")
        .insert({ peran_id: selectedRole, hak_akses_id: permission.id })
        .select("id,peran_id,hak_akses_id")
        .single();
      if (insertError) setError(insertError.message);
      else if (data) setRolePermissions((current) => [...current, data as RolePermission]);
    } else {
      const mapping = rolePermissions.find((item) => item.peran_id === selectedRole && item.hak_akses_id === permission.id);
      if (mapping) {
        const { error: deleteError } = await supabase.from("peran_hak_akses").delete().eq("id", mapping.id);
        if (deleteError) setError(deleteError.message);
        else setRolePermissions((current) => current.filter((item) => item.id !== mapping.id));
      }
    }
    setBusyKey("");
  }

  async function createRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nama = newRoleName.trim();
    if (!nama) return;
    setBusyKey("new-role");
    setError("");
    setMessage("");
    const kode = nama.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const { data, error: insertError } = await supabase
      .from("peran")
      .insert({ desa_id: desaId, nama_peran: nama, kode_peran: kode, uraian: "Peran tambahan yang dibuat melalui Dashboard Perangkat.", aktif: true })
      .select("id,kode_peran,nama_peran,uraian,aktif")
      .single();

    if (insertError) setError(insertError.message);
    else if (data) {
      setRoles((current) => [...current, data as Role].sort((a, b) => a.nama_peran.localeCompare(b.nama_peran)));
      setSelectedRole(data.id);
      setNewRoleName("");
      setMessage("Peran baru berhasil dibuat.");
    }
    setBusyKey("");
  }

  async function assignRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser || !selectedUserRole) return;
    if (!selectedUserIsActive) {
      setError("Akun masih menunggu verifikasi. Aktifkan status akun melalui proses administrator tepercaya sebelum memberikan peran.");
      return;
    }
    setBusyKey("assign");
    setError("");
    setMessage("");

    const { data: existing, error: lookupError } = await supabase
      .from("pengguna_peran")
      .select("id,aktif")
      .eq("desa_id", desaId)
      .eq("pengguna_id", selectedUser)
      .eq("peran_id", selectedUserRole)
      .maybeSingle();

    if (lookupError) {
      setError(lookupError.message);
      setBusyKey("");
      return;
    }

    const assignmentResult = existing
      ? existing.aktif
        ? { error: null }
        : await supabase.from("pengguna_peran").update({ aktif: true }).eq("id", existing.id)
      : await supabase.from("pengguna_peran").insert({
          desa_id: desaId,
          pengguna_id: selectedUser,
          peran_id: selectedUserRole,
          aktif: true,
        });

    if (assignmentResult.error) setError(assignmentResult.error.message);
    else {
      setMessage(existing?.aktif ? "Pengguna sudah memiliki peran tersebut." : "Peran berhasil diberikan kepada pengguna.");
      await loadData();
    }
    setBusyKey("");
  }

  async function activateSelectedUser() {
    if (!selectedUserData || selectedUserIsActive) return;
    setBusyKey("activate-user");
    setError("");
    setMessage("");
    const { error: activationError } = await supabase.rpc("aktifkan_pengguna_desa", {
      p_pengguna_id: selectedUserData.id,
    });
    if (activationError) {
      setError(activationError.message);
    } else {
      setUsers((current) => current.map((user) =>
        user.id === selectedUserData.id ? { ...user, status_akun: "aktif" } : user
      ));
      setMessage("Akun " + selectedUserData.nama_lengkap + " berhasil diaktifkan. Sekarang Anda dapat memberikan peran.");
      await loadData();
    }
    setBusyKey("");
  }

  async function revokeRole(assignment: UserRole) {
    setBusyKey(assignment.id);
    const { error: revokeError } = await supabase.from("pengguna_peran").update({ aktif: false }).eq("id", assignment.id);
    if (revokeError) setError(revokeError.message);
    else setUserRoles((current) => current.filter((item) => item.id !== assignment.id));
    setBusyKey("");
  }

  const roleAssignments = userRoles.map((assignment) => ({
    ...assignment,
    user: users.find((user) => user.id === assignment.pengguna_id),
    role: roles.find((role) => role.id === assignment.peran_id),
  })).filter((assignment) => assignment.user && assignment.role);

  return (
    <div className="bj-access-manager">
      <div className="bj-access-summary">
        <div><span className="bj-access-summary__icon"><ShieldCheck size={20} /></span><span><strong>{roles.length}</strong><small>Peran tersedia</small></span></div>
        <div><span className="bj-access-summary__icon"><KeyRound size={20} /></span><span><strong>{permissions.length}</strong><small>Hak akses terdaftar</small></span></div>
        <div><span className="bj-access-summary__icon"><Users size={20} /></span><span><strong>{users.length}</strong><small>Pengguna terdaftar</small></span></div>
      </div>

      {error && <div className="bj-form-message bj-form-message--error">{error}</div>}
      {message && <div className="bj-form-message bj-form-message--success"><Check size={16} /> {message}</div>}

      <section className="bj-panel bj-access-roles">
        <div className="bj-panel__heading"><div><span className="bj-eyebrow">KONFIGURASI PERAN</span><h2>Daftar peran</h2></div><span className="bj-panel__icon"><ShieldCheck size={20} /></span></div>
        <TabList className="bj-role-tabs" label="Daftar peran">
          {roles.map((role) => <Tab key={role.id} active={selectedRole === role.id} icon={<ShieldCheck size={15} />}
            badge={rolePermissions.filter((item) => item.peran_id === role.id).length} onClick={() => setSelectedRole(role.id)}>
            {role.nama_peran}
          </Tab>)}
        </TabList>
        <form className="bj-new-role" onSubmit={createRole}>
          <label className="bj-input-field"><span>Nama peran baru</span><input value={newRoleName} onChange={(event) => setNewRoleName(event.target.value)} placeholder="Contoh: Staf Administrasi" /></label>
          <button className="bj-button bj-button--outline" type="submit" disabled={!newRoleName.trim() || busyKey === "new-role"}>{busyKey === "new-role" ? <LoaderCircle className="bj-spin" size={16} /> : <Plus size={16} />} Tambah peran</button>
        </form>
      </section>

      <section className="bj-panel bj-access-permissions">
        <div className="bj-panel__heading bj-panel__heading--wrap"><div><span className="bj-eyebrow">HAK AKSES MODUL</span><h2>{selectedRoleData?.nama_peran ?? "Pilih peran"}</h2><p>Centang hak akses yang dapat dijalankan oleh peran ini. Perubahan disimpan langsung ke database.</p></div><span className="bj-permission-total">{assignedPermissionIds.size} / {permissions.length} aktif</span></div>
        <div className="bj-permission-toolbar">
          <label className="bj-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari modul atau hak akses..." /></label>
          <span>{visiblePermissions.length} hak akses ditampilkan</span>
        </div>
        {loading === "loading" ? <div className="bj-loading"><LoaderCircle className="bj-spin" size={21} /> Memuat konfigurasi...</div> : Object.keys(permissionGroups).length === 0 ? <div className="bj-empty-state"><strong>Tidak ada hak akses ditemukan</strong></div> : (
          <div className="bj-permission-grid">
            {Object.entries(permissionGroups).map(([module, items]) => <div className="bj-permission-group" key={module}>
              <div className="bj-permission-group__heading"><strong>{module.replaceAll("_", " ")}</strong><span>{items.filter((item) => assignedPermissionIds.has(item.id)).length}/{items.length}</span></div>
              {items.map((permission) => {
                const checked = assignedPermissionIds.has(permission.id);
                return <label className="bj-permission-row" key={permission.id}>
                  <span><strong>{permission.nama_hak}</strong><small>{permission.kode_hak}</small></span>
                  <input type="checkbox" checked={checked} disabled={busyKey === `hak-${permission.id}`} onChange={(event) => void togglePermission(permission, event.target.checked)} />
                </label>;
              })}
            </div>)}
          </div>
        )}
      </section>

      <section className="bj-panel bj-user-assignments">
        <div className="bj-panel__heading"><div><span className="bj-eyebrow">PENUGASAN PENGGUNA</span><h2>Berikan peran kepada pengguna</h2></div><span className="bj-panel__icon"><UserRound size={20} /></span></div>
        <form className="bj-assign-form" onSubmit={assignRole}>
          <label className="bj-input-field"><span>Pengguna</span><select value={selectedUser} onChange={(event) => setSelectedUser(event.target.value)} required><option value="">Pilih pengguna</option>{users.map((user) => <option value={user.id} key={user.id}>{user.nama_lengkap} · {user.email_resmi ?? "Tanpa email"} · {user.status_akun.replaceAll("_", " ")}</option>)}</select></label>
          <label className="bj-input-field"><span>Peran</span><select value={selectedUserRole} onChange={(event) => setSelectedUserRole(event.target.value)} required><option value="">Pilih peran</option>{roles.map((role) => <option value={role.id} key={role.id}>{role.nama_peran}</option>)}</select></label>
          <button className="bj-button bj-button--primary" type="submit" disabled={!selectedUser || !selectedUserRole || !selectedUserIsActive || busyKey === "assign"}>{busyKey === "assign" ? <LoaderCircle className="bj-spin" size={16} /> : <CirclePlus size={16} />} Berikan peran</button>
        </form>
        {selectedUserData && !selectedUserIsActive && (
          <div className="bj-form-message bj-form-message--error">
            <span>Akun <strong>{selectedUserData.nama_lengkap}</strong> masih berstatus <strong>{selectedUserData.status_akun.replaceAll("_", " ")}</strong>. Aktifkan melalui tindakan administrator di bawah ini sebelum memberikan peran.</span>
            <button type="button" className="bj-button bj-button--primary" onClick={() => void activateSelectedUser()} disabled={busyKey === "activate-user" || selectedUserData.status_akun !== "menunggu_verifikasi"}>
              {busyKey === "activate-user" ? <LoaderCircle className="bj-spin" size={16} /> : <Check size={16} />} Aktifkan akun
            </button>
          </div>
        )}

        <div className="bj-assignment-list">
          <div className="bj-assignment-list__heading"><strong>Peran yang sedang diberikan</strong><span>{roleAssignments.length} penugasan aktif</span></div>
          {roleAssignments.length ? roleAssignments.map((assignment) => <div className="bj-assignment-row" key={assignment.id}>
            <span className="bj-avatar bj-avatar--small">{assignment.user!.nama_lengkap.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
            <span className="bj-assignment-row__user"><strong>{assignment.user!.nama_lengkap}</strong><small>{assignment.user!.email_resmi}</small></span>
            <span className="bj-assignment-row__role">{assignment.role!.nama_peran}</span>
            <button className="bj-remove-button" type="button" onClick={() => void revokeRole(assignment)} disabled={busyKey === assignment.id} aria-label="Cabut peran"><Trash2 size={16} /></button>
          </div>) : <div className="bj-empty-inline">Belum ada penugasan peran aktif.</div>}
        </div>
      </section>
      <p className="bj-access-note"><ShieldCheck size={16} /> Pengaturan ini hanya tersedia untuk administrator desa. Perubahan peran dan pemetaan hak akses dibatasi oleh policy RLS Supabase.</p>
    </div>
  );
}
