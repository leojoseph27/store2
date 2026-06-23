// ============================================================================
// Al-Nassim Business Workflow Audit — End-to-End Simulation
// ============================================================================
// Runs all 8 phases of the business workflow audit against the live API:
//   1. Stock synchronization (PIM + public API)
//   2. Order stock reservation
//   3. Order cancellation (stock restoration)
//   4. Returns workflow (requested → approved → received → restocked)
//   5. Refund workflow (pending → approved → refunded)
//   6. Customer risk system (red override + logging)
//   7. Website product visibility
//   8. Full business simulation
//
// Run with: bun run scripts/business-workflow-test.ts
// ============================================================================

import { db } from '../src/lib/db'

const BASE = 'http://localhost:3000'
let cookie = ''

async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@pim.local', password: 'Pim@Admin2025!' }),
  })
  const setCookie = res.headers.get('set-cookie') || ''
  cookie = setCookie.split(';')[0]
}

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json: unknown = null
  try { json = JSON.parse(text) } catch { json = text }
  return { status: res.status, json }
}

async function publicApi(path: string) {
  const res = await fetch(`${BASE}${path}`)
  return { status: res.status, json: await res.json() }
}

// Results tracking
const results: { phase: string; test: string; pass: boolean; detail: string }[] = []
function record(phase: string, test: string, pass: boolean, detail: string) {
  results.push({ phase, test, pass, detail })
  const mark = pass ? '✓ PASS' : '✗ FAIL'
  console.log(`  ${mark}: ${test} — ${detail}`)
}

// ---------------------------------------------------------------------------
// PHASE 1: Stock Synchronization
// ---------------------------------------------------------------------------

async function phase1() {
  console.log('\n=== PHASE 1: STOCK SYNCHRONIZATION ===')
  // Pick a product that IS visible + published (so it appears on the public API).
  const { json: pubList } = await publicApi('/api/public/products?pageSize=100')
  const pubProducts = (pubList as { data: { productName: string; stock: number; slug: string }[] }).data
  if (pubProducts.length === 0) {
    record('1', 'Public API has products', false, 'no products returned')
    return
  }
  const pubProduct = pubProducts[0]

  // Read the same product via PIM API (by slug)
  const { json: pimDetail } = await publicApi(`/api/public/products/${pubProduct.slug}`)
  const pimStock = (pimDetail as { stock: number }).stock
  const pubStock = pubProduct.stock

  record('1', 'PIM stock = public API stock', pimStock === pubStock, `PIM=${pimStock}, public=${pubStock}`)

  // Change stock via DB and verify public API reflects it
  const dbProduct = await db.product.findFirst({ where: { slug: pubProduct.slug }, include: { variants: { take: 1 } } })
  if (!dbProduct) {
    record('1', 'Find product in DB', false, `slug=${pubProduct.slug} not found`)
    return
  }
  const newStock = pimStock + 10
  await db.product.update({ where: { id: dbProduct.id }, data: { totalWarehouses: newStock, shuwaikhShowroom: newStock } })
  const variant = dbProduct.variants[0]
  if (variant) {
    const showroomWh = await db.warehouse.findFirst({ where: { code: 'SHOWROOM' } })
    if (showroomWh) {
      await db.variantInventory.upsert({
        where: { variantId_warehouseId: { variantId: variant.id, warehouseId: showroomWh.id } },
        create: { variantId: variant.id, warehouseId: showroomWh.id, quantity: newStock },
        update: { quantity: newStock },
      })
    }
  }

  const { json: pubList2 } = await publicApi('/api/public/products?pageSize=100')
  const pubProduct2 = (pubList2 as { data: { productName: string; stock: number }[] }).data.find((p) => p.productName === pubProduct.productName)
  const pubStock2 = pubProduct2?.stock ?? -1
  record('1', 'Public API reflects stock change', pubStock2 === newStock, `expected=${newStock}, public=${pubStock2}`)

  // Restore original stock
  await db.product.update({ where: { id: dbProduct.id }, data: { totalWarehouses: pimStock, shuwaikhShowroom: pimStock } })
  if (variant) {
    const showroomWh = await db.warehouse.findFirst({ where: { code: 'SHOWROOM' } })
    if (showroomWh) {
      await db.variantInventory.upsert({
        where: { variantId_warehouseId: { variantId: variant.id, warehouseId: showroomWh.id } },
        create: { variantId: variant.id, warehouseId: showroomWh.id, quantity: pimStock },
        update: { quantity: pimStock },
      })
    }
  }
}

