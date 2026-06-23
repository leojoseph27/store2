import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import type { Prisma } from '@prisma/client'

const orderInclude = {
  customer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, riskLevel: true } },
  items: { include: { product: { select: { id: true, productName: true, primaryImageUrl: true } } } },
  invoices: true,
} as const satisfies Prisma.OrderInclude

type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof orderInclude }>

function serialize(order: OrderWithRelations) {
  return {
    ...order,
    orderDate: order.orderDate.toISOString(),
    expectedDate: order.expectedDate?.toISOString() ?? null,
    shippedDate: order.shippedDate?.toISOString() ?? null,
    deliveredDate: order.deliveredDate?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    invoices: order.invoices.map((i) => ({
      ...i,
      issuedDate: i.issuedDate.toISOString(),
      dueDate: i.dueDate?.toISOString() ?? null,
      paidDate: i.paidDate?.toISOString() ?? null,
      createdAt: i.createdAt.toISOString(),
    })),
  }
}

// GET /api/orders/[id]
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const order = await db.order.findUnique({ where: { id }, include: orderInclude })
  if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  return NextResponse.json(serialize(order))
}

// PUT /api/orders/[id]
// Body may contain any subset of: status, paymentStatus, paymentMethod,
// expectedDate, notes, tax, shipping, discount.  When status transitions to
// 'shipped' or 'delivered' we auto-stamp shippedDate / deliveredDate.
// When status transitions to 'cancelled', we RESTOCK all line items
// (reverse the stock-out ledger entries) and mark invoices as void.
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.order.findUnique({
    where: { id },
    include: { items: true, customer: true },
  })
  if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

  const input = (await req.json()) as {
    status?: string
    paymentStatus?: string
    paymentMethod?: string | null
    expectedDate?: string | null
    notes?: string | null
    tax?: number
    shipping?: number
    discount?: number
  }

  const data: Record<string, unknown> = {}
  if (input.status !== undefined) data.status = input.status
  if (input.paymentStatus !== undefined) data.paymentStatus = input.paymentStatus
  if (input.paymentMethod !== undefined) data.paymentMethod = input.paymentMethod
  if (input.notes !== undefined) data.notes = input.notes?.trim() || null
  if (input.expectedDate !== undefined) {
    data.expectedDate = input.expectedDate ? new Date(input.expectedDate) : null
  }
  if (input.tax !== undefined) data.tax = Math.max(0, Number(input.tax) || 0)
  if (input.shipping !== undefined) data.shipping = Math.max(0, Number(input.shipping) || 0)
  if (input.discount !== undefined) data.discount = Math.max(0, Number(input.discount) || 0)

  // Auto-stamp shipped / delivered dates when transitioning to those statuses.
  if (input.status === 'shipped' && !existing.shippedDate) {
    data.shippedDate = new Date()
  }
  if (input.status === 'delivered' && !existing.deliveredDate) {
    data.deliveredDate = new Date()
  }

  // If tax / shipping / discount changed, recompute grandTotal.
  if (input.tax !== undefined || input.shipping !== undefined || input.discount !== undefined) {
    const tax = Number(data.tax ?? existing.tax)
    const shipping = Number(data.shipping ?? existing.shipping)
    const discount = Number(data.discount ?? existing.discount)
    data.grandTotal = Number((existing.subtotal + tax + shipping - discount).toFixed(2))
  }

  // --- Stock restoration on cancellation ---
  // If the order is being cancelled AND it wasn't already cancelled, restock
  // all line items (reverse the stock-out that happened on order creation).
  if (input.status === 'cancelled' && existing.status !== 'cancelled') {
    await restockForCancellation(existing.id, existing.items, user.email)

    // Decrement customer aggregates (the order no longer counts).
    if (existing.customer) {
      await db.customer.update({
        where: { id: existing.customerId },
        data: {
          totalOrders: { decrement: 1 },
          totalSpend: { decrement: existing.grandTotal },
        },
      })
    }

    // Void any invoices for this order.
    await db.invoice.updateMany({
      where: { orderId: existing.id, status: { in: ['issued', 'paid'] } },
      data: { status: 'void' },
    })

    // Log to activity trail.
    await db.activityLog.create({
      data: {
        userId: user.id,
        userEmail: user.email,
        action: 'order.cancelled',
        entity: 'Order',
        entityId: existing.id,
        newValue: JSON.stringify({ orderNumber: existing.orderNumber, restocked: true }),
      },
    })
  }

  const updated = await db.order.update({
    where: { id },
    data,
    include: orderInclude,
  })

  return NextResponse.json(serialize(updated))
}

// ---------------------------------------------------------------------------
// Restock helper — called when an order is cancelled.
// For each line item with a productId, create a 'stock-in' ledger entry that
// restores the stock that was decremented when the order was created.
// Stock is added back to the Showroom warehouse (the primary sales floor).
// ---------------------------------------------------------------------------
async function restockForCancellation(
  orderId: string,
  items: { id: string; productId: string | null; productName: string; quantity: number }[],
  userEmail: string,
) {
  const showroomWh = await db.warehouse.findFirst({ where: { code: 'SHOWROOM' } })
  if (!showroomWh) return

  for (const item of items) {
    if (!item.productId) continue
    const product = await db.product.findUnique({
      where: { id: item.productId },
      include: { variants: { orderBy: { sortOrder: 'asc' }, take: 1 } },
    })
    if (!product) continue

    const variant = product.variants[0]
    if (!variant) continue

    // Read current VariantInventory.
    const inv = await db.variantInventory.findUnique({
      where: { variantId_warehouseId: { variantId: variant.id, warehouseId: showroomWh.id } },
    })
    const before = inv?.quantity ?? 0
    const after = before + item.quantity

    // Write ledger row (stock-in = restock).
    await db.inventoryTransaction.create({
      data: {
        productId: product.id,
        variantId: variant.id,
        warehouseId: showroomWh.id,
        type: 'stock-in',
        quantityBefore: before,
        quantityChanged: item.quantity,
        quantityAfter: after,
        reason: `Order ${orderId.substring(0, 8)} cancelled — restock`,
        referenceNumber: orderId,
        user: userEmail,
      },
    })

    // Update VariantInventory.
    await db.variantInventory.upsert({
      where: { variantId_warehouseId: { variantId: variant.id, warehouseId: showroomWh.id } },
      create: { variantId: variant.id, warehouseId: showroomWh.id, quantity: after },
      update: { quantity: after },
    })

    // Update Product columns.
    await db.product.update({
      where: { id: product.id },
      data: {
        shuwaikhShowroom: { increment: item.quantity },
        totalWarehouses: { increment: item.quantity },
      },
    })
  }
}

// DELETE /api/orders/[id]
// Only orders that haven't progressed beyond pending/cancelled can be removed.
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.order.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

  const deletableStatuses = ['pending', 'cancelled']
  if (!deletableStatuses.includes(existing.status)) {
    return NextResponse.json(
      { error: `Cannot delete an order in '${existing.status}' status. Only pending or cancelled orders can be removed.` },
      { status: 409 },
    )
  }

  await db.order.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
