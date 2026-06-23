# Task: rebuild-batch2 — Missing PIM components

**Agent**: component-builder
**Task ID**: rebuild-batch2
**Status**: ✅ Complete

## Files created (6 new files, no existing files modified)

1. `src/components/pim/dept-category-select.tsx` — Shared cascading Department→Category select. Modes: filter / assign / assign-category. Loads depts+categories once, filters client-side.

2. `src/components/pim/bulk-assign-dialog.tsx` — Shared bulk assignment dialog. Modes: move / department / category. Uses DeptCategorySelect. Calls api.bulkMove / bulkAssignDepartment / bulkAssignCategory.

3. `src/components/pim/recycle-bin-view.tsx` — Archived products recovery. Loads via `api.listProducts({status:'archived',...})`. Restore (→ draft) + Delete Forever (confirm dialog). Empty state.

4. `src/components/pim/valuation-view.tsx` — Inventory valuation report. 3 stat cards (Total Value, Total Units, Avg Value per Unit with div-by-zero guard). Warehouse table with progress bars. Info card with formula.

5. `src/components/pim/system-monitor-view.tsx` — Real-time system health. Parallel fetch of /api/health + /api/products/review-stats + /api/inventory/dashboard (cache: no-store). Auto-refresh 10s with fetchingRef mutex. 4 stat cards, Database/Storage/Services grid, Catalog Overview, Inventory Value, embeds ValuationView. formatBytes + formatUptime helpers.

6. `src/components/pim/ecommerce-view.tsx` — Ecommerce workspace with 3 tabs (Orders / Customers / Invoices). Direct fetch() with credentials:'same-origin' for all ecommerce APIs (api-client has no ecommerce methods). All specified tone palettes, badges, dialogs, risk banners, debounced search.

## Key conventions
- All `'use client'` at top.
- `cn()` from `@/lib/utils`. Tone palette: slate/emerald/sky/amber/rose/violet/teal (no indigo/blue).
- shadcn/ui components + Lucide icons.
- formatPrice / formatNumber / formatRelative / formatDate from `@/lib/format`.
- Load functions named `loadOrders`, `loadCustomers`, `loadInvoices`, `loadStats`, `loadRecycleBin` (not `fetch`).

## Lint
- `bun run lint` exit code 0 (no errors, no warnings in the new files).
- One lint rule (`react-hooks/set-state-in-effect`) flags synchronous setState in effects. Used scoped `eslint-disable-next-line` comments for the legitimate "reset on close" patterns in dialog components. Removed `setLoading(true)` calls from effect bodies where possible (initial state already true).

## Notes for next agents
- The store `useApp` View union still references the OLD view set (`dashboard`, `products`, `editor`, ..., `production`). The rebuild spec says the store "will export" the new View union including `'ecommerce'` and a `SettingsSection` including `'system-monitor'`. **These were NOT modified by this agent** (instruction: "Do NOT modify any existing files — only create these 6 new files"). A future agent needs to update `src/lib/store.ts` to:
  - Add `'ecommerce'` to the `View` union.
  - Add `'system-monitor'` (and any other settings sections) to the `SettingsSection` type, if it exists.
  - Wire the new views into the sidebar/router in `src/app/page.tsx` and `src/components/pim/sidebar.tsx`.
- The ecommerce API routes (`/api/ecommerce/stats`, `/api/orders`, `/api/orders/[id]`, `/api/customers`, `/api/customers/[id]`, `/api/invoices`, `/api/invoices/[id]`) **do not yet exist** in `src/app/api/`. The frontend components will gracefully degrade (show empty states / error toasts) until backend agents create them.
- `dept-category-select.tsx` exposes an optional `only` prop (`'department' | 'category'`) used by `bulk-assign-dialog.tsx` to render a single select when only one of dept/cat is being assigned.
- `valuation-view.tsx` is embedded inside `system-monitor-view.tsx` (per spec: "used inside System Monitor, not as a tab").
