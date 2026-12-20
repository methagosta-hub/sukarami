import { requirePerangkatContext } from "@/lib/perangkat";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/perangkat/profile-form";

export default async function ProfilPerangkatPage() {
  const context = await requirePerangkatContext();
  const supabase = await createClient();

  const { data: profil } = await supabase
    .from("profil_pengguna")
    .select("tempat_lahir, tanggal_lahir, jenis_kelamin, alamat, alamat_wilayah")
    .eq("pengguna_id", context.penggunaId)
    .maybeSingle();

  return (
    <div className="bj-page">
      <div className="bj-page-title">
        <div><span className="bj-eyebrow">AKUN DAN IDENTITAS</span><h1>Profil pengguna</h1><p>Periksa dan perbarui informasi profil perangkat desa Anda.</p></div>
        <span className="bj-page-title__badge">Akun aktif</span>
      </div>
      <ProfileForm
        pengguna={{
          id: context.penggunaId,
          desaId: context.desaId,
          nama: context.nama,
          email: context.email,
          status: context.statusAkun,
          telepon: context.telepon,
        }}
        profil={profil ?? { tempat_lahir: "", tanggal_lahir: "", jenis_kelamin: "", alamat: "", alamat_wilayah: {} }}
        roles={context.roles.map((role) => role.nama)}
      />
    </div>
  );
}
