# Global UI Audit

## Scope

This audit covers the internal Next.js route tree under `src/app/perangkat`, the shared `DashboardShell`, the Workflow OS stylesheet, and the principal module workspaces. Workflow Studio is the reference design. The work in this checkpoint is presentation-only: no database, Auth, RLS, permission, workflow, migration, seed, or deployment changes were made.

The starting recovery point is the existing local branch `backup/pre-workflow-os-redesign-20261211` plus a working-tree snapshot at [`_recovery/pre-global-ui-standardization-20261211`](../../_recovery/pre-global-ui-standardization-20261211). The snapshot includes the pre-task tracked diff, status manifest, and copies of the UI source files touched by this task.

## Shared shell and findings

All authenticated internal routes are rendered inside `DashboardShell` and its `.bj-content` main region. Workflow OS styling is scoped under `.bj-app--workflow-os`; Classic Mode remains scoped under `.bj-app--classic`. Before this change, the shared shell itself had multiple competing width and padding rules, Pusat Komando overrode the common frame, and several legacy page roots retained their own centered `max-width` values. This made the visible page edges depend on the module.

The shared frame now fills the available viewport without a desktop `max-width` or centering margin. Authenticated workspaces use 12 px left/right padding and 8 px vertical padding at desktop and narrow widths. Direct route roots fill that frame, so each module starts and ends at the same content edges. GIS map canvases and document previews may keep internal canvas or paper dimensions inside the common frame.

Buttons share one variant palette and geometry across both display modes: 32 px height, 5 px radius, 12 px text, 15 px icons, and content-sized width. Icon controls use 30 × 30 px. Primary actions are blue (`#2563EB`), approvals are green (`#15803D`), returns are soft yellow, and destructive actions are red (`#DC2626`). Existing feature classes are adapted by the shared stylesheet so action handlers and permissions remain in their owning modules.

Tab lists and segmented controls now share the `TabList` / `Tab` implementation. Existing groups across module data sections, Control Center, Administrasi Terpadu, letter workspaces, access roles, population-map controls, household-member modes, and recipient modes retain their existing active state and click handlers while using the flat rectangular visual system.

The page-source audit found always-visible explanatory content in the service desk and large route-level headings in some legacy workspaces. The service desk guide and authority boundary now live behind a compact Bantuan disclosure in its toolbar; the explanatory paragraph on Administrasi Terpadu is also available from a Bantuan control. The desktop service desk hides its descriptive copy, redundant summary cards, and process overview to give the live queue more room. Actionable warning states remain visible. The page remains scrollable on narrow screens.

## Route inventory

| Route | Layout / principal workspace | Primary function | Source audit |
|---|---|---|---|
| `/perangkat` | Redirect page | Redirect to the internal dashboard | Intentional exception |
| `/perangkat/login` | Auth layout | Staff sign-in | Intentional exception |
| `/perangkat/dashboard` | `DashboardShell` → `central-workspace` | Pusat Komando, request and document queues | Shared frame; desktop viewport workspace updated |
| `/perangkat/[modul]` → `pelayanan` | `ModuleWorkspace` / service template manager | Service catalog, form fields, requirements, workflow, SPM | Shared frame and compact service workbench |
| `/perangkat/[modul]` → `kependudukan` | `ModuleWorkspace` | Population and family data | Shared frame; informational guide/audit are on demand |
| `/perangkat/[modul]` → `administrasi` | `ModuleWorkspace` | Administrative data | Shared frame |
| `/perangkat/[modul]` → `pemerintahan` | `ModuleWorkspace` | Government administration | Shared frame |
| `/perangkat/[modul]` → `pembangunan` | `ModuleWorkspace` | Development data | Shared frame |
| `/perangkat/[modul]` → `sosial` | `ModuleWorkspace` | Social assistance data | Shared frame |
| `/perangkat/[modul]` → `pengaduan` | `ModuleWorkspace` | Complaints and aspirations | Shared frame |
| `/perangkat/[modul]` → `laporan` | `ModuleWorkspace` | Reports | Shared frame |
| `/perangkat/administrasi-terpadu` | `DashboardShell` → `administrasi-terpadu` | Family, population, category, and PBB administration | Shared frame; inner data tabs retain module behavior |
| `/perangkat/hak-akses` | `DashboardShell` → `hak-akses-manager` | Roles and permissions | Shared frame |
| `/perangkat/helpdesk` | Redirect page | Redirect to Pusat Komando | Intentional exception |
| `/perangkat/notifikasi` | `DashboardShell` → `notification-center` | Notification inbox | Shared frame |
| `/perangkat/notifikasi/pengaturan` | `DashboardShell` → `notification-settings-manager` | Notification preferences | Shared frame |
| `/perangkat/panduan` | `DashboardShell` → guide page | Help reference | Intentional information workspace |
| `/perangkat/pelayanan-kependudukan` | `DashboardShell` → service desk | Population service intake and processing | Shared frame; operational warnings retained |
| `/perangkat/penandatanganan` | `DashboardShell` → signing manager | Signing queue and mandate actions | Shared frame |
| `/perangkat/persetujuan` | `DashboardShell` → approval workspace | Approval queue | Shared frame |
| `/perangkat/peta-google` | `DashboardShell` → Google geospatial workspace | Parcels and map editing | Intentional map-canvas exception inside shared frame |
| `/perangkat/peta-kependudukan` | `DashboardShell` → population map | Household and building map, including existing linked homes | Intentional map-canvas exception inside shared frame |
| `/perangkat/profil` | `DashboardShell` → profile form | Staff profile | Shared frame |
| `/perangkat/sistem/tampilan` | `DashboardShell` → UI layout settings | Classic / Workflow OS and layout preferences | Shared frame; settings mode preserved |
| `/perangkat/statistik-demografi` | `DashboardShell` → demographic statistics manager | Population indicators and thematic data | Shared frame; charts may define their own inner geometry |
| `/perangkat/surat-arsip/buat` | `DashboardShell` → letter transaction manager | Create and register a letter | Shared frame |
| `/perangkat/surat-arsip/draft/[id]` | `DashboardShell` → draft letter editor | Edit and preview a letter draft | Shared frame; paper preview is an intentional inner-size exception |
| `/perangkat/templat-surat` | `DashboardShell` → letter template manager | Templates and classifications | Shared frame |
| `/perangkat/verifikasi-surat/[id]` | `DashboardShell` → verification record | Verify a letter and its activity | Shared frame |
| `/perangkat/error`, `/(app)/error` | Error boundaries | Recover from route or application errors | Intentional exception |