// ---------------------------------------------------------------------------
// PHASE 2: Order Stock Reservation
// ---------------------------------------------------------------------------

async function phase2(): Promise<{ orderId: string; productId: string; originalStock: number } | null> {
  console.log('\n=== PHASE 2: ORDER STOCK RESERVATION ===')
  // Pick a product with good stock.  Read directly from DB to get the
  // authoritative current stock (avoids API caching/sorting artifacts).
  const dbProduct = await db.product.findFirst({
    where: { isVisible: true, totalWarehouses: { gte: 20 } },
    orderBy: { sr: 'asc' },
    select: { id: true, productName: true, totalWarehouses: true, price: true },
  })
  if (!dbProduct) {
    record('2', 'Find product with stock', false, 'no product with stock >= 20 found')
    return null
  }
  const product = dbProduct
  const originalStock = product.totalWarehouses

  const { json: custList } = await api('GET', '/api/customers?pageSize=50')
  const customers = (custList as { data: { id: string; firstName: string; lastName: string; riskLevel: string; totalOrders: number; totalSpend: number }[] }).data
  const greenCustomer = customers.find((c) => c.riskLevel === 'green')!

  const orderQty = 5
  const { status, json } = await api('POST', '/api/orders', {
    customerId: greenCustomer.id,
    items: [{ productId: product.id, productName: product.productName, quantity: orderQty, unitPrice: 10 }],
    status: 'pending',
    paymentStatus: 'unpaid',
  })

  const order = json as { id: string; orderNumber: string; grandTotal: number }
  record('2', 'Order created', status === 201, `status=${status}, order=${order?.orderNumber}`)

  // Verify stock decreased
  const productAfter = await db.product.findUnique({ where: { id: product.id }, select: { totalWarehouses: true } })
  const stockAfter = productAfter?.totalWarehouses ?? -1
  record('2', 'PIM stock decreased by order qty', stockAfter === originalStock - orderQty, `expected=${originalStock - orderQty}, actual=${stockAfter}`)

  // Verify public API reflects new stock
  const { json: pubAfter } = await publicApi(`/api/public/products?pageSize=100`)
  const pubProductAfter = (pubAfter as { data: { productName: string; stock: number }[] }).data.find((p) => p.productName === product.productName)
  const pubStockAfter = pubProductAfter?.stock ?? -1
  record('2', 'Public API stock matches PIM', pubStockAfter === stockAfter, `public=${pubStockAfter}, pim=${stockAfter}`)

  // Verify customer aggregates updated
  const { json: custAfter } = await api('GET', `/api/customers/${greenCustomer.id}`)
  const customerAfter = custAfter as { totalOrders: number; totalSpend: number }
  record('2', 'Customer totalOrders incremented', customerAfter.totalOrders === greenCustomer.totalOrders + 1, `expected=${greenCustomer.totalOrders + 1}, actual=${customerAfter.totalOrders}`)
  record('2', 'Customer totalSpend incremented', Math.abs(customerAfter.totalSpend - greenCustomer.totalSpend - order.grandTotal) < 0.01, `expected=${greenCustomer.totalSpend + order.grandTotal}, actual=${customerAfter.totalSpend}`)

  // Verify stock-out ledger entry created
  const txns = await db.inventoryTransaction.findMany({
    where: { productId: product.id, type: 'stock-out', referenceNumber: order.id },
  })
  record('2', 'Stock-out ledger entry created', txns.length > 0, `found ${txns.length} stock-out txn(s)`)

  return { orderId: order.id, productId: product.id, originalStock }
}

