"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, Check, ChevronLeft, ChevronRight, LoaderCircle, Save,
  Volume2, VolumeX, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type NotificationConfig = {
  id: string;
  desa_id: string;
  kode_event: string;
  nama_event: string;
  deskripsi: string;
  kategori: string;
  aktif: boolean;
  tampilkan_dashboard: boolean;
  suara_aktif: boolean;
  prioritas: "normal" | "penting" | "mendesak";
  target_role_codes: string[];
  template_judul: string;
  template_pesan: string;
  template_suara: string;
};

type Props = { desaId: string };

const ROLE_OPTIONS = [
  { code: "administrator_platform", label: "Administrator System" },
  { code: "kepala_desa", label: "Kepala Desa" },
  { code: "sekretaris_desa", label: "Sekretaris Desa" },
  { code: "kasi_pemerintahan", label: "Kasi Pemerintahan" },
  { code: "kasi_kesejahteraan", label: "Kasi Kesejahteraan" },
  { code: "operator_desa", label: "Operator Desa" },
  { code: "petugas_pelayanan", label: "Petugas Pelayanan" },
  { code: "kaur_umum", label: "Kaur Umum" },
  { code: "kaur_keuangan", label: "Kaur Keuangan" },
];

const STEPS = [
  { label: "Pengaturan", helper: "Aktivitas, tampilan, dan suara" },
  { label: "Penerima", helper: "Pilih jabatan penerima" },
  { label: "Pesan", helper: "Atur judul dan kalimat notifikasi" },
];

function speakPreview(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "id-ID";
  utterance.rate = 0.96;
  utterance.pitch = 1;
  const voice = window.speechSynthesis.getVoices().find((item) =>
    item.lang.toLowerCase().startsWith("id"),
  );
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

function sampleTemplate(template: string) {
  return template.replace(/\{\{nama_penduduk\}\}/g, "Budi Santoso")
    .replace(/\{\{nama_pemohon\}\}/g, "Budi Santoso")
    .replace(/\{\{nama_lengkap\}\}/g, "Budi Santoso")
    .replace(/\{\{nama_layanan\}\}/g, "Surat Keterangan")
    .replace(/\{\{kode_permohonan\}\}/g, "BJ-20261130-62B211FF")
    .replace(/\{\{alamat_lengkap\}\}/g, "Dusun Melati, RT 02/RW 01")
    .replace(/\{\{alamat\}\}/g, "Dusun Melati")
    .replace(/\{\{rt\}\}/g, "02")
    .replace(/\{\{rw\}\}/g, "01")
    .replace(/\{\{dusun\}\}/g, "Melati")
    .replace(/\{\{[^}]+\}\}/g, "contoh");
}

