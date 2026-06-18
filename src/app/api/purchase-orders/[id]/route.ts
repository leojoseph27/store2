import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/purchase-orders/[id]
// Returns the PO with all line items (including product names) and supplier.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  const po = await db.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: { select: { id: true, name: true, contactPerson: true, phone: true, email: true } },
      items: {
        include: {
          productId_rel: { select: { id: true, productName: true, primaryImageUrl: true } },
        },
        orderBy: { id: 'asc' },
      },
      _count: { select: { items: true } },
    },
  })

  if (!po) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  return NextResponse.json(serializeDetail(po))
}

// PUT /api/purchase-orders/[id]
// Partial update — status, notes, expectedDeliveryDate. Other fields
// (totals, items) are immutable after creation; manage them via receive().
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const body = (await req.json()) as {
    status?: string
    notes?: string | null
    expectedDeliveryDate?: string | null
  }

  const existing = await db.purchaseOrder.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  const allowedStatuses = ['draft', 'sent', 'partially-received', 'received', 'cancelled']
  if (body.status && !allowedStatuses.includes(body.status)) {
    return NextResponse.json(
      { error: `Status must be one of: ${allowedStatuses.join(', ')}` },
      { status: 400 },
    )
  }

  // Parse expectedDeliveryDate: empty string clears it.
  let expectedDeliveryDate: Date | null | undefined = undefined
  if (body.expectedDeliveryDate !== undefined) {
    if (body.expectedDeliveryDate === '' || body.expectedDeliveryDate === null) {
      expectedDeliveryDate = null
    } else {
      const d = new Date(body.expectedDeliveryDate)
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json({ error: 'Invalid expectedDeliveryDate' }, { status: 400 })
      }
      expectedDeliveryDate = d
    }
  }

  // When marking as received, stamp the receivedDate if it isn't already set.
  let receivedDate: Date | null | undefined = undefined
  if (body.status === 'received' && !existing.receivedDate) {
    receivedDate = new Date()
  }

  const updated = await db.purchaseOrder.update({
    where: { id },
    data: {
      status: body.status ?? undefined,
      notes: body.notes !== undefined ? (body.notes?.trim() || null) : undefined,
      expectedDeliveryDate,
      receivedDate,
    },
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

// DELETE /api/purchase-orders/[id]
// Cascades to line items (onDelete: Cascade). Stock transactions already
// recorded against this PO are preserved (they are immutable ledger rows).
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const existing = await db.purchaseOrder.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 })
  }

  // Guardrail: don't let users delete a PO that already received stock — the
  // audit trail should remain intact.
  if (existing.status === 'received' || existing.status === 'partially-received') {
    return NextResponse.json(
      {
        error:
          'Cannot delete a PO that has already received stock — cancel it instead, or remove the related inventory first.',
      },
      { status: 409 },
    )
  }

  await db.purchaseOrder.delete({ where: { id } })
  return NextResponse.json({ success: true })
}

// ----- serializer ---------------------------------------------------------

type PODetail = {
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
  supplier: {
    id: string
    name: string
    contactPerson?: string | null
    phone?: string | null
    email?: string | null
  } | null
  items: Array<{
    id: string
    purchaseOrderId: string
    productId: string
    variantId: string | null
    quantity: number
    receivedQty: number
    unitCost: number
    productId_rel: { id: string; productName: string; primaryImageUrl?: string | null } | null
  }>
  _count?: { items: number }
}

function serializeDetail(po: PODetail) {
  return {
    id: po.id,
    poNumber: po.poNumber,
    supplierId: po.supplierId,
    supplierName: po.supplier?.name ?? null,
    supplierContact: po.supplier?.contactPerson ?? null,
    supplierPhone: po.supplier?.phone ?? null,
    supplierEmail: po.supplier?.email ?? null,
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
      productImageUrl: it.productId_rel?.primaryImageUrl ?? null,
      variantId: it.variantId,
      quantity: it.quantity,
      receivedQty: it.receivedQty,
      unitCost: it.unitCost,
    })),
    _count: po._count ?? { items: po.items.length },
  }
}
