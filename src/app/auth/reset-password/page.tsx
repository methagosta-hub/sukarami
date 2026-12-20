"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

const invalidLink = "Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan reset baru.";

export default function ResetPasswordPage() {
  const recovery = useRef<Promise<SupabaseClient | null> | null>(null);
  const [status, setStatus] = useState<"loading" | "invalid" | "ready" | "saving" | "done">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    recovery.current ??= async function openRecoverySession() {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = fragment.get("access_token");
      const refreshToken = fragment.get("refresh_token");
      window.history.replaceState(window.history.state, "", window.location.pathname);

      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (fragment.get("type") !== "recovery" || !accessToken || !refreshToken || !url || !key) return null;

      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { error } = await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      return error ? null : client;
    }().catch(() => null);

    let mounted = true;
    void recovery.current.then((client) => {
      if (mounted) setStatus(client ? "ready" : "invalid");
    });
    return () => { mounted = false; };
  }, []);

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== form.get("confirmation")) {
      setError("Konfirmasi kata sandi belum cocok.");
      return;
    }
    setError("");
    setStatus("saving");
    try {
      const client = await recovery.current;
      if (!client) {
        setStatus("invalid");
        return;
      }
      const { error } = await client.auth.updateUser({ password });
      if (error) {
        setError(error.message);
        setStatus("ready");
        return;
      }
      await client.auth.signOut({ scope: "local" });
      recovery.current = null;
      setStatus("done");
    } catch {
      setError("Terjadi masalah saat menyimpan kata sandi. Silakan coba lagi.");
      setStatus("ready");
    }
  }

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-semibold">Atur kata sandi baru</h1>
      {status === "loading" && <p role="status">Memeriksa tautan reset…</p>}
      {status === "invalid" && <p role="alert">{invalidLink}</p>}
      {(status === "ready" || status === "saving") && (
        <form className="mt-6 grid gap-4" onSubmit={savePassword}>
          <label className="grid gap-1">
            Kata sandi baru
            <input className="rounded border p-3" name="password" type="password" autoComplete="new-password" minLength={8} required />
          </label>
          <label className="grid gap-1">
            Konfirmasi kata sandi
            <input className="rounded border p-3" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="rounded bg-emerald-900 p-3 font-semibold text-white" disabled={status === "saving"}>
            {status === "saving" ? "Menyimpan…" : "Simpan kata sandi"}
          </button>
        </form>
      )}
      {status === "done" && (
        <p role="status" className="mt-4">
          Kata sandi sudah tersimpan. <Link href="/perangkat/login" className="underline">Masuk ke dashboard</Link>
        </p>
      )}
    </main>
  );
}
