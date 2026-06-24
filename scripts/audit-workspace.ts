// scripts/audit-workspace.ts
//
// Verifies the PIM workspace structure against non-regression rules.
// Run with: bun run scripts/audit-workspace.ts
//
// Output: PASS/FAIL for each check, summary at the end.

import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

let passed = 0
let failed = 0

function check(label: string, condition: boolean, detail?: string) {
  const mark = condition ? '✓ PASS' : '✗ FAIL'
  console.log(`  ${mark}: ${label}${detail ? ' — ' + detail : ''}`)
  if (condition) passed++
  else failed++
}

function readFile(path: string): string {
  try {
    return readFileSync(resolve(process.cwd(), path), 'utf-8')
  } catch {
    return ''
  }
}

async function main() {
  console.log('=== WORKSPACE STRUCTURE AUDIT ===\n')

  // 1. Sidebar structure
  console.log('--- Sidebar ---')
  const sidebar = readFile('src/components/pim/sidebar.tsx')
  check('Dashboard in sidebar', sidebar.includes("'dashboard'"))
  check('Products in sidebar', sidebar.includes("'products'"))
  check('Catalog Health in sidebar', sidebar.includes("'catalog-health'"))
  check('Inventory in sidebar', sidebar.includes("'inventory'"))
  check('Ecommerce in sidebar', sidebar.includes("'ecommerce'"))
  check('Import in sidebar', sidebar.includes("'import'"))
  check('Settings in sidebar', sidebar.includes("'settings'"))
  check('No Suppliers in sidebar', !sidebar.includes("Suppliers") || !sidebar.includes("'suppliers'"))
  check('No Purchase Orders in sidebar', !sidebar.includes("Purchase Orders") || !sidebar.includes("'purchase-orders'"))
  check('No Warehouses in sidebar', !sidebar.includes("Warehouses") || !sidebar.includes("'warehouses'"))

  // 2. Ecommerce tabs
  console.log('\n--- Ecommerce Tabs ---')
  const ecommerce = readFile('src/components/pim/ecommerce-view.tsx')
  check('Orders tab', ecommerce.includes('value="orders"'))
  check('Customers tab', ecommerce.includes('value="customers"'))
  check('Invoices tab', ecommerce.includes('value="invoices"'))
  check('Returns tab', ecommerce.includes('value="returns"'))
  check('Refunds tab', ecommerce.includes('value="refunds"'))

  // 3. Inventory tabs
  console.log('\n--- Inventory Tabs ---')
  const inventory = readFile('src/components/pim/inventory-view.tsx')
  check('Stock Ledger tab', inventory.includes('Stock Ledger'))
  check('Stock Movements tab', inventory.includes('Stock Movements'))
  check('Quick Stock Update tab', inventory.includes('Quick Stock Update'))
  check('Return Inspection tab', inventory.includes('Return Inspection') && inventory.includes('value="inspection"'))
  check('No Transfers tab', !inventory.includes('TabsTrigger value="transfers"'))

  // 4. Dead ERP code removed
  console.log('\n--- Dead ERP Code ---')
  check('warehouses-view.tsx deleted', !existsSync(resolve(process.cwd(), 'src/components/pim/warehouses-view.tsx')))
  check('suppliers-view.tsx deleted', !existsSync(resolve(process.cwd(), 'src/components/pim/suppliers-view.tsx')))
  check('purchase-orders-view.tsx deleted', !existsSync(resolve(process.cwd(), 'src/components/pim/purchase-orders-view.tsx')))

  // 5. api-client cleanup
  console.log('\n--- API Client ---')
  const apiClient = readFile('src/lib/api-client.ts')
  check('No createWarehouse', !apiClient.includes('createWarehouse'))
  check('No updateWarehouse', !apiClient.includes('updateWarehouse'))
  check('No deleteWarehouse', !apiClient.includes('deleteWarehouse'))
  check('No createSupplier', !apiClient.includes('createSupplier'))
  check('No createPurchaseOrder', !apiClient.includes('createPurchaseOrder'))

  // 6. Scroll fixes
  console.log('\n--- Scroll Fixes ---')
  const globalsCss = readFile('src/app/globals.css')
  check('html/body overflow:hidden', globalsCss.includes('overflow: hidden') && globalsCss.includes('html,'))
  const pageTsx = readFile('src/app/page.tsx')
  check('main has position:relative', pageTsx.includes('relative') && pageTsx.includes('overflow-y-auto'))

  // 7. KPI fixes
  console.log('\n--- KPI Fixes ---')
  check('CurrencyValue component exists', existsSync(resolve(process.cwd(), 'src/components/pim/currency-value.tsx')))
  const ecommerceView = readFile('src/components/pim/ecommerce-view.tsx')
  check('CurrencyValue imported in ecommerce', ecommerceView.includes('CurrencyValue'))
  const inventoryView = readFile('src/components/pim/inventory-view.tsx')
  check('CurrencyValue imported in inventory', inventoryView.includes('CurrencyValue'))

  // 8. Color palette — check for actual CSS classes, not comments
  console.log('\n--- Color Palette ---')
  const allComponents = [ecommerce, inventory, readFile('src/components/pim/dashboard-view.tsx'), readFile('src/components/pim/product-editor.tsx')]
  let hasIndigo = false
  let hasBlue = false
  for (const c of allComponents) {
    // Check for actual color classes (not comments mentioning the word)
    if (c.match(/bg-indigo-|text-indigo-|border-indigo-/)) hasIndigo = true
    if (c.match(/bg-blue-|text-blue-|border-blue-/)) hasBlue = true
  }
  check('No indigo colors', !hasIndigo)
  check('No blue colors', !hasBlue)

  // 9. Product Editor tabs
  console.log('\n--- Product Editor ---')
  const productEditor = readFile('src/components/pim/product-editor.tsx')
  check('Details tab', productEditor.includes('Details') && productEditor.includes('TabsTrigger'))
  check('History tab', productEditor.includes('History') || productEditor.includes('product-history-tab'))
  check('isDiscontinued toggle', productEditor.includes('isDiscontinued'))
  check('lowStockThreshold field', productEditor.includes('lowStockThreshold'))

  // 10. Returns/Refunds API methods
  console.log('\n--- Returns/Refunds API ---')
  check('listReturns in api-client', apiClient.includes('listReturns'))
  check('approveReturn in api-client', apiClient.includes('approveReturn'))
  check('receiveReturn in api-client', apiClient.includes('receiveReturn'))
  check('listRefunds in api-client', apiClient.includes('listRefunds'))
  check('issueRefund in api-client', apiClient.includes('issueRefund'))

  // 11. Business Simulation regression checks
  // These protect the three fixes applied during the Full Business Process Simulation:
  //   (a) Return validation must be scoped to the current order (never a global OR).
  //   (b) Return number generation must support >= 20 retry attempts.
  //   (c) Refund number generation must support >= 20 retry attempts.
  // The audit FAILS if any of these regress.
  console.log('\n--- Business Simulation Regression Checks ---')
  const returnsRoute = readFile('src/app/api/returns/route.ts')
  const refundsRoute = readFile('src/app/api/refunds/route.ts')

  // (a) Return validation query structure.
  // The fixed query is always scoped via `return: { orderId: order.id, status: ... }`.
  // The buggy version used an unscoped `OR: [ { orderItemId: it.orderItemId }, ... ]`
  // where `orderItemId` was undefined, causing Prisma to match ALL orders.
  check(
    'Return validation scoped to current order (orderId: order.id present)',
    returnsRoute.includes('return: { orderId: order.id'),
    'priorReturned aggregate must scope to return.orderId = order.id',
  )
  check(
    'Return validation has no unscoped OR array (global query regression)',
    !returnsRoute.includes('OR: ['),
    'unscoped OR in returns route would match returns from ALL orders',
  )

  // (b) + (c) Retry counts.
  // Extracts the loop bound from `for (let attempt = 0; attempt < N; attempt++)`
  // (also handles `attempt <= N`). Returns the number of attempts, or null if not found.
  function extractRetryAttempts(src: string): number | null {
    const lt = src.match(/attempt\s*<\s*(\d+)/)
    if (lt) return parseInt(lt[1], 10)
    const lte = src.match(/attempt\s*<=\s*(\d+)/)
    if (lte) return parseInt(lte[1], 10) + 1
    return null
  }
  const returnAttempts = extractRetryAttempts(returnsRoute)
  const refundAttempts = extractRetryAttempts(refundsRoute)
  check(
    'Return number retry loop found',
    returnAttempts !== null,
    returnAttempts === null ? 'no `attempt < N` loop detected in returns route' : undefined,
  )
  check(
    'Return number retry count >= 20',
    returnAttempts !== null && returnAttempts >= 20,
    returnAttempts !== null ? `found ${returnAttempts} attempts` : undefined,
  )
  check(
    'Refund number retry loop found',
    refundAttempts !== null,
    refundAttempts === null ? 'no `attempt < N` loop detected in refunds route' : undefined,
  )
  check(
    'Refund number retry count >= 20',
    refundAttempts !== null && refundAttempts >= 20,
    refundAttempts !== null ? `found ${refundAttempts} attempts` : undefined,
  )

  // 12. Return Inspection Workflow regression checks
  // These protect the inspection workflow: receive must NOT touch stock, only
  // the inspect endpoint with disposition=restock may increase stock.
  console.log('\n--- Return Inspection Workflow Checks ---')
  const receiveRoute = readFile('src/app/api/returns/[id]/receive/route.ts')
  const inspectRoute = readFile('src/app/api/returns/[id]/inspect/route.ts')
  check(
    'Return receive does NOT modify stock columns',
    !receiveRoute.includes('shuwaikhShowroom:') && !receiveRoute.includes('totalWarehouses:'),
    'receive route must not write Product stock columns',
  )
  check(
    'Return receive does NOT create stock-in ledger',
    !receiveRoute.includes("type: 'stock-in'"),
    'receive route must not create stock-in InventoryTransaction',
  )
  check(
    'Return receive sets inspectionStatus=pending',
    receiveRoute.includes("inspectionStatus: 'pending'"),
    'receive route must set inspectionStatus=pending',
  )
  check(
    'Inspect endpoint exists',
    inspectRoute.length > 0 && inspectRoute.includes('disposition'),
    'src/app/api/returns/[id]/inspect/route.ts must exist and accept disposition',
  )
  check(
    'Inspect endpoint supports 4 dispositions',
    inspectRoute.includes("'restock'") &&
      inspectRoute.includes("'damaged'") &&
      inspectRoute.includes("'scrap'") &&
      inspectRoute.includes("'vendor_return'"),
    'inspect route must support restock | damaged | scrap | vendor_return',
  )
  check(
    'Inventory Return Inspection tab exists',
    inventory.includes('ReturnInspectionTab'),
    'inventory-view.tsx must render the ReturnInspectionTab',
  )

  // Summary
  console.log('\n=== AUDIT SUMMARY ===')
  console.log(`Passed: ${passed}`)
  console.log(`Failed: ${failed}`)
  console.log(`Total: ${passed + failed}`)
  if (failed === 0) {
    console.log('\n✓ ALL WORKSPACE CHECKS PASSED')
  } else {
    console.log('\n✗ WORKSPACE AUDIT FAILED — SEE DETAILS ABOVE')
    process.exit(1)
  }
}

main().catch((e) => {
  console.error('Audit failed:', e)
  process.exit(1)
})
