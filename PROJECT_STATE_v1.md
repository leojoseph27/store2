# CODEBASE PROTECTION & NO-REGRESSION POLICY

**Status:** ACTIVE — Applies to all future changes  
**Date Established:** 2026-06-22  
**Authority:** Project Owner

---

## RULE 1 — DO NOT REVERT WORK

The current implementation is the **source of truth**.

Do NOT restore:
- Old sidebar structures (was: 12+ items with Review Queue, Departments, Categories, Brands, Warehouses, Suppliers, Purchase Orders, Export Center, Production, Audit Log, Users & Roles)
- Old navigation trees
- Old inventory workflows (was: 5 tabs including Transfers and Warehouses)
- Old product editor layouts (was: 6-stage status workflow, editable totalWarehouses, brand selector)
- Old ecommerce modules (was: separate Orders and Customers sidebar items)
- Old settings structures (was: included Legacy group with Suppliers and Purchase Orders)
- Old search systems (was: sidebar search trigger + header search — duplicate)
- Old publishing pipeline (was: 5-bucket Draft→Review→Enriched→Approved→Published widget)

If older code is found in git history, backup files, stale components, or unused pages — **DO NOT assume it should replace the current implementation.**

---

## RULE 2 — AUDIT BEFORE MODIFYING

Before changing ANY file, generate:

1. **Current behavior** — what the code does today
2. **Proposed behavior** — what it should do after the change
3. **Files affected** — exact file paths
4. **Risk assessment** — what could break

If the change impacts any of these modules, **STOP and document first**:
- Sidebar
- Navigation
- Products
- Inventory
- Ecommerce
- Settings
- Search
- Stock logic

---

## RULE 3 — NO SILENT REPLACEMENTS

Never replace a working component simply because another version exists.

**Prohibited without explicit approval:**
- Do not restore old sidebar (7 items is the current standard)
- Do not restore Suppliers page to sidebar
- Do not restore Purchase Orders page to sidebar
- Do not restore Publishing Pipeline widget
- Do not restore old Dashboard widgets
- Do not restore Brands module
- Do not restore Legacy settings group
- Do not restore 6-stage status workflow
- Do not restore sidebar search trigger
- Do not restore Warehouses tab in Inventory
- Do not restore Transfers tab in Inventory
- Do not restore Valuation tab in Inventory (moved to System Monitor)

---

## RULE 4 — PRESERVE BUSINESS DECISIONS

These decisions are **frozen** and must not be changed unless explicitly requested by the project owner:

| # | Decision | Status |
|---|----------|--------|
| 1 | This is an Ecommerce PIM | 🔒 FROZEN |
| 2 | Not an ERP | 🔒 FROZEN |
| 3 | Single company products (no brands) | 🔒 FROZEN |
| 4 | No supplier management in daily workflow | 🔒 FROZEN |
| 5 | No procurement workflow | 🔒 FROZEN |
| 6 | No purchase order workflow | 🔒 FROZEN |
| 7 | One warehouse operation | 🔒 FROZEN |
| 8 | Website-first inventory management | 🔒 FROZEN |
| 9 | Stock = Showroom + Basement (always computed) | 🔒 FROZEN |
| 10 | Total Stock = Showroom + Basement (read-only, auto-calculated) | 🔒 FROZEN |
| 11 | Product visibility (isVisible) controls website visibility | 🔒 FROZEN |
| 12 | Ecommerce module = Orders + Customers + Invoices (single sidebar item) | 🔒 FROZEN |
| 13 | Global search is header-only (⌘K) | 🔒 FROZEN |
| 14 | Sidebar is 7 items: Dashboard, Products, Catalog Health, Inventory, Ecommerce, Import, Settings | 🔒 FROZEN |
| 15 | Quick Stock Update uses adjustment model (+/-), not replacement | 🔒 FROZEN |
| 16 | Inventory has 3 tabs: Stock, Adjustments, Quick Stock Update | 🔒 FROZEN |
| 17 | Settings has 3 groups, 7 sections (no Legacy, no Brands) | 🔒 FROZEN |
| 18 | Customer risk system: Green/Yellow/Red with warnings on orders | 🔒 FROZEN |
| 19 | Phone normalization (Kuwait 965 stripping) | 🔒 FROZEN |
| 20 | Product status simplified to Active/Hidden (no 6-stage pipeline) | 🔒 FROZEN |
| 21 | Independent scroll containers (sidebar ≠ workspace) | 🔒 FROZEN |
| 22 | KPI cards use break-all (no overflow) | 🔒 FROZEN |

