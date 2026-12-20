"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function CmsLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        throw new Error("Email atau kata sandi tidak sesuai.");
      }

      const { data: allowed, error: permissionError } = await supabase.rpc(
        "cms_admin_can_manage_content",
      );

      if (permissionError) {
        await supabase.auth.signOut();
        throw new Error("Hak akses Administrator System belum dapat diverifikasi. Coba kembali.");
      }

      if (allowed !== true) {
        await supabase.auth.signOut();
        throw new Error("Akun ini tidak memiliki hak akses Administrator System untuk CMS.");
      }

      // Navigasi penuh memastikan cookie sesi baru terbaca pada request server pertama.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/admin");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Proses login belum berhasil. Silakan coba kembali.",
      );
      setLoading(false);
    }
  }

  return (
    <main className="bj-login">
      <section className="bj-login__visual">
        <div className="bj-login__visual-top">
          <Image
            src="/logo/bandar-jaya-horizontal.svg"
            alt="Sukarami"
            width={13200}
            height={4100}
            priority
          />
          <span className="bj-login__secure">
            <ShieldCheck size={14} /> AKSES ADMINISTRATOR SYSTEM
          </span>
        </div>

        <div className="bj-login__visual-copy">
          <span className="bj-login__eyebrow">PEMERINTAH DESA Sukarami</span>
          <h1>Kelola informasi desa dengan <em>aman dan terpusat.</em></h1>
          <p>
            Satu ruang kerja resmi untuk memperbarui profil, berita, pengumuman,
            layanan, dokumentasi, dan seluruh konten website Desa Sukarami.
          </p>
        </div>

        <div className="bj-login__visual-bottom">
          <div className="bj-login__seal">
            <span>DESA</span>
            <strong>BJ</strong>
            <span>Sukarami</span>
          </div>
          <div>
            <strong>Content Management System</strong>
            <span>Kecamatan Sekayu · Kabupaten Musi Banyuasin</span>
          </div>
        </div>
      </section>

      <section className="bj-login__form-side">
        <div className="bj-login__form-wrap">
          <div className="bj-login__mobile-brand">
            <Image
              src="/logo/bandar-jaya-horizontal.svg"
              alt="Sukarami"
              width={13200}
              height={4100}
              priority
            />
          </div>

          <div className="bj-login__heading">
            <span className="bj-login__eyebrow">RUANG KERJA TERLINDUNGI</span>
            <h2>Masuk Admin CMS</h2>
            <p>
              Gunakan akun Administrator System yang telah terdaftar dan
              diaktifkan pada sistem Desa Sukarami.
            </p>
          </div>

          <form className="bj-login__form" onSubmit={handleSubmit}>
            <label className="bj-field">
              <span>Email akun Administrator System</span>
              <div className="bj-field__control">
                <Mail size={18} />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Masukkan email administrator"
                  autoComplete="username"
                  required
                />
              </div>
            </label>

            <label className="bj-field">
              <span>Kata sandi</span>
              <div className="bj-field__control">
                <LockKeyhole size={18} />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  required
                />
                <button
                  className="bj-field__reveal"
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {error && (
              <div className="bj-login__alert bj-login__alert--error" role="alert">
                {error}
              </div>
            )}

            <button className="bj-login__submit" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <LoaderCircle className="bj-spin" size={18} /> Memverifikasi akses...
                </>
              ) : (
                <>
                  Masuk ke Admin CMS <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="bj-login__notice">
            <ShieldCheck size={18} />
            <p>
              <strong>Akses khusus administrator</strong><br />
              CMS hanya menerima akun aktif dengan peran Administrator System.
              Tidak tersedia pendaftaran akun dari halaman ini.
            </p>
          </div>
          <div className="bj-login__copyright">
            © {new Date().getFullYear()} Pemerintah Desa Sukarami · CMS Internal
          </div>
        </div>
      </section>
    </main>
  );
}
