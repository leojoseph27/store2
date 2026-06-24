import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeReturn, returnDetailInclude } from '@/lib/returns-api'

// POST /api/returns/[id]/inspect
//
// Warehouse inspection disposition for a RECEIVED return.
//
// Body:
//   disposition: "restock" | "damaged" | "scrap" | "vendor_return"
//   notes?:       free-text inspection notes
//
// Business rules:
//   - Return MUST be status "received" AND inspectionStatus "pending".
//   - Only disposition="restock" increases sellable stock (showroom + total).
//   - damaged / scrap / vendor_return record an InventoryTransaction for
//     audit-trail purposes but DO NOT change stock levels.
//   - On restock, every ReturnItem with a productId gets restocked=true and
//     stock is incremented by the item quantity.
//
// Inventory transaction types written:
//   restock        → type "return_restock"  (stock-IN, quantityChanged positive)
//   damaged        → type "damaged_return"  (no stock change, qty recorded)
//   scrap          → type "scrapped_return" (no stock change, qty recorded)
//   vendor_return  → type "vendor_return"   (no stock change, qty recorded)
type Disposition = 'restock' | 'damaged' | 'scrap' | 'vendor_return'

const DISPOSITION_TO_INSPECTION: Record<Disposition, string> = {
  restock: 'restocked',
  damaged: 'damaged',
  scrap: 'scrapped',
  vendor_return: 'vendor_returned',
}

const DISPOSITION_TO_TX_TYPE: Record<Disposition, string> = {
  restock: 'return_restock',
  damaged: 'damaged_return',
  scrap: 'scrapped_return',
  vendor_return: 'vendor_return',
}

