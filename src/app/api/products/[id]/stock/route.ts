import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { recordTransaction } from '@/lib/inventory'

// PUT /api/products/[id]/stock
//
// Dedicated stock-update endpoint that keeps Product columns AND VariantInventory
// in sync.  This is the single source of truth for stock changes coming from
// either the PIM UI or an ERP integration webhook.
//
// Body:
//   { showroom?: number, basement?: number, reason?: string }
//
// The new total = showroom + basement.  The delta (new - old) is applied to
// each warehouse's VariantInventory via the immutable ledger, so the audit
// trail stays complete.  If the product has no variant yet, one is created
// automatically (single-variant product).

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as {
    showroom?: number
    basement?: number
    reason?: string
  }

  const product = await db.product.findUnique({
    where: { id },
    include: {
      variants: { orderBy: { sortOrder: 'asc' }, take: 1 },
    },
  })
  if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 })

  const newShowroom = Math.max(0, Math.trunc(Number(body.showroom ?? product.shuwaikhShowroom)))
  const newBasement = Math.max(0, Math.trunc(Number(body.basement ?? product.shuwaikhBasement)))
  const newTotal = newShowroom + newBasement
  const reason = body.reason?.trim() || 'Stock adjustment via PIM'

  // Find the warehouses.
  const [showroomWh, basementWh] = await Promise.all([
    db.warehouse.findFirst({ where: { code: 'SHOWROOM' } }),
    db.warehouse.findFirst({ where: { code: 'BASEMENT' } }),
  ])
  if (!showroomWh || !basementWh) {
    return NextResponse.json({ error: 'Showroom/Basement warehouses not configured' }, { status: 500 })
  }

  // Ensure the product has at least one variant (create if missing).
  let variant = product.variants[0] ?? null
  if (!variant) {
    variant = await db.productVariant.create({
      data: {
        productId: product.id,
        name: 'Default',
        sku: `${product.itemCode ?? product.id.substring(0, 8)}-DEF`,
        barcode: product.barcode ? `${product.barcode}-DEF` : null,
        price: product.price ?? 0,
        isActive: true,
        sortOrder: 0,
      },
    })
  }

  // Apply deltas via the immutable ledger so the audit trail is complete.
  // Each warehouse's delta = newQty - currentQty.
  const warehouseDeltas = [
    { wh: showroomWh, newQty: newShowroom, oldQty: product.shuwaikhShowroom },
    { wh: basementWh, newQty: newBasement, oldQty: product.shuwaikhBasement },
  ]

  await db.$transaction(async (tx) => {
    // Update Product columns.
    await tx.product.update({
      where: { id: product.id },
      data: {
        shuwaikhShowroom: newShowroom,
        shuwaikhBasement: newBasement,
        totalWarehouses: newTotal,
      },
    })

    for (const { wh, newQty, oldQty } of warehouseDeltas) {
      const delta = newQty - oldQty
      if (delta === 0) continue

      // Read current VariantInventory.
      const inv = await tx.variantInventory.findUnique({
        where: { variantId_warehouseId: { variantId: variant!.id, warehouseId: wh.id } },
      })
      const before = inv?.quantity ?? 0

      // Write ledger row.
      await tx.inventoryTransaction.create({
        data: {
          productId: product.id,
          variantId: variant!.id,
          warehouseId: wh.id,
          type: delta > 0 ? 'stock-in' : 'adjustment',
          quantityBefore: before,
          quantityChanged: delta,
          quantityAfter: newQty,
          reason,
          notes: `Stock sync: ${wh.name} ${oldQty}→${newQty}`,
          user: user.email,
        },
      })

      // Upsert VariantInventory.
      await tx.variantInventory.upsert({
        where: { variantId_warehouseId: { variantId: variant!.id, warehouseId: wh.id } },
        create: { variantId: variant!.id, warehouseId: wh.id, quantity: newQty },
        update: { quantity: newQty },
      })
    }
  })

  // Re-fetch the updated product for the response.
  const updated = await db.product.findUnique({ where: { id: product.id } })
  return NextResponse.json({
    id: product.id,
    shuwaikhShowroom: updated!.shuwaikhShowroom,
    shuwaikhBasement: updated!.shuwaikhBasement,
    totalWarehouses: updated!.totalWarehouses,
  })
}
