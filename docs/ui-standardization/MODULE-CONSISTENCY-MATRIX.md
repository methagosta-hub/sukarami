# Module Consistency Matrix

`CONSISTENT` means the route root inherits the shared Workflow OS frame and common control scale in source. `INTENTIONAL EXCEPTION` means the route has a special workspace purpose while retaining the common outer frame. `NEEDS STANDARDIZATION` means the code still has a module-specific layout or the requested visual verification is a prerequisite before it can be accepted. `VERIFIED` is reserved for routes with runtime evidence at both target viewports; no route is marked `VERIFIED` in this checkpoint.

| Route / module | Main component | Outer frame | Status | Visual at 1366×768 | Visual at 1920×1080 |
|---|---|---|---|---|---|
| `/perangkat` | Redirect | N/A | INTENTIONAL EXCEPTION | N/A | N/A |
| `/perangkat/login` | Auth screen | Separate auth layout | INTENTIONAL EXCEPTION | Pending | Pending |
| `/perangkat/dashboard` | `central-workspace` + service desk | Shared full-width frame; viewport-sized desktop task area | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/pelayanan` | `ModuleWorkspace` + service template manager | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/kependudukan` | `ModuleWorkspace` | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/administrasi` | `ModuleWorkspace` | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/pemerintahan` | `ModuleWorkspace` | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/pembangunan` | `ModuleWorkspace` | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/sosial` | `ModuleWorkspace` | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/pengaduan` | `ModuleWorkspace` | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/laporan` | `ModuleWorkspace` | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/administrasi-terpadu` | `administrasi-terpadu` | Shared frame; contextual help disclosure | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/hak-akses` | `hak-akses-manager` | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/helpdesk` | Redirect to dashboard | N/A | INTENTIONAL EXCEPTION | N/A | N/A |
| `/perangkat/notifikasi` | `notification-center` | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/notifikasi/pengaturan` | `notification-settings-manager` | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/panduan` | Guide page | Shared frame, information-first content | INTENTIONAL EXCEPTION | Pending | Pending |
| `/perangkat/pelayanan-kependudukan` | Dukcapil service manager | Shared frame; compact desktop queue and help disclosure | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/penandatanganan` | Signing manager | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/persetujuan` | Approval workspace | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/peta-google` | Google geospatial workspace | Shared frame; map canvas | INTENTIONAL EXCEPTION | Pending | Pending |
| `/perangkat/peta-kependudukan` | Population map | Shared frame; map canvas and linked-home layer | INTENTIONAL EXCEPTION | Pending | Pending |
| `/perangkat/profil` | Profile form | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/sistem/tampilan` | UI layout settings | Shared frame | CONSISTENT | Pending | Pending |
| `/perangkat/statistik-demografi` | Demographic statistics manager | Shared frame; chart-specific geometry | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/surat-arsip/buat` | Letter transaction manager | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/surat-arsip/draft/[id]` | Draft letter editor | Shared frame; page preview | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/templat-surat` | Letter template manager | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/verifikasi-surat/[id]` | Verification record | Shared frame | NEEDS STANDARDIZATION | Pending | Pending |
| `/perangkat/**/error` boundaries | Error boundaries | Separate recovery states | INTENTIONAL EXCEPTION | Pending | Pending |

## Source observations

- Every authenticated route is wrapped by the same `DashboardShell` from `src/app/perangkat/(app)/layout.tsx` and uses the full-width content frame with 12 px horizontal padding.
- All dynamic data workspaces above use the single `/perangkat/[modul]` route and `ModuleWorkspace`.
- Dialogs and interactive subworkspaces exist in `module-workspace`, `dukcapil-service-manager`, `notification-settings-manager`, `population-map`, `signing-manager`, `ai-helpdesk-chat`, and `dashboard-shell`.
- GIS and document preview interiors have intentional sizing needs; their route-level frame remains the shared workspace.
- Global visual acceptance remains pending because the available localhost app was configured to use hosted Supabase and the local Supabase API was not running. See `VISUAL-TEST-RESULTS.md`.
