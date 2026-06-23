import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import type { Prisma } from '@prisma/client'

const orderInclude = {
  customer: { select: { id: true, firstName: true, lastName: true, email: true } },
  items: true,
  invoices: { select: { id: true, invoiceNumber: true, amount: true, status: true } },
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
  }
}

// GET /api/orders
//   ?page=1&pageSize=50&status=shipped&search=ORD-2025
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = req.nextUrl.searchParams
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? '50')))
  const status = params.get('status')?.trim() || undefined
  const search = params.get('search')?.trim() || undefined

  const where: Record<string, unknown> = { AND: [] }
  if (status) (where.AND as unknown[]).push({ status })
  if (search) (where.AND as unknown[]).push({ orderNumber: { contains: search } })

  const [total, rows] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      include: orderInclude,
      orderBy: { orderDate: 'desc' },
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

// POST /api/orders
// Body: {
//   customerId, items: [{ productId?, productName, quantity, unitPrice }],
//   tax?, shipping?, discount?, notes?, status?, paymentStatus?, paymentMethod?,
//   expectedDate?, orderDate?
// }
// Auto-generates ORD-YYYYMMDD-XXXX order numbers, computes totals, and
// increments the customer's totalOrders / totalSpend counters.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const input = (await req.json()) as {
    customerId?: string
    items?: { productId?: string | null; productName: string; quantity: number; unitPrice: number }[]
    tax?: number
    shipping?: number
    discount?: number
    notes?: string | null
    status?: string
    paymentStatus?: string
    paymentMethod?: string | null
    expectedDate?: string | null
    orderDate?: string | null
  }

  if (!input?.customerId) {
    return NextResponse.json({ error: 'customerId is required' }, { status: 400 })
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return NextResponse.json({ error: 'At least one order item is required' }, { status: 400 })
  }

  const customer = await db.customer.findUnique({ where: { id: input.customerId } })
  if (!customer) {
    return NextResponse.json({ error: 'Customer not found' }, { status: 404 })
  }

  // Normalize items + compute line totals.
  const items = input.items.map((i) => {
    const qty = Math.max(1, Math.trunc(Number(i.quantity) || 0))
    const unit = Math.max(0, Number(i.unitPrice) || 0)
    return {
      productId: i.productId || null,
      productName: i.productName?.trim() || 'Unnamed item',
      quantity: qty,
      unitPrice: unit,
      lineTotal: Number((qty * unit).toFixed(2)),
    }
  })

  const subtotal = Number(items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2))
  const tax = Math.max(0, Number(input.tax ?? 0))
  const shipping = Math.max(0, Number(input.shipping ?? 0))
  const discount = Math.max(0, Number(input.discount ?? 0))
  const grandTotal = Number((subtotal + tax + shipping - discount).toFixed(2))

  // Generate ORD-YYYYMMDD-XXXX. XXXX is a per-day sequence derived from the
  // count of orders created today — guarantees uniqueness within the day and
  // is collision-safe because we retry on P2002 below if needed.
  const today = new Date()
  const yyyymmdd =
    `${today.getFullYear()}` +
    `${String(today.getMonth() + 1).padStart(2, '0')}` +
    `${String(today.getDate()).padStart(2, '0')}`

  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0)
  const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999)
  const todaysCount = await db.order.count({
    where: { orderDate: { gte: todayStart, lte: todayEnd } },
  })

  const generateOrderNumber = (seq: number) =>
    `ORD-${yyyymmdd}-${String(seq).padStart(4, '0')}`

  let orderNumber = generateOrderNumber(todaysCount + 1)
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await db.order.create({
        data: {
          orderNumber,
          customerId: input.customerId,
          status: input.status ?? 'pending',
          paymentStatus: input.paymentStatus ?? 'unpaid',
          paymentMethod: input.paymentMethod ?? null,
          subtotal,
          tax,
          shipping,
          discount,
          grandTotal,
          notes: input.notes?.trim() || null,
          orderDate: input.orderDate ? new Date(input.orderDate) : new Date(),
          expectedDate: input.expectedDate ? new Date(input.expectedDate) : null,
          items: { create: items },
        },
        include: orderInclude,
      })

      // Update customer aggregates.
      await db.customer.update({
        where: { id: input.customerId },
        data: {
          totalOrders: { increment: 1 },
          totalSpend: { increment: grandTotal },
        },
      })

      return NextResponse.json(serialize(created), { status: 201 })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('Unique') || msg.includes('P2002')) {
        orderNumber = generateOrderNumber(todaysCount + 2 + attempt)
        continue
      }
      return NextResponse.json({ error: 'Failed to create order' }, { status: 500 })
    }
  }

  return NextResponse.json({ error: 'Failed to generate a unique order number' }, { status: 500 })
}
