# Knowledge Maintenance

## Single route manifest

`src/lib/ai-helpdesk/workspace-knowledge.ts` is the route and knowledge registry used by the Help Desk runtime. It records route, page label, workspace, purpose, supported procedures/actions, limitations, and verification status. The dashboard's navigation labels remain defined in `DashboardShell`; when navigation changes, update both the UI and registry in the same change and verify route resolution.

## Updating knowledge safely

1. Inspect the real page, its route, navigation label, toolbar, tabs, selected-record inspector, and disabled-action states.
2. Trace the operational action to its UI permission checks and current state requirements; do not expose implementation details in user answers.
3. Update the matching registry entry and guide documentation. Mark `verified-workflow` only after end-to-end behavior has been reviewed; use `verified-navigation` when only route/menu identity is verified.
4. Update `WORKSPACE_KNOWLEDGE_VERSION`, date, and relevant evaluation cases.
5. Run the Help Desk static evaluation and application typecheck. When credentials and local services are available, ask representative questions in localhost and review actual responses.
6. Keep Classic Mode instructions separate. If verified Classic guidance is absent, the AI must ask what menu the user sees rather than mixing labels.

## Runtime retrieval

At most three existing operational articles and three query-matched registry entries are selected. The allowlisted current page entry is added when available. Role names come from the authenticated server context. Route, active tab, and mode sent by the client are context only and cannot authorize an action. The AI no longer receives generated repository-wide source snippets or a schema snapshot.

## Verification metadata

Each entry includes route, workspace, source reference (its module and the page/UI), and verification status. The registry has a global version and update date. Review dates should be advanced only after actual UI review, not merely when prose changes.