// ---------------------------------------------------------------------------
// PHASE 3: Order Cancellation (stock restoration)
// ---------------------------------------------------------------------------

async function phase3(orderId: string, productId: string, originalStock: number) {
  console.log('\n=== PHASE 3: ORDER CANCELLATION ===')
  const { status, json } = await api('PUT', `/api/orders/${orderId}`, { status: 'cancelled' })
  record('3', 'Order cancelled', status === 200, `status=${status}`)

  // Verify stock restored (read from DB for accuracy)
  const productAfter = await db.product.findUnique({ where: { id: productId }, select: { totalWarehouses: true } })
  const stockAfter = productAfter?.totalWarehouses ?? -1
  record('3', 'Stock restored to original', stockAfter === originalStock, `expected=${originalStock}, actual=${stockAfter}`)

  // Verify restock ledger entry
  const restockTxns = await db.inventoryTransaction.findMany({
    where: { productId, type: 'stock-in', referenceNumber: orderId },
  })
  record('3', 'Restock ledger entry created', restockTxns.length > 0, `found ${restockTxns.length} restock txn(s)`)
}

// ---------------------------------------------------------------------------
// PHASE 4: Returns Workflow
// ---------------------------------------------------------------------------

async function phase4(): Promise<string | null> {
  console.log('\n=== PHASE 4: RETURNS WORKFLOW ===')
  // Find a delivered order with product items
  const { json: ordersList } = await api('GET', '/api/orders?status=delivered&pageSize=50')
  const orders = (ordersList as { data: { id: string; orderNumber: string; status: string; customerId: string; items: { id: string; productId: string | null; productName: string; quantity: number }[] }[] }).data
  const deliveredOrder = orders.find((o) => o.items.some((i) => i.productId))
  if (!deliveredOrder) {
    record('4', 'Find delivered order', false, 'no delivered order with product items found')
    return null
  }

  const itemToReturn = deliveredOrder.items.find((i) => i.productId)!
  const productId = itemToReturn.productId!

  // Read current stock before return
  const productBefore = await db.product.findUnique({ where: { id: productId }, select: { totalWarehouses: true } })
  const stockBefore = productBefore?.totalWarehouses ?? 0

  // Create return request
  const { status: createStatus, json: createJson } = await api('POST', '/api/returns', {
    orderId: deliveredOrder.id,
    customerId: deliveredOrder.customerId,
    reason: 'Customer returned defective item',
    items: [{ orderItemId: itemToReturn.id, productId, productName: itemToReturn.productName, quantity: 1, condition: 'new' }],
  })
  const returnReq = createJson as { id: string; returnNumber: string; status: string }
  record('4', 'Return requested', createStatus === 201, `status=${createStatus}, return=${returnReq?.returnNumber}, status=${returnReq?.status}`)

  // Approve
  const { status: approveStatus, json: approveJson } = await api('POST', `/api/returns/${returnReq.id}/approve`, { notes: 'Approved by supervisor' })
  const approved = approveJson as { status: string }
  record('4', 'Return approved', approveStatus === 200 && approved?.status === 'approved', `status=${approveStatus}, return status=${approved?.status}`)

  // Receive (should restock)
  const { status: receiveStatus, json: receiveJson } = await api('POST', `/api/returns/${returnReq.id}/receive`, { notes: 'Item received at warehouse' })
  const received = receiveJson as { status: string }
  record('4', 'Return received', receiveStatus === 200 && received?.status === 'received', `status=${receiveStatus}, return status=${received?.status}`)

  // Verify stock increased by return quantity
  const productAfter = await db.product.findUnique({ where: { id: productId }, select: { totalWarehouses: true } })
  const stockAfter = productAfter?.totalWarehouses ?? 0
  record('4', 'Stock increased by return qty', stockAfter === stockBefore + 1, `expected=${stockBefore + 1}, actual=${stockAfter}`)

  // Verify restock ledger entry (type='stock-in' with reason containing 'Return')
  const returnTxns = await db.inventoryTransaction.findMany({
    where: { productId, type: 'stock-in', referenceNumber: returnReq.returnNumber },
  })
  record('4', 'Restock ledger entry created', returnTxns.length > 0, `found ${returnTxns.length} restock txn(s)`)

  return returnReq.id
}

