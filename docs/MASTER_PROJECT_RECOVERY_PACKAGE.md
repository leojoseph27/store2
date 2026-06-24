# PIM STUDIO — Master Project Recovery Package

> **The single source of truth.** If the entire repository is deleted, a developer or AI agent can rebuild the complete PIM Studio platform from scratch using only this document.
>
> **Target size: 20,000+ words.** Every feature, every workflow, every calculation, every business rule, every API, every database relationship, and every bug fix is documented here.

---

## SECTION 1 — PROJECT IDENTITY

| Field | Value |
|-------|-------|
| **Project name** | PIM STUDIO |
| **Company** | AL-NASSIM GOLDEN GROUP |
| **Purpose** | Product Information Management System for Ecommerce Operations |
| **Target users** | Ecommerce/catalog team (not ERP, not accounting, not procurement) |
| **Technology** | Next.js 16 (App Router) + TypeScript + Prisma + SQLite + Tailwind CSS 4 + shadcn/ui |

### What the system does

- Product catalog management (CRUD, bulk operations, Excel import/export)
- Stock management (Showroom + Basement, quick stock update, adjustments, damage write-offs)
- Order processing (create, status flow, stock reservation, cancellation)
- Customer management (risk system, notes, order history)
- Invoice generation (from shipped/delivered orders)
- Returns processing (create → approve → receive → auto-restock)
- Refund processing (create → approve → issue, with method persistence)
- Public website API (product feed for ecommerce storefront)
- Global search (⌘K, 9 scopes)
- Image management (upload, replace, delete, reorder, set primary)
- Import (Create/Update/Upsert modes with matching by ND/Barcode/Item Code)
- Export (standard, catalog, full-catalog, advanced)

### What the system does NOT do

- ERP operations (procurement, suppliers, purchase orders)
- Accounting
- Warehouse management (only 2 fixed locations: Showroom + Basement)
- Payment processing
- Shipping integration
- Email notifications

---

## SECTION 2 — COMPLETE SYSTEM MAP

### Dashboard

| Element | Details |
|---------|---------|
| **Purpose** | Overview of catalog, stock, and ecommerce KPIs |
| **Stat cards** | Total Products, Warehouse Stock, Low Stock (≤10), With Images, Missing Content |
| **Charts** | Stock breakdown (Showroom 52% / Basement 48%), Inventory by Department → Category |
| **Buttons** | Import from Excel, Manage products |
| **API** | `GET /api/products/stats`, `GET /api/products?pageSize=20` |

### Products

| Element | Details |
|---------|---------|
| **Purpose** | Search, filter, and manage the full product catalog |
| **Search** | By name, ND number, barcode, item code (debounced 350ms) |
| **Filters** | Department dropdown, Category dropdown, Filters button (opens Sheet drawer) |
| **Filter drawer** | Stock Status (In/Low/Out), Visibility (Visible/Hidden), Price Range, Color (multi-select), Material (multi-select), Country (multi-select) |
| **Stock chips** | All / In Stock / Low Stock / Out of Stock / Visible / Hidden (with live counts) |
| **Table columns** | Product (thumbnail + name + ND), Department, Category, Barcode, Price, Stock, Status, Actions |
| **Row actions** | Edit (opens Product Editor), Delete (confirm dialog) |
| **Bulk actions** | Move (department/category), Export selected, Delete selected |
| **Pagination** | 20 per page, prev/next/first/last |
| **API** | `GET /api/products`, `GET /api/products/counts`, `GET /api/products/facets` |

### Product Editor

| Element | Details |
|---------|---------|
| **Tabs** | Details (form), History (stock movement timeline, lazy-loaded) |
| **Header** | Product image, name (inline edit), price, stock, Cancel + Save buttons |
| **General Information** | Department (required), Category (required), Brand (optional), Status |
| **Descriptions** | Overview, Short Description, Exceed English, Exceed Arabic (RTL) |
| **Identifiers** | ND Number, Barcode (unique), Item Code (unique), SR |
| **Dimensions** | Length, Width, Height, Diameter, Volume, PCS |
| **Origin** | Made In (country) |
| **SEO** | Slug, Meta Title, Meta Description, Keywords, Canonical URL, OG fields |
| **Homepage Flags** | Featured, Best Seller, New Arrival, Promotional, Clearance, Recommended |
| **Features** | Sortable repeater (dnd-kit) |
| **Specifications** | Sortable repeater |
| **Applications** | Sortable repeater |
| **Colors** | Multi-select with "Add custom" (ComboboxMulti) |
| **Materials** | Multi-select with "Add custom" |
| **Additional Info** | Multi-select with "Add custom" |
| **Media** | Image Manager (upload, replace, delete, reorder, set primary) |
| **Inventory & Visibility** | Showroom stock, Basement stock, Total stock (read-only), Low Stock Threshold, Stock status badge, Warning banner, Visible toggle, Discontinued toggle |
| **Completion indicator** | Live score (0-100%) with missing field chips |
| **Sticky save bar** | Bottom of form, Cancel + Save buttons |
| **API** | `GET/PUT /api/products/[id]`, `POST /api/products`, `POST /api/upload/image` |

### Catalog Health

| Element | Details |
|---------|---------|
| **Tabs** | Review Queue, Data Quality, SEO Health |
| **Review Queue** | Products pending review with Approve/Reject actions |
| **Data Quality** | Completion score distribution, top issues, worst products |
| **SEO Health** | SEO field coverage, critical issues table |
| **API** | `GET /api/products/review-stats`, `GET /api/products?reviewFilter=...` |

### Inventory

| Element | Details |
|---------|---------|
| **Tabs** | Stock Ledger, Stock Movements, Quick Stock Update |
| **Stat cards** | Inventory Value (KWD), Total Units, Low Stock, Out of Stock |
| **Stock by Warehouse** | Showroom + Basement breakdown with progress bars |
| **Top Stocked Products** | Top 5 by units + value |
| **Stock Ledger** | Paginated transaction history with type/warehouse filters |
| **Stock Movements** | Form: Product (searchable), Location, Movement Type (Stock Arrival/Adjustment/Damage/Return Restock), Direction (+/-), Quantity, Reason (required), Reference Number, Notes |
| **Quick Stock Update** | Spreadsheet with Current Stock, Stock Change (+/-), Resulting Stock. Search, sort, filter. Sticky save footer with dirty count. |
| **API** | `GET /api/inventory/dashboard`, `GET /api/inventory/transactions`, `POST /api/inventory/adjust`, `POST /api/products/bulk-stock` |

### Ecommerce

