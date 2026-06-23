// scripts/data-integrity.ts
//
// Verifies data integrity across all PIM entities.
// Run with: bun run scripts/data-integrity.ts
//
// Output: Summary with counts and issue details.

import { db } from '../src/lib/db'

let totalIssues = 0

async function main() {
  console.log('=== DATA INTEGRITY AUDIT ===\n')

  // ===== Products =====
  console.log('--- Products ---')
  const products = await db.product.findMany({ include: { department: true, category: true } })
  let productIssues = 0
  for (const p of products) {
    const issues: string[] = []
    if (!p.productName?.trim()) issues.push('blank name')
    if (!p.departmentId || !p.department) issues.push('department missing/broken')
    if (!p.categoryId || !p.category) issues.push('category missing/broken')
    if (p.price === null || Number.isNaN(p.price)) issues.push('NULL/NaN price')
    if (p.totalWarehouses === null || Number.isNaN(p.totalWarehouses)) issues.push('NULL/NaN stock')
    if (p.shuwaikhShowroom + p.shuwaikhBasement !== p.totalWarehouses) issues.push(`stock mismatch: ${p.shuwaikhShowroom}+${p.shuwaikhBasement}≠${p.totalWarehouses}`)
    if (p.isVisible === null) issues.push('NULL isVisible')
    if (issues.length > 0) {
      console.log(`  [PRODUCT] sr=${p.sr} "${p.productName}": ${issues.join(', ')}`)
      productIssues++
    }
  }
  console.log(`  Products: ${products.length} total, ${productIssues} issues\n`)
  totalIssues += productIssues

  // ===== Customers =====
  console.log('--- Customers ---')
  const customers = await db.customer.findMany({ include: { orders: { where: { status: { not: 'cancelled' } } } } })
  let customerIssues = 0
  for (const c of customers) {
    const issues: string[] = []
    if (!c.firstName?.trim() || !c.lastName?.trim()) issues.push('blank name')
    if (!c.phone?.trim()) issues.push('no phone')
    if (!['green', 'yellow', 'red'].includes(c.riskLevel)) issues.push(`invalid risk: ${c.riskLevel}`)
    const realOrders = c.orders.length
    const realSpend = c.orders.reduce((s, o) => s + o.grandTotal, 0)
    if (realOrders !== c.totalOrders) issues.push(`totalOrders: ${c.totalOrders}≠${realOrders}`)
    if (Math.abs(realSpend - c.totalSpend) > 0.01) issues.push(`totalSpend: ${c.totalSpend}≠${realSpend}`)
    if (Number.isNaN(c.totalSpend)) issues.push('NaN totalSpend')
    if (issues.length > 0) {
      console.log(`  [CUSTOMER] ${c.email}: ${issues.join(', ')}`)
      customerIssues++
    }
  }
  console.log(`  Customers: ${customers.length} total, ${customerIssues} issues\n`)
  totalIssues += customerIssues

  // ===== Orders =====
  console.log('--- Orders ---')
  const orders = await db.order.findMany({ include: { customer: true, items: true } })
  let orderIssues = 0
  for (const o of orders) {
    const issues: string[] = []
    if (!o.customerId || !o.customer) issues.push('customer missing/broken')
    if (o.items.length === 0) issues.push('no items')
    if (o.subtotal === null || Number.isNaN(o.subtotal)) issues.push('NULL/NaN subtotal')
    if (o.grandTotal === null || Number.isNaN(o.grandTotal)) issues.push('NULL/NaN grandTotal')
    if (!o.paymentStatus) issues.push('no paymentStatus')
    const computed = o.subtotal + o.tax + o.shipping - o.discount
    if (Math.abs(computed - o.grandTotal) > 0.01) issues.push(`total math: ${computed.toFixed(3)}≠${o.grandTotal}`)
    const lineSum = o.items.reduce((s, it) => s + it.lineTotal, 0)
    if (Math.abs(lineSum - o.subtotal) > 0.01) issues.push(`items sum: ${lineSum.toFixed(3)}≠${o.subtotal}`)
    if (issues.length > 0) {
      console.log(`  [ORDER] ${o.orderNumber}: ${issues.join(', ')}`)
      orderIssues++
    }
  }
  console.log(`  Orders: ${orders.length} total, ${orderIssues} issues\n`)
  totalIssues += orderIssues

  // ===== Invoices =====
  console.log('--- Invoices ---')
  const invoices = await db.invoice.findMany({ include: { order: { include: { customer: true, items: true } } } })
  let invoiceIssues = 0
  for (const inv of invoices) {
    const issues: string[] = []
    if (!inv.order) issues.push('NULL order')
    if (!inv.order?.customer) issues.push('NULL customer')
    if (!inv.order?.items?.length) issues.push('no items')
    if (inv.amount === null || Number.isNaN(inv.amount)) issues.push('NULL/NaN amount')
    if (inv.order && Math.abs(inv.amount - inv.order.grandTotal) > 0.01) issues.push(`amount: ${inv.amount}≠${inv.order.grandTotal}`)
    if (inv.order && !['shipped', 'delivered'].includes(inv.order.status)) issues.push(`status: ${inv.order.status}`)
    if (issues.length > 0) {
      console.log(`  [INVOICE] ${inv.invoiceNumber}: ${issues.join(', ')}`)
      invoiceIssues++
    }
  }
  console.log(`  Invoices: ${invoices.length} total, ${invoiceIssues} issues\n`)
  totalIssues += invoiceIssues

  // ===== Returns =====
  console.log('--- Returns ---')
  const returns = await db.return.findMany({ include: { order: true, customer: true, items: true } })
  let returnIssues = 0
  for (const r of returns) {
    const issues: string[] = []
    if (!r.order) issues.push('NULL order')
    if (!r.customer) issues.push('NULL customer')
    if (r.items.length === 0) issues.push('no items')
    if (!r.reason?.trim()) issues.push('no reason')
    if (issues.length > 0) {
      console.log(`  [RETURN] ${r.returnNumber}: ${issues.join(', ')}`)
      returnIssues++
    }
  }
  console.log(`  Returns: ${returns.length} total, ${returnIssues} issues\n`)
  totalIssues += returnIssues

  // ===== Refunds =====
  console.log('--- Refunds ---')
  const refunds = await db.refund.findMany({ include: { order: true, customer: true } })
  let refundIssues = 0
  for (const r of refunds) {
    const issues: string[] = []
    if (!r.order) issues.push('NULL order')
    if (!r.customer) issues.push('NULL customer')
    if (r.amount === null || Number.isNaN(r.amount)) issues.push('NULL/NaN amount')
    if (!r.reason?.trim()) issues.push('no reason')
    if (issues.length > 0) {
      console.log(`  [REFUND] ${r.refundNumber}: ${issues.join(', ')}`)
      refundIssues++
    }
  }
  console.log(`  Refunds: ${refunds.length} total, ${refundIssues} issues\n`)
  totalIssues += refundIssues

  // ===== Stock Consistency =====
  console.log('--- Stock Consistency ---')
  let stockMismatches = 0
  for (const p of products) {
    const invRows = await db.variantInventory.findMany({ where: { variant: { productId: p.id } }, include: { warehouse: { select: { code: true } } } })
    let showroom = 0, basement = 0
    for (const r of invRows) { if (r.warehouse.code === 'SHOWROOM') showroom = r.quantity; if (r.warehouse.code === 'BASEMENT') basement = r.quantity }
    if (showroom !== p.shuwaikhShowroom || basement !== p.shuwaikhBasement || showroom + basement !== p.totalWarehouses) {
      console.log(`  [STOCK] "${p.productName}": DB(s=${p.shuwaikhShowroom},b=${p.shuwaikhBasement},t=${p.totalWarehouses}) Inv(s=${showroom},b=${basement},t=${showroom+basement})`)
      stockMismatches++
    }
  }
  console.log(`  Stock mismatches: ${stockMismatches}\n`)
  totalIssues += stockMismatches

  // ===== Summary =====
  console.log('=== SUMMARY ===')
  console.log(`Products:  ${products.length} total, ${productIssues} issues`)
  console.log(`Customers: ${customers.length} total, ${customerIssues} issues`)
  console.log(`Orders:    ${orders.length} total, ${orderIssues} issues`)
  console.log(`Invoices:  ${invoices.length} total, ${invoiceIssues} issues`)
  console.log(`Returns:   ${returns.length} total, ${returnIssues} issues`)
  console.log(`Refunds:   ${refunds.length} total, ${refundIssues} issues`)
  console.log(`Stock:     ${stockMismatches} mismatches`)
  console.log(`\nTotal issues: ${totalIssues}`)
  if (totalIssues === 0) {
    console.log('✓ ALL DATA INTEGRITY CHECKS PASSED')
  } else {
    console.log('✗ DATA INTEGRITY ISSUES FOUND')
    process.exit(1)
  }

  await db.$disconnect()
}

main().catch((e) => {
  console.error('Audit failed:', e)
  process.exit(1)
})
