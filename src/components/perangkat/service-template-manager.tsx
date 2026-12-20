"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileText, LoaderCircle, Save, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Service = { id: string; kode_layanan: string; nama_layanan: string };
type Template = { id: string; kode_templat: string; nama_templat: string; nomor_versi: number; editor?: "Hybrid Studio" | "Legacy Editor" };
type ServiceTemplateLink = {
  id: string;
  jenis_layanan_id: string;
  templat_surat_id: string;
  urutan: number;
  wajib: boolean;
  aktif: boolean;
};
type Props = { services: Service[]; templates: Template[]; initialLinks: ServiceTemplateLink[]; selectedServiceId?: string; showServicePicker?: boolean };
type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) =>
    Promise<{ data: unknown; error: { message: string } | null }>;
};

export function ServiceTemplateManager({ services, templates, initialLinks, selectedServiceId, showServicePicker = true }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient() as unknown as RpcClient, []);
  const [internalServiceId, setInternalServiceId] = useState(services[0]?.id ?? "");
  const serviceId = selectedServiceId ?? internalServiceId;
  const [links, setLinks] = useState(initialLinks);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedService = services.find((item) => item.id === serviceId) ?? services[0] ?? null;
  const selectedLinks = links
    .filter((item) => item.jenis_layanan_id === serviceId && item.aktif)
    .sort((a, b) => a.urutan - b.urutan);
  const selectedTemplateIds = new Set(selectedLinks.map((item) => item.templat_surat_id));

  function toggleTemplate(templateId: string, checked: boolean) {
    setError("");
    setMessage("");
    setLinks((current) => {
      const existing = current.find(
        (item) => item.jenis_layanan_id === serviceId && item.templat_surat_id === templateId,
      );
      if (checked) {
        if (existing) {
          return current.map((item) => item.id === existing.id ? { ...item, aktif: true } : item);
        }
        const nextOrder = Math.max(
          0,
          ...current.filter((item) => item.jenis_layanan_id === serviceId).map((item) => item.urutan),
        ) + 10;
        return [...current, {
          id: "draft-" + serviceId + "-" + templateId,
          jenis_layanan_id: serviceId,
          templat_surat_id: templateId,
          urutan: nextOrder,
          wajib: true,
          aktif: true,
        }];
      }
      return current.map((item) =>
        item.jenis_layanan_id === serviceId && item.templat_surat_id === templateId
          ? { ...item, aktif: false }
          : item,
      );
    });
  }

  function updateLink(templateId: string, patch: Partial<ServiceTemplateLink>) {
    setError("");
    setMessage("");
    setLinks((current) => current.map((item) =>
      item.jenis_layanan_id === serviceId && item.templat_surat_id === templateId
        ? { ...item, ...patch }
        : item,
    ));
  }

  async function save() {
    if (!serviceId || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    const payload = selectedLinks.map((item, index) => ({
      templat_surat_id: item.templat_surat_id,
      urutan: Math.max(0, Math.min(9999, Number(item.urutan) || (index + 1) * 10)),
      wajib: item.wajib,
    }));
    try {
      const result = await supabase.rpc("simpan_layanan_template_surat", {
        p_jenis_layanan_id: serviceId,
        p_templates: payload,
      });
      if (result.error) throw new Error(result.error.message);
      setMessage(payload.length
        ? payload.length + " Master Template berhasil disimpan untuk layanan ini."
        : "Semua hubungan Master Template telah dilepas dari layanan ini.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pengaturan dokumen layanan gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }

  if (!services.length) {
    return <section className="bj-service-template-manager bj-panel">
      <strong>Pengaturan dokumen layanan</strong>
      <p>Tambahkan jenis layanan terlebih dahulu sebelum memilih Master Template.</p>
    </section>;
  }

  return (
    <section className="bj-service-template-manager bj-panel">
      <div className="bj-service-template-manager__heading">
        <div>
          <span className="bj-eyebrow">KELUARAN DOKUMEN PER LAYANAN</span>
          <h2>Multi Master Template</h2>
          <p>Satu layanan dapat menghasilkan beberapa surat. Pilih template yang sudah memiliki versi terbit; formulir warga akan menggabungkan token yang sama menjadi satu pertanyaan.</p>
        </div>
        <span className="bj-service-template-manager__count">
          <FileText size={16} /> {selectedLinks.length} dokumen dipilih
        </span>
      </div>
      {showServicePicker && <label className="bj-service-template-manager__service">
        <span>Pilih jenis layanan</span>
        <select value={selectedService?.id ?? ""} onChange={(event) => { setInternalServiceId(event.target.value); setError(""); setMessage(""); }}>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.kode_layanan} · {service.nama_layanan}
            </option>
          ))}
        </select>
      </label>}
      {selectedService && (
        <div className="bj-service-template-manager__active-service">
          <div>
            <strong>{selectedService.nama_layanan}</strong>
            <small>{selectedService.kode_layanan} · {selectedLinks.length} keluaran surat</small>
          </div>
          <span><ShieldCheck size={15} /> Konfigurasi layanan</span>
        </div>
      )}
      <div className="bj-service-template-manager__list">
        {templates.length ? templates.map((template) => {
          const link = selectedLinks.find((item) => item.templat_surat_id === template.id);
          const checked = selectedTemplateIds.has(template.id);
          return (
            <article className={"bj-service-template-manager__item" + (checked ? " is-selected" : "")} key={template.id}>
              <label className="bj-service-template-manager__pick">
                <input type="checkbox" checked={checked} onChange={(event) => toggleTemplate(template.id, event.target.checked)} />
                <span className="bj-service-template-manager__file"><FileText size={18} /></span>
                <span className="bj-service-template-manager__copy">
                  <strong>{template.nama_templat}</strong>
                  <small>Urutan {link?.urutan ?? "—"} · {template.kode_templat} · {template.editor ?? "Editor belum teridentifikasi"} · Versi terbit {template.nomor_versi}</small>
                </span>
              </label>
              {link && (
                <div className="bj-service-template-manager__options">
                  <label className="bj-service-template-manager__required">
                    <input type="checkbox" checked={link.wajib} onChange={(event) => updateLink(template.id, { wajib: event.target.checked })} />
                    Wajib
                  </label>
                  <label className="bj-service-template-manager__order">
                    <span>Urutan penerbitan</span>
                    <input type="number" min="0" max="9999" value={link.urutan} onChange={(event) => updateLink(template.id, { urutan: Number(event.target.value) })} />
                  </label>
                </div>
              )}
            </article>
          );
        }) : (
          <div className="bj-service-template-manager__empty">
            <FileText size={22} />
            <strong>Belum ada Master Template yang siap digunakan</strong>
            <p>Terbitkan versi template melalui menu Master Template Surat terlebih dahulu.</p>
          </div>
        )}
      </div>
      <div className="bj-service-template-manager__footer">
        <div className="bj-service-template-manager__feedback" aria-live="polite">
          {error && <span className="is-error">{error}</span>}
          {message && <span className="is-success"><Check size={14} /> {message}</span>}
        </div>
        <button type="button" className="bj-button bj-button--primary" onClick={() => void save()} disabled={saving || !serviceId}>
          {saving ? <LoaderCircle size={16} className="bj-spin" /> : <Save size={16} />}
          Simpan konfigurasi dokumen
        </button>
      </div>
    </section>
  );
}