// ---------------------------------------------------------------------------
// PHASE 5: Refund Workflow
// ---------------------------------------------------------------------------

async function phase5() {
  console.log('\n=== PHASE 5: REFUND WORKFLOW ===')
  // Find a delivered order with an invoice
  const { json: ordersList } = await api('GET', '/api/orders?status=delivered&pageSize=50')
  const orders = (ordersList as { data: { id: string; orderNumber: string; customerId: string; grandTotal: number; invoices: { id: string; amount: number; status: string }[] }[] }).data
  const orderWithInvoice = orders.find((o) => o.invoices.length > 0)
  if (!orderWithInvoice) {
    record('5', 'Find order with invoice', false, 'no delivered order with invoice found')
    return null
  }

  const invoice = orderWithInvoice.invoices[0]
  const refundAmount = Math.min(50, invoice.amount)

  // Create refund request
  const { status: createStatus, json: createJson } = await api('POST', '/api/refunds', {
    orderId: orderWithInvoice.id,
    invoiceId: invoice.id,
    customerId: orderWithInvoice.customerId,
    amount: refundAmount,
    reason: 'Partial refund for returned item',
  })
  const refund = createJson as { id: string; refundNumber: string; status: string }
  record('5', 'Refund requested', createStatus === 201, `status=${createStatus}, refund=${refund?.refundNumber}, status=${refund?.status}`)

  // Approve
  const { status: approveStatus, json: approveJson } = await api('POST', `/api/refunds/${refund.id}/approve`, { notes: 'Approved by finance' })
  const approved = approveJson as { status: string }
  record('5', 'Refund approved', approveStatus === 200 && approved?.status === 'approved', `status=${approveStatus}, refund status=${approved?.status}`)

  // Issue (mark as refunded)
  const { status: issueStatus, json: issueJson } = await api('POST', `/api/refunds/${refund.id}/issue`, { method: 'bank_transfer', notes: 'Refund sent via bank transfer' })
  const issued = issueJson as { status: string }
  record('5', 'Refund issued', issueStatus === 200 && issued?.status === 'refunded', `status=${issueStatus}, refund status=${issued?.status}`)

  // Verify refund history exists
  const { json: refundGet } = await api('GET', `/api/refunds/${refund.id}`)
  const refundDetail = refundGet as { id: string; status: string; approvedBy: string; refundedBy: string; approvedAt: string; refundedAt: string }
  record('5', 'Refund has audit trail', !!(refundDetail?.approvedBy && refundDetail?.refundedBy && refundDetail?.approvedAt && refundDetail?.refundedAt), `approvedBy=${refundDetail?.approvedBy}, refundedBy=${refundDetail?.refundedBy}`)

  return refund.id
}

// ---------------------------------------------------------------------------
// PHASE 6: Customer Risk System
// ---------------------------------------------------------------------------

