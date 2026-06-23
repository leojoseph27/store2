import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { normalizePhone } from '@/lib/phone'

export interface SearchResult {
  type: 'product' | 'order' | 'customer' | 'invoice' | 'category' | 'department'
  id: string
  label: string
  sublabel?: string | null
  href: string
}

// GET /api/search?q=...
// Universal search across products, orders, customers, invoices, categories
// and departments. Returns a flat result list plus per-group counts.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const q = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (q.length < 1) {
    return NextResponse.json({
      results: [],
      groups: { products: 0, orders: 0, customers: 0, invoices: 0, categories: 0, departments: 0 },
      total: 0,
    })
  }

  const norm = normalizePhone(q)

  const [products, orders, customers, invoices, categories, departments] = await Promise.all([
    db.product.findMany({
      where: {
        OR: [
          { productName: { contains: q } },
          { ndNumber: { contains: q } },
          { barcode: { contains: q } },
          { itemCode: { contains: q } },
          { slug: { contains: q } },
        ],
      },
      take: 15,
      select: { id: true, productName: true, ndNumber: true, slug: true, status: true },
    }),
    db.order.findMany({
      where: { orderNumber: { contains: q } },
      take: 15,
      select: { id: true, orderNumber: true, status: true, grandTotal: true },
    }),
    db.customer.findMany({
      where: {
        OR: [
          { firstName: { contains: q } },
          { lastName: { contains: q } },
          { email: { contains: q } },
          { phone: { contains: q } },
          ...(norm ? [{ normalizedPhone: { contains: norm } }] : []),
        ],
      },
      take: 15,
      select: { id: true, firstName: true, lastName: true, email: true, phone: true },
    }),
    db.invoice.findMany({
      where: { invoiceNumber: { contains: q } },
      take: 15,
      select: { id: true, invoiceNumber: true, amount: true, status: true },
    }),
    db.category.findMany({
      where: { name: { contains: q } },
      take: 15,
      select: { id: true, name: true, slug: true, departmentId: true },
    }),
    db.department.findMany({
      where: { name: { contains: q } },
      take: 15,
      select: { id: true, name: true, slug: true },
    }),
  ])

  const results: SearchResult[] = []

  for (const p of products) {
    results.push({
      type: 'product',
      id: p.id,
      label: p.productName,
      sublabel: [p.ndNumber, p.slug, p.status].filter(Boolean).join(' · '),
      href: `/products/${p.id}`,
    })
  }
  for (const o of orders) {
    results.push({
      type: 'order',
      id: o.id,
      label: o.orderNumber,
      sublabel: `${o.status} · ${o.grandTotal.toFixed(2)}`,
      href: `/ecommerce?order=${o.id}`,
    })
  }
  for (const c of customers) {
    results.push({
      type: 'customer',
      id: c.id,
      label: `${c.firstName} ${c.lastName}`.trim(),
      sublabel: [c.email, c.phone].filter(Boolean).join(' · '),
      href: `/ecommerce?customer=${c.id}`,
    })
  }
  for (const i of invoices) {
    results.push({
      type: 'invoice',
      id: i.id,
      label: i.invoiceNumber,
      sublabel: `${i.status} · ${i.amount.toFixed(2)}`,
      href: `/ecommerce?invoice=${i.id}`,
    })
  }
  for (const c of categories) {
    results.push({
      type: 'category',
      id: c.id,
      label: c.name,
      sublabel: c.slug,
      href: `/catalog?category=${c.id}`,
    })
  }
  for (const d of departments) {
    results.push({
      type: 'department',
      id: d.id,
      label: d.name,
      sublabel: d.slug,
      href: `/catalog?department=${d.id}`,
    })
  }

  const groups = {
    products: products.length,
    orders: orders.length,
    customers: customers.length,
    invoices: invoices.length,
    categories: categories.length,
    departments: departments.length,
  }

  return NextResponse.json({
    results,
    groups,
    total: results.length,
  })
}
