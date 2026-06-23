import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import type { Prisma } from '@prisma/client'

const invoiceInclude = {
  order: {
    include: {
      customer: { select: { id: true, firstName: true, lastName: true, email: true } },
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

// GET /api/invoices
//   ?page=1&pageSize=50&search=INV-2025
// Returns invoices with the parent order + customer name attached.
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
