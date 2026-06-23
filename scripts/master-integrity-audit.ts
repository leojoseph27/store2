import { db } from '../src/lib/db'

async function main() {
  let totalIssues = 0

  // ===== PHASE 1: DATA INTEGRITY =====
  console.log('=== PHASE 1: DATA INTEGRITY AUDIT ===\n')

  // --- Products ---
  console.log('--- Products ---')
  const products = await db.product.findMany({ include: { department: true, category: true } })
  let productIssues = 0
  for (const p of products) {
    const issues: string[] = []
    if (!p.productName || p.productName.trim() === '') issues.push('blank name')
    if (!p.departmentId) issues.push('no department')
    if (!p.categoryId) issues.push('no category')
    if (!p.department) issues.push('department relation broken')
    if (!p.category) issues.push('category relation broken')
    if (p.shuwaikhShowroom < 0) issues.push('negative showroom stock')
    if (p.shuwaikhBasement < 0) issues.push('negative basement stock')
    if (p.totalWarehouses < 0) issues.push('negative total stock')
    if (p.price !== null && (Number.isNaN(p.price) || p.price < 0)) issues.push('invalid price')
    if (typeof p.isVisible !== 'boolean') issues.push('isVisible not boolean')
    if (typeof p.isDiscontinued !== 'boolean') issues.push('isDiscontinued not boolean')
    // Stock math: showroom + basement = total
    if (p.shuwaikhShowroom + p.shuwaikhBasement !== p.totalWarehouses) {
      issues.push(`STOCK MISMATCH: showroom(${p.shuwaikhShowroom}) + basement(${p.shuwaikhBasement}) = ${p.shuwaikhShowroom + p.shuwaikhBasement} ≠ total(${p.totalWarehouses})`)
    }
    if (issues.length > 0) {
      console.log(`  ✗ sr=${p.sr} "${p.productName}": ${issues.join(', ')}`)
      productIssues++
    }
  }
  console.log(`Products: ${products.length} total, ${productIssues} issues\n`)
  totalIssues += productIssues

  // --- Customers ---
  console.log('--- Customers ---')
  const customers = await db.customer.findMany()
  let customerIssues = 0
  for (const c of customers) {
    const issues: string[] = []
    if (!c.firstName || c.firstName.trim() === '') issues.push('blank firstName')
    if (!c.lastName || c.lastName.trim() === '') issues.push('blank lastName')
    if (!c.email || c.email.trim() === '') issues.push('blank email')
    if (!c.phone || c.phone.trim() === '') issues.push('blank phone')
    if (!['green', 'yellow', 'red'].includes(c.riskLevel)) issues.push(`invalid riskLevel: ${c.riskLevel}`)
    if (c.totalSpend !== null && Number.isNaN(c.totalSpend)) issues.push('NaN totalSpend')
    if (issues.length > 0) {
      console.log(`  ✗ ${c.email}: ${issues.join(', ')}`)
      customerIssues++
    }
  }
  console.log(`Customers: ${customers.length} total, ${customerIssues} issues\n`)
  totalIssues += customerIssues

  // --- Orders ---
  console.log('--- Orders ---')
  const orders = await db.order.findMany({ include: { customer: true, items: true } })
  let orderIssues = 0
  for (const o of orders) {
    const issues: string[] = []
    if (!o.customerId) issues.push('NULL customerId')
    if (!o.customer) issues.push('customer relation broken')
    if (o.items.length === 0) issues.push('no order items')
    if (o.subtotal === null || o.subtotal === undefined) issues.push('NULL subtotal')
    if (o.grandTotal === null || o.grandTotal === undefined) issues.push('NULL grandTotal')
    if (!o.paymentStatus) issues.push('NULL paymentStatus')
    // Verify: subtotal + tax + shipping - discount = grandTotal
    const computed = o.subtotal + o.tax + o.shipping - o.discount
    if (Math.abs(computed - o.grandTotal) > 0.01) {
      issues.push(`TOTAL MATH: subtotal(${o.subtotal}) + tax(${o.tax}) + shipping(${o.shipping}) - discount(${o.discount}) = ${computed.toFixed(3)} ≠ grandTotal(${o.grandTotal})`)
    }
    // Verify subtotal = sum of line totals
    const lineSum = o.items.reduce((s, it) => s + it.lineTotal, 0)
    if (Math.abs(lineSum - o.subtotal) > 0.01) {
      issues.push(`LINE TOTAL MATH: sum of items(${lineSum.toFixed(3)}) ≠ subtotal(${o.subtotal})`)
    }
    if (Number.isNaN(o.grandTotal)) issues.push('NaN grandTotal')
    if (issues.length > 0) {
      console.log(`  ✗ ${o.orderNumber}: ${issues.join(', ')}`)
      orderIssues++
    }
  }
  console.log(`Orders: ${orders.length} total, ${orderIssues} issues\n`)
  totalIssues += orderIssues

  // --- Invoices ---
  console.log('--- Invoices ---')
  const invoices = await db.invoice.findMany({ include: { order: { include: { customer: true, items: true } } } })
  let invoiceIssues = 0
  for (const inv of invoices) {
    const issues: string[] = []
    if (!inv.order) issues.push('NULL order')
    if (!inv.order?.customer) issues.push('NULL customer (via order)')
    if (!inv.order?.items?.length) issues.push('no line items (via order)')
    if (inv.amount === null || inv.amount === undefined) issues.push('NULL amount')
    if (Number.isNaN(inv.amount)) issues.push('NaN amount')
    if (inv.order && Math.abs(inv.amount - inv.order.grandTotal) > 0.01) {
      issues.push(`AMOUNT MISMATCH: invoice(${inv.amount}) ≠ order grandTotal(${inv.order.grandTotal})`)
    }
    if (inv.order && !['shipped', 'delivered'].includes(inv.order.status)) {
      issues.push(`invoiced but order status="${inv.order.status}"`)
    }
    if (issues.length > 0) {
      console.log(`  ✗ ${inv.invoiceNumber}: ${issues.join(', ')}`)
      invoiceIssues++
    }
  }
  console.log(`Invoices: ${invoices.length} total, ${invoiceIssues} issues\n`)
  totalIssues += invoiceIssues

  // --- Returns ---
  console.log('--- Returns ---')
  const returns = await db.return.findMany({ include: { order: true, customer: true, items: true } })
  let returnIssues = 0
  for (const r of returns) {
    const issues: string[] = []
    if (!r.order) issues.push('NULL order')
    if (!r.customer) issues.push('NULL customer')
    if (r.items.length === 0) issues.push('no return items')
    if (!r.reason) issues.push('NULL reason')
    if (!['requested', 'approved', 'rejected', 'received', 'restocked'].includes(r.status)) {
      issues.push(`invalid status: ${r.status}`)
    }
    if (issues.length > 0) {
      console.log(`  ✗ ${r.returnNumber}: ${issues.join(', ')}`)
      returnIssues++
    }
  }
  console.log(`Returns: ${returns.length} total, ${returnIssues} issues\n`)
  totalIssues += returnIssues

  // --- Refunds ---
  console.log('--- Refunds ---')
  const refunds = await db.refund.findMany({ include: { order: true, customer: true } })
  let refundIssues = 0
  for (const r of refunds) {
    const issues: string[] = []
    if (!r.order) issues.push('NULL order')
    if (!r.customer) issues.push('NULL customer')
    if (r.amount === null || r.amount === undefined) issues.push('NULL amount')
    if (Number.isNaN(r.amount)) issues.push('NaN amount')
    if (!r.reason) issues.push('NULL reason')
    if (!['pending', 'approved', 'rejected', 'refunded'].includes(r.status)) {
      issues.push(`invalid status: ${r.status}`)
    }
    if (issues.length > 0) {
      console.log(`  ✗ ${r.refundNumber}: ${issues.join(', ')}`)
      refundIssues++
    }
  }
  console.log(`Refunds: ${refunds.length} total, ${refundIssues} issues\n`)
  totalIssues += refundIssues

  // ===== PHASE 5: STOCK INTEGRITY =====
  console.log('=== PHASE 5: STOCK INTEGRITY AUDIT ===\n')
  let stockMismatches = 0
  for (const p of products) {
    const expected = p.shuwaikhShowroom + p.shuwaikhBasement
    if (p.totalWarehouses !== expected) {
      console.log(`  ✗ sr=${p.sr} "${p.productName}": showroom(${p.shuwaikhShowroom}) + basement(${p.shuwaikhBasement}) = ${expected} ≠ total(${p.totalWarehouses})`)
      stockMismatches++
    }
  }
  // Also check VariantInventory consistency
  const variants = await db.productVariant.findMany({ include: { inventory: { include: { warehouse: true } }, product: { select: { shuwaikhShowroom: true, shuwaikhBasement: true, totalWarehouses: true } } } })
  let variantMismatches = 0
  for (const v of variants) {
    let showroomInv = 0, basementInv = 0
    for (const inv of v.inventory) {
      if (inv.warehouse.code === 'SHOWROOM') showroomInv = inv.quantity
      if (inv.warehouse.code === 'BASEMENT') basementInv = inv.quantity
    }
    const invTotal = showroomInv + basementInv
    if (invTotal !== v.product.totalWarehouses) {
      // Only flag if variant inventory doesn't match product columns
      variantMismatches++
    }
  }
  console.log(`Stock column mismatches (showroom+basement≠total): ${stockMismatches}`)
  console.log(`VariantInventory vs Product column mismatches: ${variantMismatches}`)
  console.log(`Stock integrity: ${stockMismatches === 0 && variantMismatches === 0 ? '✓ PASS' : '✗ FAIL'}\n`)
  totalIssues += stockMismatches + variantMismatches

  // ===== SUMMARY =====
  console.log('=== AUDIT SUMMARY ===')
  console.log(`Products:  ${products.length} checked, ${productIssues} issues`)
  console.log(`Customers: ${customers.length} checked, ${customerIssues} issues`)
  console.log(`Orders:    ${orders.length} checked, ${orderIssues} issues`)
  console.log(`Invoices:  ${invoices.length} checked, ${invoiceIssues} issues`)
  console.log(`Returns:   ${returns.length} checked, ${returnIssues} issues`)
  console.log(`Refunds:   ${refunds.length} checked, ${refundIssues} issues`)
  console.log(`Stock:     ${stockMismatches + variantMismatches} mismatches`)
  console.log(`\nTOTAL ISSUES: ${totalIssues}`)
  console.log(`RESULT: ${totalIssues === 0 ? '✓ ALL DATA INTEGRITY CHECKS PASSED' : '✗ ISSUES FOUND — SEE ABOVE'}`)

  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
