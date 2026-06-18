import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { recordTransaction } from '@/lib/inventory'

// POST /api/purchase-orders/[id]/receive
// Body: { warehouseId: string, items: { itemId: string, receiveQty: number }[] }
//
// For each item:
//   - validate the item belongs to this PO
//   - validate receiveQty is a positive integer (no over-receiving)
//   - increment receivedQty
//   - call recordTransaction({ type: 'stock-in', quantityChanged: receiveQty,
//       referenceNumber: po.poNumber, reason: 'PO receipt' })
//
// After all items are processed, update the PO status:
//   - if every item has receivedQty >= quantity → 'received' (set receivedDate)
//   - else if any item has receivedQty > 0      → 'partially-received'
//   - else leave the status unchanged
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  const body = (await req.json()) as {
    warehouseId?: string
    items?: { itemId: string; receiveQty: number }[]
  }

  if (!body?.warehouseId?.trim()) {
    return NextResponse.json({ error: 'Warehouse is required' }, { status: 400 })
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: 'No items to receive' }, { status: 400 })
  }

  // Load the PO + its items.
  const po = await db.purchaseOrder.findUnique({
    where: { id },
    include: { items: true },
  })
  if (!po) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }
  if (po.status === 'cancelled') {
    return NextResponse.json({ error: 'Cannot receive against a cancelled PO' }, { status: 400 })
  }
  if (po.status === 'received') {
    return NextResponse.json(
      { error: 'This PO is already fully received' },
      { status: 400 },
    )
  }

  // Validate the warehouse exists.
  const warehouse = await db.warehouse.findUnique({ where: { id: body.warehouseId } })
  if (!warehouse) {
    return NextResponse.json({ error: 'Warehouse not found' }, { status: 404 })
  }

  // Build a lookup of items on this PO for quick validation.
  const itemMap = new Map(po.items.map((it) => [it.id, it]))

  // Validate every input item.
  for (const [i, entry] of body.items.entries()) {
    const poItem = itemMap.get(entry.itemId)
    if (!poItem) {
      return NextResponse.json(
        { error: `Line ${i + 1}: item does not belong to this PO` },
        { status: 400 },
      )
    }
    if (!Number.isFinite(entry.receiveQty) || entry.receiveQty <= 0) {
      return NextResponse.json(
        { error: `Line ${i + 1}: receive quantity must be a positive number` },
        { status: 400 },
      )
    }
    const remaining = poItem.quantity - poItem.receivedQty
    if (entry.receiveQty > remaining) {
      return NextResponse.json(
        {
          error: `Line ${i + 1}: cannot receive ${entry.receiveQty} — only ${remaining} remaining for "${poItem.productId}"`,
        },
        { status: 400 },
      )
    }
  }

  // Process each receipt. recordTransaction writes the ledger row + upserts
  // VariantInventory atomically; we update the PO item receivedQty after the
  // stock-in succeeds so the two never drift.
  const processed: { itemId: string; received: number; transactionId: string }[] = []
  for (const entry of body.items) {
    const poItem = itemMap.get(entry.itemId)!
    const receiveQty = Math.round(entry.receiveQty)

    const txResult = await recordTransaction({
      productId: poItem.productId,
      variantId: poItem.variantId ?? null,
      warehouseId: body.warehouseId,
      type: 'stock-in',
      quantityChanged: receiveQty,
      reason: 'PO receipt',
      referenceNumber: po.poNumber,
      notes: `PO ${po.poNumber} receipt`,
      user: 'admin',
    })

    await db.purchaseOrderItem.update({
      where: { id: poItem.id },
      data: { receivedQty: { increment: receiveQty } },
    })

    processed.push({
      itemId: poItem.id,
      received: receiveQty,
      transactionId: txResult.transactionId,
    })
  }

  // Reload the PO items to compute the new status from the freshest data.
  const refreshedItems = await db.purchaseOrderItem.findMany({
    where: { purchaseOrderId: po.id },
    select: { quantity: true, receivedQty: true },
  })
  const allFullyReceived = refreshedItems.every((it) => it.receivedQty >= it.quantity)
  const anyReceived = refreshedItems.some((it) => it.receivedQty > 0)

  let newStatus = po.status
  let receivedDate: Date | null = po.receivedDate
  if (allFullyReceived) {
    newStatus = 'received'
    receivedDate = new Date()
  } else if (anyReceived) {
    newStatus = 'partially-received'
  }

  const updated = await db.purchaseOrder.update({
    where: { id: po.id },
    data: { status: newStatus, receivedDate },
    include: {
      supplier: { select: { id: true, name: true } },
      items: {
        include: {
          productId_rel: { select: { id: true, productName: true } },
        },
        orderBy: { id: 'asc' },
      },
      _count: { select: { items: true } },
    },
  })

  return NextResponse.json(serializeDetail(updated))
}

function serializeDetail(po: {
  id: string
  poNumber: string
  supplierId: string
  status: string
  orderDate: Date
  expectedDeliveryDate: Date | null
  receivedDate: Date | null
  subtotal: number
  tax: number
  shipping: number
  discount: number
  grandTotal: number
  notes: string | null
  createdBy: string
  createdAt: Date
  updatedAt: Date
  supplier: { id: string; name: string } | null
  items: Array<{
    id: string
    purchaseOrderId: string
    productId: string
    variantId: string | null
    quantity: number
    receivedQty: number
    unitCost: number
    productId_rel: { id: string; productName: string } | null
  }>
  _count?: { items: number }
}) {
  return {
    id: po.id,
    poNumber: po.poNumber,
    supplierId: po.supplierId,
    supplierName: po.supplier?.name ?? null,
    status: po.status,
    orderDate: po.orderDate.toISOString(),
    expectedDeliveryDate: po.expectedDeliveryDate ? po.expectedDeliveryDate.toISOString() : null,
    receivedDate: po.receivedDate ? po.receivedDate.toISOString() : null,
    subtotal: po.subtotal,
    tax: po.tax,
    shipping: po.shipping,
    discount: po.discount,
    grandTotal: po.grandTotal,
    notes: po.notes,
    createdBy: po.createdBy,
    createdAt: po.createdAt.toISOString(),
    updatedAt: po.updatedAt.toISOString(),
    items: po.items.map((it) => ({
      id: it.id,
      purchaseOrderId: it.purchaseOrderId,
      productId: it.productId,
      productName: it.productId_rel?.productName ?? null,
      variantId: it.variantId,
      quantity: it.quantity,
      receivedQty: it.receivedQty,
      unitCost: it.unitCost,
    })),
    _count: po._count ?? { items: po.items.length },
  }
}
