import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { normalizePhone } from '@/lib/phone'
import type { Prisma } from '@prisma/client'

const customerInclude = {
  orders: {
    orderBy: { orderDate: 'desc' },
    include: { items: true },
  },
} as const satisfies Prisma.CustomerInclude

type CustomerWithOrders = Prisma.CustomerGetPayload<{ include: typeof customerInclude }>

function serialize(c: CustomerWithOrders) {
  // Derive lastOrderDate / cancelledCount / refundedCount from the orders
  // relation (orders are already sorted by orderDate desc).  A persisted
  // column would drift; computing from orders keeps a single source of truth.
  const nonCancelled = c.orders.filter((o) => o.status !== 'cancelled')
  const lastOrder =
    nonCancelled.length > 0
      ? nonCancelled.reduce((max, o) => (o.orderDate > max ? o.orderDate : max), nonCancelled[0].orderDate)
      : null
  const cancelledCount = c.orders.filter((o) => o.status === 'cancelled').length
  const refundedCount = c.orders.filter((o) => o.paymentStatus === 'refunded').length
  return {
    ...c,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    riskFlaggedAt: c.riskFlaggedAt?.toISOString() ?? null,
    lastOrderDate: lastOrder ? lastOrder.toISOString() : null,
    cancelledCount,
    refundedCount,
    orders: c.orders.map((o) => ({
      ...o,
      orderDate: o.orderDate.toISOString(),
      expectedDate: o.expectedDate?.toISOString() ?? null,
      shippedDate: o.shippedDate?.toISOString() ?? null,
      deliveredDate: o.deliveredDate?.toISOString() ?? null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    })),
  }
}

// GET /api/customers/[id]
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const customer = await db.customer.findUnique({ where: { id }, include: customerInclude })
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 })
  return NextResponse.json(serialize(customer))
}

// PUT /api/customers/[id]
// Updates any subset of contact fields. When riskLevel changes, auto-stamp
// riskFlaggedAt + riskFlaggedBy (current user's email). When phone changes,
// recompute normalizedPhone.
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const currentUser = await getCurrentUser()
  if (!currentUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.customer.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Customer not found' }, { status: 404 })

  const input = (await req.json()) as {
    firstName?: string
    lastName?: string
    email?: string
    phone?: string | null
    address?: string | null
    city?: string | null
    country?: string | null
    riskLevel?: string
    riskReason?: string | null
    riskEvidence?: string | null
    riskNotes?: string | null
    notes?: string | null
  }

  const data: Record<string, unknown> = {}

  if (input.firstName !== undefined) data.firstName = input.firstName.trim()
  if (input.lastName !== undefined) data.lastName = input.lastName.trim()
  if (input.address !== undefined) data.address = input.address?.trim() || null
  if (input.city !== undefined) data.city = input.city?.trim() || null
  if (input.country !== undefined) data.country = input.country?.trim() || null

  if (input.email !== undefined && input.email.trim().toLowerCase() !== existing.email) {
    const email = input.email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }
    const clash = await db.customer.findUnique({ where: { email } })
    if (clash && clash.id !== id) {
      return NextResponse.json({ error: 'Email already in use' }, { status: 409 })
    }
    data.email = email
  }

  // Phone change → recompute normalizedPhone.
  if (input.phone !== undefined) {
    const phone = input.phone?.trim() || null
    data.phone = phone
    data.normalizedPhone = phone ? normalizePhone(phone) : null
  }

  // Risk level change → stamp audit fields.
  if (input.riskLevel !== undefined && input.riskLevel !== existing.riskLevel) {
    data.riskLevel = input.riskLevel
    data.riskFlaggedBy = currentUser.email
    data.riskFlaggedAt = new Date()
  }
  if (input.riskReason !== undefined) data.riskReason = input.riskReason?.trim() || null
  if (input.riskEvidence !== undefined) data.riskEvidence = input.riskEvidence?.trim() || null
  if (input.riskNotes !== undefined) data.riskNotes = input.riskNotes?.trim() || null
  if (input.notes !== undefined) data.notes = input.notes?.trim() || null

  try {
    const updated = await db.customer.update({
      where: { id },
      data,
      include: customerInclude,
    })
    return NextResponse.json(serialize(updated))
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    if (msg.includes('Unique') || msg.includes('P2002')) {
      return NextResponse.json({ error: 'Email already in use' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Failed to update customer' }, { status: 500 })
  }
}

// DELETE /api/customers/[id]
// Only customers with zero orders may be removed (referential integrity).
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.customer.findUnique({
    where: { id },
    include: { _count: { select: { orders: true } } },
  })
  if (!existing) return NextResponse.json({ error: 'Customer not found' }, { status: 404 })

  if (existing._count.orders > 0) {
    return NextResponse.json(
      { error: `Cannot delete a customer with ${existing._count.orders} order(s). Remove or reassign the orders first.` },
      { status: 409 },
    )
  }

  await db.customer.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
