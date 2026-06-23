// ============================================================================
// Phase 7-9 — KPI validation + completeness check + final audit
// ============================================================================
// Verifies that the dashboard and ecommerce KPIs reflect the seeded data
// accurately, that every product is complete (description, price, stock,
// category, image placeholder, slug), and prints a final audit report.
//
// Run with: bun run scripts/validate-production-seed.ts
// ============================================================================

import { db } from '../src/lib/db'

async function main() {
  console.log('=== PHASE 7-9 VALIDATION ===')
  console.log('')

  // -------------------------------------------------------------------
  // Pull raw aggregates from the DB (source of truth).
  // -------------------------------------------------------------------
  const [
    totalProducts,
    visibleProducts,
    hiddenProducts,
    lowStockProducts,
    outOfStockProducts,
    totalCustomers,
    totalOrders,
    totalInvoices,
    statusBreakdownRows,
    riskBreakdownRows,
    allProducts,
    orders,
    invoices,
  ] = await Promise.all([
    db.product.count(),
    db.product.count({ where: { isVisible: true } }),
    db.product.count({ where: { isVisible: false } }),
    db.product.count({ where: { totalWarehouses: { lte: db.product.fields.lowStockThreshold } } }),
    db.product.count({ where: { totalWarehouses: 0 } }),
    db.customer.count(),
    db.order.count(),
    db.invoice.count(),
    db.order.groupBy({ by: ['status'], _count: { _all: true }, _sum: { grandTotal: true } }),
    db.customer.groupBy({ by: ['riskLevel'], _count: { _all: true } }),
    db.product.findMany({ include: { department: { select: { name: true } }, category: { select: { name: true } }, images: { select: { imageUrl: true, isPrimary: true }, take: 1 } } }),
    db.order.findMany({ select: { status: true, grandTotal: true, orderDate: true, paymentStatus: true } }),
    db.invoice.findMany({ select: { amount: true, status: true } }),
  ])

  // -------------------------------------------------------------------
  // Phase 7 — KPI accuracy
  // -------------------------------------------------------------------
  console.log('--- PHASE 7: KPI ACCURACY ---')
  console.log('')
  console.log('Dashboard KPIs (DB-true):')
  console.log(`  Total Products:    ${totalProducts}`)
  console.log(`  Visible Products:  ${visibleProducts}`)
  console.log(`  Hidden Products:   ${hiddenProducts}`)
  console.log(`  Low Stock:         ${lowStockProducts}  (stock <= lowStockThreshold)`)
  console.log(`  Out of Stock:      ${outOfStockProducts}  (stock = 0)`)
  console.log('')

  // Ecommerce KPIs — derive today / this week / this month from orderDate.
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfWeek.getDate() - 6) // last 7 days incl today
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const ordersToday = orders.filter((o) => o.orderDate >= startOfToday && o.status !== 'cancelled')
  const ordersThisWeek = orders.filter((o) => o.orderDate >= startOfWeek && o.status !== 'cancelled')
  const revenueToday = ordersToday.reduce((s, o) => s + o.grandTotal, 0)
  const revenueThisMonth = orders.filter((o) => o.orderDate >= startOfMonth && o.status !== 'cancelled').reduce((s, o) => s + o.grandTotal, 0)
  const totalRevenue = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.grandTotal, 0)

  console.log('Ecommerce KPIs (DB-true):')
  console.log(`  Orders Today:        ${ordersToday.length}`)
  console.log(`  Orders This Week:    ${ordersThisWeek.length}`)
  console.log(`  Revenue Today:       KWD ${revenueToday.toFixed(3)}`)
  console.log(`  Revenue This Month:  KWD ${revenueThisMonth.toFixed(3)}`)
  console.log(`  Total Revenue:       KWD ${totalRevenue.toFixed(3)}`)
  console.log('')

  // Compare against /api/ecommerce/stats and /api/products/stats if available
  // (run via separate curl in shell — here we just assert the DB values).
  console.log('Status breakdown:')
  for (const r of statusBreakdownRows) {
    console.log(`  ${r.status.padEnd(20)} count=${r._count._all}  revenue=KWD ${(r._sum.grandTotal ?? 0).toFixed(3)}`)
  }
  console.log('')
  console.log('Risk distribution:')
  for (const r of riskBreakdownRows) {
    console.log(`  ${r.riskLevel.padEnd(10)} ${r._count._all}`)
  }
  console.log('')

  // -------------------------------------------------------------------
  // Phase 8 — Product completeness
  // -------------------------------------------------------------------
  console.log('--- PHASE 8: PRODUCT COMPLETENESS ---')
  console.log('')
  const requiredFields: (keyof typeof allProducts[number])[] = [
    'productName', 'productOverview', 'shortDescription', 'price',
    'totalWarehouses', 'departmentId', 'categoryId', 'slug', 'primaryImageUrl',
    'ndNumber', 'barcode', 'itemCode', 'madeIn', 'metaTitle', 'metaDescription',
  ]
  const incomplete: { sr: number | null; name: string; missing: string[] }[] = []
  for (const p of allProducts) {
    const missing: string[] = []
    for (const f of requiredFields) {
      const v = p[f]
      if (v === null || v === undefined || v === '') missing.push(f)
    }
    // Also check images array has at least one primary.
    if (!p.images.some((i) => i.isPrimary)) missing.push('primaryImage')
    if (missing.length > 0) incomplete.push({ sr: p.sr, name: p.productName, missing })
  }
  if (incomplete.length === 0) {
    console.log(`  All ${allProducts.length} products are COMPLETE.`)
    console.log(`  Every product has: description, price, stock, category, image placeholder, slug, ND number, barcode, item code, made-in, meta title, meta description.`)
  } else {
    console.log(`  INCOMPLETE PRODUCTS: ${incomplete.length}`)
    for (const i of incomplete) console.log(`    sr=${i.sr} ${i.name} — missing: ${i.missing.join(', ')}`)
  }
  console.log('')

  // Stock distribution
  console.log('Stock distribution:')
  const stockBuckets = { outOfStock: 0, low: 0, healthy: 0, overstocked: 0 }
  for (const p of allProducts) {
    if (p.totalWarehouses === 0) stockBuckets.outOfStock++
    else if (p.totalWarehouses <= p.lowStockThreshold) stockBuckets.low++
    else if (p.totalWarehouses >= 100) stockBuckets.overstocked++
    else stockBuckets.healthy++
  }
  console.log(`  Out of stock (0):        ${stockBuckets.outOfStock}`)
  console.log(`  Low (<= threshold):      ${stockBuckets.low}`)
  console.log(`  Healthy (1-99):          ${stockBuckets.healthy}`)
  console.log(`  Overstocked (>=100):     ${stockBuckets.overstocked}`)
  console.log('')

  // Department / category spread
  console.log('Department spread:')
  const deptSpread = new Map<string, number>()
  for (const p of allProducts) deptSpread.set(p.department?.name ?? 'Unassigned', (deptSpread.get(p.department?.name ?? 'Unassigned') ?? 0) + 1)
  for (const [d, c] of deptSpread) console.log(`  ${d.padEnd(28)} ${c}`)

  console.log('')
  console.log('Category spread:')
  const catSpread = new Map<string, number>()
  for (const p of allProducts) catSpread.set(`${p.department?.name} > ${p.category?.name}`, (catSpread.get(`${p.department?.name} > ${p.category?.name}`) ?? 0) + 1)
  for (const [c, n] of catSpread) console.log(`  ${c.padEnd(45)} ${n}`)

  // -------------------------------------------------------------------
  // Phase 9 — Final audit
  // -------------------------------------------------------------------
  console.log('')
  console.log('--- PHASE 9: FINAL AUDIT ---')
  console.log('')
  const nonCancelledOrders = orders.filter((o) => o.status !== 'cancelled')
  const avgOrderValue = nonCancelledOrders.length > 0
    ? nonCancelledOrders.reduce((s, o) => s + o.grandTotal, 0) / nonCancelledOrders.length
    : 0
  const paidInvoices = invoices.filter((i) => i.status === 'paid')
  const issuedInvoices = invoices.filter((i) => i.status === 'issued')
  const invoiceTotal = invoices.reduce((s, i) => s + i.amount, 0)

  console.log('Counts:')
  console.log(`  Products:              ${totalProducts}`)
  console.log(`  Customers:             ${totalCustomers}`)
  console.log(`  Orders:                ${totalOrders}`)
  console.log(`  Invoices:              ${totalInvoices}`)
  console.log('')
  console.log('Revenue:')
  console.log(`  Total Revenue (ex-cancelled):  KWD ${totalRevenue.toFixed(3)}`)
  console.log(`  Average Order Value:           KWD ${avgOrderValue.toFixed(3)}`)
  console.log(`  Invoice Total:                 KWD ${invoiceTotal.toFixed(3)}`)
  console.log(`    Paid:    ${paidInvoices.length}`)
  console.log(`    Issued:  ${issuedInvoices.length}`)
  console.log('')
  console.log('Risk distribution:')
  const riskMap = new Map(riskBreakdownRows.map((r) => [r.riskLevel, r._count._all]))
  console.log(`  Green (normal):   ${riskMap.get('green') ?? 0}`)
  console.log(`  Yellow (warning): ${riskMap.get('yellow') ?? 0}`)
  console.log(`  Red (high risk):  ${riskMap.get('red') ?? 0}`)
  console.log('')
  console.log('Stock distribution:')
  console.log(`  Out of stock (0):        ${stockBuckets.outOfStock}`)
  console.log(`  Low (<= threshold):      ${stockBuckets.low}`)
  console.log(`  Healthy:                 ${stockBuckets.healthy}`)
  console.log(`  Overstocked (>=100):     ${stockBuckets.overstocked}`)
  console.log('')
  console.log('=== VALIDATION COMPLETE ===')

  await db.$disconnect()
}

main().catch((e) => {
  console.error('Validation failed:', e)
  process.exit(1)
})
