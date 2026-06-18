# Task 3 — Suppliers module

Agent: suppliers-builder
Task: Build Suppliers module API + admin page + seed

## What I built

### 1. API routes

**`src/app/api/suppliers/route.ts`**
- `GET /api/suppliers?withInactive=true` — lists suppliers with `_count.purchaseOrders`. Defaults to active-only. Ordered by `name` asc.
- `POST /api/suppliers` — creates a supplier. Validates `name` (required) and `email` (regex when provided). Normalizes `website` to `https://…` if no scheme. Returns 409 on duplicate name (`Supplier.name` is `@unique`), 400 on invalid email.

**`src/app/api/suppliers/[id]/route.ts`**
- `GET /api/suppliers/[id]` — by cuid. Returns supplier + `_count.purchaseOrders`. 404 if missing.
- `PUT /api/suppliers/[id]` — partial update. Pre-checks name uniqueness on rename (409). Validates email when changed. Normalizes website URL when provided. Uses `undefined` for unchanged fields so Prisma skips them.
- `DELETE /api/suppliers/[id]` — deletes the supplier. The Prisma schema declares `Supplier.purchaseOrders` with `onDelete: Cascade`, so all linked `PurchaseOrder` rows (and their items, also cascade) are removed automatically. Response returns `{ success: true, cascaded: { purchaseOrders: N } }` so the UI can warn the operator.

### 2. API client methods (`src/lib/api-client.ts`)

Added `Supplier` + `SupplierInput` to the existing type-import block at the top, and added four methods after `deleteWarehouse` (before the `// ----- excel -----` section):

- `listSuppliers(withInactive = false)` → `{ data: Supplier[] }`
- `createSupplier(input: SupplierInput)` → `Supplier`
- `updateSupplier(id, input: Partial<SupplierInput>)` → `Supplier`
- `deleteSupplier(id)` → `{ success: boolean; cascaded?: { purchaseOrders?: number } }`

### 3. Admin page (`src/components/pim/suppliers-view.tsx`)

Followed the exact pattern of `departments-view.tsx` + `warehouses-view.tsx` + `brands-view.tsx`:
- `'use client'` component.
- Imports: `api, ApiError, type Supplier` from `@/lib/api-client`, `formatNumber` from `@/lib/format`, `COUNTRIES` from `@/lib/options`, `ComboboxSingle` from `@/components/pim/combobox`, shadcn/ui (Card, Button, Input, Textarea, Label, Badge, Skeleton, Switch, Dialog, AlertDialog), lucide-react icons (`Truck`, `Plus`, `Pencil`, `Trash2`, `Loader2`, `Power`, `Search`, `User`, `Phone`, `Mail`, `Globe`, `MapPin`, `ExternalLink`, `ClipboardList`), `sonner` toast.
- Header: title with `Truck` icon, search input (filters by name / contact person / email / phone / country), and an "Add supplier" button.
- Grid of supplier cards (1 col mobile → 3 cols desktop). Each card shows: name, country badge (with MapPin), "Disabled" badge when inactive, contact person / phone / email (mailto link) / website (external link) with icons, and a footer with PO count (`ClipboardList` icon + formatted number). Action row: toggle active / edit / delete icon buttons.
- Loading skeletons, empty state, and "no search matches" state.
- `SupplierDialog` (Add/Edit): name (required, marked with red asterisk), contact person, phone, email, website (2-col grid), country via `ComboboxSingle` (with `COUNTRIES` and "Add custom" support), address (textarea), notes (textarea), active `Switch`. Dialog body scrolls (`max-h-[70vh] overflow-y-auto`) because the form is longer than the others.
- Delete confirmation `AlertDialog` — dynamically mentions the cascade PO count when > 0 so the operator knows purchase orders will be deleted too.
- Toggle active calls `api.updateSupplier(id, { isActive: !s.isActive })`.
- After successful delete, toast reports the cascade count: `Supplier deleted (cascade removed N purchase orders)`.

### 4. Seed script (`scripts/seed-suppliers.ts`)

Modeled on `scripts/seed-warehouses.ts`. Idempotent — existing suppliers (matched by `name`, which is `@unique`) are updated in place rather than recreated. Creates the 3 required suppliers:

1. **Al Jazeera Trading Co** — Ahmed Hassan, +965 2222 3333, info@aljazeera-trading.com, Kuwait
2. **Global Kitchen Supplies** — John Smith, +86 755 1234 5678, sales@globalkitchen.cn, China
3. **Euro Housewares Ltd** — Marie Dubois, +33 1 4234 5678, contact@eurohousewares.fr, France

Each also gets a realistic `website`, `address`, and `notes` (payment terms, MOQ, lead time). Run output: `Done. 3 created, 0 updated. 3 supplier(s) in DB.` (re-run: `0 created, 3 updated`).

## Verification

- Ran `bun run db:generate` to regenerate the Prisma client — the dev server's cached client predated the Supplier model, so the first `GET /api/suppliers` returned 500 `Cannot read properties of undefined (reading 'findMany')`. After regeneration + dev server restart, all routes work.
- Ran the seed script — 3 suppliers created; re-running updates all 3 in place (idempotent).
- `bun run lint` clean (no warnings, no errors).
- curl tests (all passed):
  - `GET /api/suppliers?withInactive=true` → 200, returns all 3 seeded suppliers with `_count.purchaseOrders: 0`.
  - `GET /api/suppliers` (default, active-only) → 200, returns the 3 active suppliers.
  - `POST /api/suppliers` with `website: "test.com"` → 201, normalized to `https://test.com`.
  - `POST` with duplicate name → 409 `{"error":"A supplier with that name already exists"}`.
  - `POST` with invalid email → 400 `{"error":"Invalid email address"}`.
  - `GET /api/suppliers/{id}` → 200, returns single supplier.
  - `PUT /api/suppliers/{id}` with new name + `isActive: false` → 200, both fields applied.
  - `DELETE /api/suppliers/{id}` → 200 `{"success":true,"cascaded":{"purchaseOrders":0}}`.
- dev.log shows all 200/201/400/409 responses, no runtime errors after the Prisma client regeneration.

## Files touched

- `src/app/api/suppliers/route.ts` (new)
- `src/app/api/suppliers/[id]/route.ts` (new)
- `src/lib/api-client.ts` (added `Supplier` + `SupplierInput` imports + 4 supplier methods)
- `src/components/pim/suppliers-view.tsx` (new)
- `scripts/seed-suppliers.ts` (new)

## Notes for the main agent (wiring)

- The `SuppliersView` component is exported as a named export: `import { SuppliersView } from '@/components/pim/suppliers-view'`.
- I did NOT touch `page.tsx`, `sidebar.tsx`, `topbar.tsx`, or `store.ts` — those still need a `'suppliers'` view added to the store + a nav item in the sidebar + a route in `page.tsx` to render `<SuppliersView />`.
- The delete response now returns `{ success: boolean, cascaded: { purchaseOrders: number } }`. The UI already handles this gracefully (the `deleteSupplier` api-client method is typed as `Promise<{ success: boolean }>` and the view reads `cascaded` defensively), but if the main agent wants tighter typing later, the client method's return type can be widened.