export function NotificationSettingsManager({ desaId }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [configs, setConfigs] = useState<NotificationConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<NotificationConfig | null>(null);
  const [step, setStep] = useState(0);

  const load = useCallback(async () => {
    setError("");
    const { data, error: loadError } = await supabase
      .from("konfigurasi_notifikasi")
      .select("id,desa_id,kode_event,nama_event,deskripsi,kategori,aktif,tampilkan_dashboard,suara_aktif,prioritas,target_role_codes,template_judul,template_pesan,template_suara")
      .eq("desa_id", desaId)
      .order("kategori")
      .order("nama_event");
    if (loadError) setError(loadError.message);
    else setConfigs((data ?? []) as NotificationConfig[]);
    setLoading(false);
  }, [desaId, supabase]);

  useEffect(() => { void load(); }, [load]);

  const openEditor = (config: NotificationConfig) => {
    setDraft({ ...config, target_role_codes: [...(config.target_role_codes ?? [])] });
    setStep(0);
    setError("");
    setMessage("");
  };

  const closeEditor = () => {
    if (saving) return;
    setDraft(null);
    setStep(0);
    setError("");
  };

  const updateDraft = (patch: Partial<NotificationConfig>) => {
    setDraft((current) => current ? { ...current, ...patch } : current);
  };

  const toggleRole = (code: string, checked: boolean) => {
    setDraft((current) => {
      if (!current) return current;
      const roles = checked
        ? Array.from(new Set([...current.target_role_codes, code]))
        : current.target_role_codes.filter((item) => item !== code);
      return { ...current, target_role_codes: roles };
    });
  };

  const saveConfig = async () => {
    if (!draft) return;
    setSaving(true);
    setError("");
    setMessage("");
    const { error: saveError } = await supabase
      .from("konfigurasi_notifikasi")
      .update({
        aktif: draft.aktif,
        tampilkan_dashboard: draft.tampilkan_dashboard,
        suara_aktif: draft.suara_aktif,
        prioritas: draft.prioritas,
        target_role_codes: draft.target_role_codes,
        template_judul: draft.template_judul,
        template_pesan: draft.template_pesan,
        template_suara: draft.template_suara,
        diperbarui_pada: new Date().toISOString(),
      })
      .eq("id", draft.id)
      .eq("desa_id", desaId);

    if (saveError) {
      setError(saveError.message);
      setSaving(false);
      return;
    }

    setConfigs((current) => current.map((item) => item.id === draft.id ? draft : item));
    setMessage("Pengaturan “" + draft.nama_event + "” berhasil disimpan.");
    setDraft(null);
    setStep(0);
    setSaving(false);
  };

  const activeCount = configs.filter((config) => config.aktif).length;
  const visibleCount = configs.filter((config) => config.aktif && config.tampilkan_dashboard).length;
  const voiceCount = configs.filter((config) => config.aktif && config.tampilkan_dashboard && config.suara_aktif).length;
  const grouped = configs.reduce<Record<string, NotificationConfig[]>>((groups, config) => {
    const key = config.kategori || "lainnya";
    (groups[key] ??= []).push(config);
    return groups;
  }, {});

  return (
    <div className="bj-notification-settings">
      <div className="bj-notification-settings__top">
        <div>
          <span className="bj-eyebrow">PUSAT KENDALI</span>
          <h2>Pengaturan notifikasi</h2>
          <p>Pilih satu aktivitas untuk mengatur penerima, tampilan, dan suara.</p>
        </div>
        <button type="button" className="bj-button bj-button--outline" onClick={() => speakPreview("Ini adalah contoh suara notifikasi Dashboard Perangkat Desa Sukarami.")}>
          <Volume2 size={15} /> Uji suara
        </button>
      </div>

      <div className="bj-notification-settings__summary">
        <div><strong>{configs.length}</strong><span>Jenis aktivitas</span></div>
        <div><strong>{activeCount}</strong><span>Aktif</span></div>
        <div><strong>{visibleCount}</strong><span>Tampil di dashboard</span></div>
        <div><strong>{voiceCount}</strong><span>Dengan suara</span></div>
      </div>

      <div className="bj-notification-settings__hint">
        <Bell size={15} />
        <span>Suara yang diizinkan admin tetap perlu diaktifkan oleh masing-masing petugas melalui tombol suara di Pusat Notifikasi.</span>
      </div>

      {error && !draft && <div className="bj-form-message bj-form-message--error">{error}</div>}
      {message && <div className="bj-form-message bj-form-message--success"><Check size={15} /> {message}</div>}

      {loading ? (
        <div className="bj-loading"><LoaderCircle size={20} className="bj-spin" /> Memuat pengaturan...</div>
      ) : configs.length === 0 ? (
        <div className="bj-empty-state"><strong>Konfigurasi belum tersedia</strong><p>Konfigurasi notifikasi belum ditemukan untuk desa ini.</p></div>
      ) : (
        <div className="bj-notification-compact-list">
          {Object.entries(grouped).map(([category, items]) => (
            <section key={category} className="bj-notification-group">
              <div className="bj-notification-group__title">{category.replaceAll("_", " ")}</div>
              {items.map((config) => (
                <article className={"bj-notification-compact-row" + (!config.aktif ? " is-disabled" : "")} key={config.id}>
                  <span className="bj-notification-compact-row__icon"><Bell size={16} /></span>
                  <div className="bj-notification-compact-row__copy">
                    <strong title={config.nama_event}>{config.nama_event}</strong>
                    <small>{config.aktif ? (config.tampilkan_dashboard ? "Aktif · Tampil di dashboard" : "Aktif · Tidak ditampilkan") : "Nonaktif"}</small>
                  </div>
                  <span className={"bj-notification-compact-row__sound" + (config.aktif && config.suara_aktif ? " is-on" : "")} title={config.suara_aktif ? "Suara aktif" : "Suara nonaktif"}>
                    {config.suara_aktif ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  </span>
                  <button type="button" className="bj-notification-compact-row__edit" onClick={() => openEditor(config)}>
                    Atur <ChevronRight size={15} />
                  </button>
                </article>
              ))}
            </section>
          ))}
        </div>
      )}

      <details className="bj-notification-variables">
        <summary>Lihat variabel untuk pesan otomatis</summary>
        <p>Gunakan variabel ini pada judul, pesan layar, atau suara. Sistem mengisi variabel yang tersedia pada aktivitas terkait.</p>
        <div>
          <span><b>Identitas:</b> <code>{"{{nama_penduduk}}"}</code>, <code>{"{{nama_pemohon}}"}</code>, <code>{"{{nama_lengkap}}"}</code>, <code>{"{{nama_wali}}"}</code>, <code>{"{{nama_anak}}"}</code></span>
          <span><b>Alamat:</b> <code>{"{{alamat}}"}</code>, <code>{"{{alamat_lengkap}}"}</code>, <code>{"{{rt}}"}</code>, <code>{"{{rw}}"}</code>, <code>{"{{dusun}}"}</code>, <code>{"{{lokasi}}"}</code></span>
          <span><b>Aktivitas:</b> <code>{"{{kode_permohonan}}"}</code>, <code>{"{{nama_layanan}}"}</code>, <code>{"{{status_baru}}"}</code>, <code>{"{{kode_pengaduan}}"}</code>, <code>{"{{judul_pengaduan}}"}</code>, <code>{"{{nomor_surat}}"}</code>, <code>{"{{perihal}}"}</code>, <code>{"{{pengirim}}"}</code>, <code>{"{{instruksi}}"}</code></span>
          <small>NIK, nomor KK, telepon, email, dan tanggal lahir tidak disediakan sebagai variabel notifikasi.</small>
        </div>
      </details>

      {draft && (
        <div className="bj-notification-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}>
          <section className="bj-notification-editor" role="dialog" aria-modal="true" aria-labelledby="bj-notification-editor-title">
            <header className="bj-notification-editor__header">
              <div>
                <span className="bj-eyebrow">{draft.kategori.replaceAll("_", " ")} · ATUR AKTIVITAS</span>
                <h2 id="bj-notification-editor-title">{draft.nama_event}</h2>
                <p>{draft.deskripsi}</p>
              </div>
              <button type="button" className="bj-notification-editor__close" aria-label="Tutup pengaturan" onClick={closeEditor} disabled={saving}><X size={18} /></button>
            </header>

            <div className="bj-notification-editor__steps">
              {STEPS.map((item, index) => (
                <button type="button" key={item.label} className={index === step ? "is-active" : index < step ? "is-done" : ""} onClick={() => setStep(index)}>
                  <span>{index < step ? <Check size={13} /> : index + 1}</span>
                  <b>{item.label}</b>
                </button>
              ))}
            </div>

            <div className="bj-notification-editor__body">
              {step === 0 && (
                <div className="bj-notification-editor__step">
                  <h3>Kapan notifikasi ini digunakan?</h3>
                  <p>Atur apakah aktivitas ini diproses dan bagaimana tampil di dashboard.</p>
                  <label className="bj-notification-editor__switch">
                    <span><b>Aktifkan notifikasi</b><small>Matikan untuk menghentikan notifikasi jenis aktivitas ini.</small></span>
                    <input type="checkbox" checked={draft.aktif} onChange={(event) => updateDraft({ aktif: event.target.checked })} />
                  </label>
                  <label className="bj-notification-editor__switch">
                    <span><b>Tampilkan di Pusat Notifikasi</b><small>Aktivitas masuk ke daftar notifikasi perangkat.</small></span>
                    <input type="checkbox" checked={draft.tampilkan_dashboard} onChange={(event) => updateDraft({ tampilkan_dashboard: event.target.checked })} />
                  </label>
                  <label className="bj-notification-editor__switch">
                    <span><b>Bacakan dengan suara (TTS)</b><small>Gunakan suara bahasa Indonesia ketika aktivitas diterima.</small></span>
                    <input type="checkbox" checked={draft.suara_aktif} onChange={(event) => updateDraft({ suara_aktif: event.target.checked })} />
                  </label>
                  <label className="bj-notification-editor__priority">
                    <span><b>Tingkat prioritas</b><small>Penanda tingkat perhatian untuk aktivitas ini.</small></span>
                    <select value={draft.prioritas} onChange={(event) => updateDraft({ prioritas: event.target.value as NotificationConfig["prioritas"] })}>
                      <option value="normal">Normal</option>
                      <option value="penting">Penting</option>
                      <option value="mendesak">Mendesak</option>
                    </select>
                  </label>
                </div>
              )}

              {step === 1 && (
                <div className="bj-notification-editor__step">
                  <h3>Siapa yang menerima?</h3>
                  <p>Pilih jabatan yang perlu melihat aktivitas ini. Penugasan khusus tetap mengikuti data penandatangan atau disposisi.</p>
                  <div className="bj-notification-role-grid">
                    {ROLE_OPTIONS.map((role) => (
                      <label key={role.code}>
                        <input type="checkbox" checked={draft.target_role_codes.includes(role.code)} onChange={(event) => toggleRole(role.code, event.target.checked)} />
                        <span>{role.label}</span>
                      </label>
                    ))}
                  </div>
                  <small className="bj-notification-editor__footnote">{draft.target_role_codes.length} jabatan dipilih.</small>
                </div>
              )}

              {step === 2 && (
                <div className="bj-notification-editor__step">
                  <h3>Sesuaikan pesan notifikasi</h3>
                  <p>Judul dan pesan akan tampil pada layar. Kalimat suara dibacakan oleh perangkat petugas.</p>
                  <label className="bj-notification-editor__field">
                    <span>Judul notifikasi</span>
                    <input value={draft.template_judul} onChange={(event) => updateDraft({ template_judul: event.target.value })} />
                  </label>
                  <label className="bj-notification-editor__field">
                    <span>Pesan di layar</span>
                    <textarea rows={3} value={draft.template_pesan} onChange={(event) => updateDraft({ template_pesan: event.target.value })} />
                  </label>
                  <label className="bj-notification-editor__field">
                    <span>Kalimat yang dibacakan</span>
                    <textarea rows={3} value={draft.template_suara} onChange={(event) => updateDraft({ template_suara: event.target.value })} />
                  </label>
                  <div className="bj-notification-editor__preview">
                    <span>PRATINJAU SUARA</span>
                    <p>{sampleTemplate(draft.template_suara) || "Belum ada kalimat suara."}</p>
                    <button type="button" className="bj-button bj-button--outline" onClick={() => speakPreview(sampleTemplate(draft.template_suara))}>
                      <Volume2 size={15} /> Dengarkan contoh
                    </button>
                  </div>
                </div>
              )}
              {error && <div className="bj-form-message bj-form-message--error">{error}</div>}
            </div>

            <footer className="bj-notification-editor__footer">
              <button type="button" className="bj-button bj-button--outline" onClick={() => step === 0 ? closeEditor() : setStep((current) => Math.max(0, current - 1))} disabled={saving}>
                {step === 0 ? "Batal" : <><ChevronLeft size={15} /> Kembali</>}
              </button>
              {step < STEPS.length - 1 ? (
                <button type="button" className="bj-button bj-button--primary" onClick={() => setStep((current) => Math.min(STEPS.length - 1, current + 1))}>
                  Lanjutkan <ChevronRight size={15} />
                </button>
              ) : (
                <button type="button" className="bj-button bj-button--primary" onClick={() => void saveConfig()} disabled={saving}>
                  {saving ? <LoaderCircle size={15} className="bj-spin" /> : <Save size={15} />}
                  Simpan pengaturan
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
