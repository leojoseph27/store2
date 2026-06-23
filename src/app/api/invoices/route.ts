import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import type { Prisma } from '@prisma/client'

const invoiceInclude = {
  order: {
    include: {
      customer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
      items: { include: { product: { select: { id: true, productName: true } } } },
    },
  },
} as const satisfies Prisma.InvoiceInclude

type InvoiceWithOrder = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>

function serialize(i: InvoiceWithOrder) {
  const customerName = i.order?.customer
    ? `${i.order.customer.firstName} ${i.order.customer.lastName}`.trim()
    : null
  const orderNumber = i.order?.orderNumber ?? null
  const customerId = i.order?.customerId ?? null
  const items = i.order?.items ?? []
  // Expose BOTH the nested graph (for the detail dialog) AND the flat fields
  // the list table + detail card read (customerName, orderNumber, invoiceDate,
  // items).  This keeps the UI in sync with the API without requiring a
  // separate shape per consumer.
  return {
    ...i,
    // Flat convenience fields (the source of truth for the UI):
    customerId,
    customerName,
    orderNumber,
    invoiceDate: i.issuedDate.toISOString(),
    items: items.map((it) => ({
      id: it.id,
      productId: it.productId,
      productName: it.productName,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
    })),
    // ISO-serialized dates:
    issuedDate: i.issuedDate.toISOString(),
    dueDate: i.dueDate?.toISOString() ?? null,
    paidDate: i.paidDate?.toISOString() ?? null,
    createdAt: i.createdAt.toISOString(),
    // Nested graph (kept for callers that want the full tree):
    order: i.order
      ? {
          ...i.order,
          orderDate: i.order.orderDate.toISOString(),
          customer: i.order.customer
            ? {
                ...i.order.customer,
                name: customerName ?? '',
              }
            : null,
        }
      : null,
  }
}

// GET /api/invoices
//   ?page=1&pageSize=50&search=INV-2025
// Returns invoices with the parent order + customer name + line items attached.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = req.nextUrl.searchParams
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? '50')))
  const search = params.get('search')?.trim() || undefined
  const status = params.get('status')?.trim() || undefined

  const where: Record<string, unknown> = { AND: [] }
  if (search) (where.AND as unknown[]).push({ invoiceNumber: { contains: search } })
  if (status) (where.AND as unknown[]).push({ status })

  const [total, rows] = await Promise.all([
    db.invoice.count({ where }),
    db.invoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: { issuedDate: 'desc' },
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

// POST /api/invoices
//   Body: { orderId, issuedDate?, dueDate?, status?, notes? }
//
// Validation rules (enforced — bad data is NEVER created):
//   1. orderId is required and must reference an existing Order.
//   2. The referenced Order MUST have a Customer.
//   3. The referenced Order MUST have at least one OrderItem (line items).
//   4. The Order status must be 'shipped' or 'delivered' (you don't invoice
//      pending / cancelled orders).
//   5. The invoice amount is ALWAYS computed from the Order's grandTotal —
//      the client cannot inject an arbitrary amount.
//   6. invoiceNumber is auto-generated and unique.
//
// Returns 422 with a descriptive error if any rule is violated.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const { orderId, status, notes } = body as {
    orderId?: string
    status?: string
    notes?: string
  }

  // Rule 1: orderId required
  if (!orderId || typeof orderId !== 'string') {
    return NextResponse.json(
      { error: 'Validation error: orderId is required.' },
      { status: 422 },
    )
  }

  // Load the order with its customer + items so we can validate rules 2-4.
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: {
      customer: true,
      items: true,
    },
  })

  if (!order) {
    return NextResponse.json(
      { error: 'Validation error: referenced order does not exist.' },
      { status: 422 },
    )
  }

  // Rule 2: Order must have a customer
  if (!order.customer) {
    return NextResponse.json(
      { error: 'Validation error: cannot invoice an order without a customer.' },
      { status: 422 },
    )
  }

  // Rule 3: Order must have line items
  if (order.items.length === 0) {
    return NextResponse.json(
      { error: 'Validation error: cannot invoice an order without line items.' },
      { status: 422 },
    )
  }

  // Rule 4: Order must be shipped or delivered
  if (order.status !== 'shipped' && order.status !== 'delivered') {
    return NextResponse.json(
      {
        error: `Validation error: order status is "${order.status}". Only "shipped" or "delivered" orders can be invoiced.`,
      },
      { status: 422 },
    )
  }

  // Rule 5: amount computed from order grandTotal (never trusted from client)
  const amount = order.grandTotal

  // Rule 6: auto-generate invoice number with collision retry
  const datePart = `${order.orderDate.getFullYear()}${String(order.orderDate.getMonth() + 1).padStart(2, '0')}${String(order.orderDate.getDate()).padStart(2, '0')}`
  const seqPart = order.orderNumber.split('-').pop() ?? '0000'
  const baseInvoiceNumber = `INV-${datePart}-${seqPart}`

  let invoiceNumber = baseInvoiceNumber
  let attempt = 0
  while (attempt < 10) {
    const existing = await db.invoice.findUnique({ where: { invoiceNumber } })
    if (!existing) break
    attempt++
    invoiceNumber = `${baseInvoiceNumber}-${attempt}`
  }

  const issuedDate = new Date()
  const dueDate = new Date(issuedDate)
  dueDate.setDate(dueDate.getDate() + 30)
  const paidDate = order.status === 'delivered' ? (order.deliveredDate ?? issuedDate) : null
  const invoiceStatus = paidDate ? 'paid' : 'issued'

  const invoice = await db.invoice.create({
    data: {
      invoiceNumber,
      orderId: order.id,
      amount,
      status: status || invoiceStatus,
      issuedDate,
      dueDate,
      paidDate,
    },
    include: invoiceInclude,
  })

  return NextResponse.json(serialize(invoice), { status: 201 })
}