---

## RULE 5 — CREATE CHANGELOG BEFORE EDITING

Before any implementation, generate a CHANGE PLAN:

```
CHANGE PLAN
===========
Files to modify:
  - file A
  - file B

Reason:
  - ...

Expected impact:
  - ...

Possible regressions:
  - ...
```

Then proceed with implementation.

---

## RULE 6 — VERIFY NO REGRESSIONS

After every implementation, verify ALL of these:

| Module | Check |
|--------|-------|
| Products page | ✅ Loads, table renders, filters work |
| Product Editor | ✅ Opens, all fields present, Total Stock = Showroom + Basement (read-only) |
| Inventory | ✅ 3 tabs (Stock, Adjustments, Quick Stock Update), no Valuation/Warehouses/Transfers |
| Ecommerce | ✅ 3 tabs (Orders, Customers, Invoices), risk badges, order banners |
| Dashboard | ✅ KPIs load, no Publishing Pipeline, quick actions work |
| Settings | ✅ 3 groups, 7 sections, no Brands/Legacy/Suppliers/POs |
| Search | ✅ Header-only (⌘K), 9 scopes, no sidebar trigger |
| Sidebar | ✅ 7 items only, no search trigger |

Confirm:
- No blank pages
- No missing navigation
- No broken routes
- No lost functionality
- No console errors

---

## RULE 7 — NEVER TRUST SEED DATA

Seed data is test data. It does NOT represent business rules.

If seed data conflicts with actual workflow:
- **Follow the business workflow.**
- Seed data values (stock quantities, statuses, etc.) are for testing only.
- Business rules (Total Stock = Showroom + Basement, visibility controls, etc.) override any seed data patterns.

---

## RULE 8 — UPDATE PROJECT STATE

After every completed sprint, update `PROJECT_STATE_v1.md` with:

- What changed
- What was removed
- What was added
- What business rule changed (if any)

This file is the living record of the system's evolution.

---

## RULE 9 — IF UNSURE, ASK

If a change could:
- Remove features
- Alter navigation
- Change database behavior
- Change stock calculations
- Change ecommerce behavior

**ASK before implementing. Do not guess.**

---

## CURRENT ARCHITECTURE SNAPSHOT

```
SIDEBAR (7 items)
├── Dashboard (product KPIs + ecommerce KPIs + quick actions + stock breakdown + dept tree)
├── Products (table + status filters + bulk actions + export → Export Center)
│   └── Product Editor (11 sections, Total Stock read-only = Showroom + Basement)
├── Catalog Health (3 tabs: Review Queue, Data Quality, SEO Health)
├── Inventory (3 tabs: Stock, Adjustments, Quick Stock Update)
├── Ecommerce (3 tabs: Orders, Customers, Invoices)
├── Import (Excel wizard)
└── Settings (3 groups, 7 sections)
    ├── Catalog: Departments, Categories
    ├── Operations: Export Center, Recycle Bin
    └── Administration: Users & Roles, Audit Log, System Monitor (+ Inventory Value)

SEARCH: Header-only (⌘K), 9 scopes
STOCK: totalWarehouses = shuwaikhShowroom + shuwaikhBasement (ALWAYS computed)
VISIBILITY: isVisible boolean + status (published/archived)
RISK: Customer riskLevel (green/yellow/red) with order warning banners
```

---

*This policy is permanent. It supersedes any prior instructions that conflict with it. The objective is to preserve the current production-ready Ecommerce PIM architecture. Improving is allowed. Reverting is not. Always move forward. Never move backward.*
