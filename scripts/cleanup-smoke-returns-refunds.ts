// Cleanup script — removes the smoke-test returns, refunds, and inventory
// transactions created by scripts/smoke-returns-refunds.sh, and reverses the
// stock + order paymentStatus side effects so the DB is back to its pre-test
// state.
//
// Run with: bun run scripts/cleanup-smoke-returns-refunds.ts

import { db } from '../src/lib/db'

const ORDER_ID = 'cmqqb2zgs00pdmp0o10vp20nb'
const PRODUCT_ID = 'cmqqb2z8f001kmp0osnw4f9ol'
const SHOWROOM_CODE = 'SHOWROOM'

async function main() {
  // 1) Find every return + refund created against the test order during the
  //    smoke test (they all have returnNumber / refundNumber starting with
  //    RET-20260623 / REF-20260623).
  const testReturns = await db.return.findMany({
    where: { orderId: ORDER_ID, returnNumber: { startsWith: 'RET-20260623' } },
    include: { items: true },
  })
  const testRefunds = await db.refund.findMany({
    where: { orderId: ORDER_ID, refundNumber: { startsWith: 'REF-20260623' } },
  })

  console.log(
    `Found ${testReturns.length} test returns, ${testRefunds.length} test refunds`,
  )

  // 2) Reverse the stock restock that happened when RET-0001 was received.
  //    Only the "new"/"opened" items were restocked — we look at the items
  //    that have restocked=true to know exactly how much to back out.
  const showroomWh = await db.warehouse.findFirst({ where: { code: SHOWROOM_CODE } })
  let totalRestocked = 0
  for (const ret of testReturns) {
    for (const it of ret.items) {
      if (!it.restocked || !it.productId) continue
      // Reverse the product column bump.
      await db.product.update({
        where: { id: it.productId },
        data: {
          shuwaikhShowroom: { decrement: it.quantity },
          totalWarehouses: { decrement: it.quantity },
        },
      })
      totalRestocked += it.quantity
      // Reverse VariantInventory + write a corrective stock-out ledger row.
      const product = await db.product.findUnique({
        where: { id: it.productId },
        include: { variants: { orderBy: { sortOrder: 'asc' }, take: 1 } },
      })
      const variant = product?.variants[0]
      if (variant && showroomWh) {
        const inv = await db.variantInventory.findUnique({
          where: {
            variantId_warehouseId: {
              variantId: variant.id,
              warehouseId: showroomWh.id,
            },
          },
        })
        const before = inv?.quantity ?? 0
        const after = Math.max(0, before - it.quantity)
        await db.inventoryTransaction.create({
          data: {
            productId: it.productId,
            variantId: variant.id,
            warehouseId: showroomWh.id,
            type: 'stock-out',
            quantityBefore: before,
            quantityChanged: -it.quantity,
            quantityAfter: after,
            reason: `Cleanup of smoke-test return ${ret.returnNumber}`,
            referenceNumber: ret.returnNumber,
            user: 'cleanup-script',
          },
        })
        await db.variantInventory.upsert({
          where: {
            variantId_warehouseId: {
              variantId: variant.id,
              warehouseId: showroomWh.id,
            },
          },
          create: {
            variantId: variant.id,
            warehouseId: showroomWh.id,
            quantity: after,
          },
          update: { quantity: after },
        })
      }
    }
  }
  console.log(`Reversed ${totalRestocked} restocked units`)

  // 3) Delete the original restock ledger rows written by the receive
  //    endpoint (so the ledger doesn't show a phantom restock that we then
  //    reversed).  Match by referenceNumber = the test return numbers.
  if (testReturns.length > 0) {
    const retNumbers = testReturns.map((r) => r.returnNumber)
    const deletedTxns = await db.inventoryTransaction.deleteMany({
      where: { referenceNumber: { in: retNumbers } },
    })
    console.log(`Deleted ${deletedTxns.count} smoke-test inventory transactions`)
  }

  // 4) Restore the order paymentStatus to 'paid' (the refund.issue endpoint
  //    flipped it to 'refunded').
  await db.order.update({
    where: { id: ORDER_ID },
    data: { paymentStatus: 'paid' },
  })
  console.log('Restored order paymentStatus to paid')

  // 5) Delete the test returns (cascade deletes ReturnItem rows).
  for (const ret of testReturns) {
    await db.return.delete({ where: { id: ret.id } })
  }
  console.log(`Deleted ${testReturns.length} test returns`)

  // 6) Delete the test refunds.
  for (const ref of testRefunds) {
    await db.refund.delete({ where: { id: ref.id } })
  }
  console.log(`Deleted ${testRefunds.length} test refunds`)

  // 7) Verify final state.
  const product = await db.product.findUnique({
    where: { id: PRODUCT_ID },
    select: { productName: true, shuwaikhShowroom: true, totalWarehouses: true },
  })
  const order = await db.order.findUnique({
    where: { id: ORDER_ID },
    select: { orderNumber: true, paymentStatus: true, status: true },
  })
  console.log('Final product state:', product)
  console.log('Final order state:', order)
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
