# PIM STUDIO — Master Project Recovery Document

> **Single source of truth.** If the entire codebase is lost, reverted, or corrupted, a developer or AI agent can rebuild the system 100% accurately using only this document plus the files in the `docs/` and `scripts/` directories.

---

## Phase 2 — Business Purpose

| Field | Value |
|-------|-------|
| **Company** | AL-NASSIM GOLDEN GROUP |
| **System name** | PIM STUDIO |
| **Purpose** | Product Information Management System for Ecommerce Operations |
| **NOT** | ERP, Accounting, Procurement, Supplier Management, Purchase Orders, Warehouse Management |

The PIM is used by the ecommerce/catalog team only. Daily responsibilities: add products, update products, upload images, update stock, hide/show products, process customer orders, process returns, process refunds, handle customer issues, export catalog data.

The ERP handles procurement, suppliers, purchase orders, and warehouse operations. The PIM does NOT replicate these.

---

## Phase 3 — Final Sidebar Structure

The sidebar has exactly **7 items**, in this order:

```
Dashboard
Products
Catalog Health
Inventory
Ecommerce
Import
Settings
```

**Explicitly REMOVED (must never reappear):**
- Suppliers
- Purchase Orders
- ERP modules
- Multi-warehouse management
- Brands tab (managed via Settings only)

---

## Phase 4 — Settings Structure

Settings has 3 groups, 7 sections:

```
Catalog
  ├── Departments
  └── Categories

Operations
  ├── Export Center
  └── Recycle Bin

Administration
  ├── Users & Roles
  ├── Audit Log
  └── System Monitor
```

**System Monitor** contains the Valuation report (previously a separate Inventory tab — moved here).

---

## Phase 5 — Inventory System

### Tabs (exactly 3)

| Tab | Purpose |
|-----|---------|
| **Stock Ledger** | Immutable transaction history (all stock movements) with type/warehouse filters + pagination |
| **Stock Movements** | Record stock arrivals, manual adjustments, damage write-offs, return restocks |
| **Quick Stock Update** | Spreadsheet-like bulk stock adjustments with +/- controls |

### Stock Architecture

```
Total Stock = Showroom Stock + Basement Stock
```

- `Product.shuwaikhShowroom` — stock at Shuwaikh Showroom
- `Product.shuwaikhBasement` — stock at Shuwaikh Basement
- `Product.totalWarehouses` — **read-only**, always computed as `showroom + basement`
- `VariantInventory` mirrors Product columns (showroom quantity + basement quantity)
- Total stock is **never stored independently** — it is always the sum

### Stock Locations (only 2)

- Shuwaikh Showroom (code: `SHOWROOM`)
- Shuwaikh Basement (code: `BASEMENT`)

No third warehouse. No warehouse CRUD UI.

---

## Phase 6 — Product Editor

### Tabs (2)

| Tab | Purpose |
|-----|---------|
| **Details** | Full product form (all sections below) |
| **History** | Stock movement timeline (lazy-loaded, disabled for new products) |

### Details Tab Sections

1. **General Information** — Department (required), Category (required), Brand (optional), Status (draft/review/enriched/approved/published/archived)
2. **Descriptions** — Product Overview, Short Description, Exceed English Description, Exceed Arabic Description (RTL)
3. **Identifiers** — ND Number, Barcode (unique), Item Code (unique), SR (serial number)
4. **Dimensions** — Length, Width, Height, Diameter, Volume, PCS
5. **Origin** — Made In (country)
6. **SEO** — Slug, Meta Title, Meta Description, Keywords, Canonical URL, OG Title, OG Description, OG Image
7. **Homepage Flags** — Featured, Best Seller, New Arrival, Promotional, Clearance, Recommended
8. **Features** — Sortable repeater (feature text + sort order)
9. **Specifications** — Sortable repeater
10. **Applications** — Sortable repeater
11. **Colors** — Multi-select with "Add custom" support
12. **Materials** — Multi-select with "Add custom" support
13. **Additional Info** — Multi-select with "Add custom" support
14. **Media** — Image Manager (upload, delete, reorder, set primary, replace)
15. **Inventory & Visibility** — Showroom stock, Basement stock, Total stock (read-only), Low Stock Warning Threshold, Stock status badge, Warning banner, Visible on storefront toggle, Discontinued toggle

