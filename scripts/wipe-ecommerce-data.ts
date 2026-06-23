// Phase 2 — Wipe fake stress-test ecommerce data.
//
// Removes ONLY:
//   Products (and all child tables via cascade)
//   Customers (and Orders+Invoices via cascade)
//   Inventory transactions (reference products)
//   Stock transfers (reference products)
//   Purchase orders (reference products)
//   Export jobs, Import logs, Activity logs, Notifications (operational noise)
//
// PRESERVES:
//   Departments, Categories, Users, Roles
//   Brands, Suppliers, Warehouses
//   Attribute groups/attributes (system configuration)
//
// Run with: bun run scripts/wipe-ecommerce-data.ts

import { db } from '../src/lib/db'

async function main() {
  console.log('Wiping stress-test ecommerce data...')

  const before = await Promise.all([
    db.product.count(),
    db.customer.count(),
    db.order.count(),
    db.invoice.count(),
    db.inventoryTransaction.count(),
    db.stockTransfer.count(),
    db.purchaseOrder.count(),
    db.exportJob.count(),
    db.importLog.count(),
    db.activityLog.count(),
    db.notification.count(),
    db.mediaAsset.count(),
  ])

  console.log('Before wipe:')
  console.log(`  Products:             ${before[0]}`)
  console.log(`  Customers:            ${before[1]}`)
  console.log(`  Orders:               ${before[2]}`)
  console.log(`  Invoices:             ${before[3]}`)
  console.log(`  Inventory txns:       ${before[4]}`)
  console.log(`  Stock transfers:      ${before[5]}`)
  console.log(`  Purchase orders:      ${before[6]}`)
  console.log(`  Export jobs:          ${before[7]}`)
  console.log(`  Import logs:          ${before[8]}`)
  console.log(`  Activity logs:        ${before[9]}`)
  console.log(`  Notifications:        ${before[10]}`)
  console.log(`  Media assets:         ${before[11]}`)
  console.log('')

  // Delete in dependency order (cascade handles most, but be explicit for safety).
  // Invoices -> OrderItems -> Orders -> Customers
  // Product children cascade on Product delete.
  // InventoryTransactions, StockTransferItems, PurchaseOrderItems reference Products.
  console.log('Deleting invoices, orders, customers...')
  await db.invoice.deleteMany()
  await db.orderItem.deleteMany()
  await db.order.deleteMany()
  await db.customer.deleteMany()

  console.log('Deleting inventory transactions, stock transfers, purchase orders...')
  await db.inventoryTransaction.deleteMany()
  await db.stockTransferItem.deleteMany()
  await db.stockTransfer.deleteMany()
  await db.purchaseOrderItem.deleteMany()
  await db.purchaseOrder.deleteMany()
  await db.reorderLevel.deleteMany()

  console.log('Deleting products (cascade removes features/specs/images/etc)...')
  await db.productImage.deleteMany()
  await db.productFeature.deleteMany()
  await db.productSpecification.deleteMany()
  await db.productApplication.deleteMany()
  await db.productColor.deleteMany()
  await db.productMaterial.deleteMany()
  await db.productAdditionalInfo.deleteMany()
  await db.productVariant.deleteMany()
  await db.productRelationship.deleteMany()
  await db.productAttributeValue.deleteMany()
  await db.product.deleteMany()

  console.log('Deleting operational noise (export/import/activity/notification/media)...')
  await db.exportJob.deleteMany()
  await db.importLog.deleteMany()
  await db.activityLog.deleteMany()
  await db.notification.deleteMany()
  await db.mediaAsset.deleteMany()

  // Reset the product autoincrement SR counter back to 1 (SQLite doesn't have
  // a true sequence, but sr is a nullable Int, so nothing to reset — the seed
  // script will assign sr=1..N explicitly).

  const after = await Promise.all([
    db.product.count(),
    db.customer.count(),
    db.order.count(),
    db.invoice.count(),
  ])

  // Verify preserved tables are untouched.
  const preserved = await Promise.all([
    db.department.count(),
    db.category.count(),
    db.user.count(),
    db.brand.count(),
    db.supplier.count(),
    db.warehouse.count(),
  ])

  console.log('')
  console.log('After wipe:')
  console.log(`  Products:             ${after[0]}`)
  console.log(`  Customers:            ${after[1]}`)
  console.log(`  Orders:               ${after[2]}`)
  console.log(`  Invoices:             ${after[3]}`)
  console.log('')
  console.log('Preserved (untouched):')
  console.log(`  Departments:          ${preserved[0]}`)
  console.log(`  Categories:           ${preserved[1]}`)
  console.log(`  Users:                ${preserved[2]}`)
  console.log(`  Brands:               ${preserved[3]}`)
  console.log(`  Suppliers:            ${preserved[4]}`)
  console.log(`  Warehouses:           ${preserved[5]}`)

  await db.$disconnect()
  console.log('')
  console.log('WIPE COMPLETE.')
}

main().catch((e) => {
  console.error('Wipe failed:', e)
  process.exit(1)
})
