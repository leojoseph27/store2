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
          expectedDate: i.order.expectedDate?.toISOString() ?? null,
          shippedDate: i.order.shippedDate?.toISOString() ?? null,
          deliveredDate: i.order.deliveredDate?.toISOString() ?? null,
          createdAt: i.order.createdAt.toISOString(),
          updatedAt: i.order.updatedAt.toISOString(),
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

// GET /api/invoices/[id]
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const invoice = await db.invoice.findUnique({ where: { id }, include: invoiceInclude })
  if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  return NextResponse.json(serialize(invoice))
}