### Key Rules

- **Total Stock is read-only** — always `showroom + basement`, auto-computed
- **Low Stock Warning Threshold** — per-product, not global. Drives stock status: `stock > threshold → In Stock`, `0 < stock ≤ threshold → Low Stock`, `stock = 0 → Out of Stock`
- **Warning banner** — amber alert shown only when stock is at/below threshold
- **Discontinued toggle** — removes from public API, keeps in PIM for reference

---

## Phase 7 — Quick Stock Update

### Behavior

| Column | Description |
|--------|-------------|
| Current Stock | Read-only, from DB |
| Stock Change | Editable number input + +/- buttons (disabled when resulting < 0) |
| Resulting Stock | Auto = Current + Change (color-coded: emerald for increase, rose for decrease) |

**Mode:** Adjustment (delta), NOT replacement. The user enters a +/- delta, not a new absolute value.

### Features

- **Search**: Debounced 300ms by name, ND number, barcode, item code
- **Sort**: Recently Updated, Recently Created, Lowest Stock, Highest Stock, Name A-Z, Name Z-A
- **Filter**: All, In Stock, Low Stock, Out of Stock, Visible, Hidden
- **Scroll**: Table has `max-h-[55vh]` with sticky header
- **Sticky save footer**: Shows dirty-count badge, validity indicator, Reset All + "Save All Stock Changes (N)" buttons
- **Save**: POST `/api/products/bulk-stock` with `{ updates: [{ id, adjustment }] }`

---

## Phase 8 — Ecommerce Module

### Tabs (exactly 5)

| Tab | Purpose |
|-----|---------|
| **Orders** | Order list with search + 11 status filter chips + stat cards + order detail dialog |
| **Customers** | Customer list with search + risk filter chips (All/Green/Yellow/Red) + customer detail dialog |
| **Invoices** | Invoice list with search + invoice detail dialog |
| **Returns** | Return list with search + 5 status filter chips + return detail dialog + approve/reject/receive actions |
| **Refunds** | Refund list with search + 5 status filter chips + refund detail dialog + approve/reject/issue actions |

### Order Workflow

```
Pending → Confirmed → Processing → Packed → Shipped → Out For Delivery → Delivered
                                                                                    ↓
                                                                                 Cancelled
```

- Order creation decrements stock + creates stock-out ledger entry
- Order cancellation restores stock + creates stock-in ledger entry
- Order cancellation decrements customer totalOrders/totalSpend
- Order cancellation voids related invoices

### Order Search

Searches by: Order Number, Customer Name, Customer Phone, Invoice Number (all simultaneously).

---

## Phase 9 — Customer Risk System

### Risk Levels

| Level | Color | Behavior |
|-------|-------|----------|
| **Green** (Normal) | Emerald | No restrictions |
| **Yellow** (Warning) | Amber | Order allowed, override auto-logged |
| **Red** (High Risk) | Rose | Order blocked without `riskOverrideReason` |

### Risk Fields

- `riskLevel` — green | yellow | red
- `riskReason` — why the customer was flagged
- `riskEvidence` — supporting evidence (e.g., invoice number)
- `riskNotes` — additional context for staff
- `riskFlaggedBy` — email of user who set the flag (auto-stamped)
- `riskFlaggedAt` — timestamp when flag was set (auto-stamped)
- `notes` — general customer notes (e.g., "COD refused twice", "VIP customer")

### Order Banners

- **Red customer**: Rose alert banner — "High Risk Customer. Verify customer before dispatching goods."
- **Yellow customer**: Amber alert banner — "Customer has previous order issues."

### Risk Filters

Customers tab has filter chips: All / Green (Normal) / Yellow (Warning) / Red (High Risk)

---

## Phase 10 — Returns Workflow

### Status Flow

```
Requested → Approved → Received → Restocked
              ↓
           Rejected
```

### Process

1. **Create Return** — Against a delivered order. Items specify quantity + condition (new/opened/damaged/defective)
2. **Approve Return** — Staff reviews and approves. Stamps `approvedBy` + `approvedAt`
3. **Receive Return** — Staff confirms physical receipt. Stamps `receivedBy` + `receivedAt`