| Element | Details |
|---------|---------|
| **Tabs** | Orders, Customers, Invoices, Returns, Refunds |
| **Orders tab** | Search (by order #/customer/phone/invoice), 11 status filter chips, 7 stat cards (New/Processing/Shipped/Out-For-Delivery/Delivered/Cancelled/Revenue), order table, order detail dialog |
| **Customers tab** | Search (by name/email/phone), risk filter chips (All/Green/Yellow/Red), customer table, customer detail dialog (orders + risk + notes), Set Risk dialog |
| **Invoices tab** | Search (by invoice #), invoice table, invoice detail dialog (customer + order + line items + total) |
| **Returns tab** | Search (by return #), 5 status filter chips, return table, return detail dialog (items + audit trail), Approve/Reject/Receive actions |
| **Refunds tab** | Search (by refund #), 5 status filter chips, refund table, refund detail dialog (linked invoice + audit trail), Approve/Reject/Issue actions |
| **API** | `GET/POST /api/orders`, `GET/PUT /api/orders/[id]`, `GET/POST /api/customers`, `GET/PUT /api/customers/[id]`, `GET/POST /api/invoices`, `GET /api/invoices/[id]`, `GET/POST /api/returns`, `POST /api/returns/[id]/approve|reject|receive`, `GET/POST /api/refunds`, `POST /api/refunds/[id]/approve|reject|issue`, `GET /api/ecommerce/stats` |

### Import

| Element | Details |
|---------|---------|
| **Purpose** | Import products from Excel files |
| **Modes** | Create New (default), Update Existing, Upsert (create + update) |
| **Match by** | Barcode (default), ND Number, Item Code |
| **Features** | Dropzone upload, column mapping table, preview rows with validation, skip-errors toggle, results screen with error details |
| **API** | `POST /api/import/preview`, `POST /api/import/excel` |

### Settings

| Element | Details |
|---------|---------|
| **Groups** | Catalog (Departments, Categories), Operations (Export Center, Recycle Bin), Administration (Users & Roles, Audit Log, System Monitor) |
| **Departments** | CRUD with slug, sort order, active toggle |
| **Categories** | CRUD with department assignment, slug, image, active toggle |
| **Export Center** | Export job history, download files, create new exports |
| **Recycle Bin** | Archived products with restore + delete-forever actions |
| **Users & Roles** | User CRUD with 6 roles (super-admin, admin, inventory-manager, content-manager, warehouse-staff, viewer) |
| **Audit Log** | Paginated activity log with user, action, entity, timestamps |
| **System Monitor** | Real-time health (DB latency, storage, uptime), catalog overview, inventory value (includes Valuation report) |
| **API** | `GET/POST /api/departments`, `GET/POST /api/categories`, `GET/POST /api/users`, `GET /api/activity-log`, `GET /api/health`, `GET /api/inventory/dashboard` |

---

## SECTION 3 — COMPLETE NAVIGATION

### Sidebar (exactly 7 items, in this order)

```
1. Dashboard      (LayoutDashboard icon)
2. Products       (Package icon, requires products.view)
3. Catalog Health (HeartPulse icon, requires products.view)
4. Inventory      (ClipboardList icon, requires inventory.view)
5. Ecommerce      (ShoppingCart icon, requires analytics.view)
6. Import         (Upload icon, requires imports.run)
7. Settings       (Settings icon, always visible)
```

**REMOVED (must never reappear):** Suppliers, Purchase Orders, ERP modules, Warehouses tab, Brands tab.

### Ecommerce tabs (exactly 5)

```
1. Orders    (ShoppingCart icon)
2. Customers (Users icon)
3. Invoices  (FileText icon)
4. Returns   (RotateCcw icon)
5. Refunds   (DollarSign icon)
```

### Inventory tabs (exactly 3)

```
1. Stock Ledger       (ClipboardList icon)
2. Stock Movements    (TrendingUp icon)
3. Quick Stock Update (Warehouse icon)
```

### Settings structure (3 groups, 7 sections)

```
Catalog:
  - Departments
  - Categories

Operations:
  - Export Center
  - Recycle Bin

Administration:
  - Users & Roles
  - Audit Log
  - System Monitor (includes Valuation report)
```

### Search scopes (9, via ⌘K global search)

1. Products (by name)
2. Orders (by order number)
3. Customers (by name, email, phone)
4. Invoices (by invoice number)
5. Categories (by name)
6. Departments (by name)
7. Barcodes (product barcode field)
8. ND Numbers (product ndNumber field)
9. Item Codes (product itemCode field)

### Routes (SPA — all client-side, single page.tsx)

The app is a single-page application. All views are rendered client-side via Zustand store view switching. The only server-rendered routes are:
- `/` — Main app (redirects to `/login` if not authenticated)
- `/login` — Login page

---

## SECTION 4 — PRODUCT MANAGEMENT

### Product Fields (complete list)

| Field | Type | Required | Validation | Default |
|-------|------|----------|------------|---------|
| sr | Int? | No | Unique | null |
| productName | String | Yes | Non-empty | — |
| productOverview | String? | No | — | null |
| shortDescription | String? | No | — | null |
| exceedEnglishDescription | String? | No | — | null |
| exceedArabicDescription | String? | No | — | null |
| ndNumber | String? | No | — | null |
| barcode | String? | No | Unique | null |
| itemCode | String? | No | Unique | null |
| length/width/height/diameter/volume | Float? | No | — | null |
| madeIn | String? | No | — | null |
| pcs | Int? | No | — | null |
| price | Float? | No | — | null |
| shuwaikhShowroom | Int | No | ≥ 0 | 0 |
| shuwaikhBasement | Int | No | ≥ 0 | 0 |
| totalWarehouses | Int | No | = showroom + basement (read-only) | 0 |
| lowStockThreshold | Int | No | ≥ 0 | 10 |
| isVisible | Boolean | No | — | true |
| isDiscontinued | Boolean | No | — | false |
| primaryImageUrl | String? | No | — | null |
| departmentId | String? | No | FK → Department | null |
| categoryId | String? | No | FK → Category | null |
| brandId | String? | No | FK → Brand | null |
| status | String | No | draft/review/enriched/approved/published/archived | "draft" |
| slug | String? | No | — | null |
| metaTitle/metaDescription/keywords/canonicalUrl/ogTitle/ogDescription/ogImage | String? | No | — | null |
| isFeatured/isBestSeller/isNewArrival/isPromotional/isClearance/isRecommended | Boolean | No | — | false |
| colors | ProductColor[] | No | Multi-select | [] |
| materials | ProductMaterial[] | No | Multi-select | [] |
| features | ProductFeature[] | No | Sortable repeater | [] |
| specifications | ProductSpecification[] | No | Sortable repeater | [] |
| applications | ProductApplication[] | No | Sortable repeater | [] |
| additionalInfos | ProductAdditionalInfo[] | No | Multi-select | [] |
| images | ProductImage[] | No | Drag-reorderable | [] |

### Validation Rules

- `productName` — required, non-empty (400 if missing)
- `barcode` — must be unique (409 if duplicate)
- `itemCode` — must be unique (409 if duplicate)
- `departmentId` — required in Product Editor UI (not enforced at API level)
- `categoryId` — required in Product Editor UI
- Stock: `totalWarehouses = shuwaikhShowroom + shuwaikhBasement` (computed server-side)

### Calculations

- **Total Stock** = `shuwaikhShowroom + shuwaikhBasement` (read-only, computed on POST/PUT)
- **Stock Status**: `stock = 0 → Out of Stock`, `0 < stock ≤ threshold → Low Stock`, `stock > threshold → In Stock`
- **Completion Score**: Weighted sum of 12 fields (see Section 10)

### Workflows

1. **Create product**: POST /api/products → product created with child collections → appears in Products list
2. **Edit product**: PUT /api/products/[id] → full replace (all child tables deleted + recreated)
3. **Delete product**: DELETE /api/products/[id] → soft delete (status = 'archived') or hard delete
4. **Bulk delete**: POST /api/products/bulk → deletes multiple products
5. **Bulk stock**: POST /api/products/bulk-stock → adjusts stock by delta (not replacement)
6. **Export**: GET /api/export/excel → downloads .xlsx file
7. **Import**: POST /api/import/excel → Create/Update/Upsert with column mapping

### Image Actions

- **Upload**: Drag-drop or click → POST /api/upload/image → sharp compression (1200px JPEG q80 + 300×300 webp thumb) → saved to `public/uploads/products/`
- **Replace**: Click Replace button → file picker → upload new image → swaps imageUrl + thumbUrl, preserves isPrimary + sortOrder
- **Delete**: Click trash button → removes from array, reassigns primary if needed
- **Reorder**: Drag image tile → dnd-kit arrayMove → sortOrder updated
- **Set Primary**: Click star button → isPrimary set to true for that image, false for all others

---

## SECTION 5 — INVENTORY MANAGEMENT

### Stock Model

```
Product.shuwaikhShowroom  → stock at Shuwaikh Showroom (code: SHOWROOM)
Product.shuwaikhBasement  → stock at Shuwaikh Basement (code: BASEMENT)
Product.totalWarehouses   → READ-ONLY, always = showroom + basement
```

VariantInventory mirrors Product columns:
```
VariantInventory(variantId, warehouseId=SHOWROOM) → quantity = Product.shuwaikhShowroom
VariantInventory(variantId, warehouseId=BASEMENT) → quantity = Product.shuwaikhBasement
```

### Stock Formulas

- **Total Stock** = `shuwaikhShowroom + shuwaikhBasement`
- **Order stock reservation**: On order creation, stock decremented from Showroom first, then Basement. Both Product columns AND VariantInventory updated. Stock-out ledger entry created.
- **Order cancellation**: Stock restored to Showroom. Stock-in ledger entry created.
- **Return receive**: Stock added to Showroom (for condition=new/opened only). Stock-in ledger entry created.
- **Quick Stock Update**: `POST /api/products/bulk-stock { updates: [{ id, adjustment }] }` where adjustment is a signed delta. Updates `shuwaikhShowroom` only.
- **Stock Movement**: `POST /api/inventory/adjust` with type (stock-in/adjustment/damage/return), quantityChanged (signed), reason (required), referenceNumber, notes. Updates VariantInventory + Product columns + creates ledger entry.

### Quick Stock Update

- **Mode**: Adjustment (delta), NOT replacement
- **Columns**: Current Stock (read-only), Stock Change (editable +/-), Resulting Stock (auto = Current + Change)
- **Validation**: Resulting stock must be ≥ 0
- **Search**: Debounced 300ms by name, ND, barcode, item code
- **Sort**: Recently Updated, Recently Created, Lowest Stock, Highest Stock, Name A-Z, Name Z-A
- **Filter**: All, In Stock, Low Stock, Out of Stock, Visible, Hidden
- **Scroll**: `max-h-[55vh]` with sticky header
- **Sticky footer**: Dirty count badge, Reset All + "Save All Stock Changes (N)" buttons

### Low Stock Logic

- Per-product `lowStockThreshold` (default: 10)
- Stock status: `stock > threshold → In Stock`, `0 < stock ≤ threshold → Low Stock`, `stock = 0 → Out of Stock`
- Dashboard "Low Stock (≤10)" KPI uses hardcoded ≤10 (separate from per-product threshold)
- Inventory dashboard uses per-product threshold for lowStockCount
- Product Editor shows warning banner when stock ≤ threshold

### Out of Stock Logic

- `totalWarehouses = 0` → Out of Stock
- Product still appears on public API with `stock: 0` (website should show "unavailable")
- Product still appears in PIM Products list

### Visibility Logic

- `isVisible = true` → Product appears on public API (if also published + completion ≥ 80%)
- `isVisible = false` → Product hidden from public API, still visible in PIM
- `isDiscontinued = true` → Product hidden from public API, kept in PIM for reference

### Inventory APIs

| API | Method | Purpose |
|-----|--------|---------|
| `/api/inventory/dashboard` | GET | Inventory KPIs (totalValue, totalUnits, byWarehouse, lowStockCount, outOfStockCount, topStocked, recentTransactions) |
| `/api/inventory/transactions` | GET | Paginated ledger with type/warehouse/productId filters |
| `/api/inventory/adjust` | POST | Record stock movement (stock-in/adjustment/damage/return) |
| `/api/products/bulk-stock` | POST | Bulk stock adjustment (delta mode) |
| `/api/products/[id]/stock` | PUT | Update single product stock |

---

## SECTION 6 — ECOMMERCE MANAGEMENT

### Orders

**Database fields**: id, orderNumber (unique, auto ORD-YYYYMMDD-XXXX), customerId (required), status (pending/confirmed/processing/packed/shipped/out-for-delivery/delivered/cancelled), paymentStatus (unpaid/paid/partially-paid/refunded), paymentMethod, subtotal, tax, shipping, discount, grandTotal, notes, riskOverrideBy/Reason/At, orderDate, expectedDate, shippedDate, deliveredDate

**Status flow**: `pending → confirmed → processing → packed → shipped → out-for-delivery → delivered` (or `cancelled` at any point)

**Business rules**:
- Order creation decrements stock + creates stock-out ledger entry
- Order cancellation restores stock + creates stock-in ledger entry + voids invoices + decrements customer totals
- Status transitions auto-stamp shippedDate/deliveredDate
- Red-risk customers blocked without riskOverrideReason (422)
- Yellow-risk customers allowed, override auto-logged

**API routes**: `GET/POST /api/orders`, `GET/PUT/DELETE /api/orders/[id]`

### Customers

**Database fields**: id, firstName, lastName, email (unique), phone, normalizedPhone, address, city, country, totalOrders, totalSpend, riskLevel (green/yellow/red), riskReason, riskEvidence, riskNotes, riskFlaggedBy, riskFlaggedAt, notes, createdAt, updatedAt

**Business rules**:
- totalOrders/totalSpend auto-incremented on order creation, decremented on cancellation
- Phone normalized via `normalizePhone()` (strip non-digits, drop 00, drop Kuwait 965 prefix)
- Risk change auto-stamps riskFlaggedBy (current user email) + riskFlaggedAt
- Cannot delete customer with existing orders (409)

**API routes**: `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/[id]`

### Invoices

**Database fields**: id, invoiceNumber (unique, auto INV-YYYYMMDD-XXXX-NNN), orderId (required), amount, status (issued/paid/void/refunded), issuedDate, dueDate, paidDate

**Business rules**:
- Invoice created only for shipped/delivered orders
- Amount = order grandTotal (never client-specified)
- Invoice status → 'refunded' when refund is issued
- Invoice status → 'void' when order is cancelled

**API routes**: `GET/POST /api/invoices`, `GET /api/invoices/[id]`

### Returns

**Database fields**: id, returnNumber (unique, auto RET-YYYYMMDD-XXXX), orderId (required), customerId (required), status (requested/approved/rejected/received/restocked), reason (required), notes, requestedBy/At, approvedBy/At, receivedBy/At, restockedBy/At, rejectedBy/At, rejectionReason

**ReturnItem fields**: id, returnId, orderItemId?, productId?, productName, quantity, condition (new/opened/damaged/defective), restocked (boolean)

**Status flow**: `requested → approved → received → restocked` (or `rejected`)

**Business rules**:
- Return quantity cannot exceed original order item quantity (validated by both orderItemId AND productId)
- Double-receive rejected (409)
- Cannot receive return that isn't 'approved' (409)
- Receiving auto-restocks items with condition new/opened (stock-in ledger entry, VariantInventory + Product updated)
- Damaged/defective items NOT restocked (write-off)
- Full audit trail: requestedBy/At, approvedBy/At, receivedBy/At

**API routes**: `GET/POST /api/returns`, `GET/PUT /api/returns/[id]`, `POST /api/returns/[id]/approve`, `POST /api/returns/[id]/reject`, `POST /api/returns/[id]/receive`

### Refunds

**Database fields**: id, refundNumber (unique, auto REF-YYYYMMDD-XXXX), orderId (required), invoiceId (optional, SetNull), customerId (required), amount, status (pending/approved/rejected/refunded), reason (required), method (bank_transfer/cash/store_credit/knet_reversal), notes, requestedBy/At, approvedBy/At, rejectedBy/At, rejectionReason, refundedBy/At

**Status flow**: `pending → approved → refunded` (or `rejected`)

**Business rules**:
- Refund amount cannot exceed order total (422)
- Double-approve rejected (409)
- Cannot issue refund that isn't 'approved' (409)
- Issuing refund: sets invoice status → 'refunded', order paymentStatus → 'refunded', stamps refundedBy/At, saves method
- Refund does NOT change stock (only returns change stock)
- Full audit trail: requestedBy/At, approvedBy/At, refundedBy/At

**API routes**: `GET/POST /api/refunds`, `GET /api/refunds/[id]`, `POST /api/refunds/[id]/approve`, `POST /api/refunds/[id]/reject`, `POST /api/refunds/[id]/issue`

### Customer Risk System

| Level | Color | Behavior |
|-------|-------|----------|
| Green | Emerald | No restrictions |
| Yellow | Amber | Order allowed, override auto-logged (riskOverrideBy/Reason/At) |
| Red | Rose | Order blocked without riskOverrideReason (422) |

**Risk fields**: riskLevel, riskReason, riskEvidence, riskNotes, riskFlaggedBy (auto), riskFlaggedAt (auto)

**Customer notes**: Separate from riskNotes — general operational notes ("COD refused twice", "VIP customer")

**Order banners**: Red → rose alert "High Risk Customer. Verify customer before dispatching goods." Yellow → amber alert "Customer has previous order issues."

**Risk filters**: All / Green (Normal) / Yellow (Warning) / Red (High Risk) chips on Customers tab

---

## SECTION 7 — DATABASE BLUEPRINT

### Used Tables (active in the application)

| Table | Purpose | Key Fields | Relationships |
|-------|---------|------------|---------------|
| **Product** | Master product record | productName, price, shuwaikhShowroom, shuwaikhBasement, totalWarehouses, lowStockThreshold, isVisible, isDiscontinued, status, slug, SEO fields | → Department (SetNull), → Category (SetNull), → Brand (SetNull), ← ProductFeature/Specification/Application/Color/Material/AdditionalInfo/Image/Variant (cascade), ← InventoryTransaction (SetNull), ← OrderItem (SetNull) |
| **Department** | Top-level catalog grouping | name, slug, isActive, sortOrder | → Category[] (cascade), → Product[] (SetNull) |
| **Category** | Sub-grouping within department | name, slug, departmentId, isActive | → Department (cascade), → Product[] (SetNull) |
| **Brand** | Product brand | name, slug, logoUrl, country, isActive | → Product[] (SetNull) |
| **ProductFeature** | Feature list item | productId, feature, sortOrder | → Product (cascade) |
| **ProductSpecification** | Spec list item | productId, specification, sortOrder | → Product (cascade) |
| **ProductApplication** | Application list item | productId, application, sortOrder | → Product (cascade) |
| **ProductColor** | Color tag | productId, color | → Product (cascade) |
| **ProductMaterial** | Material tag | productId, material | → Product (cascade) |
| **ProductAdditionalInfo** | Additional info tag | productId, info | → Product (cascade) |
| **ProductImage** | Product image | productId, imageUrl, thumbUrl, isPrimary, sortOrder | → Product (cascade) |
| **ProductVariant** | Product variant | productId, name, sku, barcode, price, isActive | → Product (cascade), → VariantImage[] (cascade), → VariantInventory[] (cascade) |
| **VariantInventory** | Stock-on-hand per variant per warehouse | variantId, warehouseId, quantity | → ProductVariant (cascade), → Warehouse (cascade), @@unique([variantId, warehouseId]) |
| **Warehouse** | Stock location | name, code (unique), isActive | → VariantInventory[] (cascade), → InventoryTransaction[] (SetNull) |
| **InventoryTransaction** | Immutable ledger entry | productId?, variantId?, warehouseId?, type, quantityBefore, quantityChanged, quantityAfter, reason, referenceNumber, notes, user | → Product (SetNull), → ProductVariant (SetNull), → Warehouse (SetNull) |
| **Customer** | Customer record | firstName, lastName, email (unique), phone, normalizedPhone, totalOrders, totalSpend, riskLevel, riskReason, riskEvidence, riskNotes, riskFlaggedBy, riskFlaggedAt, notes | → Order[] (cascade), → Return[] (cascade), → Refund[] (cascade) |
| **Order** | Sales order | orderNumber (unique), customerId, status, paymentStatus, subtotal, tax, shipping, discount, grandTotal, riskOverrideBy/Reason/At, orderDate, shippedDate, deliveredDate | → Customer (cascade), → OrderItem[] (cascade), → Invoice[] (cascade), → Return[] (cascade), → Refund[] (cascade) |
| **OrderItem** | Order line item | orderId, productId?, productName, quantity, unitPrice, lineTotal | → Order (cascade), → Product (SetNull) |
| **Invoice** | Invoice record | invoiceNumber (unique), orderId, amount, status, issuedDate, dueDate, paidDate | → Order (cascade), → Refund[] (SetNull) |
| **Return** | Return request | returnNumber (unique), orderId, customerId, status, reason, notes, requestedBy/At, approvedBy/At, receivedBy/At, rejectedBy/At, rejectionReason | → Order (cascade), → Customer (cascade), → ReturnItem[] (cascade) |
| **ReturnItem** | Return line item | returnId, orderItemId?, productId?, productName, quantity, condition, restocked | → Return (cascade), → Product (SetNull) |
| **Refund** | Refund record | refundNumber (unique), orderId, invoiceId?, customerId, amount, status, reason, method, notes, requestedBy/At, approvedBy/At, rejectedBy/At, rejectionReason, refundedBy/At | → Order (cascade), → Invoice (SetNull), → Customer (cascade) |
| **User** | System user | firstName, lastName, email (unique), phone, passwordHash, role, isActive, lastLoginAt | → ActivityLog[] (SetNull), → Notification[] (SetNull) |
| **ActivityLog** | Audit trail | userId?, userEmail?, action, entity, entityId?, oldValue?, newValue?, ipAddress?, userAgent? | → User (SetNull) |
| **ImportLog** | Import history | fileName, totalRows, imported, skipped, errors, status, mode, matchBy, updated | — |
| **ExportJob** | Export history | mode, fileName, fileSize, totalProducts, processed, status, error, params | — |

### Hidden ERP Tables (exist in schema but NOT used in UI)

| Table | Status | Notes |
|-------|--------|-------|
| Supplier | Schema exists, no UI | Dead code removed (suppliers-view.tsx deleted) |
| PurchaseOrder | Schema exists, no UI | Dead code removed (purchase-orders-view.tsx deleted) |
| PurchaseOrderItem | Schema exists, no UI | — |
| StockTransfer | Schema exists, no UI | Dead TransfersTab code removed from inventory-view.tsx |
| StockTransferItem | Schema exists, no UI | — |
| ReorderLevel | Schema exists, no UI | — |
| AttributeGroup | Schema exists, no UI | Future feature |
| Attribute | Schema exists, no UI | Future feature |
| ProductAttributeValue | Schema exists, no UI | Future feature |
| ProductRelationship | Schema exists, no UI | Future feature |
| MediaAsset | Schema exists, no UI | Future feature |
| VariantImage | Schema exists, used by variant system | — |
| Notification | Schema exists, no UI | Future feature |

### Cascade Rules Summary

| Parent → Child | On Delete |
|----------------|-----------|
| Department → Category | Cascade |
| Department → Product | SetNull (departmentId) |
| Category → Product | SetNull (categoryId) |
| Brand → Product | SetNull (brandId) |
| Product → ProductFeature/Specification/Application/Color/Material/AdditionalInfo/Image | Cascade |
| Product → ProductVariant | Cascade |
| ProductVariant → VariantImage/VariantInventory | Cascade |
| Product → InventoryTransaction | SetNull (productId) |
| Warehouse → VariantInventory | Cascade |
| Warehouse → InventoryTransaction | SetNull (warehouseId) |
| Customer → Order | Cascade |
| Order → OrderItem | Cascade |
| Order → Invoice | Cascade |
| Order → Return | Cascade |
| Order → Refund | Cascade |
| Invoice → Refund | SetNull (invoiceId) |
| Return → ReturnItem | Cascade |
| User → ActivityLog | SetNull (userId) |
| User → Notification | SetNull (userId) |

---

## SECTION 8 — API BLUEPRINT

### Authentication

All routes except `/api/public/*`, `/api/health`, and `/api/auth/*` require a `pim-session` cookie. Unauthenticated requests return 401.

### Product APIs

| Route | Method | Purpose | Request | Response | Validation |
|-------|--------|---------|---------|----------|------------|
| `/api/products` | GET | List products with filters | Query: search, page, pageSize, sortBy, sortDir, minPrice, maxPrice, inStockOnly, outOfStockOnly, departmentId, categoryId, status, reviewFilter, colors, materials, countries, visibility, stockStatus, ids | `{ data: Product[], total, page, pageSize }` | Auth required |
| `/api/products` | POST | Create product | Body: ProductInput (productName required, barcode/itemCode unique) | Product with relations (201) | Auth + uniqueness check |
| `/api/products/[id]` | GET | Product detail | — | Product with all relations | Auth required |
| `/api/products/[id]` | PUT | Update product (full replace) | Body: ProductInput | Updated product | Auth + uniqueness check |
| `/api/products/[id]` | DELETE | Delete product | — | `{ success: true }` | Auth required |
| `/api/products/bulk` | POST | Bulk delete | `{ ids: string[] }` | `{ deleted: number }` | Auth required |
| `/api/products/bulk-stock` | POST | Bulk stock adjustment | `{ updates: [{ id, adjustment }] }` | `{ updated: number }` | Auth + stock ≥ 0 check |
| `/api/products/[id]/stock` | PUT | Update single stock | `{ showroom, basement }` | Updated product | Auth required |
| `/api/products/stats` | GET | Dashboard KPIs | — | `{ totalProducts, totalStock, showroomStock, basementStock, lowStock, withImages, missingContent, departments[] }` | Auth required |
| `/api/products/counts` | GET | Stock status counts | Same filters as list (minus stockStatus/visibility) | `{ total, inStock, lowStock, outOfStock, visible, hidden }` | Auth required |
| `/api/products/facets` | GET | Color/Material/Country facets | Same filters (minus the facet's own selection) | `{ colors[], materials[], countries[] }` | Auth required |
| `/api/products/review-stats` | GET | Review queue stats | — | `{ total, approved, published, averageScore, missingImages }` | Auth required |

### Order APIs

| Route | Method | Purpose | Validation |
|-------|--------|---------|------------|
| `/api/orders` | GET | List orders (paginated, filterable by status, search by orderNumber) | Auth |
| `/api/orders` | POST | Create order (auto-generates order number, decrements stock, creates ledger entries, increments customer totals, logs activity) | Auth + customerId required + items required + stock validation + risk override check |
| `/api/orders/[id]` | GET | Order detail with customer + items + invoices | Auth |
| `/api/orders/[id]` | PUT | Update order status (auto-stamps shipped/delivered dates, restocks on cancel, voids invoices on cancel) | Auth |
| `/api/orders/[id]` | DELETE | Delete order (only pending/cancelled) | Auth |

### Customer APIs

| Route | Method | Purpose | Validation |
|-------|--------|---------|------------|
| `/api/customers` | GET | List customers (paginated, searchable by name/email/phone) | Auth |
| `/api/customers` | POST | Create customer (validates email format, normalizes phone) | Auth + email unique + email format |
| `/api/customers/[id]` | GET | Customer detail with orders | Auth |
| `/api/customers/[id]` | PUT | Update customer (auto-stamps risk fields on risk level change, re-normalizes phone on change) | Auth |
| `/api/customers/[id]` | DELETE | Delete customer (blocks if has orders) | Auth + no orders check |

### Invoice APIs

| Route | Method | Purpose | Validation |
|-------|--------|---------|------------|
| `/api/invoices` | GET | List invoices (paginated, searchable by invoiceNumber) | Auth |
| `/api/invoices` | POST | Create invoice (orderId required, order must have customer + items, order must be shipped/delivered, amount = order grandTotal) | Auth + order validation |
| `/api/invoices/[id]` | GET | Invoice detail with order + customer + items | Auth |

### Return APIs

| Route | Method | Purpose | Validation |
|-------|--------|---------|------------|
| `/api/returns` | GET | List returns (paginated, filterable by status/orderId/customerId) | Auth |
| `/api/returns` | POST | Create return (order must be delivered, items required, qty must not exceed ordered qty) | Auth + order delivered + qty validation (by orderItemId AND productId) |
| `/api/returns/[id]` | GET | Return detail with items + audit trail | Auth |
| `/api/returns/[id]` | PUT | Update return | Auth |
| `/api/returns/[id]/approve` | POST | Approve return (must be 'requested') | Auth + status check |
| `/api/returns/[id]/reject` | POST | Reject return (must be 'requested', rejectionReason required) | Auth + status check |
| `/api/returns/[id]/receive` | POST | Receive return (must be 'approved', auto-restocks new/opened items, creates stock-in ledger) | Auth + status check |

### Refund APIs

| Route | Method | Purpose | Validation |
|-------|--------|---------|------------|
| `/api/refunds` | GET | List refunds (paginated, filterable by status) | Auth |
| `/api/refunds` | POST | Create refund (orderId required, amount must not exceed order total) | Auth + amount validation |
| `/api/refunds/[id]` | GET | Refund detail with audit trail | Auth |
| `/api/refunds/[id]/approve` | POST | Approve refund (must be 'pending') | Auth + status check |
| `/api/refunds/[id]/reject` | POST | Reject refund (must be 'pending', rejectionReason required) | Auth + status check |
| `/api/refunds/[id]/issue` | POST | Issue refund (must be 'approved', saves method, sets invoice→refunded, order→refunded) | Auth + status check |

### Public APIs (no auth)

| Route | Method | Purpose | Filter |
|-------|--------|---------|--------|
| `/api/public/products` | GET | Product feed for website | isVisible=true, isDiscontinued=false, status in [approved,published], completion ≥ 80% |
| `/api/public/products/[slug]` | GET | Product detail by slug | Same filter |
| `/api/public/products/related` | GET | Related products | Same filter |
| `/api/public/departments` | GET | Department list | isActive=true |
| `/api/public/categories` | GET | Category list | isActive=true |
| `/api/public/brands` | GET | Brand list | isActive=true |
| `/api/public/filters` | GET | Filter facets for website | — |

### Other APIs

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/health` | GET | System health (no auth) |
| `/api/auth/login` | POST/DELETE | Login (sets cookie) / Logout (clears cookie) |
| `/api/auth/me` | GET | Current user info |
| `/api/auth/change-password` | POST | Change password |
| `/api/search` | GET | Universal search (9 scopes) |
| `/api/ecommerce/stats` | GET | Ecommerce dashboard KPIs |
| `/api/inventory/dashboard` | GET | Inventory dashboard data |
| `/api/inventory/transactions` | GET | Stock ledger (paginated) |
| `/api/inventory/adjust` | POST | Record stock movement |
| `/api/inventory/transfers` | GET/POST | Stock transfers (legacy, API only) |
| `/api/departments` | GET/POST | Department CRUD |
| `/api/departments/[id]` | GET/PUT/DELETE | Department CRUD |
| `/api/departments/[id]/stats` | GET | Department stats |
| `/api/categories` | GET/POST | Category CRUD |
| `/api/categories/[id]` | GET/PUT/DELETE | Category CRUD |
| `/api/brands` | GET/POST | Brand CRUD |
| `/api/brands/[id]` | GET/PUT/DELETE | Brand CRUD |
| `/api/warehouses` | GET/POST | Warehouse list (no CRUD UI) |
| `/api/warehouses/[id]` | GET/PUT/DELETE | Warehouse CRUD (no UI) |
| `/api/upload/image` | POST | Upload + compress images (sharp) |
| `/api/import/preview` | POST | Preview Excel import |
| `/api/import/excel` | POST | Run Excel import (Create/Update/Upsert) |
| `/api/export/excel` | GET | Export products to Excel |
| `/api/exports/*` | Various | Export job management (standard/catalog/full-catalog/advanced/preview/download) |
| `/api/activity-log` | GET | Activity log (paginated) |
| `/api/users` | GET/POST | User CRUD |
| `/api/users/[id]` | PUT/DELETE | User CRUD |
| `/api/suppliers/*` | Various | Supplier CRUD (hidden, no UI) |
| `/api/purchase-orders/*` | Various | PO CRUD (hidden, no UI) |

---

## SECTION 9 — UI BLUEPRINT

### Layout System

```
<html overflow:hidden height:100%>
  <body overflow:hidden height:100%>
    <div flex h-screen flex-col overflow-hidden>  ← root wrapper
      <div flex flex-1 overflow-hidden>           ← sidebar + content
        <Sidebar />                                ← fixed/sticky, own scroll
        <div flex flex-1 flex-col overflow-hidden> ← content column
          <Topbar />                               ← sticky top
          <main relative flex-1 overflow-y-auto>   ← ONLY scroll container
            {view content}
          </main>
        </div>
      </div>
      <footer mt-auto />                           ← sticks to bottom
    </div>
```

### Sidebar

- Fixed on desktop (w-64), off-canvas on mobile
- 7 nav items + "New Product" button (permission-gated)
- User card at bottom with initials avatar + logout
- Independent scroll (`overflow-y-auto` on `<nav>`)

### Topbar

- Sticky top (z-20, bg-background/95 backdrop-blur)
- Back/Dashboard button, title + subtitle, Search button (⌘K), role badge
- Hamburger menu on mobile

### Search

- Global search dialog (⌘K / Ctrl+K)
- 200ms debounce + AbortController
- 9 scope chips with type-aware filtering
- Results with thumbnail/icon, title, subtitle, type badge, keyboard navigation

### Dialogs

- All dialogs use `max-h-[90vh] overflow-y-auto` to prevent scroll issues
- Order detail: customer info, risk banners, line items table, totals, status dropdown
- Invoice detail: customer, order, line items, total
- Return detail: items table, audit trail, action buttons
- Refund detail: linked invoice, audit trail, action buttons
- Customer detail: orders table, risk details, customer notes

### Tables

- shadcn/ui Table with `overflow-x-auto` on wrapper
- Sticky headers where applicable (`sticky top-0 z-10 bg-card`)
- Row hover effects
- Responsive: horizontal scroll on narrow viewports

### Cards

- shadcn/ui Card with consistent padding (`p-4` or `p-6`)
- Card with CardHeader (title + description) + CardContent

### Forms

- react-hook-form for Product Editor
- Controller for Select/Switch components
- Validation: required fields, uniqueness (barcode/itemCode), email format

### Responsive Behavior

- Mobile-first design with `sm:`, `md:`, `lg:`, `xl:` breakpoints
- Sidebar: off-canvas on mobile (hamburger menu), fixed on desktop
- Grid: 2 cols on mobile, scaling up to 4-7 on desktop
- Tables: horizontal scroll on mobile
- KPI cards: 2 cols on mobile, up to 7 on desktop (with container queries for currency)

### Scroll Behavior

- **html/body**: `overflow: hidden; height: 100%` — browser never scrolls
- **main**: `position: relative; overflow-y: auto` — single scroll container
- **Sidebar nav**: `overflow-y-auto` — independent scroll
- **Tables in dialogs**: `max-h-[90vh] overflow-y-auto` on dialog content
- **Quick Stock Update table**: `max-h-[55vh] overflow-auto` with sticky header

### Sticky Elements

- Topbar: `sticky top-0 z-20`
- Quick Stock Update footer: `sticky bottom-0`
- Product Editor save bar: `sticky bottom-0`
- Table headers: `sticky top-0 z-10`
- **Inventory panels**: NOT sticky (explicitly removed — was a bug)

---

## SECTION 10 — CRITICAL CALCULATIONS

### Total Stock

```
Product.totalWarehouses = Product.shuwaikhShowroom + Product.shuwaikhBasement
```
- Computed on POST (create) and PUT (update)
- Read-only in UI (disabled input with `bg-muted/50 cursor-not-allowed`)
- Never stored independently — always the sum

### Order Totals

```
lineTotal = quantity × unitPrice
subtotal = SUM(lineTotal for all items)
grandTotal = subtotal + tax + shipping - discount
```
- Computed on POST /api/orders
- Recomputed on PUT /api/orders/[id] if tax/shipping/discount changes
- Validated: `Math.abs(computed - stored) < 0.01`

### Invoice Totals

```
invoice.amount = order.grandTotal
```
- Set on POST /api/invoices (never client-specified)
- Validated: `Math.abs(invoice.amount - order.grandTotal) < 0.01`

### Refund Totals

```
refund.amount ≤ order.grandTotal
```
- Validated on POST /api/refunds (422 if exceeds)
- Refund does NOT change stock

### Risk Logic

```
if customer.riskLevel == 'red':
    if NOT riskOverrideReason:
        return 422 (blocked)
    else:
        log riskOverrideBy, riskOverrideReason, riskOverrideAt
elif customer.riskLevel == 'yellow':
    log riskOverrideBy, riskOverrideReason (or auto-message), riskOverrideAt
    (order proceeds)
```

### Completion Score

Weighted sum of 12 fields (weights sum to 100):

| Field | Weight | Check |
|-------|--------|-------|
| Product Name | 10 | Non-empty |
| Primary Image | 15 | Has primaryImageUrl or image with isPrimary |
| Department | 5 | Has departmentId |
| Category | 5 | Has categoryId |
| Overview | 10 | Non-empty |
| Short Description | 10 | Non-empty |
| Features | 10 | At least 1 feature |
| Specifications | 10 | At least 1 specification |
| Applications | 10 | At least 1 application |
| Arabic Description | 10 | Non-empty |
| Price | 5 | Not null |
| Inventory | 10 | totalWarehouses > 0 OR showroom > 0 OR basement > 0 |

**Publishable**: `score >= 80 AND status IN ['approved', 'published'] AND isVisible = true AND isDiscontinued = false`

### Public Website Eligibility

```
WHERE isVisible = true
  AND isDiscontinued = false
  AND status IN ('approved', 'published')
  AND completion_score >= 80
```

### Customer Totals

```
customer.totalOrders = COUNT(orders WHERE status != 'cancelled')
customer.totalSpend = SUM(orders.grandTotal WHERE status != 'cancelled')
```
- Auto-incremented on order creation
- Auto-decremented on order cancellation
- Can drift if orders are deleted directly from DB (use `scripts/data-integrity.ts` to verify)

---

## SECTION 11 — BUG HISTORY

### 1. Customer Names Blank in Orders Table

| Field | Details |
|-------|---------|
| **Problem** | Orders table showed blank customer names |
| **Root cause** | UI code read `o.customerName` (flat field) but API returns nested `customer: { firstName, lastName }` |
| **Files modified** | `src/components/pim/ecommerce-view.tsx` |
| **Fix** | Updated Order interface to include nested `customer` object. Changed rendering to use `customerDisplayName(o)` helper which falls back to `customer.firstName + lastName` |

### 2. Order Totals Blank (showed "—")

| Field | Details |
|-------|---------|
| **Problem** | Orders table showed "—" instead of the order total |
| **Root cause** | UI code read `o.total` but API returns `grandTotal` |
| **Files modified** | `src/components/pim/ecommerce-view.tsx` |
| **Fix** | Changed all `o.total` / `order.total` references to `o.grandTotal ?? o.total` |

### 3. Invoice Mapping (Customer/Order blank)

| Field | Details |
|-------|---------|
| **Problem** | Invoice table showed blank customer name, blank order number, no line items |
| **Root cause** | Invoice API serializer didn't expose flat `customerName` / `orderNumber` / `items` fields |
| **Files modified** | `src/app/api/invoices/route.ts`, `src/app/api/invoices/[id]/route.ts` |
| **Fix** | Updated `serialize()` to add flat `customerId`, `customerName`, `orderNumber`, `invoiceDate`, `items` fields |

### 4. Stock Mismatch (showroom + basement ≠ total)

| Field | Details |
|-------|---------|
| **Problem** | Some products had `totalWarehouses` not equal to `showroom + basement` |
| **Root cause** | Test scripts modified stock via DB without updating all 3 columns consistently |
| **Files modified** | Database records (manual fix) + `scripts/data-integrity.ts` created to catch future mismatches |
| **Fix** | Recomputed `totalWarehouses = shuwaikhShowroom + shuwaikhBasement` for all products |

### 5. Double Scrolling (browser + main both scroll)

| Field | Details |
|-------|---------|
| **Problem** | After scrolling to bottom of workspace content, browser continued scrolling into white space |
| **Root cause** | Radix UI hidden `<input>` elements (Checkbox/Switch) had `position: absolute` with no positioned ancestor, causing them to use `<html>` as containing block and extend `document.documentElement.scrollHeight` |
| **Files modified** | `src/app/page.tsx` (added `relative` to `<main>`), `src/app/globals.css` (added `html, body { overflow: hidden; height: 100% }`) |
| **Fix** | `position: relative` on `<main>` contains abs-positioned descendants. `overflow: hidden` on html/body prevents browser scroll |

### 6. KPI Overflow (currency values extending outside cards)

| Field | Details |
|-------|---------|
| **Problem** | KWD currency values overflowed KPI cards on narrow viewports |
| **Root cause** | Inventory StatCard used `truncate` class (clipped values). Ecommerce StatCard rendered currency as single `text-xl` string |
| **Files modified** | `src/components/pim/currency-value.tsx` (new), `src/components/pim/ecommerce-view.tsx`, `src/components/pim/inventory-view.tsx`, `src/components/pim/system-monitor-view.tsx`, `src/components/pim/valuation-view.tsx` |
| **Fix** | Created `CurrencyValue` component with container queries (`cqi` units), `min-w-0`, `overflow-hidden`, responsive font sizing via `clamp()`. KWD prefix on line 1, amount on line 2 |

### 7. Refund Method Not Persisting

| Field | Details |
|-------|---------|
| **Problem** | Refund method (bank_transfer/cash/etc.) was not saved when issuing a refund |
| **Root cause** | `/api/refunds/[id]/issue` route didn't read `method` from request body — only updated `status`, `refundedBy`, `refundedAt` |
| **Files modified** | `src/app/api/refunds/[id]/issue/route.ts` |
| **Fix** | Added `body.method` to the Prisma update: `method: body.method ?? existing.method ?? null` |

### 8. Returns Over-Quantity Validation Gap

| Field | Details |
|-------|---------|
| **Problem** | Returns API allowed returning more quantity than ordered when return item had `productId` but no `orderItemId` |
| **Root cause** | Validation only checked quantity when `orderItemId` was provided. Items with only `productId` skipped validation (`if (!it.orderItemId) continue`) |
| **Files modified** | `src/app/api/returns/route.ts` |
| **Fix** | Added `productId` → `orderItem` fallback mapping. Validation now checks by both `orderItemId` and `productId` |

### 9. Missing API Authentication (27 routes unauthenticated)

| Field | Details |
|-------|---------|
| **Problem** | 27 API routes had no authentication — anyone could create/modify/delete products, adjust inventory, import/export |
| **Root cause** | `getCurrentUser()` check was missing from product, inventory, import, export, department, category, brand, warehouse, and export routes |
| **Files modified** | 27 route files in `src/app/api/` |
| **Fix** | Added `getCurrentUser()` auth check to every handler. Unauthenticated → 401 |

### 10. Hidden Products Leaking to Public API

| Field | Details |
|-------|---------|
| **Problem** | Products with `isVisible=false` appeared on the public website API |
| **Root cause** | Public API filtered by `status` but not by `isVisible` |
| **Files modified** | `src/app/api/public/products/route.ts` |
| **Fix** | Added `{ isVisible: true }` and `{ isDiscontinued: false }` to the WHERE clause |

### 11. Phone Normalization

| Field | Details |
|-------|---------|
| **Problem** | Customer search by phone didn't work with different formats (+965 9988 1234 vs 99881234) |
| **Root cause** | No phone normalization — raw phone string stored and searched |
| **Files modified** | `src/lib/phone.ts` (new), `src/app/api/customers/route.ts`, `src/app/api/customers/[id]/route.ts`, `src/app/api/search/route.ts` |
| **Fix** | Created `normalizePhone()`: strip non-digits → drop leading 00 → drop Kuwait 965 prefix (for ≥7 digit numbers). Applied on customer create/update and search |

### 12. Inventory Panel Stickiness

| Field | Details |
|-------|---------|
| **Problem** | Inventory cards stuck to the screen and didn't scroll with the page |
| **Root cause** | CSS `position: sticky` on inventory card components |
| **Files modified** | `src/components/pim/inventory-view.tsx` |
| **Fix** | Removed sticky positioning — all panels use normal document flow |

### 13. Filter Overflow

| Field | Details |
|-------|---------|
| **Problem** | Advanced filters overflowed the toolbar on narrow viewports |
| **Root cause** | All filters were inline in the toolbar with no wrapping |
| **Files modified** | `src/components/pim/products-view.tsx` |
| **Fix** | Moved advanced filters into a Sheet drawer (right-side panel). Stock status chips remain in the toolbar with live counts |

---

## SECTION 11.5 — CRITICAL BUG FIXES

> This is the consolidated quick-reference of the highest-impact fixes that MUST survive any
> recovery. Each entry lists the symptom, the one-line fix, and the file(s) that carry the fix.
> Full root-cause analysis is in SECTION 11 (BUG HISTORY). These fixes are protected by
> `docs/NON_REGRESSION_RULES.md` and verified by `scripts/audit-workspace.ts` (static) and
> `scripts/data-integrity.ts` (runtime). If any of these regresses, the audit scripts FAIL.

### 1. Customer Name Mapping Fix

| Field | Details |
|-------|---------|
| **Symptom** | Orders/Customers tables showed blank customer names |
| **Fix** | Always render customer names via the `customerDisplayName(o)` helper (falls back to nested `customer.firstName + lastName`); never read the flat `o.customerName` directly |
| **Files** | `src/components/pim/ecommerce-view.tsx`, `src/components/pim/global-search.tsx` |
| **Protection** | Non-regression rule §2/§6; `customerDisplayName()` listed in "Things NOT to Refactor" |

### 2. Order Total Mapping Fix

| Field | Details |
|-------|---------|
| **Symptom** | Orders table showed "—" instead of the order total |
| **Fix** | Read `o.grandTotal` (the API field), not `o.total`; use `o.grandTotal ?? o.total` for safety |
| **Files** | `src/components/pim/ecommerce-view.tsx` |
| **Protection** | `scripts/data-integrity.ts` — Order total math check (`subtotal + tax + shipping - discount == grandTotal`) |

### 3. Stock Consistency Fix

| Field | Details |
|-------|---------|
| **Symptom** | `totalWarehouses` ≠ `shuwaikhShowroom + shuwaikhBasement` for some products |
| **Fix** | Always write all 3 stock columns atomically; `totalWarehouses = shuwaikhShowroom + shuwaikhBasement` is recomputed and verified |
| **Files** | `src/app/api/inventory/*`, `src/app/api/orders/*`, `src/app/api/returns/*` (every stock-mutating route) |
| **Protection** | Non-regression rule §5; `scripts/data-integrity.ts` — Stock Consistency + VariantInventory cross-check |

### 4. Browser Scroll Fix

| Field | Details |
|-------|---------|
| **Symptom** | Browser itself scrolled into white space below the app shell |
| **Fix** | `html, body { overflow: hidden; height: 100% }` + `<main>` has `position: relative` + `overflow-y: auto` (single scroll container) |
| **Files** | `src/app/globals.css`, `src/app/page.tsx` |
| **Protection** | Non-regression rule §4; `scripts/audit-workspace.ts` — Scroll Fixes section |

### 5. KPI Overflow Fix

| Field | Details |
|-------|---------|
| **Symptom** | KWD currency values overflowed KPI cards on narrow viewports |
| **Fix** | `CurrencyValue` component with CSS container queries (`cqi` units), `min-w-0`, `overflow-hidden`, responsive font via `clamp()`. KWD prefix on line 1, amount on line 2 |
| **Files** | `src/components/pim/currency-value.tsx`, `src/components/pim/ecommerce-view.tsx`, `src/components/pim/inventory-view.tsx` |
| **Protection** | Non-regression rule §10; `scripts/audit-workspace.ts` — KPI Fixes section |

### 6. Return Validation Fix (Business Simulation)

| Field | Details |
|-------|---------|
| **Symptom** | New returns on never-returned orders were rejected with "already returned N" where N was summed from OTHER orders |
| **Fix** | The `priorReturned` aggregate query is ALWAYS scoped to `return: { orderId: order.id, status: { not: 'rejected' } }` and matches by `orderItemId` OR `productId` — never via an unscoped `OR` that includes `{ orderItemId: undefined }` (Prisma treats `undefined` as "match any") |
| **Files** | `src/app/api/returns/route.ts` |
| **Protection** | Non-regression rule §14; `scripts/audit-workspace.ts` — "Return validation scoped to current order" + "no unscoped OR array"; `scripts/data-integrity.ts` — Return Validation (per order item) audit |

### 7. Return Retry Fix (Business Simulation)

| Field | Details |
|-------|---------|
| **Symptom** | Return creation failed with "Failed to generate a unique return number" after > 5 same-day returns existed |
| **Fix** | `RET-YYYYMMDD-XXXX` generation loop bound raised from `attempt < 5` to `attempt < 20` |
| **Files** | `src/app/api/returns/route.ts` |
| **Protection** | Non-regression rule §14; `scripts/audit-workspace.ts` — "Return number retry count >= 20" (FAILs if < 20); `scripts/data-integrity.ts` — Duplicate Return Numbers audit |

### 8. Refund Retry Fix (Business Simulation)

| Field | Details |
|-------|---------|
| **Symptom** | Refund creation failed with "Failed to generate a unique refund number" after > 5 same-day refunds existed |
| **Fix** | `REF-YYYYMMDD-XXXX` generation loop bound raised from `attempt < 5` to `attempt < 20` |
| **Files** | `src/app/api/refunds/route.ts` |
| **Protection** | Non-regression rule §14; `scripts/audit-workspace.ts` — "Refund number retry count >= 20" (FAILs if < 20); `scripts/data-integrity.ts` — Duplicate Refund Numbers audit + Refund Validation audit |

---

## SECTION 12 — BUSINESS RULES

### Product Visibility on Website

- Product appears on public API IF: `isVisible=true AND isDiscontinued=false AND status IN ['approved','published'] AND completion_score >= 80%`
- Hidden products (`isVisible=false`): invisible on website, visible in PIM
- Discontinued products (`isDiscontinued=true`): invisible on website, kept in PIM for reference
- Out-of-stock products (`totalWarehouses=0`): appear on website with `stock=0`, website should show "unavailable"

### Customer Risk Levels

- **Green**: No restrictions, no override logged
- **Yellow**: Order allowed, override auto-logged (riskOverrideBy/Reason/At)
- **Red**: Order blocked without `riskOverrideReason` (422 error). With override reason: order proceeds, override logged

### Returns Workflow

- Return can only be created against a delivered order
- Return quantity cannot exceed original order item quantity
- Only items with condition `new` or `opened` are restocked on receive
- Items with condition `damaged` or `defective` go to write-off (not restocked)
- Double-receive is rejected (409)
- Full audit trail required (requestedBy/At, approvedBy/At, receivedBy/At)

### Refund Workflow

- Refund can be created against any order with an invoice
- Refund amount cannot exceed order grand total
- Refund does NOT change stock (only returns change stock)
- Issuing refund sets invoice status → 'refunded' and order paymentStatus → 'refunded'
- Refund method must persist (bank_transfer/cash/store_credit/knet_reversal)
- Double-approve is rejected (409)

### Stock Adjustment Rules

- Every stock movement creates an InventoryTransaction ledger entry (immutable)
- Stock movements: stock-in (arrival), stock-out (sale), adjustment (correction), damage (loss), return (restock)
- Quantity changed is signed (positive for additions, negative for removals)
- `quantityBefore + quantityChanged = quantityAfter` (always verified)
- Negative stock prevented for stock-out/damage/transfer (allowed temporarily for adjustment)
- Reason field is required for all manual movements

### Order Status Flow

- Allowed transitions: pending → confirmed → processing → packed → shipped → out-for-delivery → delivered
- Cancelled allowed from any status
- No enforced sequence (staff can jump statuses, but it's not recommended)
- shippedDate auto-stamped on first transition to 'shipped'
- deliveredDate auto-stamped on first transition to 'delivered'

### Invoice Generation

- Invoice can only be created for orders with status 'shipped' or 'delivered'
- Invoice amount = order grandTotal (never client-specified)
- Invoice number auto-generated: INV-YYYYMMDD-XXXX-NNN
- Invoice status: issued (default), paid, void, refunded
- On order cancellation: all related invoices → status 'void'

---

## SECTION 13 — COMPLETE FEATURE INVENTORY

| Feature | Location | Status | API | DB Tables |
|---------|----------|--------|-----|-----------|
| Dashboard KPIs | Dashboard | ✅ | /api/products/stats | Product |
| Stock breakdown | Dashboard | ✅ | /api/products/stats | Product |
| Department/Category overview | Dashboard | ✅ | /api/products/stats | Product, Department, Category |
| Product list | Products | ✅ | /api/products | Product + relations |
| Product search | Products | ✅ | /api/products?search= | Product |
| Product filters (dept/cat/price) | Products | ✅ | /api/products?... | Product |
| Advanced filters (color/material/country/visibility/stock) | Products → Filters drawer | ✅ | /api/products?colors=&materials=... | Product + ProductColor/Material |
| Stock status chips with counts | Products | ✅ | /api/products/counts | Product |
| Facet values with counts | Products → Filters drawer | ✅ | /api/products/facets | ProductColor/Material, Product |
| Bulk delete | Products | ✅ | /api/products/bulk | Product |
| Bulk move (dept/cat) | Products | ✅ | /api/products/bulk-move | Product |
| Export to Excel | Products | ✅ | /api/export/excel | Product + relations |
| Product Editor | Product Editor | ✅ | /api/products/[id] | Product + all child tables |
| Product History tab | Product Editor | ✅ | /api/inventory/transactions?productId= | InventoryTransaction |
| Image upload | Product Editor → Media | ✅ | /api/upload/image | ProductImage |
| Image replace | Product Editor → Media | ✅ | /api/upload/image | ProductImage |
| Image delete | Product Editor → Media | ✅ | (client-side) | ProductImage |
| Image reorder | Product Editor → Media | ✅ | (client-side) | ProductImage |
| Image set primary | Product Editor → Media | ✅ | (client-side) | ProductImage |
| Low stock threshold | Product Editor → Inventory | ✅ | /api/products/[id] | Product.lowStockThreshold |
| Stock status badge | Product Editor → Inventory | ✅ | (computed client-side) | Product |
| Warning banner | Product Editor → Inventory | ✅ | (computed client-side) | Product |
| Visibility toggle | Product Editor → Inventory | ✅ | /api/products/[id] | Product.isVisible |
| Discontinued toggle | Product Editor → Inventory | ✅ | /api/products/[id] | Product.isDiscontinued |
| Completion score | Product Editor | ✅ | (computed client-side) | Product + relations |
| Catalog Health - Review Queue | Catalog Health | ✅ | /api/products?reviewFilter= | Product |
| Catalog Health - Data Quality | Catalog Health | ✅ | /api/products?reviewFilter= | Product |
| Catalog Health - SEO Health | Catalog Health | ✅ | /api/products?pageSize=100 | Product |
| Inventory dashboard | Inventory | ✅ | /api/inventory/dashboard | Product, VariantInventory, InventoryTransaction |
| Stock Ledger | Inventory → Stock Ledger | ✅ | /api/inventory/transactions | InventoryTransaction |
| Stock Movements form | Inventory → Stock Movements | ✅ | /api/inventory/adjust | InventoryTransaction, VariantInventory, Product |
| Quick Stock Update | Inventory → Quick Stock Update | ✅ | /api/products/bulk-stock | Product |
| Orders list | Ecommerce → Orders | ✅ | /api/orders | Order, Customer |
| Order search | Ecommerce → Orders | ✅ | /api/orders?search= | Order, Customer |
| Order status filter chips | Ecommerce → Orders | ✅ | (client-side filter) | — |
| Order detail dialog | Ecommerce → Orders | ✅ | /api/orders/[id] | Order + relations |
| Order status change | Ecommerce → Orders | ✅ | PUT /api/orders/[id] | Order |
| Customer list | Ecommerce → Customers | ✅ | /api/customers | Customer |
| Customer search | Ecommerce → Customers | ✅ | /api/customers?search= | Customer |
| Customer risk filter | Ecommerce → Customers | ✅ | (client-side filter) | — |
| Customer detail dialog | Ecommerce → Customers | ✅ | /api/customers/[id] | Customer + Orders |
| Set Risk dialog | Ecommerce → Customers | ✅ | PUT /api/customers/[id] | Customer |
| Customer notes | Ecommerce → Customers | ✅ | PUT /api/customers/[id] | Customer.notes |
| Invoice list | Ecommerce → Invoices | ✅ | /api/invoices | Invoice, Order, Customer |
| Invoice detail dialog | Ecommerce → Invoices | ✅ | /api/invoices/[id] | Invoice + Order + Customer + Items |
| Returns list | Ecommerce → Returns | ✅ | /api/returns | Return, Order, Customer |
| Return detail dialog | Ecommerce → Returns | ✅ | /api/returns/[id] | Return + relations |
| Return approve/reject/receive | Ecommerce → Returns | ✅ | POST /api/returns/[id]/... | Return, ReturnItem, InventoryTransaction |
| Refunds list | Ecommerce → Refunds | ✅ | /api/refunds | Refund, Order, Customer |
| Refund detail dialog | Ecommerce → Refunds | ✅ | /api/refunds/[id] | Refund + relations |
| Refund approve/reject/issue | Ecommerce → Refunds | ✅ | POST /api/refunds/[id]/... | Refund, Invoice, Order |
| Import (Create/Update/Upsert) | Import | ✅ | /api/import/excel | Product |
| Import preview | Import | ✅ | /api/import/preview | — |
| Departments CRUD | Settings → Departments | ✅ | /api/departments | Department |
| Categories CRUD | Settings → Categories | ✅ | /api/categories | Category |
| Export Center | Settings → Export Center | ✅ | /api/exports | ExportJob |
| Recycle Bin | Settings → Recycle Bin | ✅ | /api/products?status=archived | Product |
| Users & Roles | Settings → Users & Roles | ✅ | /api/users | User |
| Audit Log | Settings → Audit Log | ✅ | /api/activity-log | ActivityLog |
| System Monitor | Settings → System Monitor | ✅ | /api/health, /api/inventory/dashboard | Multiple |
| Global Search (⌘K) | Topbar | ✅ | /api/search | Multiple |
| Public Product API | (external) | ✅ | /api/public/products | Product |
| Customer risk enforcement | Order creation | ✅ | POST /api/orders | Order, Customer |
| Stock decrement on order | Order creation | ✅ | POST /api/orders | Product, VariantInventory, InventoryTransaction |
| Stock restore on cancel | Order cancellation | ✅ | PUT /api/orders/[id] | Product, VariantInventory, InventoryTransaction |
| Return auto-restock | Return receive | ✅ | POST /api/returns/[id]/receive | Product, VariantInventory, InventoryTransaction |

---

## SECTION 14 — NON REGRESSION RULES

### Sidebar (MUST NOT CHANGE)

```
Dashboard
Products
Catalog Health
Inventory
Ecommerce
Import
Settings
```

- No Suppliers tab
- No Purchase Orders tab
- No ERP modules
- No Warehouses tab

### Inventory (MUST NOT CHANGE)

- 3 tabs: Stock Ledger, Stock Movements, Quick Stock Update
- No Transfers tab (dead code removed)
- No sticky panels
- `Total Stock = Showroom + Basement` (always, never independent)

### Ecommerce (MUST NOT CHANGE)

- 5 tabs: Orders, Customers, Invoices, Returns, Refunds
- Returns and Refunds tabs are REQUIRED

### Stock Calculation (MUST NOT CHANGE)

- `Product.totalWarehouses = Product.shuwaikhShowroom + Product.shuwaikhBasement`
- VariantInventory must mirror Product columns
- Stock locations: ONLY Showroom + Basement (no third warehouse)

### Customer Risk (MUST NOT CHANGE)

- Colors: Green (emerald), Yellow (amber), Red (rose)
- Red customers MUST be blocked without override reason
- Override MUST be logged (by, reason, timestamp)

### Returns Workflow (MUST NOT CHANGE)

- Status: requested → approved → received → restocked (or rejected)
- Receiving MUST increase stock (for condition=new/opened)
- Damaged/defective items MUST NOT be restocked

### Refunds Workflow (MUST NOT CHANGE)

- Status: pending → approved → refunded (or rejected)
- Refund method MUST persist
- Refund MUST NOT change stock

### Scroll (MUST NOT CHANGE)

- `html, body { overflow: hidden; height: 100% }`
- `<main>` is the ONLY scroll container (`position: relative; overflow-y: auto`)
- No second browser scroll container

### KPI (MUST NOT CHANGE)

- All currency KPI values MUST use CurrencyValue component
- No `truncate` on currency values
- No `break-all` on currency values

### Color Palette (MUST NOT CHANGE)

- Allowed: slate, emerald, amber, rose, sky, violet, teal
- Prohibited: indigo, blue

### Public API (MUST NOT CHANGE)

- Filter: `isVisible=true AND isDiscontinued=false AND status IN [approved,published] AND completion>=80%`
- Hidden products NEVER appear
- Discontinued products NEVER appear

### Dead Code (MUST NOT REAPPEAR)

- No `warehouses-view.tsx`
- No `suppliers-view.tsx`
- No `purchase-orders-view.tsx`
- No dead TransfersTab in inventory-view.tsx
- No `createWarehouse/updateWarehouse/deleteWarehouse` in api-client.ts

---

## SECTION 15 — REBUILD GUIDE

> **Two recovery scenarios:**
> - **Scenario A (repo available — the normal case):** `git clone <repo> && cd pim-studio`,
>   then jump to **Step 5** (the code, `package.json`, `prisma/schema.prisma`, and all
>   `scripts/` are already in the repo). Run `bun install`, create `.env`, `db:push`, seed, run.
> - **Scenario B (repo deleted — rebuild from this document):** Start at **Step 1** below,
>   `bun init`, install every dependency manually (Step 2), recreate the schema from
>   Section 7, recreate lib/API/UI files from Sections 4–9, then seed + run.
>
> Steps 1–4 below apply ONLY to Scenario B. Steps 5–11 apply to BOTH scenarios.

### Step 1: Initialize Project

```bash
mkdir pim-studio && cd pim-studio
bun init
```

### Step 2: Install Dependencies

```bash
bun add next@16 react@19 react-dom@19 prisma @prisma/client
bun add @radix-ui/react-* (all radix packages)
bun add @tanstack/react-table @tanstack/react-query
bun add react-hook-form @hookform/resolvers zod
bun add @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
bun add react-dropzone sharp exceljs
bun add bcryptjs jsonwebtoken cookie
bun add lucide-react class-variance-authority clsx tailwind-merge
bun add sonner date-fns
bun add -d typescript @types/react @types/node @types/bcryptjs
bun add -d eslint eslint-config-next
```

### Step 3: Configure Tailwind CSS 4

```css
@import "tailwindcss";
@import "tw-animate-css";
@custom-variant dark (&:is(.dark *));
```

### Step 4: Create Prisma Schema

Create `prisma/schema.prisma` with all 39 models (see Section 7 for complete field list). Key models: Product, Customer, Order, OrderItem, Invoice, Return, ReturnItem, Refund, Department, Category, Brand, Warehouse, ProductVariant, VariantInventory, InventoryTransaction, User, ActivityLog.

### Step 5: Initialize Database

```bash
mkdir db
echo "DATABASE_URL=file:$(pwd)/db/custom.db" > .env
bun run db:push
```

### Step 6: Create Lib Files

Create in this order (dependencies flow downward):
1. `src/lib/utils.ts` — cn() helper
2. `src/lib/db.ts` — Prisma client singleton
3. `src/lib/auth.ts` — hashPassword, verifyPassword, getCurrentUser
4. `src/lib/types.ts` — TypeScript interfaces
5. `src/lib/format.ts` — formatPrice, formatDate, formatNumber, formatRelative
6. `src/lib/slug.ts` — slugify, uniqueSlug
7. `src/lib/phone.ts` — normalizePhone
8. `src/lib/rbac.ts` — Role, Permission, can() helper
9. `src/lib/completion.ts` — computeCompletion, isPublishable
10. `src/lib/product-include.ts` — productFullInclude, resolveSortBy
11. `src/lib/inventory.ts` — recordTransaction, transferStock, computeInventoryValuation
12. `src/lib/returns-api.ts` — serializeReturn, serializeRefund, include constants
13. `src/lib/options.ts` — COLORS, COUNTRIES, MATERIALS constants
14. `src/lib/api-client.ts` — api object with all methods
15. `src/lib/store.ts` — Zustand store (view, listQuery, settingsSection, searchOpen)

### Step 7: Create API Routes

Create in this order:
1. Auth: `/api/auth/login`, `/api/auth/me`, `/api/auth/change-password`
2. Products: `/api/products`, `/api/products/[id]`, `/api/products/stats`, `/api/products/counts`, `/api/products/facets`, `/api/products/bulk`, `/api/products/bulk-stock`
3. Orders: `/api/orders`, `/api/orders/[id]`
4. Customers: `/api/customers`, `/api/customers/[id]`
5. Invoices: `/api/invoices`, `/api/invoices/[id]`
6. Returns: `/api/returns`, `/api/returns/[id]`, `/api/returns/[id]/approve`, `/api/returns/[id]/reject`, `/api/returns/[id]/receive`
7. Refunds: `/api/refunds`, `/api/refunds/[id]`, `/api/refunds/[id]/approve`, `/api/refunds/[id]/reject`, `/api/refunds/[id]/issue`
8. Inventory: `/api/inventory/dashboard`, `/api/inventory/transactions`, `/api/inventory/adjust`
9. Catalog: `/api/departments`, `/api/categories`, `/api/brands`, `/api/warehouses`
10. Public: `/api/public/products`, `/api/public/departments`, `/api/public/categories`, `/api/public/brands`, `/api/public/filters`
11. Other: `/api/search`, `/api/ecommerce/stats`, `/api/health`, `/api/upload/image`, `/api/import/*`, `/api/export/*`, `/api/exports/*`, `/api/users`, `/api/activity-log`

### Step 8: Create UI Components

Create in this order:
1. shadcn/ui base components (Button, Input, Card, Table, Dialog, Select, etc.)
2. `src/components/pim/sidebar.tsx`
3. `src/components/pim/topbar.tsx`
4. `src/components/pim/currency-value.tsx`
5. `src/components/pim/dashboard-view.tsx`
6. `src/components/pim/products-view.tsx`
7. `src/components/pim/product-editor.tsx`
8. `src/components/pim/product-history-tab.tsx`
9. `src/components/pim/image-manager.tsx`
10. `src/components/pim/inventory-view.tsx`
11. `src/components/pim/quick-stock-update.tsx`
12. `src/components/pim/ecommerce-view.tsx` (largest component — 3000+ lines)
13. `src/components/pim/catalog-health-view.tsx`
14. `src/components/pim/import-view.tsx`
15. `src/components/pim/settings-view.tsx`
16. `src/components/pim/global-search.tsx`
17. Supporting: combobox, repeater, product-search-popover, dept-category-select, bulk-assign-dialog, etc.

### Step 9: Create App Shell

1. `src/app/layout.tsx` — root layout with fonts + Sonner toaster
2. `src/app/page.tsx` — main app shell (auth check, sidebar, topbar, main, footer, global search)
3. `src/app/login/page.tsx` — login page
4. `src/app/globals.css` — Tailwind import + theme variables + scroll fix (`html, body { overflow: hidden; height: 100% }`)

### Step 10: Seed Database

The seed scripts have a **strict dependency order** — each script reads records created by
the previous one and will throw if a prerequisite is missing. Run them EXACTLY in this order:

```bash
# 1. Admin user (independent — no prerequisites)
bun run scripts/seed-admin.ts
#   → creates admin@pim.local / Pim@Admin2025! (super-admin)

# 2. Warehouse locations (independent — no prerequisites)
bun run scripts/seed-warehouses.ts
#   → creates SHOWROOM + BASEMENT + MAIN warehouses (needed by seed-production
#     for VariantInventory rows that reference warehouseId)

# 3. Department → Category hierarchy (independent — no prerequisites)
bun run scripts/seed-hierarchy.ts
#   → creates 3 departments (Houseware, Supermarket Equipment, Warehouse Equipment)
#     + 11 categories. CRITICAL: seed-production.ts hard-throws
#     "Department not found — run seed-hierarchy first" if this step is skipped.

# 4. Core production dataset (depends on steps 2 + 3)
bun run scripts/seed-production.ts
#   → 40 products (with ProductVariant + VariantInventory) + 25 customers
#     + 50 orders + 36 invoices. Reads departments/categories from step 3 and
#     warehouses from step 2.

# 5. Returns + Refunds (depends on step 4 — needs orders + invoices + customers)
bun run scripts/seed-returns-refunds.ts
#   → 18 returns (5 requested, 5 approved, 5 received, 3 rejected) +
#     18 refunds (5 pending, 5 approved, 5 refunded, 3 rejected).
#     5 received returns are auto-restocked. 4 customers escalated to Yellow,
#     1 to Red. Without this step the Returns/Refunds tabs are empty (functional
#     but not demonstrable).

# 6. Enrich product colors + materials (depends on step 4 — needs products)
bun run scripts/enrich-colors-materials.ts
#   → infers colors + materials from product names so the advanced filters
#     on the Products page have data to filter on.
```

> **Brand note:** There is no brand seed script. `seed-production.ts` references
> brand slugs (tefal, pyrex, camel) for ~5 products but reads them read-only —
> if the brands don't exist, those products get `brandId = null` (graceful, not
> an error). Brands are managed via Settings → Catalog (no dedicated seed). To
> populate brands on a fresh DB, create them via the UI or a one-off script.

### Step 11: Verify

```bash
bun run lint                         # 0 errors
bun run scripts/audit-workspace.ts   # 49/49 passed (6 business-simulation regression checks included)
bun run scripts/data-integrity.ts    # 0 issues (return validation, refund validation,
                                      #   duplicate return #, duplicate refund # all 0)
bun run dev                          # Server on localhost:3000
```

---

## SECTION 16 — TESTING GUIDE

### Product Creation Test

1. Login as admin@pim.local / Pim@Admin2025!
2. Navigate to Products → Add product
3. Fill all required fields (name, department, category, price, stock)
4. Upload an image, set as primary
5. Add features, specifications, applications
6. Add colors, materials
7. Fill SEO fields (slug, meta title, meta description)
8. Save
9. Verify product appears in Products list
10. Search by name, ND number, barcode — all should find the product
11. Re-open product — verify all data persisted

### Inventory Test

1. Navigate to Inventory → Stock Movements
2. Select a product, select Showroom location
3. Choose "Stock Arrival", direction Add (+), quantity 50
4. Enter reason + reference number
5. Save → verify stock increased by 50
6. Go to Quick Stock Update → enter -5 for the same product → Save
7. Verify stock decreased by 5
8. Check Stock Ledger → verify both transactions appear with correct before/after quantities

### Order Test

1. Navigate to Ecommerce → Orders
2. Search for an existing order by order number
3. Click View → verify order detail dialog shows customer, line items, totals
4. Change status through the full flow: pending → confirmed → processing → packed → shipped → out-for-delivery → delivered
5. Verify each status change succeeds (200)
6. Create a new order → verify stock decremented
7. Cancel the order → verify stock restored

### Invoice Test

1. Find a delivered order
2. Create invoice → verify invoice number, customer name, order number, amount
3. Open invoice detail → verify line items + total
4. Verify invoice amount = order grandTotal

### Return Test

1. Find a delivered order with quantity ≥ 2
2. Create return for quantity 1, condition "new"
3. Approve the return
4. Receive the return → verify stock increased by 1
5. Check return detail → verify audit trail (requestedBy/At, approvedBy/At, receivedBy/At)

### Refund Test

1. Find an order with an invoice
2. Create refund for partial amount
3. Approve the refund
4. Issue the refund with method "bank_transfer"
5. Verify refund status = "refunded", method = "bank_transfer"
6. Verify invoice status = "refunded", order paymentStatus = "refunded"
7. Verify stock UNCHANGED (refunds don't affect stock)

### Risk Flag Test

1. Navigate to Customers → find a green customer
2. Set risk to Yellow with reason/evidence/notes
3. Create order for this customer → verify order succeeds, override logged
4. Set risk to Red
5. Attempt order without override → verify 422 blocked
6. Attempt order with override reason → verify order succeeds
7. Verify override fields (riskOverrideBy/Reason/At) populated

### Search Test

1. Press ⌘K → global search opens
2. Search by product name → results appear
3. Search by order number → results appear
4. Search by customer name → results appear
5. Search by partial phone number → results appear

### Filter Test

1. Navigate to Products
2. Click Filters → Sheet drawer opens
3. Select Color = Silver → Apply → verify only silver products appear
4. Add Material = Steel → Apply → verify combined filter works
5. Add Stock Status = Low → Apply → verify further filtering
6. Clear all → verify all products return

### Export Test

1. Navigate to Products
2. Click Export all
3. Verify .xlsx file downloads
4. Open file → verify product data matches database

### Public API Test

1. GET /api/public/products → verify only visible + published + non-discontinued + completion ≥ 80% products appear
2. Set a product to isVisible=false → verify it disappears from public API
3. Set a product to isDiscontinued=true → verify it disappears from public API
4. Find an out-of-stock product → verify it appears with stock=0

### Performance Test

- Search response < 500ms
- Filter response < 500ms
- Product detail load < 500ms
- Order detail load < 500ms
- List 100 products < 500ms

---

## SECTION 17 — FINAL SYSTEM SNAPSHOT

```
PIM STUDIO
├── Dashboard
│   ├── 5 KPI cards (Total Products, Warehouse Stock, Low Stock, With Images, Missing Content)
│   ├── Stock breakdown (Showroom vs Basement)
│   └── Department → Category overview
│
├── Products
│   ├── Search bar (name, ND, barcode, item code)
│   ├── Department + Category dropdowns
│   ├── Filters button → Sheet drawer (Stock Status, Visibility, Price, Color, Material, Country)
│   ├── Stock status chips (All/In Stock/Low Stock/Out of Stock/Visible/Hidden with counts)
│   ├── Product table (20 per page)
│   ├── Bulk actions (Move, Export, Delete)
│   └── Product Editor
│       ├── Tab: Details
│       │   ├── General Information (Department, Category, Brand, Status)
│       │   ├── Descriptions (Overview, Short, English, Arabic)
│       │   ├── Identifiers (ND, Barcode, Item Code, SR)
│       │   ├── Dimensions (L, W, H, Diameter, Volume, PCS)
│       │   ├── Origin (Made In)
│       │   ├── SEO (Slug, Meta, OG)
│       │   ├── Homepage Flags (6 toggles)
│       │   ├── Features (sortable repeater)
│       │   ├── Specifications (sortable repeater)
│       │   ├── Applications (sortable repeater)
│       │   ├── Colors (multi-select + custom)
│       │   ├── Materials (multi-select + custom)
│       │   ├── Additional Info (multi-select + custom)
│       │   ├── Media (Image Manager: upload/replace/delete/reorder/primary)
│       │   ├── Inventory & Visibility (Showroom, Basement, Total[readonly], Threshold, Status, Warning, Visible, Discontinued)
│       │   ├── Completion indicator (score + missing fields)
│       │   └── Sticky save bar
│       └── Tab: History (stock movement timeline, lazy-loaded)
│
├── Catalog Health
│   ├── Tab: Review Queue (approve/reject products)
│   ├── Tab: Data Quality (completion distribution, top issues, worst products)
│   └── Tab: SEO Health (SEO field coverage, critical issues)
│
├── Inventory
│   ├── KPI cards (Inventory Value, Total Units, Low Stock, Out of Stock)
│   ├── Stock by Warehouse (Showroom vs Basement)
│   ├── Top Stocked Products
│   ├── Tab: Stock Ledger (paginated transaction history with filters)
│   ├── Tab: Stock Movements (form: product, location, type, direction, qty, reason, reference, notes)
│   └── Tab: Quick Stock Update (spreadsheet with +/- deltas, search, sort, filter, sticky footer)
│
├── Ecommerce
│   ├── Tab: Orders (search, 11 status chips, 7 stat cards, order table, detail dialog)
│   ├── Tab: Customers (search, risk filter chips, customer table, detail dialog, Set Risk dialog)
│   ├── Tab: Invoices (search, invoice table, detail dialog)
│   ├── Tab: Returns (search, 5 status chips, return table, detail dialog, approve/reject/receive)
│   └── Tab: Refunds (search, 5 status chips, refund table, detail dialog, approve/reject/issue)
│
├── Import
│   ├── Dropzone upload
│   ├── Mode selector (Create/Update/Upsert)
│   ├── Match by selector (Barcode/ND Number/Item Code)
│   ├── Column mapping table
│   ├── Preview rows with validation
│   └── Results screen (imported/updated/skipped/errors + error details)
│
├── Settings
│   ├── Catalog: Departments (CRUD)
│   ├── Catalog: Categories (CRUD)
│   ├── Operations: Export Center (job history + download)
│   ├── Operations: Recycle Bin (archived products, restore/delete)
│   ├── Administration: Users & Roles (CRUD with 6 roles)
│   ├── Administration: Audit Log (paginated activity log)
│   └── Administration: System Monitor (health + inventory value + valuation report)
│
├── Global Search (⌘K)
│   └── 9 scopes: Products, Orders, Customers, Invoices, Categories, Departments, Barcodes, ND Numbers, Item Codes
│
└── API Layer (73 routes)
    ├── Auth (login, logout, me, change-password)
    ├── Products (CRUD, bulk, stats, counts, facets, review-stats, stock)
    ├── Orders (CRUD with stock reservation + risk enforcement)
    ├── Customers (CRUD with risk + notes)
    ├── Invoices (CRUD with validation)
    ├── Returns (CRUD + approve/reject/receive with auto-restock)
    ├── Refunds (CRUD + approve/reject/issue with method persistence)
    ├── Inventory (dashboard, transactions, adjust)
    ├── Catalog (departments, categories, brands, warehouses)
    ├── Public (products, departments, categories, brands, filters — no auth)
    ├── Search (universal, 9 scopes)
    ├── Ecommerce Stats (dashboard KPIs)
    ├── Import (preview, excel with Create/Update/Upsert)
    ├── Export (excel + export jobs)
    ├── Upload (image with sharp compression)
    ├── Users (CRUD)
    ├── Activity Log (paginated)
    └── Health (system check, no auth)
```

---

## SECTION 18 — FUTURE DEVELOPER HANDBOOK

### Important Architectural Decisions

1. **Single-page application** — All views are client-side via Zustand store. Only `/` and `/login` are server-rendered. This makes the app fast but means there are no direct URLs to specific pages (e.g., `/products` doesn't exist as a route).

2. **SQLite for development** — The database is SQLite via Prisma. For production, migrate to PostgreSQL by changing `DATABASE_URL` and running `bun run db:push`. The Prisma schema is database-agnostic.

3. **Full-replace PUT for products** — The PUT /api/products/[id] route deletes all child collections (features, specs, images, etc.) and recreates them. This means partial updates are NOT supported — the client must send the complete product object. The Product Editor form always sends the full object.

4. **Stock dual-storage** — Stock is stored in both `Product` columns (`shuwaikhShowroom`, `shuwaikhBasement`, `totalWarehouses`) AND `VariantInventory` rows. Both must be kept in sync. The `scripts/data-integrity.ts` script verifies this.

5. **Session-based auth** — Authentication uses a signed JWT in a `pim-session` cookie (not NextAuth's default token system). The `getCurrentUser()` helper reads and verifies this cookie.

6. **Container queries for KPI** — The `CurrencyValue` component uses CSS container queries (`cqi` units) to resize currency values responsively within KPI cards. The card root has `[container-type: inline-size]`.

### Things NOT to Refactor

- **The PUT /api/products/[id] full-replace pattern** — Changing to partial updates would require significant refactoring of the Product Editor form and could introduce data loss bugs.
- **The dual stock storage** — Removing either Product columns or VariantInventory would break multiple features (dashboard, inventory, public API, product editor).
- **The Zustand store** — The view-switching pattern is deeply integrated. Converting to Next.js router would be a full rewrite.
- **The `serialize()` functions** — Each API route has its own serializer that converts Date objects to ISO strings. These are critical for the frontend to parse dates correctly.
- **The `customerDisplayName()` helper** — This function handles the fallback from flat `customerName` to nested `customer.firstName + lastName`. Do NOT bypass it by reading `o.customerName` directly.

### Things NOT to Remove

- **Returns and Refunds tabs** — Required business workflows.
- **Product History tab** — Required for stock audit trail.
- **Customer risk system** — Required for order risk enforcement.
- **Quick Stock Update** — Required for bulk stock adjustments.
- **Dead ERP tables in schema** — Supplier, PurchaseOrder, StockTransfer tables exist in the schema but have no UI. Do NOT delete them from the schema — they're kept for API compatibility and potential future use.
- **The `.gitignore` entries for `*.db`, `.env*`, `backup-*.json`** — These prevent secrets from being committed.

### Known Assumptions

1. **Single currency (KWD)** — All prices are in Kuwaiti Dinar with 3 decimal places. No multi-currency support.
2. **No VAT/Tax** — Kuwait has no VAT. The tax field exists but defaults to 0.
3. **Two stock locations only** — Showroom + Basement. No multi-warehouse.
4. **No real-time inventory** — Stock is updated synchronously on order creation/cancellation. No reservation system.
5. **No payment gateway** — Payment status is manual (staff marks as paid/unpaid).
6. **No email notifications** — Notifications table exists but no email sending.
7. **English + Arabic only** — No multi-language system beyond the two description fields.

### Known Limitations

1. **SQLite concurrency** — SQLite handles one writer at a time. Under heavy concurrent load, writes may fail. Migrate to PostgreSQL for production.
2. **No rate limiting on login** — The `rate-limit.ts` helper exists but is not applied to the login endpoint.
3. **No session expiry** — Sessions don't expire automatically.
4. **No automated backups** — Database backup is manual.
5. **Mobile table overflow** — Tables require horizontal scroll on mobile (< 640px).
6. **No build verification** — Only `bun run dev` has been tested. `bun run build` has not been verified.

### Future Roadmap

1. **PostgreSQL migration** — Change DATABASE_URL, run db:push
2. **Rate limiting on auth** — Apply existing rate-limit.ts to login
3. **Session expiry** — Add TTL to session cookie
4. **Email notifications** — Wire up the Notification model with an email service
5. **Mobile responsive tables** — Card layout for mobile
6. **ERP integration** — Webhook endpoint for ERP to push stock updates
7. **Multi-currency** — Add currency field to Product + exchange rate table
8. **Advanced reporting** — Sales analytics, inventory turnover, customer lifetime value

---

*End of Master Project Recovery Package. This document is the single source of truth for rebuilding PIM Studio from scratch. Every feature, every workflow, every calculation, every business rule, every API, every database relationship, and every bug fix is documented here.*
