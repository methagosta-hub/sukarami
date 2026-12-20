"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Archive, ArrowRight, Bell, ClipboardCheck,
  FileSignature, FileText, Settings2, Users,
} from "lucide-react";
import { DukcapilServiceManager } from "./dukcapil-service-manager";
import { SigningManager, MandateControl } from "./signing-manager";
import { Tab, TabList } from "@/components/ui/tabs";

type Letter = {
  id: string;
  nomor_surat: string;
  tanggal_surat: string;
  perihal: string | null;
  nama_penerima: string | null;
  file_path: string | null;
  hash_dokumen: string | null;
  hash_file_ttd?: string | null;
  status_tanda_tangan: string;
  nama_templat: string;
  isi_final?: string | null;
  templat_surat_id?: string | null;
};
type Workflow = {
  id: string;
  surat_terbit_id: string;
  status: string;
  pejabat_penandatangan_id: string;
  mandat_penandatangan_id?: string | null;
  pejabat_yang_diatasnamakan_id?: string | null;
  jenis_pelimpahan?: string | null;
  nomor_dasar_pelimpahan?: string | null;
  diajukan_pada: string;
  catatan_pengajuan: string | null;
  catatan_pemeriksaan: string | null;
  naskah_path: string;
  naskah_hash: string;
  file_ttd_path: string | null;
  hash_file_ttd: string | null;
  ditandatangani_pada?: string | null;
};
type HistoryItem = {
  id: string;
  alur_penandatanganan_id: string;
  surat_terbit_id: string;
  tindakan: string;
  catatan: string | null;
  detail?: Record<string, unknown> | null;
  dilakukan_pada: string;
};
type Signer = {
  pengguna_id: string;
  nama_lengkap: string;
  kode_peran: string;
  nama_peran: string;
  mandat_id?: string | null;
  pejabat_yang_diatasnamakan_id?: string | null;
  nama_pejabat_yang_diatasnamakan?: string | null;
  jenis_pelimpahan?: string | null;
  nomor_dasar?: string | null;
  tanggal_dasar?: string | null;
  bukti_path?: string | null;
  berlaku_mulai?: string | null;
  berlaku_sampai?: string | null;
  seluruh_template?: boolean;
  templat_surat_ids?: string[];
};
type MandateRecipient = {
  pengguna_id: string;
  nama_lengkap: string;
  kode_jabatan: string;
  nama_jabatan: string;
};
type TemplateOption = { id: string; nama_templat: string };
type Props = {
  desaId: string;
  authUserId: string;
  penggunaId: string;
  roleCodes: string[];
  userName: string;
  roleNames: string[];
  initialRequestId: string | null;
  initialLetterId: string | null;
  initialTab: "requests" | "letters";
  canUseRequests: boolean;
  letters: Letter[];
  workflows: Workflow[];
  history: HistoryItem[];
  signers: Signer[];
  mandateRecipients: MandateRecipient[];
  templateOptions: TemplateOption[];
  loadError: string | null;
  requestCount: number;
  letterCount: number;
  signingCount: number;
  signedCount: number;
  canManageTemplates: boolean;
  canUseLetters: boolean;
};