### Receiving Behavior

- Items with condition **`new`** or **`opened`** → **auto-restocked** (stock-in ledger entry, VariantInventory + Product columns updated)
- Items with condition **`damaged`** or **`defective`** → **NOT restocked** (write-off, `restocked` flag stays false)

### Validation

- Return quantity cannot exceed original order item quantity (validated by both `orderItemId` and `productId`)
- Double-receive is rejected (409)
- Cannot receive a return that isn't in `approved` status

### Audit Trail

Every return records: `requestedBy/At`, `approvedBy/At`, `receivedBy/At`, `rejectedBy/At` + `rejectionReason`

---

## Phase 11 — Refunds Workflow

### Status Flow

```
Pending → Approved → Refunded
              ↓
           Rejected
```

### Process

1. **Create Refund** — Against an order with an invoice. Specify amount + reason
2. **Approve Refund** — Staff reviews and approves. Stamps `approvedBy` + `approvedAt`
3. **Issue Refund** — Staff issues the refund. Specify method (bank_transfer/cash/store_credit/knet_reversal). Stamps `refundedBy` + `refundedAt`

### Key Rule

**Refund method MUST persist.** The `method` field is saved to the database when the refund is issued. (This was a bug — fixed by reading `method` from the request body in the issue endpoint.)

### Validation

- Refund amount cannot exceed order total
- Double-approve is rejected (409)
- Cannot issue a refund that isn't in `approved` status

### Side Effects

- Invoice status → `refunded`
- Order payment status → `refunded`
- Stock is **NOT** changed by refunds (only returns change stock)

---

## Phase 12 — Product Visibility Rules

| State | Field | PIM List | Public API | Website |
|-------|-------|----------|------------|---------|
| **Visible** | `isVisible=true` | Shown | Shown (if published + completion ≥ 80%) | Purchasable |
| **Hidden** | `isVisible=false` | Shown (with badge) | NOT shown | Invisible |
| **Discontinued** | `isDiscontinued=true` | Shown (with badge) | NOT shown | Invisible |
| **Out of Stock** | `totalWarehouses=0` | Shown | Shown with `stock=0` | Unavailable |
| **Low Stock** | `totalWarehouses ≤ lowStockThreshold` | Shown | Shown | Purchasable with warning |

### Public API Filter

```
WHERE isVisible = true
  AND isDiscontinued = false
  AND status IN ('approved', 'published')
  AND completion_score >= 80%
```

---

## Phase 13 — Search System

### Global Search (⌘K)

9 search scopes, all searched simultaneously:

1. Products (by name)
2. Orders (by order number)
3. Customers (by name, email, phone)
4. Invoices (by invoice number)
5. Categories (by name)
6. Departments (by name)
7. Barcodes (product barcode field)
8. ND Numbers (product ndNumber field)
9. Item Codes (product itemCode field)

### Phone Normalization

Kuwait phone numbers are normalized using `normalizePhone()`:
1. Strip all non-digits
2. Drop leading `00`
3. Drop Kuwait country code `965` (for short local numbers ≥ 7 digits)
4. Result: bare local number (e.g., `99881234`)

This enables searching customers by partial phone number regardless of format (`+965 9988 1234` → `99881234`).

---

## Phase 14 — UI Rules

### Scroll Rules (Non-Negotiable)

| Rule | Implementation |
|------|---------------|
| No browser double-scroll | `html, body { height: 100%; overflow: hidden; }` in `globals.css` |
| Only one scroll container | `<main>` has `position: relative; overflow-y: auto;` in `page.tsx` |
| No blank white area after content | Footer uses `mt-auto` in a `flex flex-col` root |
| No sticky inventory panels | All panels use normal document flow (no `position: sticky` on inventory cards) |
| Sidebar independent scrolling | Sidebar `<nav>` has its own `overflow-y-auto` |
| Radix hidden inputs contained | `position: relative` on `<main>` prevents abs-positioned inputs from escaping to `<html>` |

### KPI Overflow Rules

