// Phase 1 — Backup current ecommerce data before the production reset.
//
// Exports Products (with their child tables), Customers, Orders (with items),
// and Invoices to backup-pre-production-seed.json.
//
// Departments, Categories, Users, Roles, Brands, Suppliers, Warehouses and
// other config tables are NOT backed up here — they are preserved in place
// by the wipe script.
//
// Run with: bun run scripts/backup-pre-production.ts

import { db } from '../src/lib/db'
import { writeFileSync } from 'fs'
import { resolve } from 'path'

async function main() {
  console.log('Backing up current ecommerce data...')

  const [
    products,
    productFeatures,
    productSpecifications,
    productApplications,
    productColors,
    productMaterials,
    productAdditionalInfos,
    productImages,
    customers,
    orders,
    orderItems,
    invoices,
  ] = await Promise.all([
    db.product.findMany(),
    db.productFeature.findMany(),
    db.productSpecification.findMany(),
    db.productApplication.findMany(),
    db.productColor.findMany(),
    db.productMaterial.findMany(),
    db.productAdditionalInfo.findMany(),
    db.productImage.findMany(),
    db.customer.findMany(),
    db.order.findMany(),
    db.orderItem.findMany(),
    db.invoice.findMany(),
  ])

  const backup = {
    exportedAt: new Date().toISOString(),
    reason: 'Pre-production data reset — stress-test data archived before realistic seed.',
    counts: {
      products: products.length,
      productFeatures: productFeatures.length,
      productSpecifications: productSpecifications.length,
      productApplications: productApplications.length,
      productColors: productColors.length,
      productMaterials: productMaterials.length,
      productAdditionalInfos: productAdditionalInfos.length,
      productImages: productImages.length,
      customers: customers.length,
      orders: orders.length,
      orderItems: orderItems.length,
      invoices: invoices.length,
    },
    products,
    productFeatures,
    productSpecifications,
    productApplications,
    productColors,
    productMaterials,
    productAdditionalInfos,
    productImages,
    customers,
    orders,
    orderItems,
    invoices,
  }

  const outPath = resolve(process.cwd(), 'backup-pre-production-seed.json')
  writeFileSync(outPath, JSON.stringify(backup, null, 2))

  console.log('')
  console.log('=== BACKUP COMPLETE ===')
  console.log(`File: ${outPath}`)
  console.log('Counts:')
  for (const [k, v] of Object.entries(backup.counts)) {
    console.log(`  ${k.padEnd(24)} ${v}`)
  }
  await db.$disconnect()
}

main().catch((e) => {
  console.error('Backup failed:', e)
  process.exit(1)
})
