import { db } from '../src/lib/db'

async function main() {
  console.log('=== PHASE 1: DATA INTEGRITY AUDIT ===\n')

  // Products
  const [products, customers, orders, invoices, orderItems, invTxns] = await Promise.all([
    db.product.findMany({ include: { department: true, category: true, colors: true, materials: true, images: { take: 1 } } }),
    db.customer.findMany({ include: { orders: { select: { id: true, status: true, grandTotal: true } } } }),
    db.order.findMany({ include: { customer: true, items: true, invoices: true } }),
    db.invoice.findMany({ include: { order: { include: { customer: true, items: true } } } }),
    db.orderItem.findMany(),
    db.inventoryTransaction.findMany({ include: { product: true, variant: true, warehouse: true } }),
  ])

  console.log(`Counts: products=${products.length}, customers=${customers.length}, orders=${orders.length}, invoices=${invoices.length}, orderItems=${orderItems.length}, invTxns=${invTxns.length}`)

  // --- Product integrity ---
  let productIssues = 0
  for (const p of products) {
    const issues: string[] = []
    if (!p.departmentId) issues.push('no department')
    if (!p.categoryId) issues.push('no category')
    if (!p.slug) issues.push('no slug')
    if (p.price === null) issues.push('no price')
    if (p.shuwaikhShowroom + p.shuwaikhBasement !== p.totalWarehouses) issues.push(`stock mismatch: showroom(${p.shuwaikhShowroom})+basement(${p.shuwaikhBasement})≠total(${p.totalWarehouses})`)
    if (issues.length > 0) {
      console.log(`  [PRODUCT] sr=${p.sr} "${p.productName}": ${issues.join(', ')}`)
      productIssues++
    }
  }
  console.log(`Product issues: ${productIssues}\n`)

  // --- Order integrity ---
  let orderIssues = 0
  for (const o of orders) {
    const issues: string[] = []
    if (!o.customer) issues.push('NULL customer')
    if (o.items.length === 0) issues.push('no line items')
    const computedTotal = o.items.reduce((s, it) => s + it.lineTotal, 0) + o.tax + o.shipping - o.discount
    if (Math.abs(computedTotal - o.grandTotal) > 0.01) issues.push(`total mismatch: computed=${computedTotal.toFixed(3)} stored=${o.grandTotal}`)
    if (o.status === 'cancelled' && o.paymentStatus === 'paid') issues.push('cancelled but paid')
    if (issues.length > 0) {
      console.log(`  [ORDER] ${o.orderNumber}: ${issues.join(', ')}`)
      orderIssues++
    }
  }
  console.log(`Order issues: ${orderIssues}\n`)

  // --- Invoice integrity ---
  let invoiceIssues = 0
  for (const inv of invoices) {
    const issues: string[] = []
    if (!inv.order) issues.push('NULL order')
    if (!inv.order?.customer) issues.push('NULL customer (via order)')
    if (!inv.order?.items?.length) issues.push('no line items (via order)')
    if (inv.order && Math.abs(inv.amount - inv.order.grandTotal) > 0.01) issues.push(`amount mismatch: invoice=${inv.amount} order=${inv.order.grandTotal}`)
    // Only shipped/delivered should have invoices
    if (inv.order && !['shipped', 'delivered'].includes(inv.order.status)) issues.push(`invoiced but order status="${inv.order.status}"`)
    if (issues.length > 0) {
      console.log(`  [INVOICE] ${inv.invoiceNumber}: ${issues.join(', ')}`)
      invoiceIssues++
    }
  }
  console.log(`Invoice issues: ${invoiceIssues}\n`)

  // --- Customer integrity ---
  let customerIssues = 0
  for (const c of customers) {
    const issues: string[] = []
    // Recompute totalOrders + totalSpend from actual orders
    const realOrders = c.orders.filter((o) => o.status !== 'cancelled')
    const realSpend = realOrders.reduce((s, o) => s + o.grandTotal, 0)
    if (realOrders.length !== c.totalOrders) issues.push(`totalOrders mismatch: stored=${c.totalOrders} actual=${realOrders.length}`)
    if (Math.abs(realSpend - c.totalSpend) > 0.01) issues.push(`totalSpend mismatch: stored=${c.totalSpend.toFixed(3)} actual=${realSpend.toFixed(3)}`)
    if (issues.length > 0) {
      console.log(`  [CUSTOMER] ${c.email}: ${issues.join(', ')}`)
      customerIssues++
    }
  }
  console.log(`Customer issues: ${customerIssues}\n`)

  // --- Inventory transaction integrity ---
  let invIssues = 0
  for (const t of invTxns) {
    const issues: string[] = []
    if (!t.productId && !t.variantId) issues.push('no product/variant')
    if (t.quantityBefore + t.quantityChanged !== t.quantityAfter) issues.push(`quantity math: ${t.quantityBefore}+${t.quantityChanged}≠${t.quantityAfter}`)
    if (issues.length > 0) {
      console.log(`  [INV_TXN] ${t.id.substring(0,8)} type=${t.type}: ${issues.join(', ')}`)
      invIssues++
    }
  }
  console.log(`Inventory txn issues: ${invIssues}\n`)

  console.log('=== PHASE 1 COMPLETE ===\n')
  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