| Rule | Implementation |
|------|---------------|
| No KPI overflow | `CurrencyValue` component with container queries (`cqi` units) |
| No clipping | `min-w-0` + `overflow-hidden` on wrapper |
| Responsive font | `clamp(0.5rem, min(7cqi, 1.6vw), 1.5rem)` |
| KWD on separate line | Small prefix span + large amount span |
| No `break-all` or `break-words` | Numbers stay intact on one line |

### Color Palette

| Allowed | Prohibited |
|----------|-----------|
| slate, emerald, amber, rose, sky, violet, teal | indigo, blue |

---

## Phase 15 — Known Bugs Fixed

### 1. Customer Names Blank in Orders Table

| Field | Details |
|-------|---------|
| **Root cause** | UI code read `o.customerName` (flat field) but API returns nested `customer: { firstName, lastName }` |
| **Files changed** | `src/components/pim/ecommerce-view.tsx` |
| **Solution** | Updated Order interface to include nested `customer` object. Changed rendering to use `customerDisplayName(o)` helper which falls back to `customer.firstName + lastName` |

### 2. Order Totals Blank (showed "—")

| Field | Details |
|-------|---------|
| **Root cause** | UI code read `o.total` but API returns `grandTotal` |
| **Files changed** | `src/components/pim/ecommerce-view.tsx` |
| **Solution** | Changed all `o.total` / `order.total` references to `o.grandTotal ?? o.total` |

### 3. Invoice Mapping (Customer/Order blank)

| Field | Details |
|-------|---------|
| **Root cause** | Invoice API serializer didn't expose flat `customerName` / `orderNumber` fields |
| **Files changed** | `src/app/api/invoices/route.ts`, `src/app/api/invoices/[id]/route.ts` |
| **Solution** | Updated `serialize()` to add flat `customerId`, `customerName`, `orderNumber`, `invoiceDate`, `items` fields |

### 4. Stock Mismatch (showroom + basement ≠ total)

| Field | Details |
|-------|---------|
| **Root cause** | Test scripts modified stock via DB without updating all 3 columns consistently |
| **Files changed** | Database records (manual fix) |
| **Solution** | Recomputed `totalWarehouses = shuwaikhShowroom + shuwaikhBasement` for all products. Added `scripts/data-integrity.ts` to catch future mismatches |

### 5. Double Scrolling (browser + main both scroll)

| Field | Details |
|-------|---------|
| **Root cause** | Radix UI hidden `<input>` elements (Checkbox/Switch) had `position: absolute` with no positioned ancestor, causing them to use `<html>` as containing block and extend `document.documentElement.scrollHeight` |
| **Files changed** | `src/app/page.tsx` (added `relative` to `<main>`), `src/app/globals.css` (added `html, body { overflow: hidden; height: 100% }`) |
| **Solution** | `position: relative` on `<main>` contains abs-positioned descendants. `overflow: hidden` on html/body prevents browser scroll |

### 6. KPI Overflow (currency values extending outside cards)

| Field | Details |
|-------|---------|
| **Root cause** | Inventory StatCard used `truncate` class which clipped values. Ecommerce StatCard rendered currency as single `text-xl` string |
| **Files changed** | `src/components/pim/currency-value.tsx` (new), `src/components/pim/ecommerce-view.tsx`, `src/components/pim/inventory-view.tsx`, `src/components/pim/system-monitor-view.tsx`, `src/components/pim/valuation-view.tsx` |
| **Solution** | Created `CurrencyValue` component with container queries (`cqi` units), `min-w-0`, `overflow-hidden`, responsive font sizing via `clamp()` |

### 7. Refund Method Not Persisting

| Field | Details |
|-------|---------|
| **Root cause** | `/api/refunds/[id]/issue` route didn't read `method` from request body — only updated `status`, `refundedBy`, `refundedAt` |
| **Files changed** | `src/app/api/refunds/[id]/issue/route.ts` |
| **Solution** | Added `body.method` to the Prisma update data: `method: body.method ?? existing.method ?? null` |

### 8. Returns Over-Quantity Validation Gap

| Field | Details |
|-------|---------|
| **Root cause** | Returns API validation only checked quantity when `orderItemId` was provided. Items with only `productId` skipped validation |
| **Files changed** | `src/app/api/returns/route.ts` |
| **Solution** | Added `productId` → `orderItem` fallback mapping. Validation now checks by both `orderItemId` and `productId` |

