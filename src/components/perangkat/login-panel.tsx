"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PERANGKAT_SESSION_COOKIE, PERANGKAT_TAB_SESSION } from "@/lib/supabase/perangkat-session";

function openDashboard(userId: string) {
  sessionStorage.setItem(PERANGKAT_TAB_SESSION, userId);
  window.location.replace("/perangkat/dashboard");
}

export function LoginPanel() {
  const [mode, setMode] = useState<"login" | "daftar">("login");
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordEditing, setPasswordEditing] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    function clearRestoredPassword() {
      if (passwordInput.current) passwordInput.current.value = "";
      setPassword("");
      setPasswordEditing(document.activeElement === passwordInput.current);
      setShowPassword(false);
    }

    window.addEventListener("pageshow", clearRestoredPassword);
    return () => window.removeEventListener("pageshow", clearRestoredPassword);
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password) {
      setError("Masukkan kata sandi Anda.");
      passwordInput.current?.focus();
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${PERANGKAT_SESSION_COOKIE}=1; Path=/; SameSite=Lax${secure}`;
      const supabase = createClient();

      if (mode === "daftar") {
        if (password.length < 8) {
          setError("Kata sandi minimal 8 karakter.");
          return;
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: nama },
            emailRedirectTo: `${window.location.origin}/perangkat/dashboard`,
          },
        });

        if (signUpError) throw signUpError;

        if (data.session) {
          // Gunakan navigasi dokumen penuh agar cookie sesi yang baru ditulis
          // browser ikut terkirim pada request pertama ke dashboard.
          openDashboard(data.session.user.id);
          return;
        } else {
          setMessage("Akun berhasil didaftarkan. Periksa email untuk konfirmasi, lalu masuk menggunakan akun tersebut.");
          setMode("login");
        }
      } else {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        console.info("[perangkat-login-result]", {
          hasSession: Boolean(signInData.session),
          hasUser: Boolean(signInData.user?.id),
          origin: window.location.origin,
        });
        if (!signInData.session) {
          throw new Error("Login belum menghasilkan sesi. Periksa konfirmasi email akun Anda, lalu coba kembali.");
        }

        // Pastikan browser mengirim cookie sesi melalui request HTTP baru.
        openDashboard(signInData.session.user.id);
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Proses autentikasi belum berhasil.");
    } finally {
      setPassword("");
      setShowPassword(false);
      setLoading(false);
    }
  }

  return (
    <main className="bj-login">
      <section className="bj-login__visual">
        <div className="bj-login__visual-top">
          <Image src="/logo/bandar-jaya-horizontal.svg" alt="Sukarami" width={13200} height={4100} priority />
          <span className="bj-login__secure"><ShieldCheck size={14} /> RUANG KERJA INTERNAL</span>
        </div>

        <div className="bj-login__visual-copy">
          <span className="bj-login__eyebrow">PEMERINTAH DESA Sukarami</span>
          <h1>Satu ruang kerja untuk <em>pelayanan yang lebih dekat.</em></h1>
          <p>Kelola administrasi, koordinasi perangkat, dan pelayanan masyarakat dari satu sistem yang terhubung.</p>
        </div>

        <div className="bj-login__visual-bottom">
          <div className="bj-login__seal"><span>DESA</span><strong>BJ</strong><span>Sukarami</span></div>
          <div>
            <strong>Sistem Informasi dan Administrasi Desa</strong>
            <span>Kecamatan Sekayu · Kabupaten Musi Banyuasin</span>
          </div>
        </div>
      </section>

      <section className="bj-login__form-side">
        <div className="bj-login__form-wrap">
          <div className="bj-login__mobile-brand">
            <Image src="/logo/bandar-jaya-horizontal.svg" alt="Sukarami" width={13200} height={4100} priority />
          </div>
          <div className="bj-login__heading">
            <span className="bj-login__eyebrow">{mode === "login" ? "SELAMAT DATANG KEMBALI" : "AKTIVASI AKUN UJI COBA"}</span>
            <h2>{mode === "login" ? "Masuk ke dashboard" : "Buat akun perangkat"}</h2>
            <p>{mode === "login" ? "Gunakan akun resmi Anda untuk melanjutkan pekerjaan." : "Pendaftaran sementara untuk menyiapkan akses pengujian dashboard."}</p>
          </div>

          <form className="bj-login__form" onSubmit={handleSubmit} autoComplete={mode === "login" ? "off" : "on"}>
            {mode === "daftar" && (
              <label className="bj-field">
                <span>Nama lengkap</span>
                <div className="bj-field__control">
                  <UserRound size={18} />
                  <input value={nama} onChange={(event) => setNama(event.target.value)} placeholder="Nama sesuai identitas" autoComplete="name" required />
                </div>
              </label>
            )}

            <label className="bj-field">
              <span>Email</span>
              <div className="bj-field__control">
                <Mail size={18} />
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@contoh.go.id" autoComplete={mode === "login" ? "off" : "email"} required />
              </div>
            </label>

            <label className="bj-field">
              <span>Kata sandi</span>
              <div className="bj-field__control">
                <LockKeyhole size={18} />
                <input
                  key={mode}
                  ref={passwordInput}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  readOnly={mode === "login" && !passwordEditing}
                  onFocus={(event) => {
                    if (mode === "login" && !passwordEditing) {
                      event.currentTarget.value = password;
                      setPasswordEditing(true);
                    }
                  }}
                  onBlur={() => setPasswordEditing(false)}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan kata sandi"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button className="bj-field__reveal" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {error && <div className="bj-login__alert bj-login__alert--error" role="alert">{error}</div>}
            {message && <div className="bj-login__alert bj-login__alert--success" role="status">{message}</div>}

            <button className="bj-login__submit" type="submit" disabled={loading}>
              {loading ? <><LoaderCircle className="bj-spin" size={18} /> Memproses...</> : <>{mode === "login" ? "Masuk ke dashboard" : "Daftarkan akun"} <ArrowRight size={18} /></>}
            </button>
          </form>

          <div className="bj-login__switch">
            {mode === "login" ? "Belum memiliki akun uji coba?" : "Sudah memiliki akun?"}
            <button type="button" onClick={() => {
              setMode(mode === "login" ? "daftar" : "login");
              setPassword("");
              setPasswordEditing(false);
              setShowPassword(false);
              setError("");
              setMessage("");
            }}>
              {mode === "login" ? "Buat akun" : "Kembali ke login"}
            </button>
          </div>

          <div className="bj-login__notice">
            <ShieldCheck size={18} />
            <p><strong>Aktivasi akun perangkat</strong><br />Pendaftaran membuat akun login dan profil awal berstatus menunggu verifikasi. Administrator desa akan mengaktifkan akun dan memberikan peran melalui menu Pengguna &amp; Hak Akses. Konfirmasi email mungkin diperlukan sesuai pengaturan Supabase.</p>
          </div>
          <div className="bj-login__copyright">© {new Date().getFullYear()} Pemerintah Desa Sukarami · Akses internal</div>
        </div>
      </section>
    </main>
  );
}
