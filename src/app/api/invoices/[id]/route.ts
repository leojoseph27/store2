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
  return {
    ...i,
    issuedDate: i.issuedDate.toISOString(),
    dueDate: i.dueDate?.toISOString() ?? null,
    paidDate: i.paidDate?.toISOString() ?? null,
    createdAt: i.createdAt.toISOString(),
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
                name: `${i.order.customer.firstName} ${i.order.customer.lastName}`.trim(),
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