### 9. Missing API Authentication (27 routes unauthenticated)

| Field | Details |
|-------|---------|
| **Root cause** | 27 API routes (products, inventory, import, export, departments, categories, brands, warehouses, exports) had no `getCurrentUser()` check |
| **Files changed** | 27 route files (all in `src/app/api/`) |
| **Solution** | Added `getCurrentUser()` auth check to every handler. Unauthenticated → 401. Public API routes remain open |

### 10. Hidden Products Leaking to Public API

| Field | Details |
|-------|---------|
| **Root cause** | Public API filtered by `status` but not by `isVisible` |
| **Files changed** | `src/app/api/public/products/route.ts` |
| **Solution** | Added `{ isVisible: true }` and `{ isDiscontinued: false }` to the WHERE clause |

---

## Phase 16 — Database Structure

### Models

```
Product
  ├── Department (optional, SetNull on delete)
  ├── Category (optional, SetNull on delete)
  ├── Brand (optional, SetNull on delete)
  ├── ProductFeature[] (cascade)
  ├── ProductSpecification[] (cascade)
  ├── ProductApplication[] (cascade)
  ├── ProductColor[] (cascade)
  ├── ProductMaterial[] (cascade)
  ├── ProductAdditionalInfo[] (cascade)
  ├── ProductImage[] (cascade)
  ├── ProductVariant[] (cascade)
  │    └── VariantInventory[] (cascade)
  │         └── Warehouse
  └── InventoryTransaction[] (SetNull on delete)

Customer
  ├── Order[] (cascade)
  ├── Return[] (cascade)
  └── Refund[] (cascade)

Order
  ├── Customer (cascade)
  ├── OrderItem[] (cascade)
  │    └── Product (SetNull on delete)
  ├── Invoice[] (cascade)
  ├── Return[] (cascade)
  └── Refund[] (cascade)

Invoice
  ├── Order (cascade)
  └── Refund[] (SetNull on delete)

Return
  ├── Order (cascade)
  ├── Customer (cascade)
  └── ReturnItem[] (cascade)
       └── Product (SetNull on delete)

Refund
  ├── Order (cascade)
  ├── Invoice (SetNull on delete)
  └── Customer (cascade)

Warehouse
  ├── VariantInventory[] (cascade)
  └── InventoryTransaction[] (SetNull on delete)

Department → Category[] → Product[]
Brand → Product[]
User → ActivityLog[] (SetNull)
```

### Key Relationships

- Every Order has exactly 1 Customer (required, cascade)
- Every Invoice has exactly 1 Order (required, cascade)
- Every Return has exactly 1 Order + 1 Customer (required, cascade)
- Every Refund has exactly 1 Order + 1 Customer (required, cascade), optional Invoice (SetNull)
- Every Product optionally has 1 Department + 1 Category + 1 Brand (all SetNull on delete)

---

## Phase 17 — API Inventory

### Authentication

All routes except `/api/public/*`, `/api/health`, and `/api/auth/*` require authentication via `pim-session` cookie. Unauthenticated requests return 401.

