# PIM Studio — Non-Regression Rules

These rules must NEVER be broken. Any change that violates a rule is a regression and must be reverted.

## 1. Sidebar Structure

The sidebar must have EXACTLY these 7 items, in this order:
1. Dashboard
2. Products
3. Catalog Health
4. Inventory
5. Ecommerce
6. Import
7. Settings

**Prohibited:**
- No "Suppliers" tab
- No "Purchase Orders" tab
- No "Warehouses" tab
- No "Brands" tab (managed via Settings)
- No multi-warehouse management UI

## 2. Ecommerce Structure

The Ecommerce view must have EXACTLY 5 tabs:
1. Orders
2. Customers
3. Invoices
4. Returns
5. Refunds

Returns and Refunds tabs are REQUIRED. They must not be removed.

## 3. Inventory Structure

The Inventory view must have EXACTLY 4 tabs:
1. Stock Ledger
2. Stock Movements
3. Quick Stock Update
4. Return Inspection

**Prohibited:**
- No "Transfers" tab (dead code removed)
- No "Warehouses" tab
- No sticky inventory panels (all panels use normal document flow)

## 4. Scroll Behavior

- `html` and `body` must have `overflow: hidden` and `height: 100%`
- `<main>` must have `position: relative` and `overflow-y: auto`
- There must be ONLY ONE scroll container (the `<main>` element)
- The browser itself must NEVER scroll
- No second scroll container anywhere in the layout

## 5. Stock Consistency

For EVERY product:
- `Product.totalWarehouses = Product.shuwaikhShowroom + Product.shuwaikhBasement`
- `VariantInventory` (showroom + basement) must match `Product` columns
- Stock locations are ONLY: Shuwaikh Showroom + Shuwaikh Basement
- No third warehouse location

## 6. Customer Risk System

- Risk levels: Green (normal), Yellow (warning), Red (high risk)
- Red customers CANNOT place orders without `riskOverrideReason`
- Yellow customers CAN place orders, override is auto-logged
- Override must log: `riskOverrideBy`, `riskOverrideReason`, `riskOverrideAt`
- Customer risk filters (All/Green/Yellow/Red) must be available on the Customers tab

## 7. Returns & Refunds

- Returns workflow: `requested → approved → received → restocked` (or `rejected`)
- Refunds workflow: `pending → approved → refunded` (or `rejected`)
- **Return receive must NOT increase stock** — received returns enter the Inspection Queue (inspectionStatus=pending)
- **Only the "Restock" disposition may increase sellable stock** (via /api/returns/[id]/inspect with disposition=restock)
- Damaged / Scrap / Vendor Return dispositions must NOT change stock levels
- Every return/refund action must create an ActivityLog entry
- Stock changes from returns must create InventoryTransaction ledger entries

## 7.5. Return Inspection Workflow (NON-NEGOTIABLE)

The return inspection workflow MUST follow this rule:

RULE:
Return receive (`POST /api/returns/[id]/receive`) must NEVER modify Product stock columns (shuwaikhShowroom, shuwaikhBasement, totalWarehouses) or VariantInventory.
It must only set status=received + inspectionStatus=pending.

RULE:
Only the "restock" disposition (`POST /api/returns/[id]/inspect` with disposition=restock) may increase sellable stock.
The "damaged", "scrap", and "vendor_return" dispositions must record an InventoryTransaction with quantityChanged=0 (no stock change).

RULE:
Every inspection action must create an ActivityLog entry with action=`return.inspected.<disposition>` and stamp inspectedBy + inspectedAt.

## 8. Order Stock Operations

- Order creation MUST decrement stock + create stock-out ledger entry
- Order cancellation MUST restore stock + create stock-in ledger entry
- Order cancellation MUST decrement customer totalOrders/totalSpend
- Order cancellation MUST void related invoices

## 9. Public API Filtering

The public API (`/api/public/products`) must filter:
- `isVisible = true`
- `isDiscontinued = false`
- `status IN ['approved', 'published']`
- `completion score >= 80%`

Hidden, discontinued, draft, or incomplete products must NEVER appear on the website.

## 10. KPI Cards

- All currency KPI values must use the `CurrencyValue` component
- KPI cards must use `[container-type: inline-size]` for responsive font sizing
- No raw `formatPrice()` in stat card values
- No `truncate` class on currency values (causes clipping)
- No `break-all` or `break-words` on currency values

## 11. Color Palette

- Allowed: slate, emerald, amber, rose, sky, violet, teal
- **Prohibited:** indigo, blue (unless explicitly requested by the user)

## 12. Dead ERP Code

- No `warehouses-view.tsx` file
- No `suppliers-view.tsx` file
- No `purchase-orders-view.tsx` file
- No `createWarehouse`/`updateWarehouse`/`deleteWarehouse` in api-client.ts
- No `createSupplier`/`updateSupplier`/`deleteSupplier` in api-client.ts
- No `createPurchaseOrder`/`updatePurchaseOrder`/`deletePurchaseOrder` in api-client.ts
- No "Pending Transfers" or "Pending POs" stats in the Inventory dashboard

## 13. Product Editor

- Must have 2 tabs: Details + History
- History tab must be disabled when creating a new product (no `editingId`)
- History tab must lazy-load data only when clicked
- Product Editor must include: Low Stock Warning Threshold field, Visible on storefront toggle, Discontinued toggle

## 14. Business Simulation Fixes (Return/Refund Integrity)

These rules protect fixes applied during the Full Business Process Simulation. They are
enforced by `scripts/audit-workspace.ts` (static source checks) and `scripts/data-integrity.ts`
(runtime data checks). Violating any of them is a regression and must be reverted.

RULE:
Return validation must only evaluate returns belonging to the same order item.
The `priorReturned` aggregate query in `POST /api/returns` MUST be scoped to
`return: { orderId: order.id, status: { not: 'rejected' } }`. It must NEVER use an
unscoped `OR` that includes `{ orderItemId: undefined }` (Prisma treats `undefined`
as "match any", which would sum returns from ALL orders for the same product).

RULE:
Return number generation must support at least 20 retry attempts.
The `RET-YYYYMMDD-XXXX` generation loop in `POST /api/returns` MUST use a bound of
`attempt < 20` (or higher). A lower bound (e.g. 5) exhausts when more than that many
same-day returns already exist, blocking return creation.

RULE:
Refund number generation must support at least 20 retry attempts.
The `REF-YYYYMMDD-XXXX` generation loop in `POST /api/refunds` MUST use a bound of
`attempt < 20` (or higher). A lower bound (e.g. 5) exhausts when more than that many
same-day refunds already exist, blocking refund creation.
