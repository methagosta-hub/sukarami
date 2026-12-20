"use client";

import { useState } from "react";
import { Check, CircleUserRound, Mail, MapPin, Save, ShieldCheck, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AlamatLengkapField } from "@/components/ui/alamat-lengkap-field";
import { parseRegionAddress, type RegionAddress } from "@/components/ui/alamat-indonesia-field";
import { DEFAULT_BANDAR_JAYA_ADDRESS } from "@/lib/perangkat/alamat-wilayah";

type Props = {
  pengguna: { id: string; desaId: string; nama: string; email: string; status: string; telepon: string };
  profil: { tempat_lahir: string | null; tanggal_lahir: string | null; jenis_kelamin: string | null; alamat: string | null; alamat_wilayah?: unknown };
  roles: string[];
};

export function ProfileForm({ pengguna, profil, roles }: Props) {
  const [nama, setNama] = useState(pengguna.nama);
  const [telepon, setTelepon] = useState(pengguna.telepon);
  const [tempatLahir, setTempatLahir] = useState(profil.tempat_lahir ?? "");
  const [tanggalLahir, setTanggalLahir] = useState(profil.tanggal_lahir ?? "");
  const [jenisKelamin, setJenisKelamin] = useState(profil.jenis_kelamin ?? "");
  const [alamat, setAlamat] = useState(profil.alamat ?? "");
  const [alamatWilayah, setAlamatWilayah] = useState<RegionAddress | null>(() => parseRegionAddress(profil.alamat_wilayah) ?? DEFAULT_BANDAR_JAYA_ADDRESS);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const supabase = createClient();
      const { error: userError } = await supabase
        .from("pengguna")
        .update({ nama_lengkap: nama, nomor_telepon: telepon || null })
        .eq("id", pengguna.id);
      if (userError) throw userError;

      const { data: current } = await supabase
        .from("profil_pengguna")
        .select("id")
        .eq("pengguna_id", pengguna.id)
        .maybeSingle();

      const profilData = {
        desa_id: pengguna.desaId,
        pengguna_id: pengguna.id,
        tempat_lahir: tempatLahir || null,
        tanggal_lahir: tanggalLahir || null,
        jenis_kelamin: jenisKelamin || null,
        alamat: alamat || null,
        alamat_wilayah: alamatWilayah ?? DEFAULT_BANDAR_JAYA_ADDRESS,
      };

      const { error: profileError } = current?.id
        ? await supabase.from("profil_pengguna").update(profilData).eq("id", current.id)
        : await supabase.from("profil_pengguna").insert(profilData);

      if (profileError) throw profileError;
      setMessage("Profil berhasil diperbarui.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Profil belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  }

  const initials = nama.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return (
    <div className="bj-profile-layout">
      <aside className="bj-profile-card">
        <div className="bj-profile-card__cover"><span>IDENTITAS PERANGKAT DESA</span></div>
        <div className="bj-profile-card__body">
          <div className="bj-profile-avatar">{initials || "BJ"}</div>
          <h2>{nama || "Pengguna Sukarami"}</h2>
          <p>{pengguna.email}</p>
          <div className="bj-profile-card__roles">{roles.length ? roles.map((role) => <span key={role}>{role}</span>) : <span>Belum ada peran</span>}</div>
          <div className="bj-profile-card__facts">
            <div><ShieldCheck size={16} /><span>Status akun</span><strong>{pengguna.status.replaceAll("_", " ")}</strong></div>
            <div><MapPin size={16} /><span>Wilayah kerja</span><strong>Desa Sukarami</strong></div>
          </div>
        </div>
      </aside>

      <form className="bj-form-panel" onSubmit={handleSave}>
        <div className="bj-panel__heading"><div><span className="bj-eyebrow">INFORMASI AKUN</span><h2>Data pribadi</h2></div><span className="bj-panel__icon"><CircleUserRound size={21} /></span></div>

        <div className="bj-form-section">
          <h3><UserRound size={16} /> Informasi dasar</h3>
          <div className="bj-form-grid">
            <label className="bj-input-field bj-input-field--wide"><span>Nama lengkap</span><input value={nama} onChange={(event) => setNama(event.target.value)} required /></label>
            <label className="bj-input-field"><span>Email akun</span><div className="bj-input-with-icon"><Mail size={16} /><input value={pengguna.email} readOnly /></div><small>Email autentikasi dikelola melalui pengaturan akun.</small></label>
            <label className="bj-input-field"><span>Nomor telepon</span><input value={telepon} onChange={(event) => setTelepon(event.target.value)} placeholder="08xx xxxx xxxx" /></label>
            <label className="bj-input-field"><span>Tempat lahir</span><input value={tempatLahir} onChange={(event) => setTempatLahir(event.target.value)} placeholder="Kota/kabupaten" /></label>
            <label className="bj-input-field"><span>Tanggal lahir</span><input type="date" value={tanggalLahir} onChange={(event) => setTanggalLahir(event.target.value)} /></label>
            <label className="bj-input-field"><span>Jenis kelamin</span><select value={jenisKelamin} onChange={(event) => setJenisKelamin(event.target.value)}><option value="">Pilih jenis kelamin</option><option value="laki_laki">Laki-laki</option><option value="perempuan">Perempuan</option></select></label>
            <div className="bj-input-field bj-input-field--wide">
              <AlamatLengkapField
                label="Alamat lengkap"
                regionValue={alamatWilayah}
                onRegionChange={setAlamatWilayah}
                streetValue={alamat}
                onStreetChange={setAlamat}
                showRt={false}
                showRw={false}
                showDusun={false}
              />
            </div>
          </div>
        </div>

        {error && <div className="bj-form-message bj-form-message--error">{error}</div>}
        {message && <div className="bj-form-message bj-form-message--success"><Check size={16} /> {message}</div>}
        <div className="bj-form-actions"><span>Perubahan disimpan pada profil pengguna.</span><button className="bj-button bj-button--primary" type="submit" disabled={saving}>{saving ? "Menyimpan..." : <><Save size={16} /> Simpan profil</>}</button></div>
      </form>
    </div>
  );
}
