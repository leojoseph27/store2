import { db } from '../src/lib/db'

const REASONS = [
  'Damaged in transit',
  'Wrong item received',
  'Customer changed mind',
  'Defective product',
  'Transport damage — packaging crushed',
  'Item not as described',
  'Missing accessories',
  'Size mismatch',
]

const CONDITIONS = ['new', 'opened', 'damaged', 'defective'] as const
const REFUND_METHODS = ['knet_reversal', 'bank_transfer', 'cash', 'store_credit']
const REFUND_REASONS = [
  'Refund for returned damaged item',
  'Partial refund — customer dissatisfied',
  'Full refund — order cancelled after delivery',
  'Refund for defective product',
  'Price adjustment refund',
]

async function main() {
  console.log('=== SEEDING RETURNS & REFUNDS ===\n')

  // Get delivered orders with items
  const deliveredOrders = await db.order.findMany({
    where: { status: 'delivered' },
    include: { customer: true, items: { include: { product: true } }, invoices: true },
    orderBy: { orderDate: 'desc' },
    take: 18,
  })

  if (deliveredOrders.length < 15) {
    console.log('ERROR: Need at least 15 delivered orders, found', deliveredOrders.length)
    process.exit(1)
  }

  let returnSeq = 1
  let refundSeq = 1
  const now = new Date()

  // Track stock before for verification
  const stockBefore = new Map<string, number>()

  // ===== RETURNS =====
  console.log('--- Creating 18 Returns ---\n')

  const returnSpecs = [
    // 5 Requested
    { status: 'requested', count: 5 },
    // 5 Approved
    { status: 'approved', count: 5 },
    // 5 Received (will restock)
    { status: 'received', count: 5 },
    // 3 Rejected
    { status: 'rejected', count: 3 },
  ]

  let returnIdx = 0
  for (const spec of returnSpecs) {
    for (let i = 0; i < spec.count; i++) {
      const order = deliveredOrders[returnIdx]
      if (!order) { console.log('WARNING: Ran out of orders at return', returnIdx); break }
      returnIdx++

      // Pick first item from the order
      const item = order.items[0]
      if (!item || !item.productId) { console.log('WARNING: No suitable item for order', order.orderNumber); continue }

      // Return qty (1-3, never more than ordered)
      const returnQty = Math.min(Math.floor(Math.random() * 3) + 1, item.quantity)
      const reason = REASONS[returnIdx % REASONS.length]
      const condition = spec.status === 'received'
        ? (i < 3 ? 'new' : 'opened') // most received items are sellable
        : CONDITIONS[returnIdx % CONDITIONS.length]

      // Generate return number
      const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
      const returnNumber = `RET-${datePart}-${String(returnSeq).padStart(4, '0')}`
      returnSeq++

      // Set dates based on status
      const requestedAt = new Date(now)
      requestedAt.setDate(requestedAt.getDate() - (10 - i))
      const approvedAt = spec.status !== 'requested' ? new Date(requestedAt.getTime() + 86400000) : null
      const receivedAt = spec.status === 'received' ? new Date(requestedAt.getTime() + 2 * 86400000) : null
      const rejectedAt = spec.status === 'rejected' ? new Date(requestedAt.getTime() + 86400000) : null

      // For received returns, record stock before
      if (spec.status === 'received' && item.product) {
        stockBefore.set(item.productId, item.product.totalWarehouses)
      }

      const ret = await db.return.create({
        data: {
          returnNumber,
          orderId: order.id,
          customerId: order.customerId,
          status: spec.status,
          reason,
          notes: condition === 'damaged' ? 'Item arrived with visible damage. Customer provided photos.' : condition === 'defective' ? 'Product does not function as expected.' : undefined,
          requestedBy: 'admin@pim.local',
          requestedAt,
          approvedBy: approvedAt ? 'admin@pim.local' : null,
          approvedAt,
          receivedBy: receivedAt ? 'admin@pim.local' : null,
          receivedAt,
          rejectedBy: rejectedAt ? 'admin@pim.local' : null,
          rejectedAt,
          rejectionReason: rejectedAt ? 'Return request denied — item outside return window.' : null,
          items: {
            create: [{
              orderItemId: item.id,
              productId: item.productId,
              productName: item.productName,
              quantity: returnQty,
              condition,
              restocked: spec.status === 'received' && (condition === 'new' || condition === 'opened'),
            }],
          },
        },
      })

      // For received returns with sellable items, restock
      if (spec.status === 'received' && (condition === 'new' || condition === 'opened')) {
        const product = item.product!
        const variant = await db.productVariant.findFirst({ where: { productId: product.id } })
        const showroomWh = await db.warehouse.findFirst({ where: { code: 'SHOWROOM' } })

        if (variant && showroomWh) {
          const inv = await db.variantInventory.findUnique({
            where: { variantId_warehouseId: { variantId: variant.id, warehouseId: showroomWh.id } },
          })
          const before = inv?.quantity ?? 0
          const after = before + returnQty

          await db.inventoryTransaction.create({
            data: {
              productId: product.id,
              variantId: variant.id,
              warehouseId: showroomWh.id,
              type: 'return',
              quantityBefore: before,
              quantityChanged: returnQty,
              quantityAfter: after,
              reason: `Return ${returnNumber} received — restock`,
              referenceNumber: returnNumber,
              notes: `Condition: ${condition}`,
              user: 'admin@pim.local',
              createdAt: receivedAt!,
            },
          })

          await db.variantInventory.upsert({
            where: { variantId_warehouseId: { variantId: variant.id, warehouseId: showroomWh.id } },
            create: { variantId: variant.id, warehouseId: showroomWh.id, quantity: after },
            update: { quantity: after },
          })

          await db.product.update({
            where: { id: product.id },
            data: {
              shuwaikhShowroom: { increment: returnQty },
              totalWarehouses: { increment: returnQty },
            },
          })

          const newStock = await db.product.findUnique({ where: { id: product.id }, select: { totalWarehouses: true } })
          console.log(`  ✓ RET ${returnNumber} | ${spec.status} | ${order.orderNumber} | ${order.customer.firstName} ${order.customer.lastName} | ${item.productName} x${returnQty} (${condition}) | stock: ${stockBefore.get(item.productId)}→${newStock?.totalWarehouses}`)
        }
      } else {
        console.log(`  ✓ RET ${returnNumber} | ${spec.status} | ${order.orderNumber} | ${order.customer.firstName} ${order.customer.lastName} | ${item.productName} x${returnQty} (${condition})`)
      }

      // Create refund for received/approved returns
      if (spec.status === 'received' || spec.status === 'approved') {
        const refundStatus = spec.status === 'received' ? 'refunded' : 'approved'
        const refundNumber = `REF-${datePart}-${String(refundSeq).padStart(4, '0')}`
        refundSeq++

        const refundAmount = Math.round((item.unitPrice * returnQty) * 1000) / 1000
        const method = REFUND_METHODS[refundSeq % REFUND_METHODS.length]
        const refundReason = REFUND_REASONS[returnIdx % REFUND_REASONS.length]

        const refundedAt = refundStatus === 'refunded' ? new Date(receivedAt?.getTime() ?? now.getTime()) : null
        const approvedAtRefund = refundStatus !== 'pending' ? new Date(requestedAt.getTime() + 86400000) : null

        // Find invoice for this order
        const invoice = order.invoices[0]

        const refund = await db.refund.create({
          data: {
            refundNumber,
            orderId: order.id,
            invoiceId: invoice?.id ?? null,
            customerId: order.customerId,
            amount: refundAmount,
            status: refundStatus,
            reason: refundReason,
            method: refundStatus === 'refunded' ? method : null,
            notes: `Linked to return ${returnNumber}`,
            requestedBy: 'admin@pim.local',
            requestedAt,
            approvedBy: approvedAtRefund ? 'admin@pim.local' : null,
            approvedAt: approvedAtRefund,
            refundedBy: refundedAt ? 'admin@pim.local' : null,
            refundedAt,
          },
        })

        // If refunded, update invoice + order payment status
        if (refundStatus === 'refunded' && invoice) {
          await db.invoice.update({ where: { id: invoice.id }, data: { status: 'refunded' } })
          await db.order.update({ where: { id: order.id }, data: { paymentStatus: 'refunded' } })
        }

        console.log(`    ↳ REF ${refundNumber} | ${refundStatus} | ${method} | KWD ${refundAmount}`)
      }
    }
  }

  // ===== ADDITIONAL REFUNDS (standalone, not linked to returns) =====
  console.log('\n--- Creating additional standalone Refunds ---\n')

  // 5 Pending refunds
  for (let i = 0; i < 5; i++) {
    const order = deliveredOrders[returnIdx]
    if (!order) break
    returnIdx++

    const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    const refundNumber = `REF-${datePart}-${String(refundSeq).padStart(4, '0')}`
    refundSeq++

    const item = order.items[0]
    const amount = Math.round((item?.unitPrice ?? 10) * 1000) / 1000

    await db.refund.create({
      data: {
        refundNumber,
        orderId: order.id,
        invoiceId: order.invoices[0]?.id ?? null,
        customerId: order.customerId,
        amount,
        status: 'pending',
        reason: REFUND_REASONS[i % REFUND_REASONS.length],
        requestedBy: 'admin@pim.local',
        requestedAt: new Date(now.getTime() - i * 3600000),
      },
    })
    console.log(`  ✓ REF ${refundNumber} | pending | ${order.orderNumber} | ${order.customer.firstName} ${order.customer.lastName} | KWD ${amount}`)
  }

  // 3 Rejected refunds
  for (let i = 0; i < 3; i++) {
    const order = deliveredOrders[returnIdx]
    if (!order) break
    returnIdx++

    const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    const refundNumber = `REF-${datePart}-${String(refundSeq).padStart(4, '0')}`
    refundSeq++

    const item = order.items[0]
    const amount = Math.round((item?.unitPrice ?? 10) * 1000) / 1000

    const requestedAt = new Date(now.getTime() - (i + 5) * 3600000)
    const rejectedAt = new Date(requestedAt.getTime() + 86400000)

    await db.refund.create({
      data: {
        refundNumber,
        orderId: order.id,
        invoiceId: order.invoices[0]?.id ?? null,
        customerId: order.customerId,
        amount,
        status: 'rejected',
        reason: REFUND_REASONS[i % REFUND_REASONS.length],
        requestedBy: 'admin@pim.local',
        requestedAt,
        rejectedBy: 'admin@pim.local',
        rejectedAt,
        rejectionReason: 'Refund denied — item was delivered in good condition per courier records.',
      },
    })
    console.log(`  ✓ REF ${refundNumber} | rejected | ${order.orderNumber} | ${order.customer.firstName} ${order.customer.lastName} | KWD ${amount}`)
  }

  // ===== CUSTOMER RISK UPDATES =====
  console.log('\n--- Updating Customer Risk Levels ---\n')

  // Find customers with multiple returns — set to yellow
  const customersWithReturns = await db.return.groupBy({
    by: ['customerId'],
    _count: { _all: true },
    having: { id: { _count: { gte: 2 } } },
  })

  for (const c of customersWithReturns) {
    const customer = await db.customer.findUnique({ where: { id: c.customerId } })
    if (customer && customer.riskLevel === 'green') {
      await db.customer.update({
        where: { id: c.customerId },
        data: {
          riskLevel: 'yellow',
          riskReason: 'Multiple returns detected',
          riskEvidence: `${c._count._all} returns filed`,
          riskNotes: 'Customer has filed multiple returns. Monitor future orders.',
          riskFlaggedBy: 'system@pim.local',
          riskFlaggedAt: new Date(),
        },
      })
      console.log(`  ⚠ ${customer.firstName} ${customer.lastName} → YELLOW (${c._count._all} returns)`)
    }
  }

  // Find one customer with the most returns+refunds — set to red
  const customersWithRefunds = await db.refund.groupBy({
    by: ['customerId'],
    _count: { _all: true },
  })

  // Combine returns + refunds counts
  const combinedRisk = new Map<string, number>()
  for (const c of customersWithReturns) {
    combinedRisk.set(c.customerId, (combinedRisk.get(c.customerId) ?? 0) + c._count._all)
  }
  for (const c of customersWithRefunds) {
    combinedRisk.set(c.customerId, (combinedRisk.get(c.customerId) ?? 0) + c._count._all)
  }

  // Find the customer with highest combined count (that's not already red)
  let maxCount = 0
  let maxCustomerId: string | null = null
  for (const [customerId, count] of combinedRisk) {
    if (count > maxCount) {
      const customer = await db.customer.findUnique({ where: { id: customerId } })
      if (customer && customer.riskLevel !== 'red') {
        maxCount = count
        maxCustomerId = customerId
      }
    }
  }

  if (maxCustomerId && maxCount >= 3) {
    const customer = await db.customer.findUnique({ where: { id: maxCustomerId } })
    await db.customer.update({
      where: { id: maxCustomerId },
      data: {
        riskLevel: 'red',
        riskReason: 'Excessive returns and refunds',
        riskEvidence: `${maxCount} returns+refunds combined`,
        riskNotes: 'Customer has excessive return/refund activity. Require manager approval for all future orders.',
        riskFlaggedBy: 'system@pim.local',
        riskFlaggedAt: new Date(),
      },
    })
    console.log(`  ⚠ ${customer?.firstName} ${customer?.lastName} → RED (${maxCount} returns+refunds combined)`)
  }

  // ===== FINAL COUNTS =====
  console.log('\n=== FINAL COUNTS ===\n')
  const [retCount, refCount] = await Promise.all([db.return.count(), db.refund.count()])
  const retByStatus = await db.return.groupBy({ by: ['status'], _count: { _all: true } })
  const refByStatus = await db.refund.groupBy({ by: ['status'], _count: { _all: true } })

  console.log(`Returns: ${retCount}`)
  for (const s of retByStatus) console.log(`  ${s.status}: ${s._count._all}`)
  console.log(`Refunds: ${refCount}`)
  for (const s of refByStatus) console.log(`  ${s.status}: ${s._count._all}`)

  // Verify stock consistency
  const products = await db.product.findMany({ select: { id: true, shuwaikhShowroom: true, shuwaikhBasement: true, totalWarehouses: true } })
  let mismatches = 0
  for (const p of products) {
    if (p.shuwaikhShowroom + p.shuwaikhBasement !== p.totalWarehouses) {
      console.log(`  STOCK MISMATCH: ${p.id} — s=${p.shuwaikhShowroom} b=${p.shuwaikhBasement} t=${p.totalWarehouses}`)
      mismatches++
    }
  }
  console.log(`\nStock mismatches: ${mismatches}`)

  await db.$disconnect()
}

main().catch((e) => { console.error('Seed failed:', e); process.exit(1) })