const DISPOSITION_LABEL: Record<Disposition, string> = {
  restock: 'Restock (sellable)',
  damaged: 'Damaged (not sellable)',
  scrap: 'Scrap (discarded)',
  vendor_return: 'Return to Vendor (warranty claim)',
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as {
    disposition?: string
    notes?: string
  }

  const disposition = body.disposition as Disposition | undefined
  if (!disposition || !DISPOSITION_TO_INSPECTION[disposition]) {
    return NextResponse.json(
      {
        error: `disposition is required and must be one of: restock, damaged, scrap, vendor_return`,
      },
      { status: 400 },
    )
  }

  const existing = await db.return.findUnique({
    where: { id },
    include: {
      items: true,
      order: { select: { id: true, orderNumber: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
    },
  })
  if (!existing) return NextResponse.json({ error: 'Return not found' }, { status: 404 })

  if (existing.status !== 'received') {
    return NextResponse.json(
      {
        error: `Return cannot be inspected from status "${existing.status}". Only "received" returns can be inspected.`,
        currentStatus: existing.status,
      },
      { status: 409 },
    )
  }
  if (existing.inspectionStatus !== 'pending') {
    return NextResponse.json(
      {
        error: `Return has already been inspected (inspectionStatus="${existing.inspectionStatus}"). Cannot re-inspect.`,
        currentInspectionStatus: existing.inspectionStatus,
      },
      { status: 409 },
    )
  }

  const inspectionNotes = body.notes?.trim() || null
  const txType = DISPOSITION_TO_TX_TYPE[disposition]
  const newInspectionStatus = DISPOSITION_TO_INSPECTION[disposition]

  // For restock: we need the Showroom warehouse + product/variant lookup.
  // For non-restock: we still write a ledger row (qty recorded, no stock change)
  // so the audit trail shows what happened to the physical items.
  const showroomWh = await db.warehouse.findFirst({ where: { code: 'SHOWROOM' } })

  // Pre-load product + first variant for every restockable item (restock only).
  const itemsWithProduct = existing.items.filter((it) => it.productId)
  const productMap = new Map<
    string,
    {
      id: string
      shuwaikhShowroom: number
      shuwaikhBasement: number
      totalWarehouses: number
      variantId: string | null
    }
  >()
  if (disposition === 'restock') {
    if (!showroomWh) {
      return NextResponse.json(
        { error: 'Showroom warehouse (code "SHOWROOM") not configured. Cannot restock.' },
        { status: 500 },
      )
    }
    for (const it of itemsWithProduct) {
      if (!it.productId || productMap.has(it.productId)) continue
      const product = await db.product.findUnique({
        where: { id: it.productId },
        include: { variants: { orderBy: { sortOrder: 'asc' }, take: 1 } },
      })
      if (!product) continue
      productMap.set(it.productId, {
        id: product.id,
        shuwaikhShowroom: product.shuwaikhShowroom,
        shuwaikhBasement: product.shuwaikhBasement,
        totalWarehouses: product.totalWarehouses,
        variantId: product.variants[0]?.id ?? null,
      })
    }
  }

  const inspectionSummary: {
    productId: string
    productName: string
    quantity: number
    condition: string
    transactionId: string
    stockChanged: boolean
  }[] = []

  const updated = await db.$transaction(async (tx) => {
    // 1) Transition the return's inspection status.
    const ret = await tx.return.update({
      where: { id },
      data: {
        inspectionStatus: newInspectionStatus,
        inspectionNotes,
        inspectedBy: user.email,
        inspectedAt: new Date(),
        // For restock, also stamp the legacy restockedBy/At + set status=restocked.
        ...(disposition === 'restock'
          ? {
              status: 'restocked',
              restockedBy: user.email,
              restockedAt: new Date(),
            }
          : {}),
      },
      include: returnDetailInclude,
    })

    // 2) Process each line item.
    for (const it of existing.items) {
      const stockChanged = disposition === 'restock' && !!it.productId

      if (disposition === 'restock' && it.productId) {
        const product = productMap.get(it.productId)
        if (!product) {
          inspectionSummary.push({
            productId: it.productId,
            productName: it.productName,
            quantity: it.quantity,
            condition: it.condition,
            transactionId: 'skipped-no-product',
            stockChanged: false,
          })
          continue
        }

        const newShowroom = product.shuwaikhShowroom + it.quantity
        const newTotal = product.totalWarehouses + it.quantity

        // Update Product denormalized columns (showroom + total; basement unchanged).
        await tx.product.update({
          where: { id: product.id },
          data: {
            shuwaikhShowroom: newShowroom,
            totalWarehouses: newTotal,
          },
        })

        // Update VariantInventory + write the ledger row.
        if (product.variantId && showroomWh) {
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
              type: txType,
              quantityBefore: before,
              quantityChanged: it.quantity,
              quantityAfter: after,
              reason: `Return ${existing.returnNumber} inspected — ${DISPOSITION_LABEL[disposition]}`,
              referenceNumber: existing.returnNumber,
              notes: inspectionNotes ?? `Condition: ${it.condition}`,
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

          inspectionSummary.push({
            productId: product.id,
            productName: it.productName,
            quantity: it.quantity,
            condition: it.condition,
            transactionId: txn.id,
            stockChanged: true,
          })
        } else {
          inspectionSummary.push({
            productId: product.id,
            productName: it.productName,
            quantity: it.quantity,
            condition: it.condition,
            transactionId: 'no-variant',
            stockChanged: true,
          })
        }

        // Mark the line item as restocked.
        await tx.returnItem.update({
          where: { id: it.id },
          data: { restocked: true },
        })

        // Keep cached columns in sync for subsequent items of the same product.
        product.shuwaikhShowroom = newShowroom
        product.totalWarehouses = newTotal
      } else {
        // damaged / scrap / vendor_return — record an audit ledger row with
        // NO stock change (quantityBefore == quantityAfter).  This keeps the
        // items visible in the Stock Ledger for traceability without
        // affecting sellable inventory.
        if (it.productId && showroomWh) {
          const product = await tx.product.findUnique({
            where: { id: it.productId },
            select: { shuwaikhShowroom: true, totalWarehouses: true },
          })
          const before = product?.shuwaikhShowroom ?? 0
          const txn = await tx.inventoryTransaction.create({
            data: {
              productId: it.productId,
              variantId: null,
              warehouseId: showroomWh.id,
              type: txType,
              quantityBefore: before,
              quantityChanged: 0, // NO stock change
              quantityAfter: before, // unchanged
              reason: `Return ${existing.returnNumber} inspected — ${DISPOSITION_LABEL[disposition]}`,
              referenceNumber: existing.returnNumber,
              notes: inspectionNotes ?? `Condition: ${it.condition}, qty: ${it.quantity}`,
              user: user.email,
            },
          })
          inspectionSummary.push({
            productId: it.productId,
            productName: it.productName,
            quantity: it.quantity,
            condition: it.condition,
            transactionId: txn.id,
            stockChanged: false,
          })
        } else {
          inspectionSummary.push({
            productId: it.productId ?? '',
            productName: it.productName,
            quantity: it.quantity,
            condition: it.condition,
            transactionId: 'no-product',
            stockChanged: false,
          })
        }
      }
    }

    return ret
  })

  // Activity log.
  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: `return.inspected.${disposition}`,
      entity: 'Return',
      entityId: id,
      newValue: JSON.stringify({
        returnNumber: existing.returnNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        inspectedBy: user.email,
        disposition: DISPOSITION_LABEL[disposition],
        inspectionStatus: newInspectionStatus,
        notes: inspectionNotes,
        itemsProcessed: inspectionSummary.length,
        stockChanged: disposition === 'restock',
        summary: inspectionSummary,
      }),
    },
  })

  return NextResponse.json(serializeReturn(updated))
}
