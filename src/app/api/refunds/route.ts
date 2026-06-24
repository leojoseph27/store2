import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeRefund, refundListInclude as refundInclude } from '@/lib/returns-api'
import type { Prisma } from '@prisma/client'

type RefundWithRelations = Prisma.RefundGetPayload<{ include: typeof refundInclude }>

// GET /api/refunds
//   ?page=1&pageSize=50&status=pending&orderId=...&customerId=...&search=REF-2025
// Returns paginated refunds with the parent order + customer + invoice attached.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = req.nextUrl.searchParams
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? '50')))
  const status = params.get('status')?.trim() || undefined
  const orderId = params.get('orderId')?.trim() || undefined
  const customerId = params.get('customerId')?.trim() || undefined
  const search = params.get('search')?.trim() || undefined

  const where: Record<string, unknown> = { AND: [] }
  if (status) (where.AND as unknown[]).push({ status })
  if (orderId) (where.AND as unknown[]).push({ orderId })
  if (customerId) (where.AND as unknown[]).push({ customerId })
  if (search) (where.AND as unknown[]).push({ refundNumber: { contains: search } })

  const [total, rows] = await Promise.all([
    db.refund.count({ where }),
    db.refund.findMany({
      where,
      include: refundInclude,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  return NextResponse.json({
    data: rows.map((r: RefundWithRelations) => serializeRefund(r)),
    total,
    page,
    pageSize,
  })
}

// POST /api/refunds
// Body: { orderId, invoiceId?, amount, reason, method?, notes? }
//
// Validation:
//   1. orderId required — must reference an existing Order.
//   2. amount must be > 0 and <= order.grandTotal.
//   3. reason required.
//   4. invoiceId (optional) — if provided, must belong to the order.
//
// Number generation: REF-YYYYMMDD-XXXX (per-day sequence with P2002 retry).
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const input = (await req.json().catch(() => ({}))) as {
    orderId?: string
    invoiceId?: string | null
    amount?: number
    reason?: string
    method?: string | null
    notes?: string | null
  }

  if (!input?.orderId) {
    return NextResponse.json({ error: 'orderId is required' }, { status: 400 })
  }
  if (!input?.reason?.trim()) {
    return NextResponse.json({ error: 'reason is required' }, { status: 400 })
  }
  const amount = Number(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'amount must be a positive number' }, { status: 400 })
  }

  // Load the order with its customer so we can validate + stamp customerId.
  const order = await db.order.findUnique({
    where: { id: input.orderId },
    include: { customer: true, invoices: true },
  })
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  }
  if (!order.customer) {
    return NextResponse.json(
      { error: 'Cannot create a refund for an order without a customer.' },
      { status: 422 },
    )
  }
  if (amount > order.grandTotal) {
    return NextResponse.json(
      {
        error: `Refund amount ${amount} exceeds order grand total ${order.grandTotal}`,
        amount,
        grandTotal: order.grandTotal,
      },
      { status: 422 },
    )
  }

  // Optional invoice validation: must belong to this order.
  let invoiceId: string | null = null
  if (input.invoiceId) {
    const inv = order.invoices.find((i) => i.id === input.invoiceId)
    if (!inv) {
      return NextResponse.json(
        { error: 'invoiceId does not belong to this order' },
        { status: 422 },
      )
    }
    invoiceId = inv.id
  }

  const validMethods = ['bank_transfer', 'cash', 'store_credit', 'knet_reversal']
  const method = input.method?.trim() || null
  if (method && !validMethods.includes(method)) {
    return NextResponse.json(
      { error: `Invalid method "${method}". Allowed: ${validMethods.join(', ')}` },
      { status: 400 },
    )
  }

  // Generate REF-YYYYMMDD-XXXX with P2002 retry.
  const today = new Date()
  const yyyymmdd =
    `${today.getFullYear()}` +
    `${String(today.getMonth() + 1).padStart(2, '0')}` +
    `${String(today.getDate()).padStart(2, '0')}`
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0)
  const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999)
  const todaysCount = await db.refund.count({
    where: { requestedAt: { gte: todayStart, lte: todayEnd } },
  })

  const generateRefundNumber = (seq: number) =>
    `REF-${yyyymmdd}-${String(seq).padStart(4, '0')}`

  let refundNumber = generateRefundNumber(todaysCount + 1)
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const created = await db.refund.create({
        data: {
          refundNumber,
          orderId: order.id,
          invoiceId,
          customerId: order.customerId,
          amount: Number(amount.toFixed(2)),
          status: 'pending',
          reason: input.reason.trim(),
          method,
          notes: input.notes?.trim() || null,
          requestedBy: user.email,
          requestedAt: new Date(),
        },
        include: refundInclude,
      })

      await db.activityLog.create({
        data: {
          userId: user.id,
          userEmail: user.email,
          action: 'refund.requested',
          entity: 'Refund',
          entityId: created.id,
          newValue: JSON.stringify({
            refundNumber: created.refundNumber,
            orderId: order.id,
            orderNumber: order.orderNumber,
            amount: created.amount,
            invoiceId,
          }),
        },
      })

      return NextResponse.json(serializeRefund(created), { status: 201 })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('Unique') || msg.includes('P2002')) {
        refundNumber = generateRefundNumber(todaysCount + 2 + attempt)
        continue
      }
      console.error('Failed to create refund:', err)
      return NextResponse.json({ error: 'Failed to create refund' }, { status: 500 })
    }
  }

  return NextResponse.json({ error: 'Failed to generate a unique refund number' }, { status: 500 })
}
