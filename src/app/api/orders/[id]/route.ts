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
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.order.findUnique({ where: { id } })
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

  const updated = await db.order.update({
    where: { id },
    data,
    include: orderInclude,
  })

  return NextResponse.json(serialize(updated))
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
