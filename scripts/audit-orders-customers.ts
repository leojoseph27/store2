import { db } from '../src/lib/db'

async function main() {
  // ===== PHASE 2: ORDER RELATIONSHIP AUDIT =====
  console.log('=== PHASE 2: ORDER RELATIONSHIP AUDIT ===')
  const orders = await db.order.findMany({
    include: {
      customer: true,
      items: true,
    },
    orderBy: { orderDate: 'desc' },
  })
  console.log(`Total orders: ${orders.length}`)

  let ordersValid = 0
  const noCustomer: string[] = []
  const noItems: string[] = []
  const totalMismatch: { orderNumber: string; expected: number; actual: number }[] = []

  for (const o of orders) {
    const hasCustomer = !!o.customer
    const hasItems = o.items.length > 0
    const expectedTotal = o.items.reduce((s, it) => s + it.lineTotal, 0)
    const totalMatches = Math.abs(expectedTotal + o.tax + o.shipping - o.discount - o.grandTotal) < 0.01
    if (hasCustomer && hasItems && totalMatches) ordersValid++
    if (!hasCustomer) noCustomer.push(o.orderNumber)
    if (!hasItems) noItems.push(o.orderNumber)
    if (!totalMatches) totalMismatch.push({ orderNumber: o.orderNumber, expected: Math.round((expectedTotal + o.tax + o.shipping - o.discount) * 1000) / 1000, actual: o.grandTotal })
  }

  console.log(`Valid orders (customer + items + totals match): ${ordersValid}`)
  console.log(`  Without customer: ${noCustomer.length}  ${noCustomer.slice(0, 5).join(', ')}`)
  console.log(`  Without items:     ${noItems.length}  ${noItems.slice(0, 5).join(', ')}`)
  console.log(`  Total mismatches:  ${totalMismatch.length}`)
  for (const m of totalMismatch.slice(0, 5)) {
    console.log(`    ${m.orderNumber}: expected=KWD ${m.expected} actual=KWD ${m.actual}`)
  }
  console.log('')

  // ===== PHASE 3: CUSTOMER RELATIONSHIP AUDIT =====
  console.log('=== PHASE 3: CUSTOMER RELATIONSHIP AUDIT ===')
  const customers = await db.customer.findMany({
    include: {
      orders: { include: { invoices: true, items: true } },
    },
  })
  console.log(`Total customers: ${customers.length}`)

  let customersValid = 0
  const custNoOrders: string[] = []
  const custBrokenOrderRefs: string[] = []
  const custBrokenInvoiceRefs: string[] = []

  for (const c of customers) {
    if (c.orders.length === 0) {
      // Customers with zero orders are fine (new signup) — not an error.
    }
    let ok = true
    for (const o of c.orders) {
      // Each order's invoices must reference back to this order
      for (const inv of o.invoices) {
        if (inv.orderId !== o.id) {
          custBrokenInvoiceRefs.push(`${c.email} → ${o.orderNumber} → ${inv.invoiceNumber}`)
          ok = false
        }
      }
      // Each order must have items
      if (o.items.length === 0) {
        custBrokenOrderRefs.push(`${c.email} → ${o.orderNumber}`)
        ok = false
      }
    }
    if (ok) customersValid++
  }

  console.log(`Valid customers: ${customersValid} / ${customers.length}`)
  console.log(`  Customers with 0 orders: ${customers.filter((c) => c.orders.length === 0).length}  (not an error — new signups)`)
  console.log(`  Broken order refs:    ${custBrokenOrderRefs.length}  ${custBrokenOrderRefs.slice(0, 3).join(', ')}`)
  console.log(`  Broken invoice refs:  ${custBrokenInvoiceRefs.length}  ${custBrokenInvoiceRefs.slice(0, 3).join(', ')}`)
  console.log('')

  // ===== PHASE 4: INVOICE INTEGRITY SUMMARY =====
  console.log('=== PHASE 4: INVOICE INTEGRITY (FULL) ===')
  const invoices = await db.invoice.findMany({
    include: { order: { include: { customer: true, items: true } } },
  })
  let invValid = 0
  const invOrphans: string[] = []
  for (const inv of invoices) {
    if (inv.order && inv.order.customer && inv.order.items.length > 0) invValid++
    else invOrphans.push(inv.invoiceNumber)
  }
  console.log(`Invoices valid:   ${invValid} / ${invoices.length}`)
  console.log(`Invoices orphaned: ${invOrphans.length}  ${invOrphans.slice(0, 10).join(', ') || '(none)'}`)
  console.log('')
  console.log('=== AUDIT COMPLETE ===')

  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
