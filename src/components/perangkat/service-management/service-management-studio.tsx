"use client";

import type { ServiceCategory } from "@/lib/perangkat/service-category";
import styles from "./service-studio.module.css";
import { CategoryManager } from "./service-categories";
import { useMemo, useState } from "react";
import { AlertTriangle, Check, Circle, FileText, FileUser, HeartHandshake, Home, Plus, Settings2, Search, Sparkles, Users } from "lucide-react";
import { ServiceTemplateManager } from "@/components/perangkat/service-template-manager";
import { ServiceConfigurationWorkspace, type ServiceField, type ServiceRequirement } from "@/components/perangkat/service-management/service-configuration-workspace";
import { PortalPreviewModal, ServiceCreateDialog, ServiceEditorDrawer, ServiceProcedureWorkspace, ServicePublicationWorkspace } from "@/components/perangkat/service-management/service-operations-workspace";
import { getServiceReadiness, type ReadinessState } from "@/lib/perangkat/service-readiness";

export type ServiceRecord = {
  id: string;
  kategori_id: string | null; judul_singkat: string | null;
  kode_layanan: string;
  nama_layanan: string;
  kelompok_layanan: string;
  deskripsi: string | null;
  estimasi_hari_kerja: number;
  perlu_verifikasi_rt_rw: boolean;
  dapat_diajukan_daring: boolean;
  tampil_di_masyarakat: boolean;
  aktif: boolean;
  urutan: number;
  gunakan_template_surat: boolean;
  templat_surat_id: string | null;
};

type Template = { id: string; kode_templat: string; nama_templat: string; nomor_versi: number; editor: "Hybrid Studio" | "Legacy Editor"; expectedTokens: string[] };
type TemplateLink = { id: string; jenis_layanan_id: string; templat_surat_id: string; urutan: number; wajib: boolean; aktif: boolean };
type Props = { categoryError: string | null; categories: ServiceCategory[]; isAdmin: boolean; services: ServiceRecord[]; loadError?: string | null; templates: Template[]; links: TemplateLink[]; fields: ServiceField[]; requirements: ServiceRequirement[]; openRequestCounts: Record<string, number>; canManageConfig: boolean; editorLinksByService: Record<string, { id: string; nama_templat: string; editor: "Hybrid Studio" | "Legacy Editor" }[]>; archivedTemplateWarnings?: { serviceId: string; templateName: string }[] };

const groupLabel = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const serviceIcon = (value: string) => {
  const key = value.toLocaleLowerCase("id");
  if (key.includes("nikah") || key.includes("keluarga")) return HeartHandshake;
  if (key.includes("kependudukan") || key.includes("ktp")) return FileUser;
  if (key.includes("rumah") || key.includes("desa")) return Home;
  if (key.includes("sosial") || key.includes("warga")) return Users;
  return FileText;
};
const tabs = ["Ringkasan", "Dokumen", "Formulir", "Persyaratan", "Prosedur & SPM", "Publikasi"] as const;

