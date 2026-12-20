# Workflow OS 2.0 Workspace Knowledge

Knowledge registry: `src/lib/ai-helpdesk/workspace-knowledge.ts`
Version: `workflow-os-2.0-2026-12-11.1` · updated 2026-12-11

## Navigation model

The top navigation uses **Workflow**, **Data**, **Peta**, **Analitik**, and **Pengaturan**. The dashboard groups operational pages into those workspaces and also offers **Panduan Kerja**, **Pusat Bantuan AI**, and profile links. The registry resolves the active page route to a page and workspace; route parameters are reduced to a known parent entry.

Within a workspace, use the page toolbar, tabs, filters, table/list, selected item preview, inspector, and interactive help/audit panels that are present on that specific screen. Information drawers are opened through their toolbar controls; do not tell users to look for old permanent banners.

## Verified route registry

The authoritative machine-readable list and concise procedures are `WORKSPACE_ENTRIES` in the source module. Current entries cover:

| Workspace | Pages |
|---|---|
| Workflow | Pusat Komando, Permohonan & Verifikasi, Dokumen & Pengesahan, Meja Pelayanan, Pusat Notifikasi, Pengaduan & Aspirasi, Bantuan AI |
| Data | Data Kependudukan, Administrasi Terpadu, Register Surat & Arsip, Administrasi Umum, Pemerintahan & Perangkat, Pembangunan, Keuangan & Aset, Sosial & Masyarakat, Informasi Publik |
| Peta | Peta Kependudukan (Lama) · Rumah Tertaut, Peta Google & Data Persil |
| Analitik | Statistik Demografi, Laporan & Akuntabilitas |
| Pengaturan | Standar Pelayanan & SPM, Master Template Surat, Pengguna & Hak Akses, Tampilan & Layout, Preferensi Notifikasi, Profil Saya |

The route registry is a curated source. `verified-workflow` indicates a workflow-reviewed entry; `verified-navigation` indicates that route and navigation are verified but individual screen actions must still be confirmed in the UI before being described as guaranteed.

## Workflow Studio

- **Pusat Komando** is the start point for operational work. Permohonan & Verifikasi and Dokumen & Pengesahan are related queues, but their statuses are distinct.
- **Meja Pelayanan** is where staff inspect a selected application, its identity/form data, requirements, and history. Data master changes belong to Data Kependudukan.
- The application/approval path covers intake, verification, approval, and service completion as configured for a service. Exact transitions depend on the service, current state, and account permissions.
- The document path covers drafting, review, revision, signing/mandate, issuance, and delivery where those functions are present. Never claim all applications automatically synchronize with all letter stages.
- Verify requirements and workflow configuration in **Standar Pelayanan & SPM**. Continue day-to-day work from the operational queue.

## Data Center

- **Data Kependudukan** is the master-data workspace for residents, family cards, family members, regions, and civil events. Its toolbar provides Information and Audit Data entry points; audit findings are checks, not automatic corrections.
- **Administrasi Terpadu** provides the configured administrative records. **Register Surat & Arsip** is for finding and reviewing letters and archived records.
- Keep resident NIK and family-card numbers limited to authorized work. Similar identifiers alone are not sufficient evidence to merge records.

## Spatial Studio

- **Peta Kependudukan (Lama) · Rumah Tertaut** remains the map with household/building links. Do not direct users to replace it with the newer map.
- **Peta Google & Data Persil** is a distinct spatial workspace. Layer and geometry tools vary with the selected layer and available controls; do not invent tool availability.
- Check an object’s displayed details and links before editing. Do not infer a relationship merely because shapes overlap.

## Analytics

- **Statistik Demografi** presents demographic visualizations and available filters.
- **Laporan & Akuntabilitas** summarizes available cross-module information. Trace a questionable number to its source module before changing a record.

## Control Center

- **Pengguna & Hak Akses** contains account/access management. Available actions depend on role and the selected account. Never suggest bulk activation, reset, or revocation without the UI's validation and authorization.
- **Standar Pelayanan & SPM** configures service catalog, requirements, forms, and approval references. This is distinct from processing a resident’s daily application.
- **Master Template Surat** manages reusable letter templates. A template does not replace review or signing.
- **Tampilan & Layout** switches Classic and Workflow OS 2.0 when available. Reset tampilan affects UI preferences only, never application data or the database.

## Mode-aware guidance

`classic` and `workflow-os` are sent as UI context. The current allowlisted registry describes Workflow OS 2.0. When mode is `classic`, do not reuse Workflow OS-only labels as if they appeared there; if no Classic-specific knowledge is attached, ask which visible menu the user sees. This mode value never changes permissions.

## Internal navigation

The current chat response renders plain text and source references; clickable internal route links are not implemented. Do not manufacture markdown navigation URLs. A future link feature must resolve destinations only from the registry allowlist and require an explicit user click.