export function CentralWorkspace(props: Props) {
  const [activeTab, setActiveTab] = useState<"requests" | "letters">(
    props.initialLetterId || props.initialTab === "letters" ? "letters" : "requests",
  );
  return (
    <div className="bj-command-center bj-command-center--unified">
      <header className="bj-command-center__toolbar">
        <span className="bj-command-center__session-name">{props.userName}</span>
        {props.roleNames.length > 0 && <span className="bj-command-center__role-chip">{props.roleNames.join(" · ")}</span>}
        <span className="bj-command-center__toolbar-spacer" />
        <MandateControl roleCodes={props.roleCodes} penggunaId={props.penggunaId} letters={props.letters} workflows={props.workflows} signers={props.signers} mandateRecipients={props.mandateRecipients} templateOptions={props.templateOptions} />
        <Link className="bj-command-center__account-link" href="/perangkat/kependudukan#akses-portal-warga">Akun Warga</Link>
        <Link className="bj-command-center__notice-link" href="/perangkat/notifikasi" aria-label="Riwayat pemberitahuan"><Bell size={15} /></Link>
      </header>

      {props.loadError && (
        <div className="bj-command-center__error">
          Data Pusat Komando belum lengkap: {props.loadError}. Sebagian antrean mungkin belum tampil.
        </div>
      )}

      <section className="bj-command-center__workspace">
        <div className="bj-command-center__counters" aria-label="Ringkasan antrean">
          <span><b>{props.requestCount.toLocaleString("id-ID")}</b> Permohonan</span>
          <span><b>{props.letterCount.toLocaleString("id-ID")}</b> Register</span>
          <span><b>{props.signingCount.toLocaleString("id-ID")}</b> Perlu tindakan</span>
          <span><b>{props.signedCount.toLocaleString("id-ID")}</b> Ditandatangani</span>
        </div>

        <TabList className={"bj-command-center__tabs" + (props.canUseRequests ? "" : " bj-command-center__tabs--single")} label="Antrean Pusat Komando">
          {props.canUseRequests && <Tab active={activeTab === "requests"} icon={<Users size={15} />} badge={props.requestCount.toLocaleString("id-ID")}
            aria-label="Permohonan & verifikasi. Pengajuan warga, pemeriksaan, persetujuan, dan proses layanan"
            title="Pengajuan warga, pemeriksaan, persetujuan, dan proses layanan"
            onClick={() => setActiveTab("requests")}>Permohonan & verifikasi</Tab>}
          <Tab active={activeTab === "letters"} icon={<FileSignature size={15} />} badge={props.signingCount.toLocaleString("id-ID")}
            aria-label="Dokumen & pengesahan. PDF final, pemeriksaan naskah, revisi, dan tanda tangan"
            title="PDF final, pemeriksaan naskah, revisi, dan tanda tangan"
            onClick={() => setActiveTab("letters")}>Dokumen & pengesahan</Tab>
        </TabList>

        {props.canUseRequests && <div className="bj-command-center__panel" role="tabpanel" hidden={activeTab !== "requests"}>
          <DukcapilServiceManager
            key={props.initialRequestId ?? "requests-all"}
            desaId={props.desaId}
            authUserId={props.authUserId}
            penggunaId={props.penggunaId}
            roleCodes={props.roleCodes}
            initialRequestId={props.initialRequestId}
          />
        </div>}
        <div className="bj-command-center__panel" role="tabpanel" hidden={activeTab !== "letters"}>
          <SigningManager
            key={props.initialLetterId ?? "letters-all"}
            desaId={props.desaId}
            penggunaId={props.penggunaId}
            roleCodes={props.roleCodes}
            initialLetterId={props.initialLetterId}
            letters={props.letters}
            workflows={props.workflows}
            history={props.history}
            signers={props.signers}
            mandateRecipients={props.mandateRecipients}
            templateOptions={props.templateOptions}
            loadError={props.loadError}
          />
        </div>
      </section>

      <details className="bj-command-center__support"><summary>Referensi, register, dan pengaturan</summary>
        <div className="bj-command-center__support-grid">
          <Link href="/perangkat/pelayanan">
            <span><ClipboardCheck size={18} /></span>
            <div><strong>Standar Pelayanan & SPM</strong><small>Jenis layanan, persyaratan, dan formulir</small></div>
            <ArrowRight size={15} />
          </Link>
          <Link href="/perangkat/kependudukan">
            <span><Users size={18} /></span>
            <div><strong>Data Kependudukan</strong><small>Data induk penduduk dan keluarga</small></div>
            <ArrowRight size={15} />
          </Link>
          {props.canUseLetters && (
            <Link href="/perangkat/surat-arsip">
              <span><Archive size={18} /></span>
              <div><strong>Register Surat & Arsip</strong><small>Telusuri surat masuk, keluar, dan arsip final</small></div>
              <ArrowRight size={15} />
            </Link>
          )}
          {props.canManageTemplates && (
            <Link href="/perangkat/templat-surat">
              <span><Settings2 size={18} /></span>
              <div><strong>Master Template Surat</strong><small>Atur format, field, dan versi template</small></div>
              <ArrowRight size={15} />
            </Link>
          )}
          <Link href="/perangkat/panduan">
            <span><FileText size={18} /></span>
            <div><strong>Panduan kerja</strong><small>Petunjuk penggunaan per modul</small></div>
            <ArrowRight size={15} />
          </Link>
        </div>
      </details>

      <aside className="bj-command-center__principle">
        <Bell size={17} />
        <p><strong>Aturan navigasi:</strong> saat ada pemberitahuan, klik notifikasi untuk langsung membuka tugas yang dituju. Untuk mencari atau mengerjakan pekerjaan lain, kembali ke Pusat Komando. Jangan menggunakan halaman notifikasi atau register arsip sebagai antrean permohonan warga.</p>
      </aside>
    </div>
  );
}
