import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeReturn, returnListInclude as returnInclude } from '@/lib/returns-api'
import type { Prisma } from '@prisma/client'

type ReturnWithRelations = Prisma.ReturnGetPayload<{ include: typeof returnInclude }>

// GET /api/returns
//   ?page=1&pageSize=50&status=requested&inspectionStatus=pending&orderId=...&customerId=...&search=RET-2025
// Returns paginated returns with the parent order + customer + items attached.
// inspectionStatus filter supports: pending | restocked | damaged | scrapped | vendor_returned
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = req.nextUrl.searchParams
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? '50')))
  const status = params.get('status')?.trim() || undefined
  const inspectionStatus = params.get('inspectionStatus')?.trim() || undefined
  const orderId = params.get('orderId')?.trim() || undefined
  const customerId = params.get('customerId')?.trim() || undefined
  const search = params.get('search')?.trim() || undefined

  const where: Record<string, unknown> = { AND: [] }
  if (status) (where.AND as unknown[]).push({ status })
  if (inspectionStatus) (where.AND as unknown[]).push({ inspectionStatus })
  if (orderId) (where.AND as unknown[]).push({ orderId })
  if (customerId) (where.AND as unknown[]).push({ customerId })
  if (search) (where.AND as unknown[]).push({ returnNumber: { contains: search } })

  const [total, rows] = await Promise.all([
    db.return.count({ where }),
    db.return.findMany({
      where,
      include: returnInclude,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  return NextResponse.json({
    data: rows.map((r: ReturnWithRelations) => serializeReturn(r)),
    total,
    page,
    pageSize,
  })
}

// POST /api/returns
// Body: {
//   orderId,
//   reason,
//   notes?,
//   items: [{ orderItemId?, productId?, productName, quantity, condition? }]
// }
//
// Validation:
//   1. orderId required — must reference an existing Order.
//   2. Order status must be 'delivered' (only delivered orders can be returned).
//   3. At least one return item required.
//   4. Each item's quantity must not exceed the original OrderItem.quantity
//      (sum of all returns against that line item, including this one).
//   5. reason is required.
//
// Number generation: RET-YYYYMMDD-XXXX (per-day sequence with P2002 retry).
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const input = (await req.json().catch(() => ({}))) as {
    orderId?: string
    reason?: string
    notes?: string | null
    items?: {
      orderItemId?: string | null
      productId?: string | null
      productName?: string
      quantity?: number
      condition?: string
    }[]
  }

  if (!input?.orderId) {
    return NextResponse.json({ error: 'orderId is required' }, { status: 400 })
  }
  if (!input?.reason?.trim()) {
    return NextResponse.json({ error: 'reason is required' }, { status: 400 })
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return NextResponse.json({ error: 'At least one return item is required' }, { status: 400 })
  }

  // Load the order with its line items + customer so we can validate + stamp.
  const order = await db.order.findUnique({
    where: { id: input.orderId },
    include: { items: true, customer: true },
  })
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  }
  if (order.status !== 'delivered') {
    return NextResponse.json(
      {
        error: `Only delivered orders can be returned. Order status is "${order.status}".`,
      },
      { status: 422 },
    )
  }
  if (!order.customer) {
    return NextResponse.json(
      { error: 'Cannot create a return for an order without a customer.' },
      { status: 422 },
    )
  }

  // Normalize + validate items.
  const validConditions = ['new', 'opened', 'damaged', 'defective']
  const items: {
    orderItemId: string | null
    productId: string | null
    productName: string
    quantity: number
    condition: string
  }[] = []
  for (let i = 0; i < input.items.length; i++) {
    const it = input.items[i]
    const qty = Math.max(1, Math.trunc(Number(it?.quantity) || 0))
    if (qty <= 0) {
      return NextResponse.json(
        { error: `Item ${i + 1}: quantity must be a positive integer` },
        { status: 400 },
      )
    }
    const condition = (it?.condition?.trim() || 'new').toLowerCase()
    if (!validConditions.includes(condition)) {
      return NextResponse.json(
        { error: `Item ${i + 1}: invalid condition "${condition}"` },
        { status: 400 },
      )
    }
    items.push({
      orderItemId: it?.orderItemId?.trim() || null,
      productId: it?.productId?.trim() || null,
      productName: it?.productName?.trim() || 'Unnamed item',
      quantity: qty,
      condition,
    })
  }

  // Quantity validation: returned qty per line item cannot exceed original.
  // We look at every item that references an orderItemId OR productId; if the
  // same line item is returned multiple times across separate Returns, we sum
  // those too.
  const orderItemMap = new Map(order.items.map((oi) => [oi.id, oi]))
  // Also build a productId → orderItem map for items without orderItemId.
  const orderItemByProduct = new Map<string, typeof order.items>()
  for (const oi of order.items) {
    if (oi.productId && !orderItemByProduct.has(oi.productId)) {
      orderItemByProduct.set(oi.productId, oi)
    }
  }
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    // Resolve the order item: prefer orderItemId, fall back to productId match.
    let orderItem: (typeof order.items)[number] | undefined
    if (it.orderItemId) {
      orderItem = orderItemMap.get(it.orderItemId)
      if (!orderItem) {
        return NextResponse.json(
          { error: `Item ${i + 1}: orderItemId does not belong to this order` },
          { status: 422 },
        )
      }
    } else if (it.productId) {
      orderItem = orderItemByProduct.get(it.productId)
      if (!orderItem) {
        return NextResponse.json(
          { error: `Item ${i + 1}: product does not belong to this order` },
          { status: 422 },
        )
      }
    } else {
      // No orderItemId and no productId — can't validate quantity.
      continue
    }
    // Sum qty already returned against this line item (excluding rejected returns).
    // IMPORTANT: The query must be scoped to THIS order only. When orderItemId is
    // not provided (items created with productId only), we must NOT use an OR
    // that includes an undefined orderItemId — Prisma treats { orderItemId: undefined }
    // as "match any", which would sum returns from ALL orders for this product.
    const priorReturned = await db.returnItem.aggregate({
      _sum: { quantity: true },
      where: {
        // Always scope to this order so we don't count returns from other orders.
        return: { orderId: order.id, status: { not: 'rejected' } },
        // Match by orderItemId if provided, otherwise by productId.
        ...(it.orderItemId
          ? { orderItemId: it.orderItemId }
          : it.productId
            ? { productId: it.productId }
            : {}),
      },
    })
    const alreadyReturned = priorReturned._sum.quantity ?? 0
    if (alreadyReturned + it.quantity > orderItem.quantity) {
      return NextResponse.json(
        {
          error: `Item ${i + 1}: cannot return ${it.quantity} (already returned ${alreadyReturned}, original qty ${orderItem.quantity})`,
        },
        { status: 422 },
      )
    }
  }

  // Generate RET-YYYYMMDD-XXXX with P2002 retry.
  const today = new Date()
  const yyyymmdd =
    `${today.getFullYear()}` +
    `${String(today.getMonth() + 1).padStart(2, '0')}` +
    `${String(today.getDate()).padStart(2, '0')}`
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0)
  const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999)
  const todaysCount = await db.return.count({
    where: { requestedAt: { gte: todayStart, lte: todayEnd } },
  })

  const generateReturnNumber = (seq: number) =>
    `RET-${yyyymmdd}-${String(seq).padStart(4, '0')}`

  let returnNumber = generateReturnNumber(todaysCount + 1)
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const created = await db.return.create({
        data: {
          returnNumber,
          orderId: order.id,
          customerId: order.customerId,
          status: 'requested',
          reason: input.reason.trim(),
          notes: input.notes?.trim() || null,
          requestedBy: user.email,
          requestedAt: new Date(),
          items: { create: items },
        },
        include: returnInclude,
      })

      // Activity log: return.requested
      await db.activityLog.create({
        data: {
          userId: user.id,
          userEmail: user.email,
          action: 'return.requested',
          entity: 'Return',
          entityId: created.id,
          newValue: JSON.stringify({
            returnNumber: created.returnNumber,
            orderId: order.id,
            orderNumber: order.orderNumber,
            itemCount: items.length,
          }),
        },
      })

      return NextResponse.json(serializeReturn(created), { status: 201 })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('Unique') || msg.includes('P2002')) {
        returnNumber = generateReturnNumber(todaysCount + 2 + attempt)
        continue
      }
      console.error('Failed to create return:', err)
      return NextResponse.json({ error: 'Failed to create return' }, { status: 500 })
    }
  }

  return NextResponse.json({ error: 'Failed to generate a unique return number' }, { status: 500 })
}
