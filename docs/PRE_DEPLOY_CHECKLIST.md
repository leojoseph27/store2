# PIM Studio — Pre-Deploy Checklist

Run through every item before deploying to production. All items must be checked.

## APIs

- [ ] No 404 API responses (test all routes via `scripts/audit-workspace.ts`)
- [ ] No 500 API responses (check `dev.log` for errors)
- [ ] `/api/products` returns 200 with `data` array
- [ ] `/api/orders` returns 200 with `data` array
- [ ] `/api/customers` returns 200 with `data` array
- [ ] `/api/invoices` returns 200 with `data` array
- [ ] `/api/returns` returns 200 with `data` array
- [ ] `/api/refunds` returns 200 with `data` array
- [ ] `/api/public/products` returns 200 with `data` array
- [ ] `/api/ecommerce/stats` returns 200 with stats object
- [ ] `/api/search?q=test` returns 200 with results

## Data Integrity

- [ ] No blank customer names (run `scripts/data-integrity.ts`)
- [ ] No blank order totals
- [ ] No blank invoice amounts
- [ ] No orphan invoices (invoice without order)
- [ ] No orphan orders (order without customer)
- [ ] No stock mismatches (showroom + basement ≠ total)
- [ ] No NULL prices on products
- [ ] No NaN values in any numeric field
- [ ] All customer totalOrders/totalSpend match actual order data

## UI / Layout

- [ ] No browser-level scrolling (html/body overflow:hidden)
- [ ] No second scroll container
- [ ] No white space after content
- [ ] No sticky inventory panels
- [ ] No KPI overflow (test with KWD 9,999,999.999)
- [ ] No inaccessible filter panels
- [ ] Sidebar has exactly 7 items (no Suppliers/POs/Warehouses)
- [ ] Ecommerce has 5 tabs (Orders/Customers/Invoices/Returns/Refunds)
- [ ] Inventory has 3 tabs (Stock Ledger/Stock Movements/Quick Stock Update)

## Workflows

- [ ] Product Editor saves correctly
- [ ] Inventory stock movements save correctly
- [ ] Orders open in detail dialog without 404
- [ ] Invoices open in detail dialog with customer + order + line items
- [ ] Returns: create → approve → receive works end-to-end
- [ ] Refunds: create → approve → issue works end-to-end
- [ ] Customer risk: red customer blocked without override
- [ ] Image upload + replace + delete + reorder works
- [ ] Import (Create/Update/Upsert) works
- [ ] Export generates Excel file

## Stock Lifecycle

- [ ] Order creation decrements stock
- [ ] Order cancellation restores stock
- [ ] Return receive restocks (condition=new/opened only)
- [ ] Refund does NOT change stock
- [ ] Stock is consistent across PIM, Inventory, Dashboard, and Public API

## Public API

- [ ] Public API returns visible + published + non-discontinued products only
- [ ] Hidden products do NOT appear on public API
- [ ] Discontinued products do NOT appear on public API
- [ ] Out-of-stock products appear with stock=0 (website shows unavailable)

## Lint

- [ ] `bun run lint` exits with 0 errors and 0 warnings