### Routes (73 total)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | System health check (no auth) |
| POST | `/api/auth/login` | Login, sets session cookie |
| DELETE | `/api/auth/login` | Logout, clears session |
| GET | `/api/auth/me` | Current user info |
| POST | `/api/auth/change-password` | Change password |
| GET/POST | `/api/products` | List products / Create product |
| GET/PUT/DELETE | `/api/products/[id]` | Product detail / Update / Delete |
| POST | `/api/products/bulk` | Bulk delete products |
| POST | `/api/products/bulk-stock` | Bulk stock adjustment |
| PUT | `/api/products/[id]/stock` | Update single product stock |
| GET | `/api/products/stats` | Dashboard KPI stats |
| GET | `/api/products/counts` | Stock status counts (All/In/Low/Out/Visible/Hidden) |
| GET | `/api/products/facets` | Color/Material/Country facet values with counts |
| GET | `/api/products/review-stats` | Review queue stats |
| GET/POST | `/api/orders` | List orders / Create order (decrements stock) |
| GET/PUT/DELETE | `/api/orders/[id]` | Order detail / Update status (cancel restocks) / Delete |
| GET/POST | `/api/customers` | List customers / Create customer |
| GET/PUT/DELETE | `/api/customers/[id]` | Customer detail (with orders) / Update / Delete |
| GET/POST | `/api/invoices` | List invoices / Create invoice (with validation) |
| GET | `/api/invoices/[id]` | Invoice detail (with order + customer + items) |
| GET/POST | `/api/returns` | List returns / Create return |
| GET/PUT | `/api/returns/[id]` | Return detail / Update return |
| POST | `/api/returns/[id]/approve` | Approve return |
| POST | `/api/returns/[id]/reject` | Reject return |
| POST | `/api/returns/[id]/receive` | Receive return (auto-restocks) |
| GET/POST | `/api/refunds` | List refunds / Create refund |
| GET | `/api/refunds/[id]` | Refund detail |
| POST | `/api/refunds/[id]/approve` | Approve refund |
| POST | `/api/refunds/[id]/reject` | Reject refund |
| POST | `/api/refunds/[id]/issue` | Issue refund (saves method) |
| GET | `/api/ecommerce/stats` | Ecommerce dashboard stats |
| GET | `/api/search` | Universal search (9 scopes) |
| POST | `/api/inventory/adjust` | Record stock movement |
| GET | `/api/inventory/dashboard` | Inventory dashboard data |
| GET | `/api/inventory/transactions` | Stock ledger (paginated) |
| GET/POST | `/api/inventory/transfers` | Stock transfers (legacy, kept for API compat) |
| GET/PUT | `/api/inventory/transfers/[id]` | Transfer detail / Update |
| GET/POST | `/api/departments` | List / Create departments |
| GET/PUT/DELETE | `/api/departments/[id]` | Department CRUD |
| GET | `/api/departments/[id]/stats` | Department stats |
| GET/POST | `/api/categories` | List / Create categories |
| GET/PUT/DELETE | `/api/categories/[id]` | Category CRUD |
| GET/POST | `/api/brands` | List / Create brands |
| GET/PUT/DELETE | `/api/brands/[id]` | Brand CRUD |
| GET/POST | `/api/warehouses` | List / Create warehouses (no CRUD UI) |
| GET/PUT/DELETE | `/api/warehouses/[id]` | Warehouse CRUD (no UI) |
| POST | `/api/upload/image` | Upload + compress images |
| POST | `/api/import/preview` | Preview Excel import |
| POST | `/api/import/excel` | Run Excel import (Create/Update/Upsert modes) |
| GET | `/api/export/excel` | Export products to Excel |
| GET/POST/DELETE | `/api/exports` | Export job list / Create / Delete |
| GET | `/api/exports/[id]` | Export job detail |
| GET | `/api/exports/[id]/download` | Download export file |
| POST | `/api/exports/standard` | Standard export |
| POST | `/api/exports/catalog` | Catalog export |
| POST | `/api/exports/full-catalog` | Full catalog export |
| POST | `/api/exports/advanced` | Advanced export |
| POST | `/api/exports/preview` | Preview export |
| GET | `/api/activity-log` | Activity log (paginated) |
| GET/POST | `/api/users` | List / Create users |
| PUT/DELETE | `/api/users/[id]` | Update / Delete user |
| GET | `/api/public/products` | Public product list (no auth, filtered) |
| GET | `/api/public/products/[slug]` | Public product detail |
| GET | `/api/public/products/related` | Related products |
| GET | `/api/public/departments` | Public departments |
| GET | `/api/public/categories` | Public categories |
| GET | `/api/public/brands` | Public brands |
| GET | `/api/public/filters` | Public filter facets |

---

## Phase 18 — Test Data

### Current Dataset

| Entity | Count |
|--------|------:|
| Products | 40 |
| Customers | 25 |
| Orders | 44 |
| Invoices | 36 |
| Returns | 0 (test data cleaned up) |
| Refunds | 0 (test data cleaned up) |
| Departments | 3 (Houseware, Supermarket Equipment, Warehouse Equipment) |
| Categories | 11 |
| Brands | 3 (Camel, Pyrex, Tefal) |
| Warehouses | 3 (Showroom, Basement, Main — only Showroom+Basement used) |
| Users | 1 (admin@pim.local) |

