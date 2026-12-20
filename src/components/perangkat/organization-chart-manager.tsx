"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownUp, Grip, Save, Users, X } from "lucide-react";
import { defaultOrganizationChartPosition, organizationChartPosition } from "@/lib/organization-chart";
import type { OrganizationMember } from "@/types/sanity";

type EditableMember = OrganizationMember & {
  reportsToId: string;
  chartX: number;
  chartY: number;
  showInChart: boolean;
};

export function OrganizationChartManager({
  initialMembers,
}: {
  initialMembers: OrganizationMember[];
}) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [members, setMembers] = useState<EditableMember[]>(() =>
    initialMembers.map((member, index) => {
      const position = organizationChartPosition(member, index, initialMembers.length);
      return {
        ...member,
        reportsToId: member.reportsToId || "",
        chartX: position.x,
        chartY: position.y,
        showInChart: member.showInChart !== false,
      };
    }),
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const visible = useMemo(
    () => members.filter((member) => member.isActive !== false && member.showInChart),
    [members],
  );
  const boardHeight = Math.max(560, Math.ceil(Math.max(1, visible.length) / 4) * 190);

  function updateMember(id: string, patch: Partial<EditableMember>) {
    setMembers((current) => current.map((member) =>
      member._id === id ? { ...member, ...patch } : member,
    ));
  }

  function beginDrag(event: React.PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (!target.closest("[data-chart-drag-handle]")) return;
    const node = target.closest("[data-chart-node]");
    const id = node?.getAttribute("data-chart-node");
    if (!id) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingId(id);
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!draggingId || !boardRef.current) return;
    const bounds = boardRef.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const chartX = Math.min(96, Math.max(4, ((event.clientX - bounds.left) / bounds.width) * 100));
    const chartY = Math.min(92, Math.max(6, ((event.clientY - bounds.top) / bounds.height) * 100));
    updateMember(draggingId, { chartX, chartY });
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (draggingId) setDraggingId(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function save() {
    setSaving(true);
    setNotice("");
    try {
      await Promise.all(members.map(async (member) => {
        const form = new FormData();
        form.set("type", "organizationMember");
        form.set("id", member._id);
        form.set("data", JSON.stringify({
          chartX: member.chartX,
          chartY: member.chartY,
          reportsToId: member.reportsToId || null,
          showInChart: member.showInChart,
        }));
        const response = await fetch("/api/cms", {
          method: "POST",
          body: form,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Gagal menyimpan bagan.");
      }));
      setNotice("Posisi kartu dan relasi bagan berhasil disimpan ke Sanity.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Perubahan bagan belum berhasil disimpan.");
    } finally {
      setSaving(false);
    }
  }

  function resetPositions() {
    setMembers((current) => current.map((member, index) => {
      const position = defaultOrganizationChartPosition(index, current.length);
      return { ...member, chartX: position.x, chartY: position.y };
    }));
  }

  return (
    <div className="bj-org-manager">
      <div className="bj-org-manager__toolbar">
        <div>
          <span className="cms-dashboard__eyebrow">PENGATUR BAGAN VISUAL</span>
          <h2>Susun posisi dan garis hubungan</h2>
          <p>Tarik kartu melalui ikon pegangan. Pilih induk/atasan untuk membentuk garis hubungan. Data nama, jabatan, dan foto tetap diambil dari modul Unsur Pemerintahan.</p>
        </div>
        <div className="bj-org-manager__toolbar-actions">
          <Link href="/admin/perangkat">Kelola nama dan jabatan</Link>
          <button type="button" onClick={resetPositions} disabled={saving}><ArrowDownUp size={15} /> Atur ulang posisi</button>
        </div>
      </div>

      {members.length ? (
        <>
          <div className="bj-org-manager__board-scroll">
          <div
            className="bj-org-manager__board"
            style={{ height: boardHeight }}
            ref={boardRef}
            onPointerDown={beginDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <svg className="bj-org-manager__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <marker id="bj-org-manager-arrow" markerWidth="3" markerHeight="3" refX="2.4" refY="1.5" orient="auto">
                  <path d="M0,0 L3,1.5 L0,3" fill="none" stroke="#507568" strokeWidth=".35" />
                </marker>
              </defs>
              {visible.map((member) => {
                const parent = visible.find((item) => item._id === member.reportsToId);
                if (!parent) return null;
                const mid = (parent.chartY + member.chartY) / 2;
                return (
                  <path
                    key={member._id}
                    d={`M ${parent.chartX} ${parent.chartY + 9} C ${parent.chartX} ${mid}, ${member.chartX} ${mid}, ${member.chartX} ${member.chartY - 9}`}
                    fill="none"
                    stroke="#507568"
                    strokeWidth=".35"
                    markerEnd="url(#bj-org-manager-arrow)"
                  />
                );
              })}
            </svg>

            {visible.map((member) => (
              <article
                className={"bj-org-manager__node" + (draggingId === member._id ? " is-dragging" : "")}
                data-chart-node={member._id}
                key={member._id}
                style={{ left: member.chartX + "%", top: member.chartY + "%" }}
              >
                <div className="bj-org-manager__node-head">
                  <span>{member.organizationUnit || "Pemerintah Desa"}</span>
                  <button
                    type="button"
                    data-chart-drag-handle
                    aria-label={"Pindahkan posisi " + member.fullName}
                    title="Tarik untuk memindahkan posisi"
                  >
                    <Grip size={15} />
                  </button>
                </div>
                <strong>{member.position}</strong>
                <h3>{member.fullName}</h3>
                <label>
                  <span>Terhubung dari</span>
                  <select
                    value={member.reportsToId}
                    onChange={(event) => updateMember(member._id, { reportsToId: event.target.value })}
                  >
                    <option value="">Tidak ada induk / garis</option>
                    {members.filter((candidate) => candidate._id !== member._id && candidate.isActive !== false).map((candidate) => (
                      <option key={candidate._id} value={candidate._id}>
                        {candidate.position} — {candidate.fullName}
                      </option>
                    ))}
                  </select>
                </label>
              </article>
            ))}
          </div>
          </div>

          <div className="bj-org-manager__legend">
            <span><Grip size={15} /> Pegangan untuk memindahkan kartu</span>
            <span><i /> Garis menunjukkan hubungan induk / atasan</span>
            <span>{visible.length} unsur tampil pada bagan</span>
          </div>
          <section className="bj-org-manager__visibility">
            <h3>Unsur yang ditampilkan pada bagan</h3>
            <div>
              {members.map((member) => (
                <label key={member._id}>
                  <input
                    type="checkbox"
                    checked={member.showInChart}
                    disabled={member.isActive === false}
                    onChange={(event) => updateMember(member._id, { showInChart: event.target.checked })}
                  />
                  <span><strong>{member.fullName}</strong><small>{member.position} · {member.organizationUnit || "Pemerintah Desa"}</small></span>
                </label>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="bj-org-manager__empty">
          <Users size={28} />
          <h3>Belum ada unsur pemerintahan</h3>
          <p>Tambahkan Kepala Desa, Sekretaris Desa, perangkat, BPD, dan unsur kelembagaan melalui modul Unsur Pemerintahan terlebih dahulu.</p>
          <Link href="/admin/perangkat">Tambah unsur pemerintahan</Link>
        </div>
      )}

      <div className="bj-org-manager__save">
        <button type="button" onClick={save} disabled={saving || members.length === 0}>
          <Save size={16} /> {saving ? "Menyimpan bagan..." : "Simpan posisi dan garis"}
        </button>
      </div>
      {notice && <p className="bj-org-manager__notice" role="status">{notice}</p>}
      <div className="bj-org-manager__note">
        <X size={15} />
        Unsur BPD dan lembaga lainnya tidak otomatis ditempatkan di bawah Kepala Desa. Hubungan garis ditentukan sendiri melalui pilihan induk/atasan.
      </div>
    </div>
  );
}
