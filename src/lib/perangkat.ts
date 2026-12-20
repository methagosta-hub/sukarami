import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type PerangkatContext = {
  authUserId: string;
  email: string;
  nama: string;
  desaId: string;
  penggunaId: string;
  statusAkun: string;
  telepon: string;
  roles: { id: string; kode: string; nama: string }[];
};

export const getPerangkatContext = cache(
  async (): Promise<PerangkatContext | null> => {
    const supabase = await createClient();
    const { data: authData, error: authError } =
      await supabase.auth.getClaims();
    const claims = authData?.claims as
      | {
          sub?: string;
          email?: string;
          user_metadata?: { full_name?: string; name?: string };
        }
      | undefined;

    if (authError || !claims?.sub) {
      console.warn("[perangkat-context-auth]", {
        hasClaims: Boolean(claims?.sub),
        authErrorName: authError?.name ?? null,
        authErrorCode: "code" in (authError ?? {}) ? authError?.code : null,
      });
      return null;
    }

    const authUserId = claims.sub;
    const email = claims.email ?? "";
    const metadataName =
      claims.user_metadata?.full_name ?? claims.user_metadata?.name;

    // Akun yang sudah memiliki profil sudah menyimpan desa_id-nya.
    // Karena itu, jangan mewajibkan pembacaan tabel desa pada setiap request.
    const { data: penggunaRows, error: penggunaError } = await supabase.rpc(
      "get_current_perangkat_profile",
    );
    const penggunaAwal = penggunaRows?.[0] ?? null;
    let pengguna = penggunaAwal;
    if (penggunaError) {
      const errorDetails = {
        name: penggunaError.name ?? null,
        code: penggunaError.code ?? null,
        message: penggunaError.message ?? "Tidak ada pesan kesalahan dari Supabase.",
        details: penggunaError.details ?? null,
        hint: penggunaError.hint ?? null,
      };
      console.error(
        "[perangkat] Gagal membaca profil pengguna:",
        errorDetails,
        JSON.stringify(penggunaError),
      );
      throw new Error(
        `Profil perangkat tidak dapat dibaca: ${errorDetails.message}${penggunaError.code ? ` (kode ${penggunaError.code})` : ""}.`,
      );
    }

    if (!pengguna) {
      // Check current Auth metadata before provisioning from a potentially older session.
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || userData.user?.id !== authUserId) return null;
      if (userData.user.app_metadata.managed_resident === true) return null;

      // RLS menampilkan satu desa aktif yang terdaftar untuk instalasi ini.
      const { data: desa, error: desaError } = await supabase
        .from("desa")
        .select("id")
        .maybeSingle();

      if (desaError) {
        console.error("[perangkat] Gagal membaca data desa:", {
          code: desaError.code,
          message: desaError.message,
        });
        throw new Error(
          `Data desa gagal diakses (kode ${desaError.code}). Sesi perangkat atau izin baca tabel desa perlu diperiksa.`,
        );
      }

      if (!desa?.id) {
        throw new Error(
          "Data Desa Sukarami belum tersedia. Pastikan profil desa aktif sudah terdaftar untuk instalasi ini.",
        );
      }

      const nama = metadataName || email.split("@")[0] || "Pengguna Baru";
      const { data: penggunaBaru, error: insertError } = await supabase
        .from("pengguna")
        .insert({
          desa_id: desa.id,
          auth_user_id: authUserId,
          nama_lengkap: nama,
          email_resmi: email,
          // Status akun menggunakan default database: menunggu_verifikasi.
        })
        .select(
          "id, nama_lengkap, email_resmi, nomor_telepon, desa_id, status_akun",
        )
        .single();

      if (insertError || !penggunaBaru) {
        // Beberapa request halaman dapat berjalan paralel dan membuat profil yang sama.
        // Jika request lain sudah berhasil INSERT, ambil profil yang telah terbentuk.
        const { data: profilTerbentuk } = await supabase
          .from("pengguna")
          .select(
            "id, nama_lengkap, email_resmi, nomor_telepon, desa_id, status_akun",
          )
          .eq("auth_user_id", authUserId)
          .maybeSingle();

        if (profilTerbentuk) {
          pengguna = profilTerbentuk;
        } else {
          console.error("[perangkat] Gagal membuat profil pengguna:", {
            code: insertError?.code,
            message: insertError?.message,
          });
          throw new Error(
            `Profil perangkat belum dapat dibuat${insertError?.code ? ` (kode ${insertError.code})` : ""}. Periksa izin INSERT tabel pengguna di Supabase.`,
          );
        }
      } else {
        pengguna = penggunaBaru;
      }
    }

    // Baca penugasan peran akun saat ini. Hak admin hanya diberikan melalui
    // provisioning tepercaya atau oleh administrator yang sudah berwenang.
    const { data: currentAssignments, error: assignmentsError } = await supabase
      .from("pengguna_peran")
      .select("peran_id")
      .eq("desa_id", pengguna.desa_id)
      .eq("pengguna_id", pengguna.id)
      .eq("aktif", true);

    if (assignmentsError) {
      console.error("[perangkat] Gagal membaca peran pengguna:", {
        code: assignmentsError.code,
        message: assignmentsError.message,
      });
      throw new Error(
        `Peran perangkat tidak dapat dibaca (kode ${assignmentsError.code}).`,
      );
    }

    // Penugasan peran hanya diberikan administrator yang sudah terotorisasi.
    // Akun baru tanpa peran tetap dapat dimuat, tetapi tidak memperoleh hak admin otomatis.
    const assignments = currentAssignments ?? [];
    const roleIds = assignments.map((item) => item.peran_id);
    let roles: PerangkatContext["roles"] = [];

    if (roleIds.length > 0) {
      const { data: roleRows } = await supabase
        .from("peran")
        .select("id, kode_peran, nama_peran")
        .in("id", roleIds);

      roles = (roleRows ?? []).map((role) => ({
        id: role.id,
        kode: role.kode_peran,
        nama: role.nama_peran,
      }));
    }

    return {
      authUserId,
      email,
      nama: pengguna.nama_lengkap,
      desaId: pengguna.desa_id,
      penggunaId: pengguna.id,
      statusAkun: pengguna.status_akun,
      telepon: pengguna.nomor_telepon ?? "",
      roles,
    };
  },
);

export async function requirePerangkatContext() {
  const context = await getPerangkatContext();
  if (!context) redirect("/perangkat/login");
  return context;
}
