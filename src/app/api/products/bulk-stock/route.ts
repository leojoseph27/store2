import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { can } from '@/lib/rbac'

// POST /api/products/bulk-stock
// Body: { updates: [{ id, adjustment }] }
//
// Performs a bulk stock adjustment using an interactive $transaction so the
// whole batch either commits or rolls back atomically (per-row errors are
// collected but a hard failure mid-transaction rolls everything back).
//
// For each update:
//   1. Read the current product.
//   2. Compute newStock = totalWarehouses + adjustment.
//   3. Validate newStock >= 0.
//   4. Apply the adjustment to shuwaikhShowroom (the primary stock column)
//      and recompute totalWarehouses = showroom + basement.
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

  const errors: { id: string; error: string }[] = []
  let updated = 0

  await db.$transaction(async (tx) => {
    for (const { id, adjustment } of sanitized) {
      const product = await tx.product.findUnique({
        where: { id },
        select: { id: true, shuwaikhShowroom: true, shuwaikhBasement: true, totalWarehouses: true, productName: true },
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

      // Apply the adjustment to the showroom column, then recompute the total.
      const newShowroom = Math.max(0, product.shuwaikhShowroom + adjustment)
      const newTotal = newShowroom + product.shuwaikhBasement

      await tx.product.update({
        where: { id },
        data: {
          shuwaikhShowroom: newShowroom,
          totalWarehouses: newTotal,
        },
      })
      updated++
    }
  })

  return NextResponse.json({ updated, errors })
}
