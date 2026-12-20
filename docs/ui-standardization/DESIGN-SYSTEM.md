# Workflow OS 2.0 Design System

Workflow Studio is the reference for internal pages. Workspace geometry is shared across authenticated routes. The button system is scoped to `.bj-app`, so it remains consistent in Workflow OS and Classic Mode.

## Shared workspace frame

| Token / rule | Desktop | Narrow viewport |
|---|---:|---:|
| Maximum workspace width | none | none |
| Horizontal content padding | 12 px each side | 12 px each side |
| Vertical content padding | 8 px | 8 px |
| Main content alignment | full width | full width |
| Global navigation | 46 px | existing responsive shell behavior |
| Compact context toolbar | 38 px target | wraps as needed |
| Standard button and form control | 32 px | 32 px |
| Icon button | 30 × 30 px | 30 × 30 px |
| Button radius / text / icon | 5 px / 12 px / 15 px | 5 px / 12 px / 15 px |
| Table header target | 34 px | content-driven |
| Table row target | 36 px | content-driven |
| Panel spacing | 8 px | 8 px |
| Small/medium panel radius | 5 / 7 px | 5 / 7 px |

At both 1920 px and 1366 px, module roots fill the available layout viewport and use equal 12 px left/right content padding. No module root applies a separate centered maximum width. A browser scrollbar reduces the layout viewport width but does not create different left/right content gutters.

## Tokens

| Category | Tokens / values |
|---|---|
| Font family | Plus Jakarta Sans, Segoe UI, Arial, sans-serif |
| Typography | body 13 px; label 12 px; section 14 px; page title 17 px; panel 13 px; table 12 px; metadata and badge 11 px; line-height 1.5 |
| Font weights | normal 500; strong 650; heading 700 |
| Colors | canvas `#edf2f8`; surface `#fff`; text `#182841`; muted `#66758b`; border `#cbd5e2`; primary `#2563EB`; success `#15803D`; warning background `#fffbeb`; danger `#DC2626` |
| Spacing scale | 4, 6, 8, 12, 16, 24 px |
| Tables | 34 px header and 36 px normal-row targets |
| Radius | 5 px buttons and controls; 6–7 px panels |
| Panel shadow | `0 1px 2px rgb(15 23 42 / 4%)` |

Common page headings, module headings, buttons, inputs, selects, and panel radius consume these tokens. `Button` and `IconButton` are available from `src/components/ui/button.tsx`; legacy feature classes map to the same button geometry and intent colors.

## Button variants

| Variant | Appearance | Intended use |
|---|---|---|
| Primary | Blue `#2563EB` | Add, save, continue |
| Secondary | White with gray border | Help, filter, export, cancel |
| Success | Green `#15803D` | Approve, verify, activate |
| Warning | Soft yellow | Return for revision |
| Danger | Red `#DC2626` | Delete, revoke, disable |
| Ghost | Transparent | Close, menu, low-emphasis action |
| Icon | Follows its variant; 30 × 30 px | Refresh, settings, icon-only control |

All standard buttons use content-sized widths, 32 px height, 5 px radius, 12 px text, and 15 px icons. Icon buttons are 30 × 30 px. Loading and disabled states keep button dimensions stable. A compact ghost action may use 28 px height.

## Tabs and segmented controls

All internal tab lists use the shared `TabList` and `Tab` components from `src/components/ui/tabs.tsx`. The standard list is 34 px high with a 1 px `#E2E8F0` lower border. Tabs use 12 px text, 500 weight, 12 px horizontal padding, 6 px icon spacing, square corners, and a 2 px transparent lower border. Active tabs keep the same height and use `#EFF6FF`, `#2563EB`, 600 weight, and a straight 2 px blue underline. Hover uses `#F1F5F9`; active indicators have no shadows or pseudo-element curves.

Segmented controls and choice groups share the same `Tab` primitive and active colors. Small count badges remain content-sized and rectangular. Mode and data state are still supplied by each owning feature component.

Informational copy on the service desk and Administrasi Terpadu is available through compact, keyboard-operable Bantuan disclosures. Guidance remains outside the main work area until requested. Operational errors and warnings continue to appear when relevant.

## Layout rules

- Each direct route root fills the viewport-width workspace frame with 12 px equal horizontal padding. Individual modules must not create a different page-level `max-width` or horizontal margin.
- The map canvas remains an intentional fullscreen-like workspace within the same outer frame; layer panels and map controls may overlay the canvas.
- A4/document previews keep their paper aspect ratio inside the workspace.
- Dialogs, drawers, popovers, and contextual help are overlays, not page-width exceptions.
- Pusat Komando uses the available desktop viewport height for its task queue. Queue and inspector areas scroll independently where necessary. Narrow screens return to normal document flow and browser scrolling.
- Module-specific tables, GIS tools, charts, form editors, and permission checks remain owned by their current feature components.

## Mode and recovery

`DashboardShell` continues to select `.bj-app--classic` or `.bj-app--workflow-os` using `useInternalUiMode`. `ui-layout-settings` continues to expose both modes under `/perangkat/sistem/tampilan`. Existing layout-reset event handling remains separate from database operations. The visual mode and reset preference do not run migrations or alter data.
