# Task 4 — po-builder

## Task
Build Purchase Orders module: API routes (list/create/get/update/delete + receive endpoint), API client methods, admin page (table + create dialog + detail dialog + receive dialog).

## Files Created
- `src/app/api/purchase-orders/route.ts` — GET (list with supplier name + item count, optional ?status=) + POST (create with items, auto poNumber "PO-<timestamp>-<rand>", computes subtotal/grandTotal).
- `src/app/api/purchase-orders/[id]/route.ts` — GET (single PO with items + product names + supplier), PUT (status/notes/expectedDeliveryDate; stamps receivedDate when status becomes 'received'), DELETE (blocks received/partially-received POs).
- `src/app/api/purchase-orders/[id]/receive/route.ts` — POST receive stock: validates items belong to PO, blocks over-receive, calls recordTransaction({type:'stock-in', reason:'PO receipt', referenceNumber: po.poNumber}) per item, updates receivedQty, sets status to partially-received or received + receivedDate.
- `src/components/pim/purchase-orders-view.tsx` — full admin page ('use client').

## Files Modified
- `src/lib/api-client.ts` — added PO methods (listPurchaseOrders, getPurchaseOrder, createPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, receivePurchaseOrder) between inventory ops and excel sections; added `PurchaseOrder` + `PurchaseOrderInput` imports.

## What Was NOT Modified (per instructions)
- page.tsx, sidebar.tsx, topbar.tsx, store.ts — main agent will wire the 'purchase-orders' view.

## Verification (curl)
- POST /api/purchase-orders with valid supplier + 2 items + tax/shipping/discount → 201, poNumber "PO-XXX-XXX", subtotal=325, grandTotal=338 (325 + 5 + 10 − 2) ✓
- GET /api/purchase-orders → 200 with supplierName + _count.items ✓
- GET /api/purchase-orders?status=received → 200 with only matching POs ✓
- PUT /api/purchase-orders/[id] {status:'sent'} → 200 ✓
- POST /api/purchase-orders/[id]/receive with partial receipt → 200, status='partially-received', receivedDate=null, receivedQty incremented ✓
- POST /api/purchase-orders/[id]/receive completing all items → 200, status='received', receivedDate=now ✓
- Inventory transactions ledger shows 'stock-in' rows with referenceNumber=po.poNumber, reason='PO receipt', user='admin' ✓
- DELETE /api/purchase-orders/[received PO id] → 409 with clear "Cannot delete a PO that has already received stock" ✓
- POST /receive against cancelled PO → 400 "Cannot receive against a cancelled PO" ✓
- POST /receive against already-received PO → 400 "This PO is already fully received" ✓
- POST /receive with over-receive qty → 400 "Line 1: cannot receive 5 — only 3 remaining" ✓
- POST /receive with item not in PO → 400 "Line 1: item does not belong to this PO" ✓
- POST /receive with non-existent warehouse → 404 "Warehouse not found" ✓
- POST create with missing items → 400 "At least one line item is required" ✓
- POST create with missing supplier → 400 "Supplier is required" ✓
- POST create with non-existent supplier → 404 "Supplier not found" ✓

## Lint
`bun run lint` → 0 errors, 0 warnings (clean).

## Notes for main agent / future agents
- PO view component name: `PurchaseOrdersView` (exported from `src/components/pim/purchase-orders-view.tsx`).
- Suggested sidebar entry: "Purchase Orders" with ShoppingCart icon.
- Suggested store view id: `'purchase-orders'` — add to the `View` union in `src/lib/store.ts`.
- The view is self-contained and does not depend on `useApp` for anything (it manages its own state). It does not call `openEditor` or `setView`. Wiring into the sidebar/page.tsx is the only thing needed.
- PO numbers are generated via `generateReferenceNumber('PO')` → "PO-<timestamp36>-<rand4>".
- Test POs were created during verification (PO-MQJHFZ9Y-YMC7 cancelled, PO-MQJHH56K-CVUB received) — they have received stock so cannot be deleted; the inventory ledger correctly reflects those receipts. Main agent may want to re-seed before demos.
