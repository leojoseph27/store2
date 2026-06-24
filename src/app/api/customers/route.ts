import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { normalizePhone } from '@/lib/phone'
import type { Prisma } from '@prisma/client'

const customerInclude = {
  _count: { select: { orders: true } },
  // Fetch just the order fields needed to compute lastOrderDate /
  // cancelledCount / refundedCount on the fly.  The Customer table has no
  // lastOrderDate column, so these aggregates MUST be derived from orders.
  orders: {
    select: { orderDate: true, status: true, paymentStatus: true },
    orderBy: { orderDate: 'desc' },
  },
} as const satisfies Prisma.CustomerInclude

type CustomerWithCount = Prisma.CustomerGetPayload<{ include: typeof customerInclude }>

function serialize(c: CustomerWithCount) {
  // Derive lastOrderDate / cancelledCount / refundedCount from the orders
  // relation so the frontend always shows consistent values.  A persisted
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
  }
}

// GET /api/customers
//   ?page=1&pageSize=50&search=john+doe
// Search matches firstName / lastName / email / phone / normalizedPhone.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = req.nextUrl.searchParams
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? '50')))
  const search = params.get('search')?.trim() || undefined

  const where: Record<string, unknown> = { AND: [] }
  if (search) {
    const norm = normalizePhone(search)
    const orClauses: Record<string, unknown>[] = [
      { firstName: { contains: search } },
      { lastName: { contains: search } },
      { email: { contains: search } },
      { phone: { contains: search } },
    ]
    if (norm) orClauses.push({ normalizedPhone: { contains: norm } })
    ;(where.AND as unknown[]).push({ OR: orClauses })
  }

  const [total, rows] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      include: customerInclude,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  return NextResponse.json({
    data: rows.map(serialize),
    total,
    page,
    pageSize,
  })
}

// POST /api/customers
// Body: { firstName, lastName, email, phone?, address?, city?, country? }
// normalizedPhone is computed from the provided phone.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const input = (await req.json()) as {
    firstName?: string
    lastName?: string
    email?: string
    phone?: string | null
    address?: string | null
    city?: string | null
    country?: string | null
  }

  if (!input?.firstName?.trim() || !input?.lastName?.trim() || !input?.email?.trim()) {
    return NextResponse.json(
      { error: 'firstName, lastName and email are required' },
      { status: 400 },
    )
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
  }

  const email = input.email.trim().toLowerCase()
  const existing = await db.customer.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json({ error: 'A customer with that email already exists' }, { status: 409 })
  }

  const phone = input.phone?.trim() || null
  try {
    const created = await db.customer.create({
      data: {
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        email,
        phone,
        normalizedPhone: phone ? normalizePhone(phone) : null,
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        country: input.country?.trim() || null,
      },
      include: customerInclude,
    })
    return NextResponse.json(serialize(created), { status: 201 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    if (msg.includes('Unique') || msg.includes('P2002')) {
      return NextResponse.json({ error: 'Email already in use' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Failed to create customer' }, { status: 500 })
  }
}
