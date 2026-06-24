import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { normalizePhone } from '@/lib/phone'

export interface SearchResult {
  type:
    | 'product'
    | 'order'
    | 'customer'
    | 'invoice'
    | 'category'
    | 'department'
    | 'barcode'
    | 'nd-number'
    | 'item-code'
  id: string
  label: string
  sublabel?: string | null
  href: string
}

// GET /api/search?q=...
// Universal search across products, orders, customers, invoices, categories,
// departments, barcodes, ND numbers, and item codes.
//
// Returns:
//   results — flat array of every match (for backward compatibility)
//   groups  — object of ARRAYS keyed by scope (products, orders, customers,
//             invoices, categories, departments, barcodes, ndNumbers, itemCodes)
//   counts  — object of numeric counts per scope (for quick badges)
//   total   — total match count
//
// IMPORTANT: every group value MUST be an array (never null/undefined/number).
// The frontend spreads these arrays with `...groups[key]`; a non-iterable
// value crashes with "Spread syntax requires ...iterable to be a function".
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const q = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (q.length < 1) {
    return NextResponse.json({
      results: [],
      groups: {
        products: [],
        orders: [],
        customers: [],
        invoices: [],
        categories: [],
        departments: [],
        barcodes: [],
        ndNumbers: [],
        itemCodes: [],
      },
      counts: {
        products: 0,
        orders: 0,
        customers: 0,
        invoices: 0,
        categories: 0,
        departments: 0,
        barcodes: 0,
        ndNumbers: 0,
        itemCodes: 0,
      },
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
      select: { id: true, productName: true, ndNumber: true, barcode: true, itemCode: true, slug: true, status: true },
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

  // Build per-scope result arrays.
  const productResults: SearchResult[] = products.map((p) => ({
    type: 'product',
    id: p.id,
    label: p.productName,
    sublabel: [p.ndNumber, p.slug, p.status].filter(Boolean).join(' · '),
    href: `/products/${p.id}`,
  }))
  const orderResults: SearchResult[] = orders.map((o) => ({
    type: 'order',
    id: o.id,
    label: o.orderNumber,
    sublabel: `${o.status} · ${o.grandTotal.toFixed(2)}`,
    href: `/ecommerce?order=${o.id}`,
  }))
  const customerResults: SearchResult[] = customers.map((c) => ({
    type: 'customer',
    id: c.id,
    label: `${c.firstName} ${c.lastName}`.trim(),
    sublabel: [c.email, c.phone].filter(Boolean).join(' · '),
    href: `/ecommerce?customer=${c.id}`,
  }))
  const invoiceResults: SearchResult[] = invoices.map((i) => ({
    type: 'invoice',
    id: i.id,
    label: i.invoiceNumber,
    sublabel: `${i.status} · ${i.amount.toFixed(2)}`,
    href: `/ecommerce?invoice=${i.id}`,
  }))
  const categoryResults: SearchResult[] = categories.map((c) => ({
    type: 'category',
    id: c.id,
    label: c.name,
    sublabel: c.slug,
    href: `/catalog?category=${c.id}`,
  }))
  const departmentResults: SearchResult[] = departments.map((d) => ({
    type: 'department',
    id: d.id,
    label: d.name,
    sublabel: d.slug,
    href: `/catalog?department=${d.id}`,
  }))
  // Dedicated barcode / ND-number / item-code scopes — these point to the
  // parent product so selecting them opens the Product Editor.
  const barcodeResults: SearchResult[] = products
    .filter((p) => p.barcode && p.barcode.includes(q))
    .map((p) => ({
      type: 'barcode' as const,
      id: p.id,
      label: p.barcode!,
      sublabel: p.productName,
      href: `/products/${p.id}`,
    }))
  const ndNumberResults: SearchResult[] = products
    .filter((p) => p.ndNumber && p.ndNumber.includes(q))
    .map((p) => ({
      type: 'nd-number' as const,
      id: p.id,
      label: p.ndNumber!,
      sublabel: p.productName,
      href: `/products/${p.id}`,
    }))
  const itemCodeResults: SearchResult[] = products
    .filter((p) => p.itemCode && p.itemCode.includes(q))
    .map((p) => ({
      type: 'item-code' as const,
      id: p.id,
      label: p.itemCode!,
      sublabel: p.productName,
      href: `/products/${p.id}`,
    }))

  const groups = {
    products: productResults,
    orders: orderResults,
    customers: customerResults,
    invoices: invoiceResults,
    categories: categoryResults,
    departments: departmentResults,
    barcodes: barcodeResults,
    ndNumbers: ndNumberResults,
    itemCodes: itemCodeResults,
  }
  const counts = {
    products: productResults.length,
    orders: orderResults.length,
    customers: customerResults.length,
    invoices: invoiceResults.length,
    categories: categoryResults.length,
    departments: departmentResults.length,
    barcodes: barcodeResults.length,
    ndNumbers: ndNumberResults.length,
    itemCodes: itemCodeResults.length,
  }
  const results: SearchResult[] = [
    ...productResults,
    ...orderResults,
    ...customerResults,
    ...invoiceResults,
    ...categoryResults,
    ...departmentResults,
    ...barcodeResults,
    ...ndNumberResults,
    ...itemCodeResults,
  ]

  return NextResponse.json({
    results,
    groups,
    counts,
    total: results.length,
  })
}
