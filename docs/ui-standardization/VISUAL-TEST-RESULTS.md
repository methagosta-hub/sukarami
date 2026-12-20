# Visual Test Results

## Status

**Not complete.** The requested all-route visual run at 1366 × 768 and 1920 × 1080, post-change screenshot set, and contact sheet have not been produced. No route is considered `VERIFIED` in the consistency matrix.

## Safety gate and observed state

- The existing browser tab was already open at `http://localhost:3000/perangkat/dashboard`.
- Read-only inspection showed the page was in Workflow OS and measured the pre-change `.bj-content` padding at approximately 30 px horizontally at the 1366 px viewport override. The route also had a long document height due to its permanent information sections.
- The ignored `.env.local` selects a hosted Supabase backend. The local API endpoint on port 54321 did not accept a connection.
- No button that could mutate records was pressed, no form was submitted, and no data or schema changes were sent. Browser inspection stopped before visiting additional routes; the viewport override was reset.

Because route rendering can load live resident, request, document, permission, and account data, post-change route navigation is blocked until the localhost runtime is connected to the isolated local Supabase instance. Repointing the app to production for visual checks would violate the project's production-safety boundary.

## Checks completed

| Check | Result |
|---|---|
| Route tree inventory under `src/app/perangkat` | Source inventory completed; see `GLOBAL-UI-AUDIT.md` |
| Shared shell and styling source review | Completed |
| Before-state viewport inspection | One already-open Pusat Komando view, read-only |
| Post-change browser inspection | Blocked by hosted backend configuration and unavailable local API |
| All routes at 1366 × 768 | Pending |
| All routes at 1920 × 1080 | Pending |
| Before/after screenshots and contact sheet | Pending |
| TypeScript (`npm run typecheck`) | Passed after the button and variant updates |
| ESLint for tab-updated TSX except `population-map.tsx` | Passed |
| ESLint for `population-map.tsx` | Three existing `react-hooks/set-state-in-effect` findings at lines 723, 2218, and 2401 in unrelated effects; tab markup changes do not touch those state-loading effects |
| ESLint for `signing-manager.tsx` | One existing `react-hooks/set-state-in-effect` finding at lines 351–353 (`setWorkflows` / `setHistory` in an effect); this code was already present in the pre-task recovery snapshot and is unchanged by the button variant edits |
| PostCSS parse of `workflow-os.css` | Passed |
| `git diff --check` | Passed; Git emitted existing LF-to-CRLF working-copy notices |
| Next production build | Not run because the active local environment file selects hosted Supabase and a build may render server routes against that backend |

The shared button layer was source-audited against the requested geometry: 32 px standard height; 28 px only for compact ghost actions; 30 × 30 px icon controls; 5 px corner radius; 12 px text; 15 px icons; content-sized width. Approval, verification, return, and destructive actions use success, warning, and danger variants respectively. Runtime computed-style measurements are still pending and are not claimed as browser-verified.

## Rerun plan

1. Start or restore the project's local Supabase instance and verify the API is reachable on its local endpoint.
2. Start the Next.js app with a development-only environment file that points only to local Supabase. Do not load the ignored hosted `.env.local` values into this preview.
3. Sign in with a local synthetic staff account; do not use production credentials.
4. Visit every route in `MODULE-CONSISTENCY-MATRIX.md` at 1366 × 768 and 1920 × 1080. Exercise tabs, dialogs, drawers, panel collapse/resize, and page navigation without submitting operational mutations.
5. Record left/right workspace edges, toolbar dimensions, overflow, typography, and screenshot paths. Only then change any pending route to `VERIFIED`.
