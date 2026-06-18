import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { generateReferenceNumber } from '@/lib/inventory'
import type { PurchaseOrderInput } from '@/lib/types'

// GET /api/purchase-orders
//   ?status=draft|sent|partially-received|received|cancelled
// Returns POs with supplier name + item count, newest first.
export async function GET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get('status') || undefined

  const pos = await db.purchaseOrder.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ orderDate: 'desc' }, { createdAt: 'desc' }],
    include: {
      supplier: { select: { id: true, name: true } },
      _count: { select: { items: true } },
    },
  })

  return NextResponse.json({
    data: pos.map((po) => serializeListItem(po)),
  })
}

// POST /api/purchase-orders
// Body: PurchaseOrderInput — supplierId, optional expectedDeliveryDate/notes/
//       tax/shipping/discount, and items[{productId, variantId?, quantity, unitCost}].
// Auto-generates poNumber as "PO-<timestamp>" and computes subtotal + grandTotal.
export async function POST(req: NextRequest) {
  const input = (await req.json()) as PurchaseOrderInput

  if (!input?.supplierId?.trim()) {
    return NextResponse.json({ error: 'Supplier is required' }, { status: 400 })
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return NextResponse.json({ error: 'At least one line item is required' }, { status: 400 })
  }

  // Validate every line item has a product + positive qty + non-negative cost.
  for (const [i, item] of input.items.entries()) {
    if (!item.productId?.trim()) {
      return NextResponse.json(
        { error: `Line ${i + 1}: Product is required` },
        { status: 400 },
      )
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      return NextResponse.json(
        { error: `Line ${i + 1}: Quantity must be a positive number` },
        { status: 400 },
      )
    }
    if (!Number.isFinite(item.unitCost) || item.unitCost < 0) {
      return NextResponse.json(
        { error: `Line ${i + 1}: Unit cost must be a non-negative number` },
        { status: 400 },
      )
    }
  }

  // Verify the supplier + every product exist before writing anything.
  const supplier = await db.supplier.findUnique({ where: { id: input.supplierId } })
  if (!supplier) {
    return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })
  }
  const productIds = Array.from(new Set(input.items.map((i) => i.productId!)))
  const foundProducts = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true },
  })
  if (foundProducts.length !== productIds.length) {
    return NextResponse.json({ error: 'One or more products not found' }, { status: 404 })
  }

  // Verify optional variantIds belong to their declared product.
  const variantIds = input.items
    .map((i) => i.variantId)
    .filter((v): v is string => !!v)
  if (variantIds.length) {
    const foundVariants = await db.productVariant.findMany({
      where: { id: { in: variantIds } },
      select: { id: true, productId: true },
    })
    if (foundVariants.length !== variantIds.length) {
      return NextResponse.json({ error: 'One or more variants not found' }, { status: 404 })
    }
    for (const item of input.items) {
      if (item.variantId) {
        const v = foundVariants.find((x) => x.id === item.variantId)
        if (!v || v.productId !== item.productId) {
          return NextResponse.json(
            { error: `Variant ${item.variantId} does not belong to the selected product` },
            { status: 400 },
          )
        }
      }
    }
  }

  // Compute totals.
  const subtotal = input.items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0)
  const tax = Number.isFinite(input.tax) ? Math.max(0, input.tax ?? 0) : 0
  const shipping = Number.isFinite(input.shipping) ? Math.max(0, input.shipping ?? 0) : 0
  const discount = Number.isFinite(input.discount) ? Math.max(0, input.discount ?? 0) : 0
  const grandTotal = subtotal + tax + shipping - discount

  // Parse the optional expected delivery date. Accept either an ISO string
  // or a yyyy-mm-dd value; store as ISO DateTime.
  let expectedDeliveryDate: Date | null = null
  if (input.expectedDeliveryDate) {
    const d = new Date(input.expectedDeliveryDate)
    if (!Number.isNaN(d.getTime())) expectedDeliveryDate = d
  }

  // Generate a unique PO number: "PO-<timestamp>" with a short random suffix
  // to avoid collisions when two POs are created in the same second.
  const poNumber = generateReferenceNumber('PO')

  try {
    const created = await db.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: input.supplierId,
        status: 'draft',
        expectedDeliveryDate,
        subtotal,
        tax,
        shipping,
        discount,
        grandTotal,
        notes: input.notes?.trim() || null,
        createdBy: 'admin',
        items: {
          create: input.items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId || null,
            quantity: Math.round(i.quantity),
            receivedQty: 0,
            unitCost: i.unitCost,
          })),
        },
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

    return NextResponse.json(serializeDetail(created), { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.includes('Unique')) {
      return NextResponse.json(
        { error: 'PO number collision — please retry' },
        { status: 409 },
      )
    }
    return NextResponse.json({ error: 'Failed to create purchase order' }, { status: 500 })
  }
}

// ----- serializers -------------------------------------------------------

type POListItem = {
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
  _count?: { items: number }
}

function serializeListItem(po: POListItem) {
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
    _count: po._count ?? { items: 0 },
  }
}

type PODetail = POListItem & {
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
}

function serializeDetail(po: PODetail) {
  return {
    ...serializeListItem(po),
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
  }
}
