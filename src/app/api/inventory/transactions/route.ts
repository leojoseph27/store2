import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/inventory/transactions
//   Lists the immutable inventory ledger with joined product/variant/warehouse
//   names so the UI can render a readable table without N+1 lookups.
//
//   Query params:
//     type         filter by transaction type (stock-in, stock-out, transfer,
//                  adjustment, return, damage)
//     warehouseId  filter by warehouse
//     productId    filter by product
//     limit        cap on rows returned (default 50, max 200)
//     page         1-based page number (default 1)
//     pageSize     rows per page (default 50, max 200) — overrides `limit`
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const sp = req.nextUrl.searchParams
  const type = sp.get('type') || undefined
  const warehouseId = sp.get('warehouseId') || undefined
  const productId = sp.get('productId') || undefined

  // `limit` is the simple cap; `page` + `pageSize` give proper pagination.
  // If the caller passes `limit` we treat it as pageSize for backward compat.
  const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1)
  const pageSize = Math.min(
    200,
    Math.max(
      1,
      parseInt(sp.get('pageSize') || sp.get('limit') || '50', 10) || 50,
    ),
  )
  const take = pageSize
  const skip = (page - 1) * pageSize

  const where: { type?: string; warehouseId?: string; productId?: string } = {}
  if (type) where.type = type
  if (warehouseId) where.warehouseId = warehouseId
  if (productId) where.productId = productId

  const [rows, total] = await Promise.all([
    db.inventoryTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
      skip,
      include: {
        product: { select: { id: true, productName: true } },
        variant: { select: { id: true, name: true, sku: true } },
        warehouse: { select: { id: true, name: true, code: true } },
      },
    }),
    db.inventoryTransaction.count({ where }),
  ])

  const data = rows.map((r) => ({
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
    variantSku: r.variant?.sku ?? null,
    warehouseName: r.warehouse?.name ?? null,
    warehouseCode: r.warehouse?.code ?? null,
  }))

  return NextResponse.json({ data, total, page, pageSize })
}
