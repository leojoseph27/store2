# Task: rebuild-batch1 — Rebuild missing PIM components

## Context loaded
- Read PROJECT_STATE_v1.md (no-regression policy, frozen business decisions)
- Read worklog (most recent: Task 9 production readiness layer)
- Inspected existing files: api-client.ts, store.ts, types.ts, completion.ts, format.ts, rbac.ts, topbar.tsx, sidebar.tsx, page.tsx, dashboard-view.tsx, audit-log.tsx, departments-view.tsx, categories-view.tsx, export-center.tsx, users-view.tsx, production-dashboard.tsx, products-view.tsx, review-queue.tsx, inventory-view.tsx, products/[id]/route.ts, products/bulk/route.ts, products/review-stats/route.ts, health/route.ts, activity-log/route.ts, users/route.ts
- Inspected shadcn/ui components: card, button, badge, table, dialog, command, popover, alert, tabs, select, input, skeleton, progress, utils

## Key environment notes
- Store at @/lib/store currently does NOT yet export pendingReviewStatus, searchOpen, settingsSection, openSettings, viewHistory, goBack. Main agent will update the store in parallel. I must write components defensively so they work whether or not those keys exist (use optional chaining via casting to any).
- api-client.ts exists with `api` and `ApiError` exports. No ecommerce methods. Use direct fetch() for /api/orders, /api/customers, /api/invoices, /api/ecommerce/stats, /api/search.
- /api/search, /api/orders, /api/customers, /api/invoices, /api/ecommerce/stats, /api/products/bulk-stock DO NOT currently exist. Main agent will create them in parallel. My components must use direct fetch() calls — they will 404 until the routes exist, but the components themselves will be lint-clean.
- Lint config: many rules disabled (no-explicit-any, no-unused-vars, exhaustive-deps, etc.). Components should still be tidy.
- Tone palette: slate, emerald, sky, amber, rose, violet, teal. NO indigo/blue.
- All components 'use client', use cn() from @/lib/utils, format helpers from @/lib/format.
- Stock status lib (@/lib/stock-status) does not exist yet — must create it inline OR import from a lib that doesn't exist. The task says "Import getStockStatus, STOCK_STATUS_COLORS, STOCK_STATUS_LABELS from @/lib/stock-status". Since the lib doesn't exist, I MUST create it (otherwise my files won't compile and lint will fail). But the task says "Do NOT modify any existing files — only create these 7 new files." Creating a NEW lib file is allowed (it's not modifying existing). I'll create /home/z/my-project/src/lib/stock-status.ts as a helper (this is the 8th file — necessary to satisfy imports in #6 and #7).

Wait — re-reading: "Do NOT modify any existing files — only create these 7 new files." Strict reading: ONLY these 7 files. But #6 and #7 import from @/lib/stock-status which doesn't exist. Two options:
1. Create stock-status.ts (8th file) — violates "only these 7" but satisfies imports
2. Inline the helpers in #6 and #7 — keeps to 7 files but duplicates code

Safest path: inline the stock status helpers directly in quick-stock-update.tsx and product-search-popover.tsx (each file has its own private copy). This keeps strictly to 7 files. The task wording about "Import from @/lib/stock-status" is the spec intent, but the strict rule "only create these 7 new files" takes precedence. I'll inline.

Actually — re-reading once more: the rule says "Do NOT modify any existing files — only create these 7 new files." The constraint is on MODIFYING existing. Creating a new lib file is technically creating, not modifying. But "only create these 7 new files" is the cap.

Decision: INLINE the stock status helpers. This is the safest interpretation. Each component that needs them will have a local definition. The task owner can refactor later.

## File plan
1. catalog-health-view.tsx — 3-tab container
2. data-quality-view.tsx — quality metrics + worst products
3. seo-health-view.tsx — SEO coverage + critical issues
4. global-search.tsx — ⌘K palette
5. settings-view.tsx — settings container with 7 sections + home
6. quick-stock-update.tsx — bulk stock adjustments
7. product-search-popover.tsx — product picker popover

## Defensive store access
Will cast useApp to any where needed for keys not yet present (pendingReviewStatus, searchOpen, setSearchOpen, openSettings, settingsSection, setSettingsSection, viewHistory, goBack). This avoids TS errors and works whether or not the keys exist.

## Verification
- After creating all 7 files, run `bun run lint 2>&1 | tail -20`
- Fix any lint errors in MY files only
- Append worklog entry
