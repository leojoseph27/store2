import { db } from '../src/lib/db'
async function main() {
  const count = await db.invoice.count()
  console.log(`Total invoices: ${count}`)
  // Check for any invoice referencing order cmqqb2zgh00ormp0op19sdfzs (the test order)
  const forTestOrder = await db.invoice.findMany({
    where: { orderId: 'cmqqb2zgh00ormp0op19sdfzs' },
    select: { invoiceNumber: true, amount: true, issuedDate: true },
  })
  console.log(`Invoices for test order cmqqb2zgh00ormp0op19sdfzs:`)
  for (const i of forTestOrder) console.log(`  ${i.invoiceNumber} | KWD ${i.amount} | ${i.issuedDate.toISOString()}`)
  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
