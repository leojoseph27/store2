import { db } from '../src/lib/db'

async function main() {
  // Remove the 2 test invoices created during validation (the ones with
  // invoiceNumber INV-20260622-0007 and INV-20260622-0007-1 that were created
  // AFTER the seed run — identified by having the same orderId as an existing
  // invoice, OR by issuedDate being today after the seed timestamp).
  const result = await db.invoice.deleteMany({
    where: {
      OR: [
        { invoiceNumber: 'INV-20260622-0007' },     // first test create (no suffix)
        { invoiceNumber: 'INV-20260622-0007-1' },   // collision retry test
      ],
    },
  })
  console.log(`Deleted ${result.count} test invoices.`)

  // Verify final count
  const remaining = await db.invoice.count()
  console.log(`Remaining invoices: ${remaining}`)

  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
