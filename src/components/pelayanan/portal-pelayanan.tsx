"use client";
import {validateAnswers,displayAnswer,uploadLink,numericFieldConstraints} from "@/lib/service-contract";

import { useCallback, useEffect, useMemo, useState, useId, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, Baby, BadgeCheck, CalendarDays, Check,
  CheckCircle2, ChevronDown, Clock3, Copy, FileCheck2, FileClock, FileText,
  HeartHandshake, Info, KeyRound, Landmark, LockKeyhole, LogOut, Mail,
  Download, Paperclip, RefreshCw, Search, ShieldCheck, Sparkles, UploadCloud,
  UserRound, Users, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AddressIndonesiaField } from "@/components/ui/alamat-indonesia-field";
import { AlamatLengkapField } from "@/components/ui/alamat-lengkap-field";
import { DEFAULT_BANDAR_JAYA_NIK_PREFIX, formatFullAddress, formatRegionAddress, isCompleteRegionAddress, parseRegionAddress, serializeRegionAddress } from "@/lib/perangkat/alamat-wilayah";
import type { StandardResidentField } from "@/lib/perangkat/letter-recipient-fields";
import styles from "./portal-pelayanan.module.css";

type Requirement = {
  id: string;
  nama_persyaratan: string;
  uraian: string | null;
  wajib: boolean;
  format_diizinkan: string[];
  ukuran_maksimum_mb: number;
};
type CustomField = {
  id: string;
  nama_kolom: string;
  label_kolom: string;
  tipe_input: string;
  pilihan: unknown;
  nilai_bawaan: unknown;
  wajib_diisi: boolean;
  petunjuk: string | null;
  aturan_validasi: Record<string, unknown>;
  sumber_template_surat?: boolean;
  template_token?: string | null;
};
type ServiceTemplateDocument = {
  id: string;
  kode_templat: string;
  nama_templat: string;
  urutan: number;
  wajib: boolean;
  nomor_versi: number;
};
type Service = {
  id: string;
  kode_layanan: string;
  nama_layanan: string;
  kelompok_layanan: string; kategori_ikon?: string; kategori_warna?: string;
  deskripsi: string | null;
  estimasi_hari_kerja: number;
  perlu_verifikasi_rt_rw: boolean;
  gunakan_template_surat?: boolean;
  nama_templat_surat?: string | null;
  dokumen_akan_diterbitkan?: ServiceTemplateDocument[] | null;
  field_kependudukan?: StandardResidentField[] | null;
  persyaratan: Requirement[];
  kolom_formulir: CustomField[];
};
type Resident = {
  id: string;
  nama_lengkap: string;
  nik: string | null;
  nomor_kartu_keluarga: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: string | null;
  agama: string | null;
  status_perkawinan: string | null;
  pekerjaan: string | null;
  pendidikan_terakhir: string | null;
  kewarganegaraan: string | null;
  alamat: string | null;
  alamat_wilayah?: unknown;
  rt: string | null;
  rw: string | null;
  dusun: string | null;
  nomor_telepon?: string | null;
  email?: string | null;
  tanggal_pindah?: string | null;
  tanggal_meninggal?: string | null;
  wilayah_id: string | null;
};
type Identity = {
  tertaut: boolean;
  status_pengaitan: string;
  penduduk: Resident | null;
};
type PortalRequest = {
  id: string;
  kode_permohonan: string;
  jenis_layanan_id: string;
  nama_layanan: string;
  tanggal_pengajuan: string;
  status_permohonan: string;
  tanggal_selesai: string | null;
  catatan_pemohon: string | null;
  data_pemohon: Record<string, unknown>;
  jawaban_formulir: Record<string, unknown>;
  riwayat: { status_sebelumnya: string | null; status_baru: string; diubah_pada: string }[];
  tanggapan_terakhir: string | null;
  lampiran: { id: string; nama_file: string; status_verifikasi: string; persyaratan_id: string | null }[];
  surat: { nomor_surat: string; tanggal_surat: string; perihal: string | null; status_tanda_tangan: string }[];
};
type User = { id: string; email?: string };
type Category = "NIK_DESA" | "NIK_LUAR_DESA" | "BELUM_MEMILIKI_NIK_DESA";

const CATEGORY_OPTIONS: { id: Category; title: string; description: string; icon: typeof UserRound }[] = [
  { id: "NIK_DESA", title: "Warga terdaftar", description: "Saya memiliki NIK dan sudah terdata di Desa Sukarami.", icon: BadgeCheck },
  { id: "NIK_LUAR_DESA", title: "Warga luar desa", description: "Saya memiliki NIK dari desa atau daerah lain.", icon: Users },
  { id: "BELUM_MEMILIKI_NIK_DESA", title: "Belum memiliki NIK desa", description: "Pengajuan untuk bayi baru lahir atau identitas yang belum tercatat.", icon: Baby },
];

