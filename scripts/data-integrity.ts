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

  // ===== Business Simulation Integrity Checks =====
  // These audits protect the three fixes from the Full Business Process Simulation at the
  // data level. The source-level (static) checks live in scripts/audit-workspace.ts.
  console.log('--- Return Validation (per order item) ---')
  // For each order item, the sum of returned quantities across NON-rejected returns for
  // THIS order must not exceed the original ordered quantity. This is the runtime
  // counterpart of the scoping fix — a global query would over-count and either block
  // legitimate returns OR (if validation were removed) allow over-returns in the data.
  let returnValidationIssues = 0
  for (const o of orders) {
    for (const oi of o.items) {
      // Returns referencing this line item by orderItemId (preferred match).
      const byItemId = await db.returnItem.aggregate({
        _sum: { quantity: true },
        where: {
          return: { orderId: o.id, status: { not: 'rejected' } },
          orderItemId: oi.id,
        },
      })
      // Returns referencing this line item by productId only (orderItemId is null),
      // still scoped to THIS order so we never count another order's returns.
      const byProductId = oi.productId
        ? await db.returnItem.aggregate({
            _sum: { quantity: true },
            where: {
              return: { orderId: o.id, status: { not: 'rejected' } },
              orderItemId: null,
              productId: oi.productId,
            },
          })
        : null
      const returned = (byItemId._sum.quantity ?? 0) + (byProductId?._sum.quantity ?? 0)
      if (returned > oi.quantity) {
        console.log(`  [RETURN-VALIDATION] ${o.orderNumber} item ${oi.id}: returned ${returned} > ordered ${oi.quantity}`)
        returnValidationIssues++
      }
    }
  }
  console.log(`  Return validation issues: ${returnValidationIssues}\n`)
  totalIssues += returnValidationIssues

  console.log('--- Refund Validation (amount vs order total) ---')
  let refundValidationIssues = 0
  // Per-refund: amount must be > 0 and <= the parent order's grandTotal.
  for (const r of refunds) {
    if (r.amount <= 0) {
      console.log(`  [REFUND-VALIDATION] ${r.refundNumber}: amount ${r.amount} <= 0`)
      refundValidationIssues++
    }
    if (r.order && r.amount > r.order.grandTotal) {
      console.log(`  [REFUND-VALIDATION] ${r.refundNumber}: amount ${r.amount} > order grandTotal ${r.order.grandTotal}`)
      refundValidationIssues++
    }
  }
  // Per-order: the sum of non-rejected refunds must not exceed the order grandTotal.
  const refundsByOrder = new Map<string, number>()
  for (const r of refunds) {
    if (r.status === 'rejected' || !r.orderId) continue
    refundsByOrder.set(r.orderId, (refundsByOrder.get(r.orderId) ?? 0) + r.amount)
  }
  for (const [orderId, sum] of refundsByOrder) {
    const order = orders.find((o) => o.id === orderId)
    if (order && sum > order.grandTotal + 0.01) {
      console.log(`  [REFUND-VALIDATION] ${order.orderNumber}: total refunded ${sum.toFixed(3)} > grandTotal ${order.grandTotal}`)
      refundValidationIssues++
    }
  }
  console.log(`  Refund validation issues: ${refundValidationIssues}\n`)
  totalIssues += refundValidationIssues

  console.log('--- Duplicate Return Numbers ---')
  // returnNumber has a unique constraint, but this audit catches any DB-level violation
  // (e.g. constraint accidentally dropped) and confirms the retry generator never
  // produced a collision that slipped through.
  let duplicateReturnNumbers = 0
  const allReturnNumbers = await db.return.findMany({ select: { returnNumber: true } })
  const returnNumberFreq = new Map<string, number>()
  for (const r of allReturnNumbers) {
    returnNumberFreq.set(r.returnNumber, (returnNumberFreq.get(r.returnNumber) ?? 0) + 1)
  }
  for (const [num, count] of returnNumberFreq) {
    if (count > 1) {
      console.log(`  [DUP-RETURN-NUMBER] ${num}: ${count} occurrences`)
      duplicateReturnNumbers++
    }
  }
  console.log(`  Duplicate return numbers: ${duplicateReturnNumbers}\n`)
  totalIssues += duplicateReturnNumbers

  console.log('--- Duplicate Refund Numbers ---')
  let duplicateRefundNumbers = 0
  const allRefundNumbers = await db.refund.findMany({ select: { refundNumber: true } })
  const refundNumberFreq = new Map<string, number>()
  for (const r of allRefundNumbers) {
    refundNumberFreq.set(r.refundNumber, (refundNumberFreq.get(r.refundNumber) ?? 0) + 1)
  }
  for (const [num, count] of refundNumberFreq) {
    if (count > 1) {
      console.log(`  [DUP-REFUND-NUMBER] ${num}: ${count} occurrences`)
      duplicateRefundNumbers++
    }
  }
  console.log(`  Duplicate refund numbers: ${duplicateRefundNumbers}\n`)
  totalIssues += duplicateRefundNumbers

  // ===== Summary =====
  console.log('=== SUMMARY ===')
  console.log(`Products:  ${products.length} total, ${productIssues} issues`)
  console.log(`Customers: ${customers.length} total, ${customerIssues} issues`)
  console.log(`Orders:    ${orders.length} total, ${orderIssues} issues`)
  console.log(`Invoices:  ${invoices.length} total, ${invoiceIssues} issues`)
  console.log(`Returns:   ${returns.length} total, ${returnIssues} issues`)
  console.log(`Refunds:   ${refunds.length} total, ${refundIssues} issues`)
  console.log(`Stock:     ${stockMismatches} mismatches`)
  console.log(`Return validation:   ${returnValidationIssues} issues`)
  console.log(`Refund validation:   ${refundValidationIssues} issues`)
  console.log(`Duplicate return #:  ${duplicateReturnNumbers}`)
  console.log(`Duplicate refund #:  ${duplicateRefundNumbers}`)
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