### Seed Scripts

| Script | Purpose |
|--------|---------|
| `scripts/seed-admin.ts` | Create admin user (email: admin@pim.local, password: Pim@Admin2025!) |
| `scripts/seed-production.ts` | 40 realistic products + 25 customers + 50 orders + 36 invoices + variants + inventory |
| `scripts/enrich-colors-materials.ts` | Add colors + materials to existing products |

---

## Phase 19 — Recovery Instructions

### Step 1: Clone Repository

```bash
git clone https://github.com/leojoseph27/store.git
cd store
```

### Step 2: Install Dependencies

```bash
bun install
```

### Step 3: Create .env File

```bash
echo "DATABASE_URL=file:$(pwd)/db/custom.db" > .env
```

### Step 4: Initialize Database

```bash
mkdir -p db
bun run db:push    # Creates SQLite database + tables from Prisma schema
```

### Step 5: Seed Admin User

```bash
bun run scripts/seed-admin.ts
# Credentials: admin@pim.local / Pim@Admin2025!
```

### Step 6: Seed Warehouses (Showroom + Basement)

```bash
bun run scripts/seed-warehouses.ts
```

### Step 7: Seed Product Catalog

```bash
bun run scripts/seed-production.ts
# Creates 40 products, 25 customers, 50 orders, 36 invoices
```

### Step 8: Enrich Colors + Materials

```bash
bun run scripts/enrich-colors-materials.ts
```

### Step 9: Start Dev Server

```bash
bun run dev
# Server starts on http://localhost:3000
```

### Step 10: Verify

```bash
# Run audit scripts
bun run scripts/audit-workspace.ts    # 43 structural checks
bun run scripts/data-integrity.ts     # 6 entity types + stock consistency

# Login
# Email: admin@pim.local
# Password: Pim@Admin2025!
```

### File Structure

```
store/
├── prisma/schema.prisma          # Database schema (all models)
├── src/
│   ├── app/
│   │   ├── api/                  # 73 API routes
│   │   ├── page.tsx              # Main app shell (single-page)
│   │   ├── login/page.tsx        # Login page
│   │   ├── layout.tsx            # Root layout
│   │   └── globals.css           # Global styles (scroll fix, KPI fix)
│   ├── components/
│   │   ├── pim/                  # 33 PIM components
│   │   └── ui/                   # shadcn/ui components
│   └── lib/
│       ├── api-client.ts         # API client with all methods
│       ├── auth.ts               # Authentication (session-based)
│       ├── db.ts                 # Prisma client singleton
│       ├── store.ts              # Zustand store (view state)
│       ├── types.ts              # TypeScript types
│       ├── format.ts             # formatPrice, formatDate, formatNumber
│       ├── inventory.ts          # recordTransaction, transferStock
│       ├── returns-api.ts        # Return/Refund serializers
│       ├── completion.ts         # Product completion score
│       ├── rbac.ts               # Role-based access control
│       ├── phone.ts              # Phone normalization
│       └── slug.ts               # Slugify helper
├── docs/                         # Documentation
├── scripts/                      # Audit + seed scripts
├── public/uploads/products/      # Product images (AI-generated placeholders)
├── .env                          # DATABASE_URL (NOT in git)
└── db/custom.db                  # SQLite database (NOT in git)
```

---

## Phase 20 — Companion Files

| File | Purpose |
|------|---------|
| `docs/PIM_CHANGELOG.md` | Complete system feature changelog |
| `docs/NON_REGRESSION_RULES.md` | 13 rules that must never be broken |
| `docs/PRE_DEPLOY_CHECKLIST.md` | Pre-deployment verification checklist |
| `scripts/audit-workspace.ts` | Workspace structure audit (43 checks) |
| `scripts/data-integrity.ts` | Data integrity audit (6 entity types + stock) |

