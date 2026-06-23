import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { computeInventoryValuation } from '@/lib/inventory'
import type { InventoryDashboard, InventoryTransaction } from '@/lib/types'

// GET /api/inventory/dashboard
//   Returns the InventoryDashboard payload used by the Inventory admin page:
//     - totalValue / totalUnits / byWarehouse  (from computeInventoryValuation)
//     - lowStockCount   products with total stock across warehouses > 0 and <= 10
//     - outOfStockCount products with total stock across warehouses == 0
//     - pendingPOs      PurchaseOrders with status 'sent' or 'partially-received'
//     - pendingTransfers StockTransfers with status 'draft' | 'pending' | 'approved'
//     - recentTransactions  last 10 ledger rows (with product/warehouse names)
//     - topStocked      top 5 products by total stock units (with value)
export async function GET(_req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  // 1. Valuation (units + value, broken down per warehouse).
  const valuation = await computeInventoryValuation()

  // 2. Per-product total stock across all warehouses, joined to product name
  //    + price (used for low/out-of-stock detection AND top stocked list).
  const invRows = await db.variantInventory.findMany({
    include: {
      variant: { select: { id: true, productId: true, price: true } },
    },
  })

  // Aggregate units per productId (sum across all variants × warehouses).
  const perProduct = new Map<
    string,
    { productId: string; productName: string; totalUnits: number; value: number }
  >()

  // We need product names — fetch once for all referenced products.
  const productIds = Array.from(
    new Set(invRows.map((r) => r.variant.productId).filter(Boolean)),
  ) as string[]
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, productName: true, price: true },
  })
  const productMap = new Map(products.map((p) => [p.id, p]))

  for (const r of invRows) {
    const pid = r.variant.productId
    if (!pid) continue
    const product = productMap.get(pid)
    const name = product?.productName ?? 'Unknown product'
    const unitValue = r.variant.price ?? product?.price ?? 0
    const lineValue = r.quantity * unitValue
    const existing = perProduct.get(pid)
    if (existing) {
      existing.totalUnits += r.quantity
      existing.value += lineValue
    } else {
      perProduct.set(pid, {
        productId: pid,
        productName: name,
        totalUnits: r.quantity,
        value: lineValue,
      })
    }
  }

  const productAgg = Array.from(perProduct.values())
  const lowStockCount = productAgg.filter(
    (p) => p.totalUnits > 0 && p.totalUnits <= 10,
  ).length
  const outOfStockCount = productAgg.filter((p) => p.totalUnits === 0).length

  // Top 5 stocked products by total units.
  const topStocked = productAgg
    .sort((a, b) => b.totalUnits - a.totalUnits)
    .slice(0, 5)
    .map((p) => ({
      productId: p.productId,
      productName: p.productName,
      totalUnits: p.totalUnits,
      value: Math.round(p.value * 1000) / 1000,
    }))

  // 3. Pending POs + pending transfers.
  const [pendingPOs, pendingTransfers] = await Promise.all([
    db.purchaseOrder.count({
      where: { status: { in: ['sent', 'partially-received'] } },
    }),
    db.stockTransfer.count({
      where: { status: { in: ['draft', 'pending', 'approved'] } },
    }),
  ])

  // 4. Recent transactions (last 10) with names joined.
  const recent = await db.inventoryTransaction.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: {
      product: { select: { id: true, productName: true } },
      variant: { select: { id: true, name: true, sku: true } },
      warehouse: { select: { id: true, name: true, code: true } },
    },
  })
  const recentTransactions: InventoryTransaction[] = recent.map((r) => ({
    id: r.id,
    productId: r.productId,
    variantId: r.variantId,
    warehouseId: r.warehouseId,
    type: r.type,
    quantityBefore: r.quantityBefore,
    quantityChanged: r.quantityChanged,
    quantityAfter: r.quantityAfter,
    reason: r.reason,
    referenceNumber: r.referenceNumber,
    notes: r.notes,
    user: r.user,
    createdAt: r.createdAt.toISOString(),
    productName: r.product?.productName ?? null,
    variantName: r.variant?.name ?? null,
    warehouseName: r.warehouse?.name ?? null,
  }))

  const dashboard: InventoryDashboard = {
    totalValue: valuation.totalValue,
    totalUnits: valuation.totalUnits,
    byWarehouse: valuation.byWarehouse,
    lowStockCount,
    outOfStockCount,
    pendingPOs,
    pendingTransfers,
    recentTransactions,
    topStocked,
  }

  return NextResponse.json(dashboard)
}
