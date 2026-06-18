# Task 2 — Brands module

Agent: brands-builder
Task: Build Brands module API + admin page

## What I built

### 1. API routes

**`src/app/api/brands/route.ts`**
- `GET /api/brands?withInactive=true` — lists brands with product counts (`_count.products`). Defaults to active-only. Ordered by `sortOrder` then `name`.
- `POST /api/brands` — creates a brand. Validates `name`. Auto-generates slug via `slugify` + `uniqueSlug`. Normalizes `website` to `https://…` if no scheme. Default `sortOrder` = existing count. Returns 409 on duplicate name.

**`src/app/api/brands/[id]/route.ts`**
- `GET /api/brands/[id]` — accepts either the cuid or the slug (`OR` query). Returns brand + `_count.products`.
- `PUT /api/brands/[id]` — partial update. Re-slugs when name changes (clash → 409). Normalizes website URL when changed.
- `DELETE /api/brands/[id]` — deletes the brand; products get `brandId = null` (SetNull on the Product → Brand relation).

### 2. API client methods (`src/lib/api-client.ts`)

Added `Brand` + `BrandInput` to the existing type-import block at the top, and added four methods after `deleteCategory` (before the excel section):

- `listBrands(withInactive = false)` → `{ data: Brand[] }`
- `createBrand(input: BrandInput)` → `Brand`
- `updateBrand(id, input: Partial<BrandInput>)` → `Brand`
- `deleteBrand(id)` → `{ success: boolean }`

### 3. Admin page (`src/components/pim/brands-view.tsx`)

Followed the exact pattern of `departments-view.tsx` + `categories-view.tsx`:
- `'use client'` component.
- Imports: `api, ApiError, type Brand` from `@/lib/api-client`, `useApp` from `@/lib/store`, `formatNumber` from `@/lib/format`, `COUNTRIES` from `@/lib/options`, shadcn/ui (Card, Button, Input, Textarea, Label, Badge, Skeleton, Switch, Select, Dialog, AlertDialog), lucide-react icons (Plus, Pencil, Trash2, Loader2, Power, Package, ImageIcon, Upload, Globe, MapPin, ExternalLink, Award, ChevronRight), `sonner` toast.
- Grid of brand cards (1 col mobile → 3 cols desktop). Each card shows: logo (or ImageIcon placeholder), name, slug badge, optional description (2-line clamp), country (with MapPin), website link (with Globe + ExternalLink), product count (with Package), and an action row with View products / toggle active / edit / delete buttons.
- All-brands / Active-only dropdown filter in the header.
- Add-brand / Edit-brand dialog (`BrandDialog`): name, description, logo upload (file input + `api.uploadImages([file])` → logoUrl, exactly the categories-view pattern), country dropdown (`COUNTRIES` from `@/lib/options`), website input, active switch, save button with spinner.
- Delete confirmation `AlertDialog`.
- Toggle active calls `api.updateBrand(id, { isActive: !brand.isActive })`.
- "View products" button calls `setListQuery({ brandId: brand.id, page: 1 })` and `setView('products')` per the task spec.

### 4. Type changes

Added `brandId?: string` to `ProductListParams` in `src/lib/types.ts` so `setListQuery({ brandId })` type-checks. Did not touch `page.tsx`, `sidebar.tsx`, `topbar.tsx`, or `store.ts`.

## Verification

- Ran `bun run db:push` + `bun run db:generate` to regenerate the Prisma client (the Brand model was already in the schema but the dev server's cached PrismaClient predated it, so the runtime needed a regeneration + dev server restart).
- `bun run lint` clean (one unused eslint-disable directive auto-fixed).
- curl tests:
  - `GET /api/brands` → 200 `{data:[]}`
  - `POST /api/brands` with `website: "tefal.com"` → 201 with `website: "https://tefal.com"` (normalized) and `slug: "tefal"` (auto-generated).
  - `GET /api/brands/{id}` and `GET /api/brands/tefal` (by slug) both → 200.
  - `PUT /api/brands/{id}` with new name → 200, slug re-derived as `tefal-updated`.
  - `DELETE /api/brands/{id}` → 200 `{success:true}`.
  - `POST` duplicate name → 409 `{"error":"Brand already exists"}`.
  - Inactive filtering: `withInactive=true` returns 2 brands (1 active + 1 inactive), default returns 1 (active only).
- dev.log shows all 200/201/409 responses, no runtime errors after the prisma client regeneration.

## Files touched

- `src/app/api/brands/route.ts` (new)
- `src/app/api/brands/[id]/route.ts` (new)
- `src/lib/api-client.ts` (added imports + 4 brand methods)
- `src/lib/types.ts` (added `brandId?` to `ProductListParams`)
- `src/components/pim/brands-view.tsx` (new)
