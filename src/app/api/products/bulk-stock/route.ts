import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { can } from '@/lib/rbac'
import { recordTransaction } from '@/lib/inventory'

// POST /api/products/bulk-stock
// Body: { updates: [{ id, adjustment }] }
//
// Performs a bulk stock adjustment.  Each adjustment goes through
// `recordTransaction` so that:
//   1. An InventoryTransaction ledger row is created (immutable audit trail).
//   2. VariantInventory is updated (the variant-based stock-on-hand).
//   3. Product.shuwaikhShowroom / shuwaikhBasement / totalWarehouses are
//      synced (the denormalized columns read by the PIM UI + public API).
//
// All three storage locations stay consistent.  The ledger records who made
// the change, when, why, and the before/after quantities.
//
// Requires the products.edit permission.
export async function POST(req: NextRequest) {
  const currentUser = await getCurrentUser()
  if (!currentUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(currentUser.role, 'products.edit')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = (await req.json()) as {
    updates?: { id: string; adjustment: number }[]
  }

  if (!Array.isArray(body?.updates) || body.updates.length === 0) {
    return NextResponse.json({ error: 'updates[] is required' }, { status: 400 })
  }
  if (body.updates.length > 500) {
    return NextResponse.json({ error: 'Too many updates (max 500 per request)' }, { status: 400 })
  }

  // Validate input shape first so we can fail fast before hitting the DB.
  const sanitized: { id: string; adjustment: number }[] = []
  for (const [i, u] of body.updates.entries()) {
    if (!u?.id || typeof u.id !== 'string') {
      return NextResponse.json({ error: `updates[${i}].id is required` }, { status: 400 })
    }
    const adj = Math.trunc(Number(u.adjustment))
    if (!Number.isFinite(adj)) {
      return NextResponse.json(
        { error: `updates[${i}].adjustment must be a number` },
        { status: 400 },
      )
    }
    if (adj === 0) {
      return NextResponse.json(
        { error: `updates[${i}].adjustment cannot be 0` },
        { status: 400 },
      )
    }
    sanitized.push({ id: u.id, adjustment: adj })
  }

  // Resolve the Showroom warehouse (Quick Stock Update always adjusts showroom).
  const showroomWh = await db.warehouse.findFirst({ where: { code: 'SHOWROOM' } })
  if (!showroomWh) {
    return NextResponse.json(
      { error: 'Showroom warehouse not configured' },
      { status: 500 },
    )
  }

  const errors: { id: string; error: string }[] = []
  let updated = 0
  const ledgerIds: string[] = []

  for (const { id, adjustment } of sanitized) {
    const product = await db.product.findUnique({
      where: { id },
      select: { id: true, totalWarehouses: true, productName: true },
    })
    if (!product) {
      errors.push({ id, error: 'Product not found' })
      continue
    }

    const newStock = product.totalWarehouses + adjustment
    if (newStock < 0) {
      errors.push({
        id,
        error: `Insufficient stock for "${product.productName}" (current ${product.totalWarehouses}, adjustment ${adjustment})`,
      })
      continue
    }

    try {
      // Route through recordTransaction so the ledger + VariantInventory +
      // Product columns all stay in sync.
      const result = await recordTransaction({
        productId: id,
        warehouseId: showroomWh.id,
        type: 'adjustment',
        quantityChanged: adjustment,
        reason: `Quick Stock Update (${adjustment > 0 ? '+' : ''}${adjustment})`,
        referenceNumber: `QS-${Date.now()}`,
        notes: `Bulk stock adjustment by ${currentUser.email}`,
        user: currentUser.email,
      })
      ledgerIds.push(result.transactionId)
      updated++
    } catch (err) {
      errors.push({
        id,
        error: err instanceof Error ? err.message : 'Failed to update stock',
      })
    }
  }

  return NextResponse.json({ updated, errors, ledgerIds })
}
