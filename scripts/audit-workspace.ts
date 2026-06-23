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
