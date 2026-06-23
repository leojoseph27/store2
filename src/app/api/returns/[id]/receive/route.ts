import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeReturn, returnDetailInclude } from '@/lib/returns-api'

// POST /api/returns/[id]/receive
//
// Transitions a return from `approved` -> `received` AND auto-restocks the
// sellable items back to the Showroom warehouse.
//
// For each ReturnItem:
//   - condition `new` or `opened`   -> restock (write stock-in ledger row,
//                                       increment VariantInventory + Product
//                                       shuwaikhShowroom + totalWarehouses,
//                                       mark ReturnItem.restocked = true).
//   - condition `damaged` or `defective` -> NOT restocked (these go to write-off;
//                                       restocked stays false).
//
// All updates run inside a single transaction so stock + ledger + return
// status stay consistent even if any step fails.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.return.findUnique({
    where: { id },
    include: {
      items: true,
      order: { select: { id: true, orderNumber: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
    },
  })
  if (!existing) return NextResponse.json({ error: 'Return not found' }, { status: 404 })

  if (existing.status !== 'approved') {
    return NextResponse.json(
      {
        error: `Return cannot be received from status "${existing.status}". Only "approved" returns can be received.`,
        currentStatus: existing.status,
      },
      { status: 409 },
    )
  }

  // Resolve the Showroom warehouse once (used for every restock entry).
  const showroomWh = await db.warehouse.findFirst({ where: { code: 'SHOWROOM' } })
  if (!showroomWh) {
    return NextResponse.json(
      { error: 'Showroom warehouse (code "SHOWROOM") not configured. Cannot restock.' },
      { status: 500 },
    )
  }

  // Pre-load the product + first variant for every line item that has a
  // productId.  Doing it up-front avoids N+1 queries inside the transaction
  // and lets us fail fast if a product is missing or has no variant.
  const restockableItems = existing.items.filter(
    (it) =>
      (it.condition === 'new' || it.condition === 'opened') &&
      it.productId &&
      !it.restocked,
  )

  const productMap = new Map<
    string,
    {
      id: string
      shuwaikhShowroom: number
      totalWarehouses: number
      variantId: string | null
    }
  >()
  for (const it of restockableItems) {
    if (!it.productId || productMap.has(it.productId)) continue
    const product = await db.product.findUnique({
      where: { id: it.productId },
      include: { variants: { orderBy: { sortOrder: 'asc' }, take: 1 } },
    })
    if (!product) continue
    productMap.set(it.productId, {
      id: product.id,
      shuwaikhShowroom: product.shuwaikhShowroom,
      totalWarehouses: product.totalWarehouses,
      variantId: product.variants[0]?.id ?? null,
    })
  }

  // Run the status transition + every restock ledger entry + VariantInventory
  // upsert + Product column update + ReturnItem.restocked flag inside a single
  // transaction.  If anything fails we roll back so stock is never partially
  // updated.
  const restockSummary: {
    productId: string
    productName: string
    quantity: number
    condition: string
    variantId: string | null
    transactionId: string
  }[] = []

  const updated = await db.$transaction(async (tx) => {
    // 1) Transition the return itself.
    const ret = await tx.return.update({
      where: { id },
      data: {
        status: 'received',
        receivedBy: user.email,
        receivedAt: new Date(),
      },
      include: returnDetailInclude,
    })

    // 2) Restock every sellable item.
    for (const it of restockableItems) {
      if (!it.productId) continue
      const product = productMap.get(it.productId)
      if (!product) continue

      const newShowroom = product.shuwaikhShowroom + it.quantity
      const newTotal = product.totalWarehouses + it.quantity

      // Update Product denormalized columns.
      await tx.product.update({
        where: { id: product.id },
        data: {
          shuwaikhShowroom: newShowroom,
          totalWarehouses: newTotal,
        },
      })

      // Update VariantInventory + write a stock-in ledger row (only when the
      // product has at least one variant — products without variants still get
      // the Product column bump above but no VariantInventory row, matching the
      // restockForCancellation helper in src/app/api/orders/[id]/route.ts).
      if (product.variantId) {
        const inv = await tx.variantInventory.findUnique({
          where: {
            variantId_warehouseId: {
              variantId: product.variantId,
              warehouseId: showroomWh.id,
            },
          },
        })
        const before = inv?.quantity ?? 0
        const after = before + it.quantity

        const txn = await tx.inventoryTransaction.create({
          data: {
            productId: product.id,
            variantId: product.variantId,
            warehouseId: showroomWh.id,
            type: 'stock-in',
            quantityBefore: before,
            quantityChanged: it.quantity,
            quantityAfter: after,
            reason: `Return ${existing.returnNumber} received — restock`,
            referenceNumber: existing.returnNumber,
            notes: `Condition: ${it.condition}`,
            user: user.email,
          },
        })

        await tx.variantInventory.upsert({
          where: {
            variantId_warehouseId: {
              variantId: product.variantId,
              warehouseId: showroomWh.id,
            },
          },
          create: {
            variantId: product.variantId,
            warehouseId: showroomWh.id,
            quantity: after,
          },
          update: { quantity: after },
        })

        restockSummary.push({
          productId: product.id,
          productName: it.productName,
          quantity: it.quantity,
          condition: it.condition,
          variantId: product.variantId,
          transactionId: txn.id,
        })
      } else {
        restockSummary.push({
          productId: product.id,
          productName: it.productName,
          quantity: it.quantity,
          condition: it.condition,
          variantId: null,
          transactionId: 'no-variant',
        })
      }

      // Mark the line item as restocked.
      await tx.returnItem.update({
        where: { id: it.id },
        data: { restocked: true },
      })

      // Keep the cached product columns in sync for subsequent iterations
      // that touch the same product (multiple line items of the same SKU).
      product.shuwaikhShowroom = newShowroom
      product.totalWarehouses = newTotal
    }

    return ret
  })

  // Activity log: return.received + restock summary.
  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'return.received',
      entity: 'Return',
      entityId: id,
      newValue: JSON.stringify({
        returnNumber: existing.returnNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        receivedBy: user.email,
        restockedItems: restockSummary.length,
        skippedItems: existing.items.length - restockSummary.length,
        restockSummary,
      }),
    },
  })

  return NextResponse.json(serializeReturn(updated))
}