const BASE_EXTERNAL_FIELDS = [
  { key: "nama_lengkap", label: "Nama lengkap sesuai identitas", required: true },
  { key: "nik", label: "NIK (16 digit)", required: true, hint: "Rekomendasi untuk NIK yang diterbitkan di Kecamatan Sekayu: enam digit awal " + DEFAULT_BANDAR_JAYA_NIK_PREFIX + ". Salin sesuai KTP-el; NIK yang diterbitkan di daerah lain tetap mengikuti dokumennya." },
  { key: "nomor_kartu_keluarga", label: "Nomor Kartu Keluarga (16 digit)", required: false, hint: "Rekomendasi enam digit awal untuk KK yang diterbitkan di Kecamatan Sekayu adalah " + DEFAULT_BANDAR_JAYA_NIK_PREFIX + ". Salin seluruh nomor persis seperti tercetak pada KK." },
  { key: "tempat_lahir", label: "Tempat lahir", required: true },
  { key: "tanggal_lahir", label: "Tanggal lahir", required: true, type: "date" },
  { key: "jenis_kelamin", label: "Jenis kelamin", required: true, type: "select", options: ["Laki-laki", "Perempuan"] },
  { key: "agama", label: "Agama", required: true, type: "select", options: ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu", "Lainnya"] },
  { key: "status_perkawinan", label: "Status perkawinan", required: false, type: "select", options: ["Belum Kawin", "Kawin", "Cerai Hidup", "Cerai Mati"] },
  { key: "pekerjaan", label: "Pekerjaan", required: false, type: "select", options: ["Belum/Tidak Bekerja", "Pelajar/Mahasiswa", "Mengurus Rumah Tangga", "Petani/Pekebun", "Peternak", "Nelayan", "Pedagang", "Wiraswasta", "Buruh/Tukang", "Pegawai Negeri Sipil", "TNI", "Polri", "Karyawan Swasta", "Guru/Dosen", "Tenaga Kesehatan", "Pensiunan", "Lainnya"] },
  { key: "pendidikan_terakhir", label: "Pendidikan terakhir", required: false, type: "select", options: ["Tidak/Belum Sekolah", "SD", "SMP", "SMA/SMK", "Diploma", "S1", "S2", "S3"] },
  { key: "alamat_wilayah", label: "Provinsi, kabupaten/kota, kecamatan dan desa/kelurahan", required: true, type: "address" },
  { key: "alamat", label: "Nama jalan / alamat lengkap", required: true },
  { key: "dusun", label: "Dusun", required: false },
  { key: "rt", label: "RT", required: false },
  { key: "rw", label: "RW", required: false },
  { key: "nomor_telepon", label: "Nomor telepon aktif", required: true, type: "tel" },
] as const;

const BABY_FIELDS = [
  { key: "nama_lengkap", label: "Nama bayi (boleh dikosongkan bila belum ditentukan)", required: false },
  { key: "nama_wali", label: "Nama orang tua / wali", required: true },
  { key: "nik_wali", label: "NIK orang tua / wali (16 digit)", required: true, hint: "Rekomendasi untuk NIK yang diterbitkan di Kecamatan Sekayu: enam digit awal " + DEFAULT_BANDAR_JAYA_NIK_PREFIX + ". Salin sesuai KTP-el; jangan mengubah NIK yang sudah diterbitkan." },
  { key: "nomor_kk_wali", label: "Nomor Kartu Keluarga orang tua (16 digit)", required: false, hint: "Rekomendasi enam digit awal KK yang diterbitkan di Kecamatan Sekayu adalah " + DEFAULT_BANDAR_JAYA_NIK_PREFIX + ". Salin seluruh nomor sesuai dokumen KK." },
  { key: "tempat_lahir", label: "Tempat lahir bayi", required: true },
  { key: "tanggal_lahir", label: "Tanggal lahir bayi", required: true, type: "date" },
  { key: "jenis_kelamin", label: "Jenis kelamin bayi", required: true, type: "select", options: ["Laki-laki", "Perempuan"] },
  { key: "hubungan_wali", label: "Hubungan orang tua / wali", required: true, type: "select", options: ["Ayah", "Ibu", "Wali"] },
  { key: "alamat_wilayah", label: "Provinsi, kabupaten/kota, kecamatan dan desa/kelurahan", required: true, type: "address" },
  { key: "alamat", label: "Nama jalan / alamat lengkap keluarga", required: true },
  { key: "dusun", label: "Dusun", required: false },
  { key: "rt", label: "RT", required: false },
  { key: "rw", label: "RW", required: false },
  { key: "nomor_telepon", label: "Nomor telepon aktif", required: true, type: "tel" },
] as const;

const STATUS_LABEL: Record<string, string> = {
  diajukan: "Menunggu verifikasi perangkat",
  verifikasi_rt_rw: "Verifikasi RT/RW",
  verifikasi_desa: "Verifikasi desa",
  perlu_perbaikan: "Perlu perbaikan",
  menunggu_persetujuan: "Menunggu persetujuan",
  disetujui: "Berkas lengkap",
  ditolak: "Tidak dapat dilanjutkan",
  pembuatan_dokumen: "Menyiapkan dokumen",
  ditandatangani: "Menunggu penyerahan",
  diterbitkan: "Dokumen siap",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

function statusDescription(status: string) {
  const values: Record<string, string> = {
    diajukan: "Permohonan Anda telah diterima dan menunggu pemeriksaan petugas.",
    verifikasi_rt_rw: "Keterangan wilayah atau pengantar lingkungan sedang diperiksa.",
    verifikasi_desa: "Petugas desa sedang memeriksa identitas dan kelengkapan berkas.",
    perlu_perbaikan: "Ada data atau dokumen yang perlu dilengkapi. Baca catatan petugas di bawah.",
    menunggu_persetujuan: "Permohonan sedang menunggu pemeriksaan pejabat yang berwenang.",
    disetujui: "Pemeriksaan desa selesai. Dokumen sedang disiapkan.",
    ditolak: "Permohonan tidak dapat dilanjutkan. Hubungi petugas untuk informasi lebih lanjut.",
    pembuatan_dokumen: "Dokumen administrasi sedang disiapkan oleh perangkat desa.",
    ditandatangani: "Dokumen telah ditandatangani dan menunggu tahapan berikutnya.",
    diterbitkan: "Dokumen sudah tersedia sesuai proses layanan.",
    selesai: "Proses layanan telah ditutup oleh perangkat desa.",
    dibatalkan: "Permohonan ini telah dibatalkan.",
  };
  return values[status] || "Status permohonan sedang diperbarui.";
}

function jakartaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return String(values.year) + "-" + String(values.month) + "-" + String(values.day);
}
function dateText(value?: string | null, withTime = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", withTime
    ? { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function formatOption(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (value && typeof value === "object") {
    const item = value as Record<string, unknown>;
    return String(item.label ?? item.nama ?? item.value ?? item.id ?? "");
  }
  return "";
}

function Field({
  label, value, onChange, required = false, type = "text", placeholder, options, hint, disabled = false, maxLength, inputMode, min, max, step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  placeholder?: string;
  options?: string[];
  hint?: string | null;
  disabled?: boolean;
  maxLength?: number;
  inputMode?: "numeric" | "text" | "tel" | "decimal";
  min?: number;
  max?: number;
  step?: number | "any";
}) {
  const listId = useId();
  const [searchQuery, setSearchQuery] = useState(value);
  const [selectOpen, setSelectOpen] = useState(false);
  if (type === "address") {
    return (
      <div className={styles.field}>
        <AddressIndonesiaField
          label={label}
          value={parseRegionAddress(value)}
          onChange={(next) => onChange(serializeRegionAddress(next))}
          required={required}
          disabled={disabled}
        />
        {hint && <small>{hint}</small>}
      </div>
    );
  }
  return (
    <label className={styles.field}>
      <span>{label}{required && <i aria-hidden="true"> *</i>}</span>
      {type === "choice" ? (
        <span className={styles.choiceCards}>
          {(options || []).map((option) => <button type="button" key={option} disabled={disabled} aria-pressed={value === option} className={value === option ? styles.choiceSelected : ""} onClick={() => onChange(option)}>{option}</button>)}
        </span>
      ) : type === "select" ? (
        <span className={styles.selectWrap}>
          <input
            type="text"
            required={required}
            value={searchQuery}
            disabled={disabled}
            placeholder={"Cari atau pilih " + label.toLocaleLowerCase("id-ID")}
            role="combobox"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={selectOpen}
            onFocus={() => setSelectOpen(true)}
            onBlur={() => setSelectOpen(false)}
            onChange={(event) => { setSearchQuery(event.target.value); onChange(event.target.value); setSelectOpen(true); }}
          />
          <button type="button" aria-label={"Tampilkan pilihan " + label} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => setSelectOpen((open) => !open)}><ChevronDown size={17} /></button>
          {selectOpen && !disabled && <span className={styles.searchOptions} id={listId} role="listbox">
            {(options || []).filter((option) => option.toLocaleLowerCase("id-ID").includes(searchQuery.toLocaleLowerCase("id-ID"))).map((option) => (
              <button type="button" role="option" aria-selected={value === option} key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(option); setSearchQuery(option); setSelectOpen(false); }}>{option}</button>
            ))}
            {!(options || []).some((option) => option.toLocaleLowerCase("id-ID").includes(searchQuery.toLocaleLowerCase("id-ID"))) && <small>Tidak ada pilihan yang cocok.</small>}
          </span>}
        </span>
      ) : type === "textarea" ? (
        <textarea required={required} value={value} disabled={disabled} placeholder={placeholder} rows={3} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <span className={styles.dateWrap}>
          <input required={required} type={type} value={value} disabled={disabled} placeholder={placeholder} maxLength={maxLength} inputMode={inputMode} min={min} max={max} step={step} onChange={(event) => onChange(event.target.value)} />
          {type === "date" && !disabled && <button type="button" onClick={() => onChange(jakartaToday())} title="Isi tanggal hari ini"><CalendarDays size={15} /> Hari ini</button>}
        </span>
      )}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function PortalPelayanan() {
  const supabase = useMemo(() => createClient(), []);
  const [services, setServices] = useState<Service[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [search, setSearch] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkNik, setLinkNik] = useState("");
  const [linkKk, setLinkKk] = useState("");
  const [sendingLinkRequest, setSendingLinkRequest] = useState(false);
  const [linkNotice, setLinkNotice] = useState("");
  const [linkError, setLinkError] = useState("");
  const [requests, setRequests] = useState<PortalRequest[]>([]);
  const [privateLoading, setPrivateLoading] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [authMode,setAuthMode] = useState<"nik"|"email">("nik");
  const [loginNik,setLoginNik] = useState("");
  const [loginPassword,setLoginPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");
  const [sendingMagicLink, setSendingMagicLink] = useState(false);
  const [activeService, setActiveService] = useState<Service | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<Category | "">("");
  const [applicant, setApplicant] = useState<Record<string, string>>({});
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [applicantNote, setApplicantNote] = useState("");
  const [truthChecked, setTruthChecked] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [pendingUpload,setPendingUpload]=useState<{id:string;kode_permohonan:string;status_permohonan:string;tanggal_pengajuan:string}|null>(null);
  const [sentFiles,setSentFiles]=useState<string[]>([]);
  const [ticket, setTicket] = useState<{ kode_permohonan: string; status_permohonan: string; tanggal_pengajuan: string; estimasi_hari_kerja: number; uploadWarning?: string[] } | null>(null);
  const [expandedRequest, setExpandedRequest] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReply, setSendingReply] = useState<string | null>(null);
  const [replyNotice, setReplyNotice] = useState("");

  const loadPrivate = useCallback(async () => {
    setPrivateLoading(true);
    try {
      const [profileResponse, requestsResponse] = await Promise.all([
        fetch("/api/pelayanan/profil", { cache: "no-store" }),
        fetch("/api/pelayanan/permohonan", { cache: "no-store" }),
      ]);
      if (profileResponse.ok) {
        const profileBody = await profileResponse.json() as { identitas?: Identity };
        setIdentity(profileBody.identitas ?? null);
      } else {
        setIdentity(null);
      }
      if (requestsResponse.ok) {
        const requestBody = await requestsResponse.json() as { permohonan?: PortalRequest[] };
        setRequests(Array.isArray(requestBody.permohonan) ? requestBody.permohonan : []);
      } else {
        setRequests([]);
      }
    } catch {
      setIdentity(null);
      setRequests([]);
    } finally {
      setPrivateLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/pelayanan/katalog", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { layanan?: Service[]; error?: string };
        if (!response.ok) throw new Error(body.error || "Katalog layanan belum dapat dimuat.");
        if (active) setServices(Array.isArray(body.layanan) ? body.layanan : []);
      })
      .catch((error: unknown) => {
        if (active) setCatalogError(error instanceof Error ? error.message : "Katalog layanan gagal dimuat.");
      })
      .finally(() => { if (active) setCatalogLoading(false); });

    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const currentUser = data.user ? { id: data.user.id, email: data.user.email } : null;
      setUser(currentUser);
      if (currentUser) void loadPrivate();
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ? { id: session.user.id, email: session.user.email } : null;
      setUser(currentUser);
      if (currentUser) void loadPrivate();
      else {
        setIdentity(null);
        setRequests([]);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase, loadPrivate]);

  const filteredServices = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id-ID");
    if (!term) return services;
    return services.filter((service) =>
      [service.nama_layanan, service.kode_layanan, service.deskripsi || "", service.kelompok_layanan]
        .some((value) => value.toLocaleLowerCase("id-ID").includes(term))
    );
  }, [services, search]);

  const profile = identity?.penduduk ?? null;
  const hasTemplateResidentConfig = Array.isArray(activeService?.field_kependudukan);
  const configuredResidentFields = (activeService?.field_kependudukan ?? [])
    .filter((field) => field.enabled)
    .sort((a, b) => a.order - b.order);
  const standardFieldToFormField = (field: StandardResidentField) => ({
    key: field.key,
    label: category === "BELUM_MEMILIKI_NIK_DESA" && field.key === "nama_lengkap" ? "Nama bayi" : field.label,
    required: field.required
      || (category === "NIK_LUAR_DESA" && ["nama_lengkap", "nik", "tempat_lahir", "tanggal_lahir"].includes(field.key))
      || (category === "BELUM_MEMILIKI_NIK_DESA" && ["tempat_lahir", "tanggal_lahir"].includes(field.key)),
    type: field.type === "scroll_select" ? "select" : field.type,
    options: field.options,
  });
  const basicFields = category === "NIK_LUAR_DESA"
    ? hasTemplateResidentConfig
      ? (() => {
          const configured = configuredResidentFields.map(standardFieldToFormField);
          // Identitas inti selalu dikumpulkan meskipun field template kependudukan belum mengaktifkannya.
          const core = BASE_EXTERNAL_FIELDS.filter((field) => ["nama_lengkap", "nik", "tempat_lahir", "tanggal_lahir"].includes(field.key));
          const byKey = new Map([...core, ...configured].map((field) => [field.key, field]));
          return Array.from(byKey.values()).sort((a, b) => {
            const left = configuredResidentFields.find((field) => field.key === a.key)?.order ?? (a.key === "nama_lengkap" ? 10 : a.key === "nik" ? 20 : 50);
            const right = configuredResidentFields.find((field) => field.key === b.key)?.order ?? (b.key === "nama_lengkap" ? 10 : b.key === "nik" ? 20 : 50);
            return left - right;
          });
        })()
      : BASE_EXTERNAL_FIELDS
    : category === "BELUM_MEMILIKI_NIK_DESA"
      ? hasTemplateResidentConfig
        ? (() => {
            const standard = configuredResidentFields
              .filter((field) => !["nik", "nomor_kartu_keluarga"].includes(field.key))
              .map(standardFieldToFormField);
            const guardian = BABY_FIELDS.filter((field) => ["nama_wali", "nik_wali", "nomor_kk_wali", "hubungan_wali"].includes(field.key));
            const date = BABY_FIELDS.filter((field) => field.key === "tanggal_lahir" && !standard.some((item) => item.key === "tanggal_lahir"));
            const birthplace = BABY_FIELDS.filter((field) => field.key === "tempat_lahir" && !standard.some((item) => item.key === "tempat_lahir"));
            const byKey = new Map([...guardian, ...date, ...birthplace, ...standard].map((field) => [field.key, field]));
            return Array.from(byKey.values()).sort((a, b) => {
              const left = configuredResidentFields.find((field) => field.key === a.key)?.order ?? (a.key === "tanggal_lahir" ? 50 : 230);
              const right = configuredResidentFields.find((field) => field.key === b.key)?.order ?? (b.key === "tanggal_lahir" ? 50 : 230);
              return left - right;
            });
          })()
        : BABY_FIELDS
      : [];
  const progress = Math.round(((step + 1) / 4) * 100);

  useEffect(()=>{
    if(!user||!activeService)return;
    const abort=new AbortController();
    void fetch("/api/pelayanan/profil?serviceId="+encodeURIComponent(activeService.id),{cache:"no-store",signal:abort.signal})
      .then(response=>response.ok?response.json():null)
      .then(body=>{if(!abort.signal.aborted&&body?.identitas)setIdentity(body.identitas);})
      .catch(()=>{if(!abort.signal.aborted)setSubmitError("Profil belum dapat dimuat.");});
    return ()=>abort.abort();
  },[activeService,user]);

  function openService(service: Service) {
    if (!user) {
      setAuthOpen(true);
      setAuthMessage("Masuk dengan email terlebih dahulu untuk mengirim permohonan dan melihat status atas nama Anda.");
      setAuthError("");
      setActiveService(service);
      return;
    }
    setActiveService(service);
    setTermsOpen(true);
    setSubmitError("");
    setTicket(null);
  }

  function beginWizard() {
    setTermsOpen(false);
    setWizardOpen(true);
    setStep(0);
    setCategory("");
    setApplicant({});
    setAnswers(Object.fromEntries((activeService?.kolom_formulir??[]).map(f=>[f.nama_kolom,f.nilai_bawaan??(f.tipe_input==="centang"?false:"")])));
    setFiles({});
    setPendingUpload(null); setSentFiles([]);
    setApplicantNote("");
    setTruthChecked(false);
  }

  function chooseCategory(value: Category) {
    setCategory(value);
    if (value === "NIK_DESA" && profile) {
      setApplicant({
        alamat_wilayah: serializeRegionAddress(parseRegionAddress(profile.alamat_wilayah)),
        nama_lengkap: profile.nama_lengkap || "",
        nik: profile.nik || "",
        nomor_kartu_keluarga: profile.nomor_kartu_keluarga || "",
        tempat_lahir: profile.tempat_lahir || "",
        tanggal_lahir: profile.tanggal_lahir || "",
        jenis_kelamin: profile.jenis_kelamin || "",
        agama: profile.agama || "",
        status_perkawinan: profile.status_perkawinan || "",
        pekerjaan: profile.pekerjaan || "",
        pendidikan_terakhir: profile.pendidikan_terakhir || "",
        alamat: profile.alamat || "",
        dusun: profile.dusun || "",
        rt: profile.rt || "",
        rw: profile.rw || "",
      });
    } else {
      // Data wilayah identitas Non-NIK harus dipilih oleh pemohon, bukan diisi
      // otomatis dengan alamat desa sebagai nilai cadangan.
      setApplicant({});
    }
  }

  function setApplicantValue(key: string, value: string) {
    setApplicant((current) => ({ ...current, [key]: value }));
  }

  function setAnswerValue(key: string, value: unknown) {
    setAnswers((current) => ({ ...current, [key]: value }));
  }

  function validateStep(): boolean {
    setSubmitError("");
    if (step === 0 && !category) {
      setSubmitError("Pilih salah satu kategori kependudukan terlebih dahulu.");
      return false;
    }
    if (step === 0 && category === "NIK_DESA" && !identity?.tertaut) {
      setSubmitError("Akun Anda belum terhubung dengan data penduduk desa.");
      return false;
    }
    if (step === 1) {
      const missing = basicFields.filter((field) => field.required && (
        field.key === "alamat_wilayah"
          ? !isCompleteRegionAddress(applicant[field.key])
          : !String(applicant[field.key] || "").trim()
      ));
      if (missing.length) {
        setSubmitError("Lengkapi data berikut: " + missing.map((field) => field.label).join(", ") + ".");
        return false;
      }
      if (category === "NIK_LUAR_DESA" && String(applicant.nik || "").replace(/\D/g, "").length !== 16) {
        setSubmitError("NIK warga luar desa harus terdiri dari 16 digit.");
        return false;
      }
      if (category === "BELUM_MEMILIKI_NIK_DESA" && String(applicant.nik_wali || "").replace(/\D/g, "").length !== 16) {
        setSubmitError("NIK orang tua atau wali harus terdiri dari 16 digit.");
        return false;
      }
    }
    if (step === 2 && activeService) {
      const issue = validateAnswers(activeService.kolom_formulir,answers);
      if(issue){setSubmitError(issue);return false;}
      const missing = activeService.kolom_formulir.filter((field) => {
        if (field.tipe_input==="unggah") return !field.aturan_validasi?.persyaratan_id;
        if (!field.wajib_diisi) return false;
        const type = String(field.tipe_input || "").toLowerCase();
        const templateType = String(field.aturan_validasi?.template_type || "");
        const value = answers[field.nama_kolom];
        if (["address", "alamat", "wilayah"].some((token) => type.includes(token))) {
          const addressRegion = value && typeof value === "object" && !Array.isArray(value)
            ? (value as Record<string, unknown>).alamat_wilayah
            : value;
          return !isCompleteRegionAddress(addressRegion);
        }
        if (templateType === "checkbox_group") return !Array.isArray(value) || value.length === 0;
        if (templateType === "radio_check") return !String(value ?? "").trim();
        if (type.includes("centang")) return value !== true;
        return !String(value ?? "").trim();
      });
      if (missing.length) {
        setSubmitError("Lengkapi isian: " + missing.map((field) => field.label_kolom).join(", ") + ".");
        return false;
      }
      const missingUploads = activeService.persyaratan.filter((requirement) => requirement.wajib && !files[requirement.id]);
      if (missingUploads.length) {
        setSubmitError("Unggah persyaratan wajib berikut: " + missingUploads.map((requirement) => requirement.nama_persyaratan).join(", ") + ".");
        return false;
      }
      for (const requirement of activeService.persyaratan) {
        const file = files[requirement.id];
        if (file) {
          const ext = file.name.split(".").pop()?.toLowerCase() || "";
          if (!requirement.format_diizinkan.includes(ext)) {
            setSubmitError("Format " + file.name + " tidak diizinkan untuk " + requirement.nama_persyaratan + ".");
            return false;
          }
          if (!file.size || file.size > requirement.ukuran_maksimum_mb * 1024 * 1024) {
            setSubmitError("Ukuran " + file.name + " melebihi batas " + requirement.ukuran_maksimum_mb + " MB.");
            return false;
          }
        }
      }
    }
    return true;
  }

  function nextStep() {
    if (!validateStep()) return;
    setStep((current) => Math.min(3, current + 1));
  }

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");
    setAuthMessage("");
    setSendingMagicLink(true);
    try {
      if (authMode === "nik") {
        const result = await fetch("/api/pelayanan/login-nik", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({nik:loginNik,password:loginPassword})});
        const data = await result.json();
        if (!result.ok) throw new Error(data.error);
        setLoginPassword("");
        window.location.reload();
        return;
      }
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: window.location.origin + "/auth/callback?next=/pelayanan",
          shouldCreateUser: true,
        },
      });
      if (error) throw error;
      setAuthMessage("Tautan masuk sudah dikirim. Buka email Anda pada perangkat ini, lalu tekan tautan untuk kembali ke Portal Pelayanan.");
    } catch (error) {
      setAuthError(error instanceof Error && /rate limit/i.test(error.message) ? "Batas pengiriman email tercapai. Coba lagi nanti atau gunakan akun NIK yang telah diaktifkan petugas." : error instanceof Error ? error.message : "Masuk tidak berhasil.");
    } finally {
      setSendingMagicLink(false);
    }
  }

  async function requestIdentityLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLinkError("");
    setLinkNotice("");
    setSendingLinkRequest(true);
    try {
      const { data, error } = await supabase.rpc("portal_ajukan_pengaitan_penduduk", {
        p_nik: linkNik.replace(/[^0-9]/g, ""),
        p_nomor_kk: linkKk.replace(/[^0-9]/g, ""),
      });
      if (error) throw new Error(error.message);
      const result = data as { status?: string } | null;
      if (result?.status === "disetujui") {
        setLinkNotice("Akun Anda sudah tertaut dan terverifikasi dengan data penduduk.");
        await loadPrivate();
      } else if (result?.status === "menunggu") {
        setIdentity({ tertaut: false, status_pengaitan: "menunggu", penduduk: null });
        setLinkNotice("Permintaan pengaitan masuk ke antrean pemeriksaan petugas. Akses data penduduk baru terbuka setelah petugas menyetujui hasil pemeriksaan identitas.");
      } else {
        setLinkNotice("Data belum dapat ditautkan secara otomatis. Untuk melindungi identitas warga, sistem tidak menampilkan apakah kombinasi nomor yang dimasukkan cocok dengan data tertentu. Silakan periksa dokumen atau datang ke kantor desa untuk verifikasi langsung.");
      }
      setLinkNik("");
      setLinkKk("");
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : "Permintaan pengaitan belum dapat dikirim.");
    } finally {
      setSendingLinkRequest(false);
    }
  }
  async function signOut() {
    await supabase.auth.signOut();
    setUser(null);
    setIdentity(null);
    setRequests([]);
    setAuthMessage("");
    setAuthError("");
  }

  async function submitApplication() {
    if (!activeService || !category || !truthChecked) return;
    setSubmitting(true);
    setSubmitError("");
    const cleanApplicant: Record<string, unknown> = category === "NIK_DESA" ? {} : { ...applicant };
    if (category !== "NIK_DESA") {
      if (Object.prototype.hasOwnProperty.call(applicant, "alamat_wilayah")) {
        cleanApplicant.alamat_wilayah = parseRegionAddress(applicant.alamat_wilayah);
      }
      for (const key of ["nik", "nik_wali", "nomor_kartu_keluarga", "nomor_kk_wali"]) {
        if (typeof cleanApplicant[key] === "string") cleanApplicant[key] = String(cleanApplicant[key]).replace(/\D/g, "").slice(0, 16);
      }
    }
    const cleanAnswers: Record<string, unknown> = { ...answers };
    if (activeService) {
      for (const field of activeService.kolom_formulir) {
        const type = String(field.tipe_input || "").toLowerCase();
        if (["address", "alamat", "wilayah"].some((token) => type.includes(token))) {
          const raw = cleanAnswers[field.nama_kolom];
          const addressValue = raw && typeof raw === "object" && !Array.isArray(raw)
            ? raw as Record<string, unknown>
            : { alamat_wilayah: raw };
          const region = parseRegionAddress(addressValue.alamat_wilayah ?? raw);
          cleanAnswers[field.nama_kolom] = {
            ...addressValue,
            alamat_wilayah: region,
            alamat_lengkap: formatFullAddress({ ...addressValue, alamat_wilayah: region }),
          };
        }
      }
    }
    try {
      let submitted=pendingUpload;
      if(!submitted){
      const response = await fetch("/api/pelayanan/permohonan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jenis_layanan_id: activeService.id,
          kategori_penduduk: category,
          data_pemohon: cleanApplicant,
          jawaban: cleanAnswers,
          catatan_pemohon: applicantNote,
        }),
      });
      const body = await response.json() as { permohonan?: { id: string; kode_permohonan: string; status_permohonan: string; tanggal_pengajuan: string }; error?: string };
      if (!response.ok || !body.permohonan) throw new Error(body.error || "Permohonan gagal dikirim.");

      submitted=body.permohonan;
      setPendingUpload(submitted);
      }
      const uploadWarning: string[] = [];
      for (const requirement of activeService.persyaratan) {
        const file = files[requirement.id];
        if(sentFiles.includes(requirement.id))continue;
        if (!file || !user) {
          if(requirement.wajib)uploadWarning.push(requirement.nama_persyaratan);
          continue;
        }
        try {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
        const filePath = user.id + "/" + submitted.id + "/" + crypto.randomUUID() + "-" + safeName;
        const { error: uploadError } = await supabase.storage
          .from("permohonan-warga-private")
          .upload(filePath, file, { contentType: file.type, upsert: false });
        if (uploadError) {
          uploadWarning.push(file.name);
          continue;
        }
        const metadataResponse = await fetch("/api/pelayanan/lampiran", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            permohonan_id: submitted.id,
            persyaratan_id: requirement.id,
            nama_file: file.name,
            file_path: filePath,
            tipe_mime: file.type,
            ukuran_byte: file.size,
          }),
        });
        if (!metadataResponse.ok) {
          await supabase.storage.from("permohonan-warga-private").remove([filePath]);
          uploadWarning.push(file.name);
        } else setSentFiles(prev=>[...prev,requirement.id]);
        }catch{uploadWarning.push(file.name);}
      }

      if(uploadWarning.length){
        setConfirmOpen(false);setStep(2);
        setSubmitError("Permohonan "+submitted.kode_permohonan+" sudah tersimpan. Gagal mengunggah "+uploadWarning.join(", ")+". Ganti berkas atau coba lagi.");
        return;
      }
      setPendingUpload(null);
      setTicket({
        kode_permohonan: submitted.kode_permohonan,
        status_permohonan: submitted.status_permohonan,
        tanggal_pengajuan: submitted.tanggal_pengajuan,
        estimasi_hari_kerja: activeService.estimasi_hari_kerja,
        uploadWarning,
      });
      setConfirmOpen(false);
      setWizardOpen(false);
      setTermsOpen(false);
      setActiveService(null);
      await loadPrivate();
    } catch (error) {
      setConfirmOpen(false);
      setSubmitError(error instanceof Error ? error.message : "Permohonan belum berhasil dikirim.");
    } finally {
      setSubmitting(false);
    }
  }

  async function sendRevision(requestId: string) {
    const message = (replyDrafts[requestId] || "").trim();
    if (!message) return;
    setSendingReply(requestId);
    setReplyNotice("");
    try {
      const response = await fetch("/api/pelayanan/perbaikan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permohonan_id: requestId, pesan: message }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Tanggapan gagal dikirim.");
      setReplyDrafts((current) => ({ ...current, [requestId]: "" }));
      setReplyNotice("Tanggapan Anda berhasil dikirim kepada petugas desa.");
      await loadPrivate();
    } catch (error) {
      setReplyNotice(error instanceof Error ? error.message : "Tanggapan gagal dikirim.");
    } finally {
      setSendingReply(null);
    }
  }

  async function copyTicket(code: string) {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      setReplyNotice("Kode registrasi: " + code);
    }
  }

  async function downloadLetter(nomorSurat: string) {
    setReplyNotice("");
    try {
      const { data: filePath, error: pathError } = await supabase.rpc("portal_path_surat_saya", {
        p_nomor_surat: nomorSurat,
      });
      if (pathError || typeof filePath !== "string" || !filePath) {
        throw new Error(pathError?.message || "Surat belum tersedia untuk akun ini.");
      }
      const { data, error } = await supabase.storage
        .from("arsip-surat-private")
        .createSignedUrl(filePath, 300);
      if (error || !data?.signedUrl) throw new Error(error?.message || "Tautan unduhan tidak dapat dibuat.");
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      setReplyNotice(error instanceof Error ? error.message : "Surat tidak dapat dibuka.");
    }
  }

  function renderApplicantFields() {
    if (category === "NIK_DESA") {
      if (!profile) return null;
      const fallbackItems = [
        ["Nama lengkap", profile.nama_lengkap],
        ["NIK", profile.nik],
        ["Nomor KK", profile.nomor_kartu_keluarga],
        ["Tempat, tanggal lahir", [profile.tempat_lahir, profile.tanggal_lahir].filter(Boolean).join(", ")],
        ["Jenis kelamin", profile.jenis_kelamin],
        ["Agama", profile.agama],
        ["Pekerjaan", profile.pekerjaan],
        ["Alamat lengkap", formatFullAddress(profile)],
      ];
      const profileValues: Record<string, unknown> = {
        nama_lengkap: profile.nama_lengkap,
        nik: profile.nik,
        nomor_kartu_keluarga: profile.nomor_kartu_keluarga,
        tempat_lahir: profile.tempat_lahir,
        tanggal_lahir: profile.tanggal_lahir,
        jenis_kelamin: profile.jenis_kelamin,
        agama: profile.agama,
        status_perkawinan: profile.status_perkawinan,
        pekerjaan: profile.pekerjaan,
        pendidikan_terakhir: profile.pendidikan_terakhir,
        kewarganegaraan: profile.kewarganegaraan,
        alamat_lengkap: formatFullAddress(profile),
        alamat_wilayah: formatRegionAddress(profile.alamat_wilayah),
        alamat: profile.alamat,
        rt: profile.rt,
        rw: profile.rw,
        dusun: profile.dusun,
        nomor_telepon: profile.nomor_telepon,
        email: profile.email,
        tanggal_pindah: profile.tanggal_pindah,
        tanggal_meninggal: profile.tanggal_meninggal,
      };
      const addressKeys = new Set(["alamat_wilayah", "alamat", "rt", "rw", "dusun"]);
      let addressAdded = false;
      const items: [string, unknown][] = hasTemplateResidentConfig
        ? configuredResidentFields.flatMap((field): [string, unknown][] => {
            if (addressKeys.has(field.key)) {
              if (addressAdded) return [];
              addressAdded = true;
              return [["Alamat lengkap", profileValues.alamat_lengkap]];
            }
            return [[field.label, profileValues[field.key]]];
          })
        : fallbackItems as [string, unknown][];
      return <div className={styles.identityCard}>
        <div className={styles.identityCardHead}><ShieldCheck size={20} /><div><strong>Identitas penduduk terverifikasi</strong><small>Data terpilih dibaca otomatis dari database penduduk desa dan tidak perlu diketik ulang.</small></div></div>
        {items.length ? (
          <div className={styles.identityGrid}>{items.map(([label, value]) => <div key={String(label)}><small>{String(label)}</small><strong>{value ? displayAnswer(value) : "Belum tersedia"}</strong></div>)}</div>
        ) : <div className={styles.noticeText}><Info size={16} /> Template ini belum memilih field kependudukan standar. Perangkat desa dapat mengaktifkan field yang diperlukan pada Master Template.</div>}
      </div>;
    }
    const fields = basicFields;
    const addressKeys = new Set(["alamat_wilayah", "alamat", "rt", "rw", "dusun"]);
    const firstAddressKey = fields.find((field) => addressKeys.has(field.key))?.key;
    const regionField = fields.find((field) => field.key === "alamat_wilayah");
    const streetField = fields.find((field) => field.key === "alamat");
    return <div className={styles.formGrid}>
      {fields.map((field) => {
        if (addressKeys.has(field.key)) {
          if (field.key !== firstAddressKey) return null;
          return <div className={styles.field + " " + styles.fieldWide} key="alamat-lengkap">
            <AlamatLengkapField
              regionValue={parseRegionAddress(applicant.alamat_wilayah)}
              onRegionChange={(next) => setApplicantValue("alamat_wilayah", serializeRegionAddress(next))}
              streetValue={applicant.alamat || ""} onStreetChange={(next) => setApplicantValue("alamat", next)}
              rtValue={applicant.rt || ""} onRtChange={(next) => setApplicantValue("rt", next)}
              rwValue={applicant.rw || ""} onRwChange={(next) => setApplicantValue("rw", next)}
              dusunValue={applicant.dusun || ""} onDusunChange={(next) => setApplicantValue("dusun", next)}
              showStreet={Boolean(streetField)} showRt={fields.some((item) => item.key === "rt")}
              showRw={fields.some((item) => item.key === "rw")} showDusun={fields.some((item) => item.key === "dusun")}
              required={regionField?.required === true} streetRequired={streetField?.required === true}
            />
          </div>;
        }
        return <Field
          key={field.key}
          label={field.label}
          value={applicant[field.key] || ""}
          onChange={(value) => setApplicantValue(field.key, ["nik", "nik_wali", "nomor_kartu_keluarga", "nomor_kk_wali"].includes(field.key) ? value.replace(/\D/g, "").slice(0, 16) : value)}
          required={field.required}
          type={"type" in field && field.type === "scroll_select" ? "select" : field.key === "nomor_telepon" ? "tel" : field.key === "email" ? "email" : ("type" in field ? field.type || "text" : "text")}
          options={"options" in field && Array.isArray(field.options) ? [...field.options] : undefined}
          hint={"hint" in field ? field.hint : undefined}
          maxLength={["nik", "nik_wali", "nomor_kartu_keluarga", "nomor_kk_wali"].includes(field.key) ? 16 : undefined}
          inputMode={["nik", "nik_wali", "nomor_kartu_keluarga", "nomor_kk_wali"].includes(field.key) ? "numeric" : field.key === "nomor_telepon" ? "tel" : undefined}
        />;
      })}
    </div>;
  }

  function renderCustomField(field: CustomField) {
    const type = String(field.tipe_input || "text").toLowerCase();
    const required = field.wajib_diisi;
    const placeholder = typeof field.aturan_validasi?.placeholder === "string" ? field.aturan_validasi.placeholder : undefined;
    const isAddressField = type.includes("address") || type.includes("alamat") || type.includes("wilayah");
    const value = answers[field.nama_kolom] ?? (isAddressField
      ? null
      : typeof field.nilai_bawaan === "string" ? field.nilai_bawaan : "");
    const options = Array.isArray(field.pilihan) ? field.pilihan.map(formatOption).filter(Boolean) : [];
    if(type==="date" || type==="time"){
      const current=String(value??"");
      return <label key={field.id} className={styles.field}>
        {field.label_kolom}{field.wajib_diisi && " *"}
        <input lang="id-ID" type={type} required={field.wajib_diisi} value={current}
          onChange={event=>{const next=event.target.value; setAnswerValue(field.nama_kolom,next);}} />
        <small>{type==="date"?"DD/MM/YYYY":"HH:mm (24 jam)"}{current && " · "+displayAnswer(current)}</small>
        {field.petunjuk && <small>{field.petunjuk}</small>}
      </label>;
    }
    if(type==="unggah"){
      const link=uploadLink(field,activeService?.persyaratan??[]);
      return <label key={field.id} className={styles.field}>
        {field.label_kolom}{field.wajib_diisi && " *"}
        {link?<><input type="file" accept={(activeService?.persyaratan?.find(r=>r.id===link.id)?.format_diizinkan??["pdf","jpg","jpeg","png"]).map(x=>"."+x).join(",")}
          onChange={event=>{const file=event.target.files?.[0]??null;setFiles(prev=>({...prev,[link.id]:file}));}}/>
          <small>{files[link.id]?.name??"Berkas ini juga digunakan untuk lampiran."}</small></>:<small role="alert">Hubungan lampiran belum dikonfigurasi oleh petugas.</small>}
      </label>;
    }
    if (isAddressField) {
      const addressValue = value && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown>
        : { alamat_wilayah: parseRegionAddress(value) };
      const updateAddress = (patch: Record<string, unknown>) => {
        const next = { ...addressValue, ...patch };
        next.alamat_lengkap = formatFullAddress(next);
        setAnswerValue(field.nama_kolom, next);
      };
      return <div className={styles.field + " " + styles.fieldWide} key={field.id}>
        <AlamatLengkapField
          label={field.label_kolom}
          regionValue={parseRegionAddress(addressValue.alamat_wilayah ?? value)}
          onRegionChange={(next) => updateAddress({ alamat_wilayah: next })}
          streetValue={String(addressValue.alamat ?? "")} onStreetChange={(next) => updateAddress({ alamat: next })}
          rtValue={String(addressValue.rt ?? "")} onRtChange={(next) => updateAddress({ rt: next })}
          rwValue={String(addressValue.rw ?? "")} onRwChange={(next) => updateAddress({ rw: next })}
          dusunValue={String(addressValue.dusun ?? "")} onDusunChange={(next) => updateAddress({ dusun: next })}
          required={required} streetRequired={false}
        />
        {field.petunjuk && <small>{field.petunjuk}</small>}
      </div>;
    }
    const templateType = String(field.aturan_validasi?.template_type || "");
    if (type.includes("pilihan") && templateType === "checkbox_group") {
      const selected = Array.isArray(value) ? value.map(String) : [];
      return <div className={styles.field} key={field.id} role="group" aria-label={field.label_kolom}>
        <span>{field.label_kolom}{required && <i> *</i>}</span>
        <div className={styles.formGrid}>
          {options.map((option) => <label className={styles.checkField} key={option}>
            <input type="checkbox" checked={selected.includes(option)} onChange={(event) => setAnswerValue(
              field.nama_kolom,
              event.target.checked ? [...selected, option] : selected.filter((item) => item !== option),
            )} />
            <span><strong>{option}</strong></span>
          </label>)}
        </div>
        {field.petunjuk && <small>{field.petunjuk}</small>}
      </div>;
    }
    if (type.includes("pilihan") && templateType === "radio_check") {
      return <div className={styles.field} key={field.id} role="group" aria-label={field.label_kolom}>
        <span>{field.label_kolom}{required && <i> *</i>}</span>
        <div className={styles.formGrid}>
          {options.map((option) => <label className={styles.checkField} key={option}>
            <input type="radio" name={"field-" + field.id} value={option} checked={String(value ?? "") === option} onChange={() => setAnswerValue(field.nama_kolom, option)} />
            <span><strong>{option}</strong></span>
          </label>)}
        </div>
        {field.petunjuk && <small>{field.petunjuk}</small>}
      </div>;
    }
    if (type.includes("select") || type.includes("pilihan")) {
      return <Field key={field.id} label={field.label_kolom} value={String(value)} onChange={(next) => setAnswerValue(field.nama_kolom, next)} required={required} type="select" options={options} hint={field.petunjuk} />;
    }
    if (type.includes("textarea") || type.includes("paragraf") || type.includes("area_teks")) {
      const templateHint = field.petunjuk;
      return <Field key={field.id} label={field.label_kolom} value={String(value)} onChange={(next) => setAnswerValue(field.nama_kolom, next)} required={required} type="textarea" hint={templateHint} placeholder={placeholder} />;
    }
    if (type.includes("date") || type.includes("tanggal")) {
      return <Field key={field.id} label={field.label_kolom} value={String(value)} onChange={(next) => setAnswerValue(field.nama_kolom, next)} required={required} type="date" hint={field.petunjuk} />;
    }
    if (type.includes("number") || type.includes("angka")) {
      const { min, max, step } = numericFieldConstraints(field);
      return <Field key={field.id} label={field.label_kolom} value={String(value)} onChange={(next) => setAnswerValue(field.nama_kolom, next)} required={required} type="number" hint={field.petunjuk}
        placeholder={placeholder} inputMode="decimal" min={min} max={max} step={step ?? "any"} />;
    }
    if (type==="centang" || type.includes("checkbox") || type.includes("boolean")) {
      return <label className={styles.checkField} key={field.id}><input type="checkbox" checked={value === true || value === "true"} onChange={(event) => setAnswerValue(field.nama_kolom, event.target.checked)} /> <span><strong>{field.label_kolom}{required ? " *" : ""}</strong>{field.petunjuk && <small>{field.petunjuk}</small>}</span></label>;
    }
    return <Field key={field.id} label={field.label_kolom} value={String(value)} onChange={(next) => setAnswerValue(field.nama_kolom, next)} required={required} hint={field.petunjuk} placeholder={placeholder} />;
  }

  function fieldSummary(field: CustomField) {
    if(field.tipe_input==="unggah")return files[String(field.aturan_validasi?.persyaratan_id)]?.name??"—";
    const value = answers[field.nama_kolom];
    if (value === true) return "Ya";
    if (value === false) return "Tidak";
    if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
    if (field.tipe_input.toLowerCase().includes("address") || field.tipe_input.toLowerCase().includes("alamat") || field.tipe_input.toLowerCase().includes("wilayah")) {
      return formatFullAddress(value) || "—";
    }
    return displayAnswer(value);
  }

  const categories = CATEGORY_OPTIONS;

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link href="/" className={styles.backToSite}><ArrowLeft size={15} /> Kembali ke website desa</Link>
        <span className={styles.portalLabel}>PORTAL PELAYANAN MASYARAKAT</span>
        <div className={styles.topActions}>
          <span className={styles.officeHours}><Clock3 size={15} /> Jam layanan mengikuti jadwal resmi kantor desa</span>
          {user ? (
            <button className={styles.accountButton} type="button" onClick={() => void signOut()}><UserRound size={16} /> {user.email || "Akun warga"} <LogOut size={15} /></button>
          ) : (
            <button className={styles.loginButton} type="button" onClick={() => { setAuthOpen(true); setAuthError(""); setAuthMessage(""); }}><KeyRound size={16} /> Masuk warga</button>
          )}
        </div>
      </div>

      <section className={styles.hero}>
        <div className={styles.heroPattern} aria-hidden="true" />
        <div className={styles.heroContent}>
          <div className={styles.heroEyebrow}><Sparkles size={15} /> PELAYANAN DIGITAL DESA</div>
          <h1>Urus keperluan desa,<br /><em>lebih mudah dari rumah.</em></h1>
          <p>Pilih layanan, isi formulir, kirim berkas, dan pantau proses permohonan Anda secara mandiri. Setiap warga hanya dapat melihat permohonan yang terkait dengan akunnya sendiri.</p>
          <div className={styles.heroButtons}>
            <a href="#katalog" className={styles.primaryCta}>Lihat layanan <ArrowRight size={17} /></a>
            <a href="#permohonan-saya" className={styles.secondaryCta}><FileClock size={17} /> Permohonan saya</a>
          </div>
          <div className={styles.heroTrust}><ShieldCheck size={16} /> Data pengajuan dikirim melalui kanal resmi Pemerintah Desa Sukarami.</div>
        </div>
        <div className={styles.heroIllustration} aria-hidden="true">
          <div className={styles.heroCircle}><Landmark size={78} strokeWidth={1.1} /></div>
          <div className={styles.heroDoc}><FileCheck2 size={25} /><span><b>Pengajuan online</b><small>Langkah demi langkah</small></span><CheckCircle2 size={19} /></div>
          <div className={styles.heroChip}><LockKeyhole size={15} /> Akses pribadi warga</div>
        </div>
      </section>

      <section className={styles.stepsStrip} aria-label="Cara menggunakan portal">
        <div><span>01</span><b>Pilih layanan</b><small>Temukan kebutuhan Anda</small></div>
        <ArrowRight className={styles.stripArrow} size={18} />
        <div><span>02</span><b>Isi formulir</b><small>Lengkapi data dan berkas</small></div>
        <ArrowRight className={styles.stripArrow} size={18} />
        <div><span>03</span><b>Kirim pengajuan</b><small>Diterima antrean perangkat</small></div>
        <ArrowRight className={styles.stripArrow} size={18} />
        <div><span>04</span><b>Pantau status</b><small>Periksa dari akun Anda</small></div>
      </section>

      <section className={styles.catalogSection} id="katalog">
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow}>KATALOG PELAYANAN</span><h2>Layanan untuk warga</h2><p>Daftar ini mengikuti layanan yang diaktifkan dan dibuka untuk pengajuan daring oleh perangkat desa.</p></div>
          <div className={styles.searchBox}><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama layanan..." aria-label="Cari layanan" /></div>
        </div>

        {catalogLoading ? (
          <div className={styles.loadingState}><RefreshCw className={styles.spin} size={20} /> Memuat katalog layanan dari dashboard perangkat...</div>
        ) : catalogError ? (
          <div className={styles.emptyState}><Info size={24} /><strong>Katalog belum tersedia</strong><p>{catalogError} Pastikan migration Portal Pelayanan sudah diterapkan setelah ditinjau.</p></div>
        ) : filteredServices.length ? (
          <div>{Array.from(new Set(filteredServices.map(service => service.kelompok_layanan))).map(name => <section key={name}>
            <h3>{name}</h3><div className={styles.serviceGrid}>
            {filteredServices.filter(service => service.kelompok_layanan === name).map(service => {
              return <article className={styles.serviceCard} key={service.id}>
                <div className={styles.cardTop}><span className={styles.serviceIcon}>{service.kategori_ikon}</span><span className={styles.serviceCode} style={{color:service.kategori_warna}}>{service.kelompok_layanan}</span></div>
                <h3>{service.nama_layanan}</h3>
                <p>{service.deskripsi || "Layanan administrasi desa yang dapat diajukan secara daring melalui portal ini."}</p>
                <div className={styles.cardMeta}><span><Clock3 size={14} /> Estimasi {service.estimasi_hari_kerja} hari kerja</span><span><Paperclip size={14} /> {service.persyaratan.length} persyaratan</span>{Boolean(service.dokumen_akan_diterbitkan?.length) && <span><FileCheck2 size={14} /> {service.dokumen_akan_diterbitkan?.length} surat keluaran</span>}</div>
                <button type="button" className={styles.cardAction} onClick={() => openService(service)}>Ajukan sekarang <ArrowRight size={16} /></button>
              </article>;
            })}</div></section>)}
          </div>
        ) : (
          <div className={styles.emptyState}><Search size={23} /><strong>Layanan tidak ditemukan</strong><p>Coba kata kunci yang berbeda.</p></div>
        )}
      </section>

      <section className={styles.personalSection} id="permohonan-saya">
        <div className={styles.personalHeader}>
          <div><span className={styles.eyebrow}>RUANG PRIBADI WARGA</span><h2>Permohonan saya</h2><p>Hanya pengajuan yang dibuat oleh akun ini atau yang tertaut pada identitas penduduk Anda yang akan ditampilkan.</p></div>
          {user && <button type="button" className={styles.refreshButton} onClick={() => void loadPrivate()} disabled={privateLoading}><RefreshCw size={16} className={privateLoading ? styles.spin : ""} /> Perbarui</button>}
        </div>
        {!user ? (
          <div className={styles.privatePrompt}><div className={styles.privatePromptIcon}><LockKeyhole size={24} /></div><div><strong>Masuk untuk melihat permohonan pribadi</strong><p>Daftar permohonan, berkas, dan perkembangan layanan tidak dapat dilihat oleh akun warga lain.</p></div><button type="button" onClick={() => setAuthOpen(true)}>Masuk warga <ArrowRight size={16} /></button></div>
        ) : privateLoading ? (
          <div className={styles.loadingState}><RefreshCw className={styles.spin} size={20} /> Memuat data pribadi...</div>
        ) : (
          <>
            <div className={styles.linkStatus}>
              <span className={identity?.tertaut ? styles.linkedIcon : styles.unlinkedIcon}>{identity?.tertaut ? <BadgeCheck size={19} /> : <Info size={19} />}</span>
              <div className={styles.linkStatusCopy}>
                <strong>{identity?.tertaut ? "Akun tertaut dengan data penduduk" : identity?.status_pengaitan === "menunggu" ? "Pengaitan identitas menunggu verifikasi" : "Akun belum tertaut dengan data penduduk desa"}</strong>
                <small>{identity?.tertaut ? "Permohonan yang tercatat atas identitas penduduk Anda juga akan ditampilkan." : identity?.status_pengaitan === "menunggu" ? "Petugas perlu mencocokkan identitas Anda secara langsung sebelum akses data penduduk dibuka." : "Anda tetap dapat mengajukan sebagai warga luar desa atau wali bayi. Untuk jalur warga terdaftar, ajukan pengaitan identitas atau datang ke kantor desa."}</small>
                {!identity?.tertaut && identity?.status_pengaitan !== "menunggu" && <button type="button" className={styles.linkRequestButton} onClick={() => { setLinkOpen(true); setLinkError(""); setLinkNotice(""); }}>Ajukan pengaitan identitas <ArrowRight size={15} /></button>}
              </div>
            </div>
            {requests.length ? (
              <div className={styles.requestList}>
                {requests.map((request) => {
                  const expanded = expandedRequest === request.id;
                  const applicantName = String(request.data_pemohon?.nama_lengkap || request.data_pemohon?.nama_wali || "Pemohon terdaftar");
                  return <article className={styles.requestCard} key={request.id}>
                    <button type="button" className={styles.requestMain} onClick={() => setExpandedRequest(expanded ? null : request.id)} aria-expanded={expanded}>
                      <span className={styles.requestIcon}><FileText size={20} /></span>
                      <span className={styles.requestCopy}><strong>{request.nama_layanan}</strong><small>{request.kode_permohonan} · {applicantName} · {dateText(request.tanggal_pengajuan)}</small></span>
                      <span className={styles.statusPill + " " + styles["status_" + request.status_permohonan]}>{STATUS_LABEL[request.status_permohonan] || request.status_permohonan}</span>
                      <ChevronDown size={18} className={expanded ? styles.chevronOpen : ""} />
                    </button>
                    {expanded && <div className={styles.requestDetail}>
                      <div className={styles.requestSummary}><div><small>Nomor registrasi</small><b>{request.kode_permohonan}</b></div><div><small>Tanggal masuk</small><b>{dateText(request.tanggal_pengajuan, true)}</b></div><div><small>Perkiraan layanan</small><b>{STATUS_LABEL[request.status_permohonan] || request.status_permohonan}</b></div></div>
                      <p className={styles.statusDescription}>{statusDescription(request.status_permohonan)}</p>
                      {request.tanggapan_terakhir && <div className={styles.staffResponse}><strong>Catatan petugas</strong><p>{request.tanggapan_terakhir}</p></div>}
                      {request.catatan_pemohon && <div className={styles.staffResponse}><strong>Catatan saat pengajuan</strong><p>{request.catatan_pemohon}</p></div>}
                      {Object.entries(request.jawaban_formulir??{}).map(([key,value])=>{
                        const field=services.find(s=>s.id===request.jenis_layanan_id)?.kolom_formulir.find(f=>f.nama_kolom===key);
                        if(key==="data_pemohon_portal")return null;
                        return <p key={key}>{field?.label_kolom??key.replace(/^custom_|^party_(party_)?[a-f0-9]{32}_/,"").replaceAll("_"," ")} · {displayAnswer(value)}</p>;
                      })}
                      {request.riwayat?.length > 0 && <div className={styles.timeline}><strong>Riwayat proses</strong>{request.riwayat.map((item, i) => <div key={item.status_baru + item.diubah_pada} className={styles.timelineItem}><i className={i === request.riwayat.length - 1 ? styles.timelineCurrent : ""} /><span><b>{STATUS_LABEL[item.status_baru] || item.status_baru}</b><small>{dateText(item.diubah_pada, true)}</small></span></div>)}</div>}
                      {request.lampiran?.length > 0 && <div className={styles.attachments}><strong>Dokumen yang diterima</strong>{request.lampiran.map((file) => <span key={file.id}><Paperclip size={15} /> {file.nama_file} <small>{file.status_verifikasi === "valid" ? "Terverifikasi" : file.status_verifikasi === "tidak_valid" ? "Perlu diganti" : "Menunggu pemeriksaan"}</small></span>)}</div>}
                      {request.surat?.length > 0 && <div className={styles.attachments}><strong>Informasi surat</strong>{request.surat.map((letter) => <span key={letter.nomor_surat}><FileCheck2 size={15} /> {letter.nomor_surat} <small>{letter.status_tanda_tangan === "ditandatangani" ? "Ditandatangani" : letter.status_tanda_tangan === "dibatalkan" ? "Dibatalkan" : "Dalam proses"}</small>{letter.status_tanda_tangan === "ditandatangani" && <button type="button" className={styles.downloadLetter} onClick={() => void downloadLetter(letter.nomor_surat)}><Download size={14} /> Unduh surat</button>}</span>)}</div>}
                      {request.status_permohonan === "perlu_perbaikan" && <form className={styles.replyForm} onSubmit={(event) => { event.preventDefault(); void sendRevision(request.id); }}>
                        <label htmlFor={"reply-" + request.id}>Tanggapan / informasi perbaikan</label>
                        <textarea id={"reply-" + request.id} rows={3} value={replyDrafts[request.id] || ""} onChange={(event) => setReplyDrafts((current) => ({ ...current, [request.id]: event.target.value }))} placeholder="Tuliskan keterangan atau konfirmasi setelah memperbaiki berkas..." />
                        <button type="submit" disabled={sendingReply === request.id || !(replyDrafts[request.id] || "").trim()}>{sendingReply === request.id ? "Mengirim..." : "Kirim tanggapan"} <ArrowRight size={15} /></button>
                      </form>}
                    </div>}
                  </article>;
                })}
              </div>
            ) : (
              <div className={styles.emptyState}><FileClock size={25} /><strong>Belum ada permohonan</strong><p>Pengajuan yang Anda kirim dan permohonan yang sudah ditautkan ke identitas Anda akan muncul di sini.</p></div>
            )}
          </>
        )}
        {replyNotice && <p className={styles.inlineNotice}>{replyNotice}</p>}
      </section>

      <section className={styles.helpSection}>
        <div className={styles.helpIcon}><HeartHandshake size={27} /></div>
        <div><span className={styles.eyebrow}>BUTUH BANTUAN?</span><h2>Petugas desa siap membantu.</h2><p>Apabila akun belum tertaut, ada data yang perlu diperbaiki, atau Anda kesulitan menggunakan portal, silakan datang ke kantor Desa Sukarami melalui jam pelayanan resmi.</p></div>
        <Link href="/" className={styles.helpLink}>Website desa <ArrowRight size={16} /></Link>
      </section>

      {linkOpen && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !sendingLinkRequest) setLinkOpen(false); }}>
        <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="link-title">
          <button type="button" className={styles.modalClose} aria-label="Tutup" onClick={() => setLinkOpen(false)} disabled={sendingLinkRequest}><X size={19} /></button>
          <div className={styles.modalIcon}><ShieldCheck size={24} /></div>
          <span className={styles.eyebrow}>VERIFIKASI IDENTITAS</span>
          <h2 id="link-title">Tautkan akun dengan data penduduk</h2>
          <p>Masukkan NIK dan nomor KK milik Anda. Permintaan yang cocok masuk ke antrean petugas. Akun tidak langsung memperoleh akses; petugas harus mencocokkan dokumen asli terlebih dahulu.</p>
          <form className={styles.authForm} onSubmit={requestIdentityLink}>
            <label>NIK (16 digit)</label>
            <input inputMode="numeric" autoComplete="off" maxLength={16} required value={linkNik} onChange={(event) => setLinkNik(event.target.value.replace(/\D/g, "").slice(0, 16))} placeholder="Masukkan NIK Anda" />
            <small>Rekomendasi untuk NIK yang diterbitkan di Kecamatan Sekayu: enam digit awal {DEFAULT_BANDAR_JAYA_NIK_PREFIX}. NIK dari daerah lain tetap masukkan sesuai KTP-el.</small>
            <label>Nomor Kartu Keluarga (16 digit)</label>
            <input inputMode="numeric" autoComplete="off" maxLength={16} required value={linkKk} onChange={(event) => setLinkKk(event.target.value.replace(/\D/g, "").slice(0, 16))} placeholder="Masukkan nomor KK Anda" />
            <small>Rekomendasi enam digit awal KK yang diterbitkan di Kecamatan Sekayu: {DEFAULT_BANDAR_JAYA_NIK_PREFIX}. Salin seluruh nomor sesuai dokumen KK.</small>
            <button type="submit" disabled={sendingLinkRequest}>{sendingLinkRequest ? "Mengirim permintaan..." : "Kirim untuk verifikasi"} <ArrowRight size={16} /></button>
          </form>
          {linkNotice && <div className={styles.successMessage}><CheckCircle2 size={17} /> {linkNotice}</div>}
          {linkError && <div className={styles.errorMessage}>{linkError}</div>}
          <div className={styles.modalFootnote}><LockKeyhole size={13} /> Jangan gunakan NIK atau KK milik orang lain. Persetujuan tetap dilakukan petugas desa.</div>
          <div className={styles.modalActions}><button type="button" className={styles.secondaryButton} onClick={() => setLinkOpen(false)} disabled={sendingLinkRequest}>Tutup</button></div>
        </section>
      </div>}
      {authOpen && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
        <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="auth-title">
          <button type="button" className={styles.modalClose} aria-label="Tutup" onClick={() => setAuthOpen(false)}><X size={19} /></button>
          <div className={styles.modalIcon}><Mail size={24} /></div>
          <span className={styles.eyebrow}>AKSES PRIBADI WARGA</span>
          <h2 id="auth-title">Masuk ke portal</h2>
          <p>Warga Sukarami dapat masuk dengan NIK dan password setelah aktivasi di kantor desa. Warga luar desa atau akun lama dapat memakai email.</p>
          <div className={styles.authForm}><button type="button" onClick={()=>{setAuthMode(authMode === "nik" ? "email" : "nik");setAuthError("");setLoginPassword("");}}>{authMode === "nik" ? "Gunakan email" : "Gunakan NIK"}</button></div>
          <form onSubmit={sendMagicLink} className={styles.authForm}>
            {authMode === "nik" ? <><label>NIK</label><input required inputMode="numeric" pattern="[0-9]{16}" maxLength={16} value={loginNik} onChange={e=>setLoginNik(e.target.value.replace(/\D/g,""))} autoComplete="username"/><label>Password</label><input required type="password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} autoComplete="current-password"/></> : <><label>Email aktif</label><input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@email.com" autoComplete="email" /></>}
            <button type="submit" disabled={sendingMagicLink}>{sendingMagicLink ? "Memproses..." : authMode === "nik" ? "Masuk" : "Kirim tautan masuk"} <ArrowRight size={16} /></button>
          </form>
          {authMessage && <div className={styles.successMessage}><CheckCircle2 size={17} /> {authMessage}</div>}
          {authError && <div className={styles.errorMessage}>{authError}</div>}
          <small className={styles.modalFootnote}><LockKeyhole size={13} /> Jangan bagikan tautan masuk kepada orang lain.</small>
        </section>
      </div>}

      {termsOpen && activeService && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setTermsOpen(false); }}>
        <section className={styles.modal + " " + styles.termsModal} role="dialog" aria-modal="true" aria-labelledby="terms-title">
          <button type="button" className={styles.modalClose} aria-label="Tutup" onClick={() => setTermsOpen(false)}><X size={19} /></button>
          <div className={styles.modalIcon}><FileCheck2 size={24} /></div>
          <span className={styles.eyebrow}>SEBELUM MENGAJUKAN</span>
          <h2 id="terms-title">{activeService.nama_layanan}</h2>
          <p>{activeService.deskripsi || "Lengkapi informasi dan persyaratan yang diminta agar perangkat desa dapat memeriksa permohonan Anda."}</p>
          <div className={styles.termsMeta}><span><Clock3 size={15} /> Estimasi {activeService.estimasi_hari_kerja} hari kerja</span><span><Paperclip size={15} /> {activeService.persyaratan.length} persyaratan</span></div>
          {activeService.dokumen_akan_diterbitkan?.length ? (
            <section className={styles.outputDocuments} aria-label="Dokumen yang akan diterbitkan">
              <div className={styles.outputDocumentsHeader}>
                <span><FileCheck2 size={16} /><strong>Dokumen yang akan diterbitkan</strong></span>
                <small>{activeService.dokumen_akan_diterbitkan.length} dokumen dalam satu permohonan</small>
              </div>
              <div className={styles.outputDocumentsList}>
                {activeService.dokumen_akan_diterbitkan.map((document, index) => (
                  <article key={document.id}>
                    <span className={styles.outputDocumentNumber}>{String(index + 1).padStart(2, "0")}</span>
                    <span className={styles.outputDocumentCopy}>
                      <strong>{document.nama_templat}</strong>
                      <small>{document.kode_templat} · {document.wajib ? "Dokumen wajib" : "Dokumen opsional"} · Versi {document.nomor_versi}</small>
                    </span>
                    <CheckCircle2 size={17} />
                  </article>
                ))}
              </div>
              <p>Anda cukup mengirim satu permohonan. Semua dokumen pada paket ini akan disiapkan dari data formulir yang sama, tanpa membuat pengajuan berulang.</p>
            </section>
          ) : null}
          <h3>Dokumen yang perlu disiapkan</h3>
          {activeService.persyaratan.length ? <ul className={styles.requirementList}>{activeService.persyaratan.map((item) => <li key={item.id}><Check size={15} /><span><b>{item.nama_persyaratan}</b><small>{item.wajib ? "Wajib" : "Kondisional"} · Format {item.format_diizinkan.join(", ").toUpperCase()} · Maks. {item.ukuran_maksimum_mb} MB</small>{item.uraian && <small>{item.uraian}</small>}</span></li>)}</ul> : <p className={styles.noticeText}>Belum ada persyaratan khusus yang dikonfigurasi. Perangkat desa dapat meminta dokumen tambahan saat pemeriksaan.</p>}
          <div className={styles.termsNotice}><Info size={17} /><span>Pengiriman akan tercatat dengan akun Anda. Status permohonan dan dokumen hanya dapat dilihat oleh akun yang terkait dengan pemohon.</span></div>
          <div className={styles.modalActions}><button className={styles.secondaryButton} type="button" onClick={() => setTermsOpen(false)}>Kembali</button><button className={styles.primaryButton} type="button" onClick={beginWizard}>Saya mengerti, lanjutkan <ArrowRight size={16} /></button></div>
        </section>
      </div>}

      {wizardOpen && activeService && <div className={styles.wizardBackdrop} role="presentation">
        <section className={styles.wizard} role="dialog" aria-modal="true" aria-labelledby="wizard-title">
          <header className={styles.wizardHeader}>
            <div><span className={styles.eyebrow}>FORMULIR PENGAJUAN</span><h2 id="wizard-title">{activeService.nama_layanan}</h2></div>
            <button type="button" className={styles.modalClose} aria-label="Tutup formulir" onClick={() => setWizardOpen(false)}><X size={19} /></button>
          </header>
          <div className={styles.progressArea}><div className={styles.progressTop}><span>Langkah {step + 1} dari 4</span><b>{progress}%</b></div><div className={styles.progressTrack}><span style={{ width: progress + "%" }} /></div>
            <div className={styles.stepLabels}>{["Kependudukan", "Data pemohon", "Detail layanan", "Review"].map((label, i) => <span key={label} className={i <= step ? styles.stepActive : ""}>{label}</span>)}</div>
          </div>
          <div className={styles.wizardBody}>
            {step === 0 && <div className={styles.wizardStep}>
              <span className={styles.eyebrow}>LANGKAH 1</span><h3>Bagaimana status kependudukan Anda?</h3><p>Pilihan ini membantu sistem menghubungkan pengajuan dengan data yang tepat.</p>
              <div className={styles.categoryGrid}>
                {categories.map((option) => {
                  const Icon = option.icon;
                  const disabled = option.id === "NIK_DESA" && !identity?.tertaut;
                  return <button type="button" key={option.id} disabled={disabled} className={styles.categoryCard + (category === option.id ? " " + styles.categorySelected : "")} onClick={() => chooseCategory(option.id)}>
                    <span className={styles.categoryIcon}><Icon size={24} /></span><span><strong>{option.title}</strong><small>{option.description}</small>{disabled && <em>Akun belum tertaut dengan data penduduk</em>}</span>{category === option.id && <CheckCircle2 size={20} />}
                  </button>;
                })}
              </div>
              {!identity?.tertaut && <div className={styles.noticeText}><Info size={16} /> Untuk menggunakan jalur warga terdaftar, akun harus lebih dahulu diverifikasi dan ditautkan oleh petugas desa ke data penduduk. Jangan memasukkan NIK orang lain.</div>}
            </div>}
            {step === 1 && <div className={styles.wizardStep}>
              <span className={styles.eyebrow}>LANGKAH 2</span><h3>Periksa data pemohon</h3><p>{category === "NIK_DESA" ? "Informasi berikut diambil dari master penduduk desa." : "Masukkan data sesuai dokumen resmi. Petugas akan memeriksa kembali sebelum memproses surat."}</p>
              {renderApplicantFields()}
              {category !== "NIK_DESA" && <div className={styles.formFootnote}><ShieldCheck size={16} /> Data warga luar desa atau bayi disimpan sebagai snapshot permohonan, bukan otomatis dimasukkan ke data induk penduduk desa.</div>}
            </div>}
            {step === 2 && activeService && <div className={styles.wizardStep}>
              <span className={styles.eyebrow}>LANGKAH 3</span><h3>Detail keperluan dan dokumen</h3><p>Kolom khusus di bawah mengikuti konfigurasi formulir layanan yang dibuat perangkat desa.</p>
              {activeService.dokumen_akan_diterbitkan?.length ? (
                <section className={styles.outputDocumentsCompact}>
                  <div><FileCheck2 size={16} /><strong>Paket dokumen keluaran</strong><small>{activeService.dokumen_akan_diterbitkan.length} surat akan disiapkan dari satu permohonan ini</small></div>
                  <ol>
                    {activeService.dokumen_akan_diterbitkan.map((document) => (
                      <li key={document.id}><span>{document.nama_templat}</span><small>{document.wajib ? "Wajib" : "Opsional"}</small></li>
                    ))}
                  </ol>
                  <p>Isian yang sama pada beberapa template digunakan bersama. Setiap surat tetap dibuat sebagai draft tersendiri untuk diperiksa perangkat desa.</p>
                </section>
              ) : null}
              {activeService.kolom_formulir.length ? <div className={styles.formGrid}>{activeService.kolom_formulir.filter(f=>!pendingUpload||f.tipe_input==="unggah"&&!sentFiles.includes(String(f.aturan_validasi?.persyaratan_id))).map(renderCustomField)}</div> : <div className={styles.noticeText}><Info size={16} /> Belum ada kolom tambahan pada master formulir. Anda tetap dapat melanjutkan dengan persyaratan dan catatan permohonan.</div>}
              {activeService.persyaratan.length > 0 && <div className={styles.uploadSection}><h4>Unggah dokumen pendukung</h4><p>Unggah dokumen yang sudah disiapkan. Persyaratan kondisional dapat menyusul sesuai skenario dan arahan petugas.</p>
                {activeService.persyaratan.filter(r=>!sentFiles.includes(r.id)&&!activeService.kolom_formulir.some(f=>f.tipe_input==="unggah"&&f.aturan_validasi?.persyaratan_id===r.id)).map((requirement) => <div className={styles.uploadRow} key={requirement.id}>
                  <div className={styles.uploadCopy}><strong>{requirement.nama_persyaratan}</strong><small>{requirement.wajib ? "Persyaratan wajib" : "Persyaratan kondisional"} · {requirement.format_diizinkan.join(", ").toUpperCase()} · Maks. {requirement.ukuran_maksimum_mb} MB</small>{requirement.uraian && <small>{requirement.uraian}</small>}</div>
                  <label className={styles.fileButton}><UploadCloud size={17} /> {files[requirement.id]?.name || "Pilih file"}<input type="file" accept={requirement.format_diizinkan.map((v) => "." + v).join(",")} onChange={(event) => setFiles((current) => ({ ...current, [requirement.id]: event.target.files?.[0] || null }))} /></label>
                  {files[requirement.id] && <button type="button" aria-label={"Hapus " + requirement.nama_persyaratan} className={styles.removeFile} onClick={() => setFiles((current) => ({ ...current, [requirement.id]: null }))}><X size={15} /></button>}
                </div>)}
              </div>}
              <Field label="Keterangan tambahan (opsional)" type="textarea" value={applicantNote} onChange={setApplicantNote} placeholder="Tuliskan informasi lain yang perlu diketahui petugas..." />
            </div>}
            {step === 3 && <div className={styles.wizardStep}>
              <span className={styles.eyebrow}>LANGKAH 4</span><h3>Periksa sebelum dikirim</h3><p>Pastikan data sudah benar. Anda masih dapat kembali ke bagian mana pun untuk mengubah isian.</p>
              <div className={styles.reviewCard}><div className={styles.reviewHeading}><div><span>01</span><strong>Status kependudukan</strong></div><button type="button" onClick={() => setStep(0)}>Ubah data</button></div><p>{categories.find((item) => item.id === category)?.title || "Belum dipilih"}</p></div>
              <div className={styles.reviewCard}><div className={styles.reviewHeading}><div><span>02</span><strong>Data pemohon</strong></div><button type="button" onClick={() => setStep(1)}>Ubah data</button></div>
                {category === "NIK_DESA" ? <p>{profile?.nama_lengkap || "Identitas penduduk terverifikasi"}</p> : <div className={styles.reviewGrid}>{Object.entries(applicant).filter(([, value]) => value).map(([key, value]) => <div key={key}><small>{key.replaceAll("_", " ")}</small><b>{value}</b></div>)}</div>}
              </div>
              <div className={styles.reviewCard}><div className={styles.reviewHeading}><div><span>03</span><strong>Detail layanan dan lampiran</strong></div><button type="button" onClick={() => setStep(2)}>Ubah data</button></div>
                <div className={styles.reviewGrid}>{activeService?.kolom_formulir.filter((field) => answers[field.nama_kolom] !== undefined).map((field) => <div key={field.id}><small>{field.label_kolom}</small><b>{fieldSummary(field)}</b></div>)}</div>
                {activeService?.persyaratan.filter((requirement) => files[requirement.id]).map((requirement) => <p className={styles.reviewFile} key={requirement.id}><Paperclip size={15} /> {requirement.nama_persyaratan}: {files[requirement.id]?.name}</p>)}
                {applicantNote && <p className={styles.reviewNote}>{applicantNote}</p>}
              </div>
              <label className={styles.truthCheck}><input type="checkbox" checked={truthChecked} onChange={(event) => setTruthChecked(event.target.checked)} /><span>Saya menyatakan data dan dokumen yang saya kirim benar sesuai keadaan sebenarnya. Saya bersedia memperbaiki atau melengkapi berkas bila diminta petugas desa.</span></label>
            </div>}
            {submitError && <div className={styles.errorMessage}><Info size={16} /> {submitError}</div>}
          </div>
          <footer className={styles.wizardFooter}>
            <button type="button" className={styles.secondaryButton} onClick={() => step === 0 ? setWizardOpen(false) : setStep((current) => Math.max(0, current - 1))}>{step === 0 ? "Batal" : <><ArrowLeft size={16} /> Sebelumnya</>}</button>
            {step < 3 ? <button type="button" className={styles.primaryButton} onClick={nextStep}>{pendingUpload?"Tinjau dan coba lagi":"Lanjutkan"} <ArrowRight size={16} /></button> : <button type="button" className={styles.primaryButton} disabled={!truthChecked} onClick={() => { if (validateStep()) setConfirmOpen(true); }}>Kirim permohonan <ArrowRight size={16} /></button>}
          </footer>
        </section>
      </div>}

      {confirmOpen && activeService && <div className={styles.modalBackdrop + " " + styles.confirmBackdrop} role="presentation">
        <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <div className={styles.modalIcon}><ShieldCheck size={24} /></div><span className={styles.eyebrow}>KONFIRMASI AKHIR</span>
          <h2 id="confirm-title">Kirim permohonan sekarang?</h2>
          <p>Pengajuan <b>{activeService.nama_layanan}</b> akan masuk ke antrean pemeriksaan perangkat Desa Sukarami. {activeService.dokumen_akan_diterbitkan?.length ? "Satu permohonan ini akan diproses menjadi " + activeService.dokumen_akan_diterbitkan.length + " dokumen surat sesuai paket layanan." : ""} Setelah dikirim, nomor registrasi akan diberikan kepada Anda.</p>
          <div className={styles.termsNotice}><LockKeyhole size={17} /><span>Data dan status pengajuan ini hanya dapat dibaca oleh akun Anda dan petugas desa yang memiliki kewenangan.</span></div>
          {submitError && <div className={styles.errorMessage}><Info size={16} /> {submitError}</div>}
          <div className={styles.modalActions}><button className={styles.secondaryButton} type="button" disabled={submitting} onClick={() => setConfirmOpen(false)}>Periksa lagi</button><button className={styles.primaryButton} type="button" disabled={submitting} onClick={() => void submitApplication()}>{submitting ? "Mengirim..." : "Ya, kirim"} <ArrowRight size={16} /></button></div>
        </section>
      </div>}

      {ticket && <div className={styles.modalBackdrop + " " + styles.printBackdrop} role="presentation">
        <section className={styles.modal + " " + styles.successModal} role="dialog" aria-modal="true" aria-labelledby="ticket-title">
          <div className={styles.successIcon}><CheckCircle2 size={31} /></div><span className={styles.eyebrow}>PENGAJUAN TERCATAT</span>
          <h2 id="ticket-title">Terima kasih, permohonan terkirim.</h2>
          <p>Data Anda sudah masuk ke antrean Portal Pelayanan Desa Sukarami dan menunggu pemeriksaan perangkat desa.</p>
          <div className={styles.ticketCard}><small>KODE REGISTRASI</small><strong>{ticket.kode_permohonan}</strong><button type="button" onClick={() => void copyTicket(ticket.kode_permohonan)}><Copy size={15} /> Salin kode tiket</button></div>
          <div className={styles.ticketFacts}><div><small>Status awal</small><b>{STATUS_LABEL[ticket.status_permohonan] || ticket.status_permohonan}</b></div><div><small>Waktu pengajuan</small><b>{dateText(ticket.tanggal_pengajuan, true)}</b></div><div><small>Estimasi proses</small><b>{ticket.estimasi_hari_kerja} hari kerja</b></div></div>
          {ticket.uploadWarning?.length ? <div className={styles.errorMessage}>Beberapa file gagal diunggah: {ticket.uploadWarning.join(", ")}. Silakan hubungi petugas untuk mengirim ulang dokumen.</div> : null}
          <div className={styles.modalActions}><button className={styles.secondaryButton} type="button" onClick={() => window.print()}><FileText size={16} /> Cetak bukti</button><button className={styles.primaryButton} type="button" onClick={() => { setTicket(null); document.getElementById("permohonan-saya")?.scrollIntoView({ behavior: "smooth" }); }}>Lihat permohonan saya <ArrowRight size={16} /></button></div>
        </section>
      </div>}
    </main>
  );
}