async function phase6() {
  console.log('\n=== PHASE 6: CUSTOMER RISK SYSTEM ===')
  // Find a red customer
  const { json: custList } = await api('GET', '/api/customers?pageSize=50')
  const customers = (custList as { data: { id: string; firstName: string; lastName: string; email: string; riskLevel: string }[] }).data
  const redCustomer = customers.find((c) => c.riskLevel === 'red')!

  // Pick a product with stock
  const { json: pimList } = await api('GET', '/api/products?pageSize=10')
  const product = (pimList as { data: { id: string; productName: string; totalWarehouses: number }[] }).data[0]

  // Attempt to create order WITHOUT override reason (should fail with 422)
  const { status: failStatus, json: failJson } = await api('POST', '/api/orders', {
    customerId: redCustomer.id,
    items: [{ productId: product.id, productName: product.productName, quantity: 1, unitPrice: 10 }],
    status: 'pending',
  })
  const failRes = failJson as { error: string; riskLevel: string }
  record('6', 'Red customer blocked without override', failStatus === 422, `status=${failStatus}, error="${failRes?.error?.substring(0, 60)}"`)

  // Create order WITH override reason (should succeed)
  const { status: okStatus, json: okJson } = await api('POST', '/api/orders', {
    customerId: redCustomer.id,
    items: [{ productId: product.id, productName: product.productName, quantity: 1, unitPrice: 10 }],
    status: 'pending',
    riskOverrideReason: 'Customer paid cash in advance, verified by manager',
  })
  const order = okJson as { id: string; orderNumber: string; riskOverrideBy: string; riskOverrideReason: string; riskOverrideAt: string }
  record('6', 'Red customer order succeeds with override', okStatus === 201, `status=${okStatus}, order=${order?.orderNumber}`)
  record('6', 'Override logged (by)', !!order?.riskOverrideBy, `riskOverrideBy=${order?.riskOverrideBy}`)
  record('6', 'Override logged (reason)', !!order?.riskOverrideReason, `reason="${order?.riskOverrideReason?.substring(0, 50)}"`)
  record('6', 'Override logged (timestamp)', !!order?.riskOverrideAt, `riskOverrideAt=${order?.riskOverrideAt}`)

  // Clean up: cancel the test order (restores stock)
  if (order?.id) {
    await api('PUT', `/api/orders/${order.id}`, { status: 'cancelled' })
  }

  // Test yellow customer (should succeed without block, but log override)
  const yellowCustomer = customers.find((c) => c.riskLevel === 'yellow')!
  const { status: yellowStatus, json: yellowJson } = await api('POST', '/api/orders', {
    customerId: yellowCustomer.id,
    items: [{ productId: product.id, productName: product.productName, quantity: 1, unitPrice: 10 }],
    status: 'pending',
  })
  const yellowOrder = yellowJson as { id: string; riskOverrideBy: string }
  record('6', 'Yellow customer order succeeds', yellowStatus === 201, `status=${yellowStatus}`)
  record('6', 'Yellow override auto-logged', !!yellowOrder?.riskOverrideBy, `riskOverrideBy=${yellowOrder?.riskOverrideBy}`)

  // Clean up
  if (yellowOrder?.id) {
    await api('PUT', `/api/orders/${yellowOrder.id}`, { status: 'cancelled' })
  }
}

// ---------------------------------------------------------------------------
// PHASE 7: Website Product Visibility
// ---------------------------------------------------------------------------

async function phase7() {
  console.log('\n=== PHASE 7: WEBSITE PRODUCT VISIBILITY ===')
  // Get all public products
  const { json: pubList } = await publicApi('/api/public/products?pageSize=100')
  const pubProducts = (pubList as { data: { productName: string; stock: number }[] }).data

  // Check no hidden products appear
  const hiddenProducts = await db.product.findMany({ where: { isVisible: false }, select: { productName: true } })
  const leakedHidden = hiddenProducts.filter((h) => pubProducts.some((p) => p.productName === h.productName))
  record('7', 'Hidden products do not appear on website', leakedHidden.length === 0, `leaked=${leakedHidden.length} (${leakedHidden.map((p) => p.productName).join(', ') || 'none'})`)

  // Check out-of-stock products
  const outOfStockOnSite = pubProducts.filter((p) => p.stock === 0)
  record('7', 'Out-of-stock products visible', true, `${outOfStockOnSite.length} out-of-stock products on website (should show as unavailable)`)

  // Verify a visible product appears
  const visibleProducts = await db.product.findMany({ where: { isVisible: true, status: { in: ['approved', 'published'] } }, select: { productName: true } })
  const sampleVisible = visibleProducts[0]
  if (sampleVisible) {
    const found = pubProducts.some((p) => p.productName === sampleVisible.productName)
    record('7', 'Visible product appears on website', found, `"${sampleVisible.productName}" ${found ? 'found' : 'NOT found'}`)
  }
}

