# PIM Studio — Changelog

## System Architecture

### Sidebar (7 items)
1. **Dashboard** — KPI cards (Total Products, Warehouse Stock, Low Stock, With Images, Missing Content), stock breakdown, department/category overview
2. **Products** — Product list with search, advanced filters (Color, Material, Country, Visibility, Stock Status), bulk operations, export
3. **Catalog Health** — Review Queue, Data Quality, SEO Health (3 tabs)
4. **Inventory** — Stock Ledger, Stock Movements, Quick Stock Update (3 tabs)
5. **Ecommerce** — Orders, Customers, Invoices, Returns, Refunds (5 tabs)
6. **Import** — Excel import with Create/Update/Upsert modes
7. **Settings** — Departments, Categories, Export Center, Recycle Bin, Users & Roles, Audit Log, System Monitor

### Ecommerce Structure (5 tabs)
- **Orders** — Search by order #/customer/phone/invoice, 11 status filter chips, stat cards, order detail dialog with risk warnings + line items + status transitions
- **Customers** — Search by name/email/phone, risk filter chips (All/Green/Yellow/Red), customer detail dialog with orders + risk details + notes
- **Invoices** — Search by invoice #, invoice detail dialog with customer + order + line items + totals
- **Returns** — Search by return #, 5 status filter chips (All/Requested/Approved/Rejected/Received), return detail dialog with items + audit trail, approve/reject/receive actions
- **Refunds** — Search by refund #, 5 status filter chips (All/Pending/Approved/Rejected/Refunded), refund detail dialog with linked invoice + audit trail, approve/reject/issue actions

### Inventory Structure (3 tabs)
- **Stock Ledger** — Immutable transaction history with type/warehouse filters, pagination
- **Stock Movements** — Record stock arrivals, adjustments, damage write-offs, return restocks with reason + reference number + notes
- **Quick Stock Update** — Spreadsheet-like bulk stock adjustments with +/- controls

### Customer Risk System
- **Green** (Normal) — No restrictions
- **Yellow** (Warning) — Order allowed, override auto-logged
- **Red** (High Risk) — Order blocked without `riskOverrideReason`, override logged with by/reason/timestamp
- Risk filters: All/Green/Yellow/Red chips on Customers tab
- Risk details: reason, evidence, notes, flagged by, flagged at

### Returns Workflow
- Status: `requested → approved → received → restocked` (or `rejected`)
- Create return against delivered orders only
- Items track condition: `new` | `opened` | `damaged` | `defective`
- On receive: items with condition `new`/`opened` are auto-restocked (stock-in ledger entry); `damaged`/`defective` go to write-off
- Full audit trail: requestedBy/At, approvedBy/At, receivedBy/At, rejectedBy/At + rejectionReason

### Refunds Workflow
- Status: `pending → approved → refunded` (or `rejected`)
- Create refund against any order with an invoice
- Refund methods: bank_transfer, cash, store_credit, knet_reversal
- Full audit trail: requestedBy/At, approvedBy/At, rejectedBy/At, refundedBy/At

### Product History
- Product Editor has 2 tabs: **Details** (form) + **History** (stock movement timeline)
- History shows: Date, User, Action (color-coded badge), Reference, Before, After
- Lazy-loaded only when tab is clicked
- Disabled for new products (no history)

### Import Modes
- **Create** — Only create new products (duplicates = error)
- **Update** — Only update existing products (match by ND Number/Barcode/Item Code)
- **Upsert** — Create new + update existing
- Stock updates REPLACE existing stock (not increment) + create adjustment ledger entries
- Full import report: total, imported, updated, skipped, errors

### Image Management
- Upload (drag & drop, multi-file, auto-compressed + thumbnails)
- Delete (with primary reassignment)
- Reorder (drag & drop via dnd-kit)
- Set Primary (star button)
- **Replace** (new) — Swaps image in-place, preserves sort order + primary status

### Global Search (⌘K)
- 9 search scopes: Products, Orders, Customers, Invoices, Categories, Departments, Barcodes, ND Numbers, Item Codes
- Debounced search (200ms) with AbortController
- Type-aware routing (product→editor, order/customer→ecommerce, etc.)

### Scroll Fixes
- `html, body { height: 100%; overflow: hidden; }` — browser can never scroll
- `<main>` has `position: relative` + `overflow-y: auto` — single scroll container
- Radix UI hidden inputs (Checkbox/Switch) contained within `<main>` via `position: relative`
- Sticky footer + sticky save bar work correctly within the scroll container

