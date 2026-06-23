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
    riskOverrideAt: order.riskOverrideAt?.toISOString() ?? null,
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
//   expectedDate?, orderDate?,
//   riskOverrideReason?  — REQUIRED when customer riskLevel is 'red'
// }
//
// This endpoint:
//   1. Validates customer risk (red → requires riskOverrideReason).
//   2. Validates sufficient stock for every line item with a productId.
//   3. Creates the order + order items.
//   4. Decrements product stock (both Product columns AND VariantInventory).
//   5. Creates stock-out inventory ledger entries.
//   6. Increments customer totalOrders / totalSpend.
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
    riskOverrideReason?: string | null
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

  // --- Risk enforcement ---
  // Red-risk customers CANNOT place an order without an override reason.
  // Yellow-risk customers get a warning logged but the order proceeds.
  let riskOverrideBy: string | null = null
  let riskOverrideReason: string | null = null
  let riskOverrideAt: Date | null = null
  if (customer.riskLevel === 'red') {
    const reason = input.riskOverrideReason?.trim()
    if (!reason) {
      return NextResponse.json(
        {
          error: 'This customer is flagged HIGH RISK. A riskOverrideReason is required to proceed.',
          riskLevel: customer.riskLevel,
          riskReason: customer.riskReason,
        },
        { status: 422 },
      )
    }
    riskOverrideBy = user.email
    riskOverrideReason = reason
    riskOverrideAt = new Date()
  } else if (customer.riskLevel === 'yellow') {
    // Yellow: log the override but don't block.
    riskOverrideBy = user.email
    riskOverrideReason = input.riskOverrideReason?.trim() || 'Yellow-risk order (auto-approved)'
    riskOverrideAt = new Date()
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

  // --- Stock validation ---
  // Check every line item with a productId has sufficient stock.
  const productItems = items.filter((i) => i.productId)
  if (productItems.length > 0) {
    const products = await db.product.findMany({
      where: { id: { in: productItems.map((i) => i.productId!) } },
      select: { id: true, productName: true, totalWarehouses: true },
    })
    const productMap = new Map(products.map((p) => [p.id, p]))
    for (const item of productItems) {
      const p = productMap.get(item.productId!)
      if (!p) continue
      if (p.totalWarehouses < item.quantity) {
        return NextResponse.json(
          {
            error: `Insufficient stock for "${p.productName}": requested ${item.quantity}, available ${p.totalWarehouses}`,
            productId: p.id,
            requested: item.quantity,
            available: p.totalWarehouses,
          },
          { status: 409 },
        )
      }
    }
  }

  // Generate ORD-YYYYMMDD-XXXX.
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
          riskOverrideBy,
          riskOverrideReason,
          riskOverrideAt,
          orderDate: input.orderDate ? new Date(input.orderDate) : new Date(),
          expectedDate: input.expectedDate ? new Date(input.expectedDate) : null,
          items: { create: items },
        },
        include: orderInclude,
      })

      // --- Decrement stock + create ledger entries ---
      // For each line item with a productId, decrement Product columns AND
      // VariantInventory, and write a stock-out ledger row.
      await decrementStockForOrder(created.id, items, user.email)

      // Update customer aggregates.
      await db.customer.update({
        where: { id: input.customerId },
        data: {
          totalOrders: { increment: 1 },
          totalSpend: { increment: grandTotal },
        },
      })

      // Log to activity trail.
      await db.activityLog.create({
        data: {
          userId: user.id,
          userEmail: user.email,
          action: 'order.created',
          entity: 'Order',
          entityId: created.id,
          newValue: JSON.stringify({ orderNumber: created.orderNumber, grandTotal, riskLevel: customer.riskLevel }),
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

// ---------------------------------------------------------------------------
// Stock decrement helper — called after an order is created.
// Decrements Product.shuwaikhShowroom first, then shuwaikhBasement if needed,
// updates Product.totalWarehouses, and writes stock-out ledger rows +
// updates VariantInventory for each warehouse touched.
// ---------------------------------------------------------------------------
async function decrementStockForOrder(
  orderId: string,
  items: { productId: string | null; productName: string; quantity: number; unitPrice: number; lineTotal: number }[],
  userEmail: string,
) {
  const [showroomWh, basementWh] = await Promise.all([
    db.warehouse.findFirst({ where: { code: 'SHOWROOM' } }),
    db.warehouse.findFirst({ where: { code: 'BASEMENT' } }),
  ])
  if (!showroomWh || !basementWh) return

  for (const item of items) {
    if (!item.productId) continue
    const product = await db.product.findUnique({
      where: { id: item.productId },
      include: { variants: { orderBy: { sortOrder: 'asc' }, take: 1 } },
    })
    if (!product) continue

    let remaining = item.quantity
    // Decrement from showroom first, then basement.
    const allocations: { wh: typeof showroomWh; qty: number }[] = []
    let showroomDelta = 0
    let basementDelta = 0

    if (remaining > 0 && product.shuwaikhShowroom > 0) {
      const take = Math.min(remaining, product.shuwaikhShowroom)
      showroomDelta = -take
      allocations.push({ wh: showroomWh, qty: take })
      remaining -= take
    }
    if (remaining > 0 && product.shuwaikhBasement > 0) {
      const take = Math.min(remaining, product.shuwaikhBasement)
      basementDelta = -take
      allocations.push({ wh: basementWh, qty: take })
      remaining -= take
    }

    // Update Product columns.
    await db.product.update({
      where: { id: product.id },
      data: {
        shuwaikhShowroom: Math.max(0, product.shuwaikhShowroom + showroomDelta),
        shuwaikhBasement: Math.max(0, product.shuwaikhBasement + basementDelta),
        totalWarehouses: Math.max(0, product.shuwaikhShowroom + product.shuwaikhBasement + showroomDelta + basementDelta),
      },
    })

    // Write ledger + update VariantInventory per warehouse.
    const variant = product.variants[0]
    if (!variant) continue
    for (const { wh, qty } of allocations) {
      const inv = await db.variantInventory.findUnique({
        where: { variantId_warehouseId: { variantId: variant.id, warehouseId: wh.id } },
      })
      const before = inv?.quantity ?? 0
      await db.inventoryTransaction.create({
        data: {
          productId: product.id,
          variantId: variant.id,
          warehouseId: wh.id,
          type: 'stock-out',
          quantityBefore: before,
          quantityChanged: -qty,
          quantityAfter: Math.max(0, before - qty),
          reason: `Order ${orderId.substring(0, 8)} — sale`,
          referenceNumber: orderId,
          user: userEmail,
        },
      })
      await db.variantInventory.upsert({
        where: { variantId_warehouseId: { variantId: variant.id, warehouseId: wh.id } },
        create: { variantId: variant.id, warehouseId: wh.id, quantity: Math.max(0, before - qty) },
        update: { quantity: Math.max(0, before - qty) },
      })
    }
  }
}