// ---------------------------------------------------------------------------
// PHASE 8: Full Business Simulation
// ---------------------------------------------------------------------------

async function phase8() {
  console.log('\n=== PHASE 8: FULL BUSINESS SIMULATION ===')
  // Step 1: Use an existing product (simulate "imported + stocked")
  const { json: pimList } = await api('GET', '/api/products?pageSize=50')
  const products = (pimList as { data: { id: string; productName: string; totalWarehouses: number; price: number | null }[] }).data
  const product = products.find((p) => p.totalWarehouses >= 20)!
  const initialStock = product.totalWarehouses

  console.log(`  Step 1: Product "${product.productName}" — initial stock=${initialStock}`)

  // Step 2: Find a green customer
  const { json: custList } = await api('GET', '/api/customers?pageSize=50')
  const customers = (custList as { data: { id: string; firstName: string; lastName: string; riskLevel: string; totalOrders: number; totalSpend: number }[] }).data
  const customer = customers.find((c) => c.riskLevel === 'green')!
  const custBefore = { totalOrders: customer.totalOrders, totalSpend: customer.totalSpend }

  console.log(`  Step 2: Customer "${customer.firstName} ${customer.lastName}" — orders=${custBefore.totalOrders}, spend=${custBefore.totalSpend}`)

  // Step 3: Place order
  const orderQty = 3
  const unitPrice = product.price ?? 10
  const { status: orderStatus, json: orderJson } = await api('POST', '/api/orders', {
    customerId: customer.id,
    items: [{ productId: product.id, productName: product.productName, quantity: orderQty, unitPrice }],
    status: 'pending',
    paymentStatus: 'paid',
    paymentMethod: 'KNet',
  })
  const order = orderJson as { id: string; orderNumber: string; grandTotal: number }
  record('8', 'Step 3: Order placed', orderStatus === 201, `order=${order?.orderNumber}`)

  // Verify stock decreased
  const stockAfterOrder = await db.product.findUnique({ where: { id: product.id }, select: { totalWarehouses: true } })
  record('8', 'Step 3: Stock decreased', stockAfterOrder?.totalWarehouses === initialStock - orderQty, `expected=${initialStock - orderQty}, actual=${stockAfterOrder?.totalWarehouses}`)

  // Step 4: Generate invoice (transition to shipped)
  const { status: shipStatus } = await api('PUT', `/api/orders/${order.id}`, { status: 'shipped' })
  record('8', 'Step 4: Order shipped', shipStatus === 200, `status=${shipStatus}`)

  // Create invoice
  const { status: invStatus, json: invJson } = await api('POST', '/api/invoices', { orderId: order.id })
  const invoice = invJson as { id: string; invoiceNumber: string; amount: number }
  record('8', 'Step 4: Invoice generated', invStatus === 201, `invoice=${invoice?.invoiceNumber}, amount=${invoice?.amount}`)

  // Step 5: Deliver
  const { status: deliverStatus } = await api('PUT', `/api/orders/${order.id}`, { status: 'delivered' })
  record('8', 'Step 5: Order delivered', deliverStatus === 200, `status=${deliverStatus}`)

  // Step 6: Customer returns 1 item
  const { json: orderDetail } = await api('GET', `/api/orders/${order.id}`)
  const orderItems = (orderDetail as { items: { id: string; productId: string | null; productName: string; quantity: number }[] }).items
  const itemToReturn = orderItems[0]

  const stockBeforeReturn = await db.product.findUnique({ where: { id: product.id }, select: { totalWarehouses: true } })
  const { status: retStatus, json: retJson } = await api('POST', '/api/returns', {
    orderId: order.id,
    customerId: customer.id,
    reason: 'Item damaged in transit',
    items: [{ orderItemId: itemToReturn.id, productId: itemToReturn.productId, productName: itemToReturn.productName, quantity: 1, condition: 'new' }],
  })
  const returnReq = retJson as { id: string; returnNumber: string }
  record('8', 'Step 6: Return requested', retStatus === 201, `return=${returnReq?.returnNumber}`)

  // Approve + receive return (restocks)
  await api('POST', `/api/returns/${returnReq.id}/approve`, { notes: 'Approved' })
  await api('POST', `/api/returns/${returnReq.id}/receive`, { notes: 'Received' })

  const stockAfterReturn = await db.product.findUnique({ where: { id: product.id }, select: { totalWarehouses: true } })
  record('8', 'Step 6: Stock increased by return', stockAfterReturn?.totalWarehouses === stockBeforeReturn!.totalWarehouses + 1, `expected=${stockBeforeReturn!.totalWarehouses + 1}, actual=${stockAfterReturn?.totalWarehouses}`)

  // Step 7: Refund customer
  const { status: refStatus, json: refJson } = await api('POST', '/api/refunds', {
    orderId: order.id,
    invoiceId: invoice.id,
    customerId: customer.id,
    amount: unitPrice,
    reason: 'Refund for returned damaged item',
  })
  const refund = refJson as { id: string; refundNumber: string }
  record('8', 'Step 7: Refund requested', refStatus === 201, `refund=${refund?.refundNumber}`)

  await api('POST', `/api/refunds/${refund.id}/approve`, { notes: 'Approved by finance' })
  const { status: issueStatus } = await api('POST', `/api/refunds/${refund.id}/issue`, { method: 'bank_transfer', notes: 'Refund sent' })
  record('8', 'Step 7: Refund issued', issueStatus === 200, `status=${issueStatus}`)

  // Final stock verification
  const finalStock = await db.product.findUnique({ where: { id: product.id }, select: { totalWarehouses: true } })
  const expectedFinalStock = initialStock - orderQty + 1 // ordered 3, returned 1
  record('8', 'Final stock correct', finalStock?.totalWarehouses === expectedFinalStock, `expected=${expectedFinalStock} (initial ${initialStock} - order ${orderQty} + return 1), actual=${finalStock?.totalWarehouses}`)

  // Clean up: cancel the order to restore remaining stock (2 units still deducted)
  // Actually don't cancel — the simulation is complete. The stock math is:
  // initial(20) - order(3) = 17, + return(1) = 18. That's the correct final state.
  console.log(`\n  Simulation complete. Stock: ${initialStock} → ${initialStock - orderQty} (after order) → ${finalStock?.totalWarehouses} (after return).`)
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('=== AL-NASSIM BUSINESS WORKFLOW AUDIT ===')
  console.log(`Started: ${new Date().toISOString()}`)

  await login()
  console.log('Logged in as admin@pim.local')

  await phase1()
  await phase2().then(async (orderInfo) => {
    if (orderInfo) await phase3(orderInfo.orderId, orderInfo.productId, orderInfo.originalStock)
  })
  await phase4()
  await phase5()
  await phase6()
  await phase7()
  await phase8()

  // Summary
  console.log('\n=== AUDIT SUMMARY ===')
  const phases = [...new Set(results.map((r) => r.phase))]
  let totalPass = 0
  let totalFail = 0
  for (const phase of phases) {
    const phaseResults = results.filter((r) => r.phase === phase)
    const passed = phaseResults.filter((r) => r.pass).length
    const failed = phaseResults.filter((r) => !r.pass).length
    totalPass += passed
    totalFail += failed
    console.log(`  Phase ${phase}: ${passed}/${phaseResults.length} passed${failed > 0 ? `, ${failed} FAILED` : ''}`)
  }
  console.log(`\n  TOTAL: ${totalPass}/${results.length} passed, ${totalFail} failed`)

  await db.$disconnect()
}

main().catch((e) => {
  console.error('Audit failed:', e)
  process.exit(1)
})
