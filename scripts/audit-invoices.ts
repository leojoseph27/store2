import { db } from '../src/lib/db'

async function main() {
  const invoices = await db.invoice.findMany({
    include: {
      order: {
        include: {
          customer: true,
          items: true,
        },
      },
    },
    orderBy: { issuedDate: 'asc' },
  })

  console.log('=== PHASE 1: INVOICE RELATIONSHIP AUDIT ===')
  console.log(`Total invoices: ${invoices.length}`)

  let valid = 0
  const orphans: string[] = []
  const noCustomer: string[] = []
  const noOrder: string[] = []
  const noItems: string[] = []

  for (const inv of invoices) {
    const hasOrder = !!inv.order
    const hasCustomer = !!(inv.order?.customer)
    const hasItems = (inv.order?.items?.length ?? 0) > 0
    if (hasOrder && hasCustomer && hasItems) {
      valid++
    } else {
      orphans.push(inv.invoiceNumber)
      if (!hasOrder) noOrder.push(inv.invoiceNumber)
      if (!hasCustomer) noCustomer.push(inv.invoiceNumber)
      if (!hasItems) noItems.push(inv.invoiceNumber)
    }
  }

  console.log(`Valid invoices (order + customer + items):  ${valid}`)
  console.log(`Orphan invoices (any missing):               ${orphans.length}`)
  console.log(`  - Without order:    ${noOrder.length}  ${noOrder.slice(0,5).join(', ')}`)
  console.log(`  - Without customer: ${noCustomer.length}  ${noCustomer.slice(0,5).join(', ')}`)
  console.log(`  - Without items:    ${noItems.length}  ${noItems.slice(0,5).join(', ')}`)
  console.log('')

  console.log('=== Sample invoices (first 5) ===')
  for (const inv of invoices.slice(0, 5)) {
    console.log(`  ${inv.invoiceNumber} | orderId=${inv.orderId} | amount=KWD ${inv.amount}`)
    console.log(`    order: ${inv.order ? inv.order.orderNumber : 'NULL'} | customer: ${inv.order?.customer ? (inv.order.customer.firstName + ' ' + inv.order.customer.lastName) : 'NULL'} | items: ${inv.order?.items?.length ?? 0}`)
  }

  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