---

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        BROWSER (Client)                       │
│  ┌─────────┐  ┌──────────────────────────────────────────┐  │
│  │ Sidebar  │  │ Main Content (overflow-y: auto)          │  │
│  │ (7 items)│  │  ┌────────────────────────────────────┐ │  │
│  │          │  │  │ Topbar (sticky)                    │ │  │
│  │ Dashboard│  │  ├────────────────────────────────────┤ │  │
│  │ Products │  │  │ View Content (scrolls here)        │ │  │
│  │ Catalog  │  │  │                                    │ │  │
│  │ Inventory│  │  │ html/body: overflow:hidden          │ │  │
│  │ Ecommerce│  │  │ main: position:relative             │ │  │
│  │ Import   │  │  │                                    │ │  │
│  │ Settings │  │  └────────────────────────────────────┘ │  │
│  │          │  │  ┌────────────────────────────────────┐ │  │
│  │          │  │  │ Footer (mt-auto, sticks to bottom) │ │  │
│  └─────────┘  └──┴──────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
         │ fetch() with pim-session cookie
         ▼
┌─────────────────────────────────────────────────────────────┐
│                    NEXT.JS 16 API ROUTES                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐  │
│  │ Products │ │ Orders   │ │ Returns  │ │ Public API    │  │
│  │ (auth)   │ │ (auth)   │ │ (auth)   │ │ (no auth)     │  │
│  ├──────────┤ ├──────────┤ ├──────────┤ ├───────────────┤  │
│  │ Customers│ │ Invoices │ │ Refunds  │ │ Health        │  │
│  │ (auth)   │ │ (auth)   │ │ (auth)   │ │ (no auth)     │  │
│  ├──────────┤ ├──────────┤ ├──────────┤ ├───────────────┤  │
│  │ Inventory│ │ Import   │ │ Export   │ │ Auth (login)  │  │
│  │ (auth)   │ │ (auth)   │ │ (auth)   │ │ (no auth)     │  │
│  └──────────┘ └──────────┘ └──────────┘ └───────────────┘  │
└─────────────────────────────────────────────────────────────┘
         │ Prisma Client
         ▼
┌─────────────────────────────────────────────────────────────┐
│                    SQLite DATABASE                            │
│  ┌─────────┐ ┌──────────┐ ┌─────────┐ ┌──────────────────┐  │
│  │Product  │ │Customer  │ │Order    │ │Invoice           │  │
│  │  ├Dept  │ │  ├Order[]│ │  ├Cust  │ │  ├Order          │  │
│  │  ├Cat   │ │  ├Return│ │  ├Items │ │  └Refund[]       │  │
│  │  ├Brand │ │  └Refund│ │  ├Inv[] │ │                  │  │
│  │  ├Colors│ │          │ │  ├Ret[] │ │Return            │  │
│  │  ├Matls │ │          │ │  └Ref[] │ │  ├Order          │  │
│  │  ├Images│ │          │ │         │ │  ├Customer       │  │
│  │  ├Vars  │ │          │ │         │ │  └ReturnItem[]  │  │
│  │  └Txns  │ │          │ │         │ │                  │  │
│  └─────────┘ └──────────┘ └─────────┘ │Refund            │  │
│                                       │  ├Order          │  │
│  ┌──────────────────────────────────┐ │  ├Customer       │  │
│  │VariantInventory                  │ │  └Invoice?       │  │
│  │  ├Variant → Product              │ └──────────────────┘  │
│  │  └Warehouse (Showroom/Basement)  │                       │
│  └──────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────┘
```

---

## Database Relationship Map

```
Department 1───* Category 1───* Product
                                  │
Brand 1───* Product *───1        │
                  │               │
                  ├──* ProductFeature
                  ├──* ProductSpecification
                  ├──* ProductApplication
                  ├──* ProductColor
                  ├──* ProductMaterial
                  ├──* ProductAdditionalInfo
                  ├──* ProductImage
                  ├──* ProductVariant *──1 VariantInventory *──1 Warehouse
                  └──* InventoryTransaction *──1 Warehouse

Customer 1───* Order 1───* OrderItem *──1 Product
                  │
                  ├──* Invoice
                  ├──* Return 1───* ReturnItem
                  └──* Refund *──1 Invoice (optional)

User 1───* ActivityLog
```

---

*End of Master Project Recovery Document. This file is the single source of truth for rebuilding PIM Studio from scratch.*
