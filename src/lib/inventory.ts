// Inventory operations library.
//
// All stock movements (stock-in, stock-out, transfer, adjustment, return,
// damage) flow through this module.  Each operation:
//   1. Reads the current VariantInventory row (or 0 if none).
//   2. Computes quantityBefore / quantityChanged / quantityAfter.
//   3. Writes an immutable InventoryTransaction ledger row.
//   4. Upserts the VariantInventory stock-on-hand.
//
// Stock is NEVER updated directly — only through these functions, which
// guarantees a complete audit trail for every unit that moves.

import { db } from '@/lib/db'

export type InventoryTxType =
  | 'stock-in'
  | 'stock-out'
  | 'transfer'
  | 'adjustment'
  | 'return'
  | 'damage'

export interface RecordTransactionInput {
  productId: string
  variantId?: string | null
  warehouseId: string
  type: InventoryTxType
  quantityChanged: number // positive for in, negative for out
  reason?: string
  referenceNumber?: string
  notes?: string
  user?: string
}

export interface InventoryTransactionResult {
  transactionId: string
  quantityBefore: number
  quantityChanged: number
  quantityAfter: number
}

/**
 * Record a single inventory movement and update stock-on-hand.  This is the
 * ONLY function that should mutate VariantInventory.
 */
export async function recordTransaction(
  input: RecordTransactionInput,
): Promise<InventoryTransactionResult> {
  // Determine the variant: use the explicit variantId if given, otherwise
  // fall back to the product's first active variant (single-variant products).
  let variantId = input.variantId
  if (!variantId) {
    const variant = await db.productVariant.findFirst({
      where: { productId: input.productId, isActive: true },
      orderBy: { sortOrder: 'asc' },
    })
    variantId = variant?.id ?? null
  }

  // Read current stock-on-hand for this variant + warehouse.
  let quantityBefore = 0
  if (variantId) {
    const inv = await db.variantInventory.findUnique({
      where: {
        variantId_warehouseId: {
          variantId,
          warehouseId: input.warehouseId,
        },
      },
    })
    quantityBefore = inv?.quantity ?? 0
  }

  const quantityAfter = quantityBefore + input.quantityChanged

  // Prevent negative stock for stock-out / damage / transfer (but allow
  // adjustments to go negative temporarily for corrections).
  if (
    input.quantityChanged < 0 &&
    quantityAfter < 0 &&
    input.type !== 'adjustment'
  ) {
    throw new Error(
      `Insufficient stock: ${quantityBefore} on hand, cannot remove ${Math.abs(input.quantityChanged)}`,
    )
  }

  // Write the ledger row first (immutable).
  const tx = await db.inventoryTransaction.create({
    data: {
      productId: input.productId,
      variantId: variantId,
      warehouseId: input.warehouseId,
      type: input.type,
      quantityBefore,
      quantityChanged: input.quantityChanged,
      quantityAfter,
      reason: input.reason ?? null,
      referenceNumber: input.referenceNumber ?? null,
      notes: input.notes ?? null,
      user: input.user ?? 'system',
    },
  })

  // Update stock-on-hand.  If there's no variant, we still record the
  // transaction (for audit) but skip the VariantInventory upsert.
  if (variantId) {
    await db.variantInventory.upsert({
      where: {
        variantId_warehouseId: {
          variantId,
          warehouseId: input.warehouseId,
        },
      },
      create: {
        variantId,
        warehouseId: input.warehouseId,
        quantity: quantityAfter,
      },
      update: {
        quantity: quantityAfter,
      },
    })
  }

  // Sync the denormalized Product columns so the PIM UI + public API stay
  // consistent with VariantInventory.  The warehouse code determines which
  // Product column to update (SHOWROOM → shuwaikhShowroom, BASEMENT →
  // shuwaikhBasement).  totalWarehouses is always recomputed as the sum.
  const warehouse = await db.warehouse.findUnique({
    where: { id: input.warehouseId },
    select: { code: true },
  })
  if (warehouse) {
    const product = await db.product.findUnique({
      where: { id: input.productId },
      select: { shuwaikhShowroom: true, shuwaikhBasement: true },
    })
    if (product) {
      let newShowroom = product.shuwaikhShowroom
      let newBasement = product.shuwaikhBasement
      if (warehouse.code === 'SHOWROOM') {
        newShowroom = quantityAfter
      } else if (warehouse.code === 'BASEMENT') {
        newBasement = quantityAfter
      }
      await db.product.update({
        where: { id: input.productId },
        data: {
          shuwaikhShowroom: newShowroom,
          shuwaikhBasement: newBasement,
          totalWarehouses: newShowroom + newBasement,
        },
      })
    }
  }

  return {
    transactionId: tx.id,
    quantityBefore,
    quantityChanged: input.quantityChanged,
    quantityAfter,
  }
}

/**
 * Transfer stock from one warehouse to another.  Creates two ledger entries
 * (stock-out from source, stock-in to destination) linked by reference number.
 */
export async function transferStock(
  productId: string,
  variantId: string | null,
  fromWarehouseId: string,
  toWarehouseId: string,
  quantity: number,
  referenceNumber: string,
  notes?: string,
  user?: string,
): Promise<{ out: InventoryTransactionResult; inn: InventoryTransactionResult }> {
  if (quantity <= 0) throw new Error('Transfer quantity must be positive')
  if (fromWarehouseId === toWarehouseId) throw new Error('Source and destination must differ')

  const out = await recordTransaction({
    productId,
    variantId,
    warehouseId: fromWarehouseId,
    type: 'transfer',
    quantityChanged: -quantity,
    reason: `Transfer to another warehouse`,
    referenceNumber,
    notes,
    user,
  })

  const inn = await recordTransaction({
    productId,
    variantId,
    warehouseId: toWarehouseId,
    type: 'transfer',
    quantityChanged: quantity,
    reason: `Transfer from another warehouse`,
    referenceNumber,
    notes,
    user,
  })

  return { out, inn }
}

// ----- Valuation helpers -------------------------------------------------

export interface InventoryValuation {
  totalValue: number
  totalUnits: number
  byWarehouse: { id: string; name: string; code: string; units: number; value: number }[]
}

/**
 * Compute inventory valuation using product price as the unit value proxy
 * (real systems use average cost; the schema supports adding that later).
 * Sums across all VariantInventory rows.
 */
export async function computeInventoryValuation(): Promise<InventoryValuation> {
  const rows = await db.variantInventory.findMany({
    include: {
      variant: { select: { price: true, productId: true } },
      warehouse: { select: { id: true, name: true, code: true } },
    },
  })

  const byWarehouseMap = new Map<string, { id: string; name: string; code: string; units: number; value: number }>()
  let totalValue = 0
  let totalUnits = 0

  for (const row of rows) {
    const unitValue = row.variant.price ?? 0
    const value = row.quantity * unitValue
    totalValue += value
    totalUnits += row.quantity

    const key = row.warehouse.id
    const existing = byWarehouseMap.get(key)
    if (existing) {
      existing.units += row.quantity
      existing.value += value
    } else {
      byWarehouseMap.set(key, {
        id: row.warehouse.id,
        name: row.warehouse.name,
        code: row.warehouse.code,
        units: row.quantity,
        value,
      })
    }
  }

  return {
    totalValue: Math.round(totalValue * 1000) / 1000,
    totalUnits,
    byWarehouse: Array.from(byWarehouseMap.values()).sort((a, b) => b.value - a.value),
  }
}

/**
 * Generate a unique sequential reference number for transfers / POs.
 */
export function generateReferenceNumber(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase()
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${prefix}-${stamp}-${rand}`
}