### KPI Fixes
- `CurrencyValue` component with container queries (`cqi` units)
- KWD prefix on line 1 (small), amount on line 2 (bold, responsive font via `clamp()`)
- `min-w-0` + `overflow-hidden` on wrapper prevents card overflow
- `[container-type:inline-size]` on card root enables cqi units
- Tested: KWD 999.999, 69,178.574, 132,888.700, 999,999.999, 9,999,999.999 — all fit

### Stock Consistency
- `Product.totalWarehouses = Product.shuwaikhShowroom + Product.shuwaikhBasement` (always)
- `VariantInventory` mirrors Product columns (showroom quantity + basement quantity = total)
- Order creation decrements both Product columns AND VariantInventory + creates stock-out ledger entry
- Order cancellation restores both + creates stock-in ledger entry
- Return receive restores both (for sellable items) + creates stock-in ledger entry
- Public API reads `Product.totalWarehouses` — single source of truth for website stock

### Dead Code Removed
- `warehouses-view.tsx` (366 lines) — deleted
- `suppliers-view.tsx` (18KB) — deleted
- `purchase-orders-view.tsx` (44KB) — deleted
- Dead TransfersTab code in inventory-view.tsx (518 lines) — deleted
- Dead warehouse/supplier/PO methods in api-client.ts — deleted
- "Pending Transfers" + "Pending POs" stats — removed

### Product Visibility System
- `isVisible` — Controls storefront visibility (hidden = invisible on website)
- `isDiscontinued` — Marks product as discontinued (invisible on website, kept for reference)
- `status` — draft/review/enriched/approved/published/archived
- `totalWarehouses` — Stock level (0 = out of stock)
- `lowStockThreshold` — Per-product threshold for low-stock warning
- Public API filter: `isVisible=true AND isDiscontinued=false AND status IN [approved,published] AND completion>=80%`

---

## Business Simulation Fixes

> These fixes were applied during the Full Business Process Simulation (15-phase end-to-end
> workflow verification). Each fix is protected by non-regression rules and audit scripts so
> it cannot silently disappear in a future recovery.

### Fix 1 — Return Validation Scoping Bug

| Field | Details |
|-------|---------|
| **Root cause** | The `priorReturned` aggregate query in `POST /api/returns` used an `OR` clause that included `{ orderItemId: it.orderItemId }` where `orderItemId` was `undefined`. Prisma treats `{ orderItemId: undefined }` as "match any record", so the query summed return items across **ALL orders** for the matching product — not just returns for the current order. |
| **Files affected** | `src/app/api/returns/route.ts` |
| **Behavior before** | A new return on an order that had **never** been returned before was rejected with `"cannot return N (already returned X, original qty Y)"` where `X` was the total quantity of that product returned across **every other order** in the system. Returns were effectively blocked once any order had returned that product. |
| **Behavior after** | The query is always scoped to `return: { orderId: order.id, status: { not: 'rejected' } }` and matches by either `orderItemId` (when provided) or `productId` (fallback) — never via an unscoped `OR`. Returns now validate quantity **only against returns belonging to the same order item**. |

### Fix 2 — Return Number Retry Exhaustion

| Field | Details |
|-------|---------|
| **Root cause** | The `RET-YYYYMMDD-XXXX` generation loop retried only **5 times** on P2002 (unique constraint) collisions. After seeding 18 returns with today's date, the 5-attempt budget could not skip past the existing sequence numbers, so new return creation failed with `"Failed to generate a unique return number"`. |
| **Files affected** | `src/app/api/returns/route.ts` |
| **Behavior before** | `for (let attempt = 0; attempt < 5; attempt++)` — return creation failed after the 5th collision when more than 5 same-day returns already existed. |
| **Behavior after** | `for (let attempt = 0; attempt < 20; attempt++)` — the generator now supports at least **20 retry attempts**, allowing up to 20 same-day collisions to be skipped before failing. |

### Fix 3 — Refund Number Retry Exhaustion

| Field | Details |
|-------|---------|
| **Root cause** | The `REF-YYYYMMDD-XXXX` generation loop retried only **5 times** on P2002 collisions. Identical exhaustion pattern to Fix 2 — after seeding 18 refunds with today's date, new refund creation failed with `"Failed to generate a unique refund number"`. |
| **Files affected** | `src/app/api/refunds/route.ts` |
| **Behavior before** | `for (let attempt = 0; attempt < 5; attempt++)` — refund creation failed after the 5th collision when more than 5 same-day refunds already existed. |
| **Behavior after** | `for (let attempt = 0; attempt < 20; attempt++)` — the generator now supports at least **20 retry attempts**, allowing up to 20 same-day collisions to be skipped before failing. |