export function ServiceManagementStudio({ categoryError, categories, isAdmin, services, loadError, templates, links, fields, requirements, openRequestCounts, canManageConfig, editorLinksByService, archivedTemplateWarnings = [] }: Props) {
  const [selectedId, setSelectedId] = useState(services[0]?.id ?? "");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"Semua" | "Aktif" | "Nonaktif">("Semua");
  const [tab, setTab] = useState<(typeof tabs)[number]>("Ringkasan");
  const [editOpen, setEditOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const canEditIdentity = canManageConfig && !categoryError;
  const [createOpen, setCreateOpen] = useState(false);
  const [guidedMode, setGuidedMode] = useState(false);
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    return services.filter((service) => (!categoryFilter || service.kategori_id === categoryFilter) && (filter === "Semua" || service.aktif === (filter === "Aktif")) && `${service.nama_layanan} ${service.kode_layanan} ${service.kelompok_layanan}`.toLocaleLowerCase("id").includes(query)).sort((a,b) => {
      const first = categories.find(c => c.id === a.kategori_id);
      const second = categories.find(c => c.id === b.kategori_id);
      return (first?.urutan ?? Infinity) - (second?.urutan ?? Infinity) || (first?.nama ?? "").localeCompare(second?.nama ?? "", "id") || a.nama_layanan.localeCompare(b.nama_layanan,"id");
    });
  }, [services, search, filter, categoryFilter, categories]);
  const selected = filtered.find((service) => service.id === selectedId) ?? filtered[0] ?? null;
  const readiness = selected ? getServiceReadiness({ service: selected, fields, requirements, links, templates, notVerified: Boolean(loadError) }) : [];
  const stages = [
    { tab: "Ringkasan", label: "Identitas Pelayanan", checks: [0] },
    { tab: "Dokumen", label: "Master Template", checks: [1] },
    { tab: "Formulir", label: "Pertanyaan Pemohon", checks: [2] },
    { tab: "Persyaratan", label: "Dokumen Pendukung", checks: [3, 5] },
    { tab: "Prosedur & SPM", label: "Standar Operasional", checks: [4] },
    { tab: "Publikasi", label: "Pemeriksaan Kesiapan", checks: [0, 1, 2, 3, 4, 5] },
  ] as const;
  const stageState = (indexes: readonly number[]): ReadinessState => {
    const states = indexes.map(i => readiness[i]?.state ?? "NOT VERIFIED");
    if (states.includes("NOT VERIFIED")) return "NOT VERIFIED";
    if (states.includes("BLOCKED")) return "BLOCKED";
    if (states.includes("WARNING")) return "WARNING";
    return "COMPLETE";
  };
  const completedStages = stages.slice(0, 5).filter(stage => stageState(stage.checks) === "COMPLETE").length;
  const continueIndex = stages.slice(0, 5).findIndex(stage => stageState(stage.checks) !== "COMPLETE");

  return (
    <>
    <header className={styles.pageHeader}>
      <div className="bj-page-title">
        <span className="bj-eyebrow">STANDAR PELAYANAN &amp; SPM</span>
        <h1>Service Management Studio</h1>
        <p>Manajemen Pelayanan Desa Sukarami</p>
      </div>
      <div className={styles.toolbar}>
        {isAdmin && <button type="button" className="bj-button" disabled={Boolean(categoryError)} onClick={() => setCategoryOpen(true)}><Settings2 size={16} /> Kelola Kategori</button>}
        {canManageConfig && <button type="button" className="bj-button bj-button--primary" disabled={!canEditIdentity} onClick={() => setCreateOpen(true)}><Plus size={16} /> Tambah Pelayanan</button>}
      </div>
    </header>
    {!loadError && <dl className={styles.stats}>
      <div><dt>Total pelayanan</dt><dd>{services.length}</dd></div>
      <div><dt>Aktif</dt><dd>{services.filter(service => service.aktif).length}</dd></div>
      <div><dt>Nonaktif</dt><dd>{services.filter(service => !service.aktif).length}</dd></div>
    </dl>}
    {categoryError && <div className="bj-service-studio__notice" role="status">{categoryError}</div>}
    {categoryOpen && !categoryError && <CategoryManager categories={categories}
      counts={services.reduce<Record<string, number>>((counts, service) => {
        if (service.kategori_id) counts[service.kategori_id] = (counts[service.kategori_id] ?? 0) + 1;
        return counts;
      }, {})} onClose={() => setCategoryOpen(false)} />}
    <section className="bj-service-studio" aria-label="Studio manajemen pelayanan">
      <aside className="bj-service-studio__catalog bj-panel">
        <div className="bj-service-studio__catalog-head">
          <div><span className="bj-eyebrow">KATALOG PELAYANAN</span><h2>Jenis layanan</h2></div>
          <span className="bj-service-studio__total">{filtered.length}</span>
        </div>
        <select aria-label="Filter kategori" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option value="">Semua kategori</option>{categories.map(c => <option key={c.id} value={c.id}>{c.ikon} {c.nama}</option>)}</select>
        <label className="bj-service-studio__search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari layanan..." aria-label="Cari layanan" /></label>
        <div className="bj-service-studio__filters" role="group" aria-label="Filter status layanan">{(["Semua", "Aktif", "Nonaktif"] as const).map((item) => <button type="button" key={item} className={filter === item ? "is-selected" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div>
        <div className="bj-service-studio__list">
          {filtered.map((service) => { const category = categories.find(c => c.id === service.kategori_id); const Icon = serviceIcon(`${service.nama_layanan} ${service.kelompok_layanan}`); return <button type="button" key={service.id} className={`bj-service-studio__item${selected?.id === service.id ? " is-selected" : ""}`} onClick={() => { setSelectedId(service.id); setTab("Ringkasan"); }} aria-pressed={selected?.id === service.id}>
            <span className="bj-service-studio__item-icon"><Icon size={16} /></span>
            <span className="bj-service-studio__item-copy"><strong>{service.nama_layanan}</strong><small>{service.kode_layanan} <i>·</i> <span style={{color:category?.warna}}>{category ? category.ikon+" "+category.nama : groupLabel(service.kelompok_layanan) + (categoryError ? "" : " · Perlu verifikasi")}</span></small></span>
            <i className={`bj-service-studio__dot${service.aktif ? " is-active" : ""}`} title={service.aktif ? "Aktif" : "Nonaktif"} />
          </button>; })}
          {!filtered.length && <div className="bj-service-studio__empty">{loadError ? "Katalog belum dapat dimuat." : services.length ? "Tidak ada layanan yang cocok." : "Belum ada jenis layanan."}</div>}
        </div>
        <div className="bj-service-studio__catalog-foot">Menampilkan {filtered.length} dari {services.length} layanan</div>
      </aside>

      <article className="bj-service-studio__detail bj-panel">
        {loadError && <div className="bj-service-studio__notice" role="status">Data katalog belum dapat dimuat. {loadError}</div>}
        {selected ? <>
          <header className="bj-service-studio__detail-head">
            <div><span className="bj-eyebrow">DETAIL PELAYANAN · {selected.kode_layanan}</span><h2>{selected.nama_layanan}</h2><p>{selected.deskripsi || "Belum ada deskripsi untuk layanan ini."}</p></div>
            <div className="bj-service-studio__header-actions"><span className={`bj-service-studio__status${selected.aktif ? " is-active" : ""}`}><i />{selected.aktif ? "Aktif" : "Nonaktif"}</span><button type="button" className="bj-button" onClick={() => setPreviewOpen(true)}>Preview Portal</button>{canEditIdentity && <button type="button" className="bj-button bj-button--primary" onClick={() => setEditOpen(true)}>Edit Pelayanan</button>}</div>
          </header>
          {archivedTemplateWarnings.filter(item => item.serviceId === selected.id).map(item => <div key={`${item.serviceId}-${item.templateName}`} className="bj-service-studio__notice" role="alert"><AlertTriangle size={16} /> Format surat “{item.templateName}” yang terhubung ke layanan ini telah diarsipkan. Segera terbitkan format baru di Master Template Surat dan hubungkan pada tab Dokumen.</div>)}
          <section className="bj-service-setup" aria-label="Progress konfigurasi terpandu">
            <div className="bj-service-setup__head"><div><span className="bj-eyebrow">{guidedMode ? "KONFIGURASI TERPANDU" : "SETUP PROGRESS"}</span><strong>{completedStages} dari 5 tahap lengkap</strong><small>Ditentukan dari konfigurasi tersimpan untuk pelayanan terpilih.</small></div><div className="bj-service-setup__actions"><button type="button" className="bj-button" disabled={tab === "Ringkasan"} onClick={() => setTab(tabs[Math.max(0, tabs.indexOf(tab) - 1)])}>Sebelumnya</button><button type="button" className="bj-button" onClick={() => setTab(tabs[continueIndex >= 0 ? continueIndex : 5])}>{continueIndex >= 0 ? "Lanjutkan Konfigurasi" : "Periksa Publikasi"}</button><button type="button" className="bj-button bj-button--primary" disabled={tab === "Publikasi"} onClick={() => setTab(tabs[Math.min(tabs.length - 1, tabs.indexOf(tab) + 1)])}>Selanjutnya</button></div></div>
            <div className="bj-service-setup__track" role="progressbar" aria-valuenow={completedStages} aria-valuemin={0} aria-valuemax={5}><i style={{ width: `${completedStages * 20}%` }} /></div>
            <div className="bj-service-setup__stages">{stages.map((stage, index) => { const state = stageState(stage.checks); const Icon = state === "COMPLETE" ? Check : state === "BLOCKED" || state === "NOT VERIFIED" ? AlertTriangle : Circle; return <button type="button" key={stage.tab} className={`bj-service-setup__stage is-${state.toLowerCase().replaceAll(" ", "-")}${tab === stage.tab ? " is-current" : ""}`} onClick={() => setTab(stage.tab)}><span><Icon size={13} /></span><b>{index + 1}. {stage.label}</b><small>{state}</small></button>; })}</div>
          </section>
          <nav className="bj-service-studio__tabs" aria-label="Workspace pelayanan">{tabs.map((item) => <button type="button" key={item} className={tab === item ? "is-active" : ""} onClick={() => setTab(item)} aria-current={tab === item ? "page" : undefined}>{item}</button>)}</nav>
          {tab === "Dokumen" ? loadError ? <div className="bj-service-studio__notice" role="alert">Data konfigurasi dokumen belum lengkap, sehingga pengaturan tidak dapat disimpan. {loadError}</div> : <ServiceTemplateManager key={selected.id} services={services.map(({ id, kode_layanan, nama_layanan }) => ({ id, kode_layanan, nama_layanan }))} templates={templates} initialLinks={links} selectedServiceId={selected.id} showServicePicker={false} /> : tab === "Formulir" || tab === "Persyaratan" ? <ServiceConfigurationWorkspace key={`${selected.id}-${tab}`} activeTab={tab} serviceId={selected.id} fields={fields} requirements={requirements} editorLinks={editorLinksByService[selected.id] ?? []} openRequestCount={openRequestCounts[selected.id] ?? 0} canManage={canManageConfig} loadingError={loadError} /> : tab === "Prosedur & SPM" ? <ServiceProcedureWorkspace service={selected} onEdit={canEditIdentity ? () => setEditOpen(true) : undefined} /> : tab === "Publikasi" ? <ServicePublicationWorkspace service={selected} fields={fields} requirements={requirements} links={links} templates={templates} onEdit={canEditIdentity ? () => setEditOpen(true) : undefined} onPreview={() => setPreviewOpen(true)} /> : tab === "Ringkasan" ? <>
            <h3 className="bj-service-studio__section-title">Konfigurasi pelayanan</h3>
            <div className="bj-service-studio__summary-grid">
              <button type="button" onClick={() => setTab("Dokumen")}><strong>Master Template</strong><small>Dokumen yang diterbitkan</small><b>{links.filter((link) => link.jenis_layanan_id === selected.id && link.aktif).length} terhubung <i>Kelola →</i></b></button>
              <button type="button" onClick={() => setTab("Formulir")}><strong>Formulir pelayanan</strong><small>Pertanyaan dan data pemohon</small><b>{fields.filter((field) => field.jenis_layanan_id === selected.id && field.aktif).length} field <i>Lihat →</i></b></button>
              <button type="button" onClick={() => setTab("Persyaratan")}><strong>Persyaratan</strong><small>Berkas pendukung permohonan</small><b>{requirements.filter((item) => item.jenis_layanan_id === selected.id && item.aktif).length} persyaratan <i>Lihat →</i></b></button>
              <button type="button" onClick={() => setTab("Prosedur & SPM")}><strong>Prosedur & SPM</strong><small>Estimasi waktu dan verifikasi wilayah</small><b>{selected.perlu_verifikasi_rt_rw ? "Verifikasi RT/RW" : "Tanpa verifikasi RT/RW"} <i>Lihat →</i></b></button>
            </div>
            <section className="bj-service-studio__publication"><strong>Status konfigurasi</strong><div><span>Portal masyarakat</span><b>{selected.tampil_di_masyarakat ? "Ditampilkan" : "Disembunyikan"}</b></div><div><span>Estimasi penyelesaian</span><b>{selected.estimasi_hari_kerja} hari kerja</b></div><div><span>Kesiapan konfigurasi</span><b>Perlu diperiksa melalui tab terkait</b></div></section>
        </> : <div className="bj-service-studio__placeholder"><strong>{tab}</strong><p>Ruang kerja ini disiapkan untuk tahap pengembangan berikutnya.</p><small>Belum tersedia pengaturan pada tahap ini.</small></div>}
        </> : <div className="bj-service-studio__blank"><span><Sparkles size={22} /></span><strong>Pilih layanan untuk melihat detail</strong><p>Informasi standar dan status layanan akan tampil di sini.</p></div>}
      </article>
      {selected && editOpen && <ServiceEditorDrawer categories={categories} key={selected.id} service={selected} canManage={canManageConfig} onClose={() => setEditOpen(false)} />}
      {selected && previewOpen && <PortalPreviewModal service={selected} fields={fields} requirements={requirements} documents={(() => { const docs = links.filter((link) => link.jenis_layanan_id === selected.id && link.aktif).flatMap((link) => { const template = templates.find((item) => item.id === link.templat_surat_id); return template ? [{ id: template.id, nama_templat: template.nama_templat, urutan: link.urutan }] : []; }); if (selected.templat_surat_id && !docs.some((doc) => doc.id === selected.templat_surat_id)) { const legacy = templates.find((item) => item.id === selected.templat_surat_id); if (legacy) docs.push({ id: legacy.id, nama_templat: legacy.nama_templat, urutan: 10 }); } return docs; })()} onClose={() => setPreviewOpen(false)} />}
    </section>
    {createOpen && <ServiceCreateDialog categories={categories} onClose={() => setCreateOpen(false)} onCreated={(id) => { setCreateOpen(false); setSelectedId(id); setCategoryFilter(""); setSearch(""); setFilter("Semua"); setTab("Ringkasan"); setGuidedMode(true); }} />}
    </>
  );
}