Tabs, dialogs, and drawers found by source inspection live in `module-workspace`, `dukcapil-service-manager`, `notification-settings-manager`, `population-map`, `signing-manager`, `ai-helpdesk-chat`, and `dashboard-shell`. They remain owned by those feature components; the global stylesheet does not replace their business actions.

## Verification boundary

The local browser already had `/perangkat/dashboard` open at `localhost:3000`. Read-only inspection identified the app as Workflow OS, but the repository's ignored `.env.local` points to a hosted Supabase project, while the local Supabase API port 54321 was not listening. No form was submitted and no mutation was issued. Browser inspection was stopped and the temporary viewport override was reset to avoid loading other routes against the hosted backend.

For this reason, this document records a source audit and UI implementation checkpoint, not completion of the requested browser acceptance audit. Route-by-route screenshots at 1366 × 768 and 1920 × 1080, post-change measurements, and a contact sheet remain pending until the app can be opened against the isolated local Supabase runtime. See [`VISUAL-TEST-RESULTS.md`](VISUAL-TEST-RESULTS.md).

## Changed files

- `src/components/perangkat/workflow-os.css` — shared frame, tokens, toolbar/control scale, desktop Pusat Komando sizing, and compact help popovers.
- `src/components/ui/button.tsx` — reusable Button and IconButton API.
- `src/components/ui/tabs.tsx` — reusable TabList and Tab API with tabs, segmented, and choice appearances.
- `src/components/perangkat/workflow-os.css` — flat tab tokens, fixed 34 px tab geometry, straight active underline, badge treatment, and selected toolbar-button state.
- `src/components/perangkat/module-workspace.tsx`, `central-workspace.tsx`, `administrasi-terpadu.tsx`, `letter-transaction-manager.tsx`, `letter-template-manager.tsx`, `hak-akses-manager.tsx`, `household-members-manager.tsx`, `population-map.tsx`, and `public-population-map.tsx` — adopted shared tab components while retaining feature state and handlers.
- `src/components/perangkat/ui-layout-settings.tsx` — reset control and collapsible reference preview for buttons, text, forms, tables, and workspace geometry.
- `src/components/perangkat/signing-manager.tsx` and `dukcapil-service-manager.tsx` — approval and return variants aligned with action meaning; handlers are unchanged.
- `src/components/perangkat/resident-account-manager.tsx` — account activation shown as a success action; account disabling remains destructive.
- `src/components/perangkat/dukcapil-service-manager.tsx` — moved service-desk guide and authority boundary into Bantuan.
- `src/components/perangkat/administrasi-terpadu.tsx` — moved the administrative module description into Bantuan.
- `docs/ui-standardization/*` — audit and verification records.

Classic Mode, application APIs, permissions, and backend files were not changed by this UI standardization checkpoint.
