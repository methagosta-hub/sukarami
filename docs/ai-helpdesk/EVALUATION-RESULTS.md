# AI Help Desk Evaluation Results

## Automated knowledge-routing evaluation

Run with `npm run test:helpdesk`.

The evaluation generates 120 unique operational questions from all 30 allowlisted workspace entries (four question forms per page), distributed across the six Help Desk role codes. It checks route resolution and retrieval, role admission, allowlisted page-context sanitization, and privacy preflight behavior for synthetic identifiers, contact numbers, and credentials.

This validates knowledge routing and safety boundaries. It does **not** score generated LLM answer factuality. That requires an authenticated localhost session and live provider access; a response must be reviewed against the visible page before any relevant entry is marked `verified-workflow`.

## Latest result

- `npm run test:helpdesk`: PASS — 120 question cases, 30 routes, six roles; context and privacy checks passed.
- `npm run typecheck`: PASS.
- ESLint on the changed runtime, widget, registry, and evaluator files: PASS.
- Authenticated local preview: PASS — synthetic Administrator and Kepala Desa test accounts signed in against the local Supabase API at `127.0.0.1:55451`; the preview ran at `http://localhost:3002` from an isolated temporary source copy.
- Live Help Desk responses: PASS — the model distinguished the application approval path from the letter/signing path, returned the legacy linked-house map label, and explained that approval and signing are separate actions with mandate scope.
- Safety boundary: the unauthenticated Help Desk endpoint returned `401`; an additional request after the Administrator account reached the temporary rate limit returned `429`. No production Supabase endpoint was used.
- Limitation: the local aggregate context for linked houses and household records returned zero, so the map answer was checked for route guidance rather than against nonzero synthetic map data. Browser-based visual review remains available at the local preview URL.
