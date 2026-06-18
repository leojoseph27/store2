# Task 5 — inventory-builder

Built the Inventory Operations module for the PIM system: ledger API, adjustments API,
transfers API (create / list / detail / status-update with stock movement), dashboard API,
the React admin page, and the matching api-client methods.

## Files created
- `src/app/api/inventory/transactions/route.ts` — GET ledger list with type/warehouse/product filters + page/pageSize/limit pagination; joins product/variant/warehouse names.
- `src/app/api/inventory/adjust/route.ts` — POST record an adjustment (type adjustment|damage|return, signed quantityChanged, required reason).  Delegates to `recordTransaction()`.  Surfaces "Insufficient stock" as 409.
- `src/app/api/inventory/transfers/route.ts` — GET list with from/to warehouse names + itemCount; POST create (auto transferNumber via `generateReferenceNumber('TRF')`, status `draft`, validates non-empty items + non-equal warehouses).
- `src/app/api/inventory/transfers/[id]/route.ts` — GET single transfer with items; PUT status update.  When status → `completed`, calls `transferStock()` for each item FIRST (so failure leaves prior state), then sets completedDate.  Guards against completing already-completed / cancelled / empty transfers.
- `src/app/api/inventory/dashboard/route.ts` — GET InventoryDashboard: uses `computeInventoryValuation()` for totalValue/totalUnits/byWarehouse, aggregates VariantInventory per-product for lowStockCount (1..10), outOfStockCount (==0), topStocked (top 5), counts pending POs (`sent`/`partially-received`) + pending transfers (`draft`/`pending`/`approved`), and returns last 10 ledger rows with names.
- `src/components/pim/inventory-view.tsx` — `'use client'` admin page.

## Files modified
- `src/lib/api-client.ts` — added `InventoryDashboard`, `InventoryTransaction`, `StockTransfer`, `StockTransferItem` to the type-import block; added `listInventoryTransactions`, `recordAdjustment`, `listStockTransfers`, `getStockTransfer`, `createStockTransfer`, `updateStockTransfer`, `completeStockTransfer`, `inventoryDashboard` methods after the suppliers section (no PO methods exist yet in this file).

## Notes for downstream agents
- **Did NOT modify** `page.tsx`, `sidebar.tsx`, `topbar.tsx`, or `store.ts` per task constraints.  Main agent should add `inventory` to the `View` union in store.ts, add a Sidebar nav item (e.g. `Warehouse` / `ArrowLeftRight` icon labelled "Inventory"), add the title in Topbar, and render `<InventoryView />` from page.tsx.
- **Schema gap:** `StockTransferItem` has no FK relations to `Product` / `ProductVariant` in `prisma/schema.prisma`, so the transfer API routes fetch product/variant names via separate `db.product.findMany` / `db.productVariant.findMany` calls instead of `include`.  If a future agent adds the relations, the `include` form would be cleaner.
- **Inventory without variants:** `recordTransaction()` (in `src/lib/inventory.ts`) resolves `variantId` from the product's first active variant when not supplied; if the product has no variants it still writes the ledger row but skips the `VariantInventory` upsert.  Seeded products have zero variants — so dashboard `totalUnits` / `byWarehouse` / `topStocked` will all read 0 until a future agent adds variants + inventory.  The ledger still records everything correctly.
- The `TransferRow` type in `inventory-view.tsx` extends `StockTransfer` with `itemCount?` and the warehouse name fields because the list endpoint returns them but the base interface in `types.ts` doesn't.

## Verification (curl)
- `GET /api/inventory/transactions?limit=5` → 200 with `{ data, total, page, pageSize }`.
- `GET /api/inventory/dashboard` → 200 with all InventoryDashboard fields populated (recentTransactions returns the latest ledger row).
- `POST /api/inventory/adjust` with `+10` units → 201 with `{ transactionId, quantityBefore, quantityChanged, quantityAfter }`.
- `POST /api/inventory/adjust` removing more than on-hand → 409 `{ error: "Insufficient stock: …" }`.
- `POST /api/inventory/transfers` → 201 with auto-generated `transferNumber` (TRF-XXXX-XXXX), status `draft`, items enriched with `productName`.
- `GET /api/inventory/transfers/{id}` → 200 with full transfer + items (+ variantName/Sku when a variant is supplied).
- `PUT /api/inventory/transfers/{id}` status=pending → 200, no completedDate.
- `PUT /api/inventory/transfers/{id}` status=completed with insufficient source stock → 409 (transferStock throws, transfer stays in prior status).
- `GET /api/inventory/transfers` → 200 with `itemCount` + from/to warehouse names.

## Lint
`bun run lint` → 0 errors, 0 warnings.
