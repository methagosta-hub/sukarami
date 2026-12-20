"use client";

import { useRef, useState } from "react";

type ResidentAccount = { name: string; status: string };
type Action = "lookup" | "activate" | "reset" | "disable";

export function ResidentAccountManager() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [nik, setNik] = useState("");
  const [account, setAccount] = useState<ResidentAccount | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [issuedCode, setIssuedCode] = useState("");

  function openDialog() {
    setAccount(null);
    setIssuedCode("");
    setMessage("");
    setConfirmed(false);
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
    setNik("");
    setAccount(null);
    setIssuedCode("");
    setConfirmed(false);
    setMessage("");
  }

  async function run(action: Action) {
    setBusy(true);
    setMessage("");
    setIssuedCode("");
    try {
      const response = await fetch("/api/perangkat/akun-warga", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, nik, confirmed }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (action === "lookup") setAccount(data);
      else {
        setAccount(null);
        setConfirmed(false);
        if (typeof data.accessCode === "string") {
          setIssuedCode(data.accessCode);
          setMessage("Kode baru diterbitkan. Tampilkan kepada warga sekarang; kode tidak dapat dibuka kembali.");
        } else setMessage("Akses warga dicabut. Semua sesi yang masih aktif telah diminta untuk diakhiri.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Permintaan gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(issuedCode);
      setMessage("Kode akses disalin. Bagikan langsung kepada warga secara aman.");
    } catch {
      setMessage("Salin otomatis tidak tersedia. Pilih kode yang tampil lalu salin secara manual.");
    }
  }

  return <>
    <div className="bj-resident-account-trigger">
      <button className="bj-button bj-button--secondary" type="button" onClick={openDialog}>Manajemen Akun Warga</button>
    </div>
    <dialog ref={dialogRef} className="bj-resident-account-dialog" aria-labelledby="bj-resident-account-title" onCancel={(event) => { event.preventDefault(); closeDialog(); }} onClose={() => {
      setNik("");
      setAccount(null);
      setIssuedCode("");
      setConfirmed(false);
      setMessage("");
    }}>
      <header>
        <div><span className="bj-eyebrow">AKSES PORTAL WARGA</span><h2 id="bj-resident-account-title">Manajemen Akun Warga</h2></div>
        <button className="bj-button bj-button--ghost" type="button" onClick={closeDialog} aria-label="Tutup">×</button>
      </header>
      <div className="bj-signing-request-form">
      <p>Pastikan identitas warga dengan KTP dan KK asli. Kode akses berlaku tetap sampai petugas mengganti atau mencabutnya. Berikan kode hanya kepada warga yang sudah diverifikasi.</p>
      <label>NIK untuk mencari data warga<input value={nik} inputMode="numeric" maxLength={16} autoComplete="off" onChange={(event) => { setNik(event.target.value.replace(/\D/g, "")); setAccount(null); setIssuedCode(""); setConfirmed(false); setMessage(""); }} /></label>
      <button type="button" className="bj-button bj-button--primary" disabled={busy || nik.length !== 16} onClick={() => void run("lookup")}>{busy ? "Memeriksa…" : "Cari warga"}</button>
      {account && <>
        <strong>{account.name} · {account.status.replaceAll("_", " ")}</strong>
        <label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> Identitas telah diperiksa langsung dan tindakan diotorisasi.</label>
        <div className="bj-signing-actions">
          {account.status !== "disetujui" && <button type="button" className="bj-button bj-button--success" disabled={busy || !confirmed} onClick={() => void run("activate")}>Terbitkan kode akses</button>}
          {account.status === "disetujui" && <>
            <button type="button" className="bj-button bj-button--primary" disabled={busy || !confirmed} onClick={() => void run("reset")}>Ganti kode akses</button>
            <button type="button" className="bj-button bj-button--danger" disabled={busy || !confirmed} onClick={() => void run("disable")}>Cabut akses</button>
          </>}
        </div>
      </>}
      {issuedCode && <div className="bj-resident-access-code" role="status">
        <span>KODE AKSES BARU · TAMPIL SEKALI</span>
        <code>{issuedCode}</code>
        <button type="button" className="bj-button bj-button--secondary" onClick={() => void copyCode()}>Salin kode</button>
        <small>Jangan simpan di catatan atau kirim melalui saluran publik. Setelah panel ditutup, kode asli tidak dapat dilihat kembali.</small>
      </div>}
      {message && <p role="status">{message}</p>}
      </div>
    </dialog>
  </>;
}
