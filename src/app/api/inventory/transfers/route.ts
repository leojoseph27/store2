import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { generateReferenceNumber } from '@/lib/inventory'

// GET /api/inventory/transfers
//   Lists stock transfers with from/to warehouse names and an item count for
//   each transfer (so the table can show "3 items" without an extra fetch).
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const transfers = await db.stockTransfer.findMany({
    orderBy: [{ createdAt: 'desc' }],
    include: {
      fromWarehouse: { select: { id: true, name: true, code: true } },
      toWarehouse: { select: { id: true, name: true, code: true } },
      _count: { select: { items: true } },
    },
  })

  const data = transfers.map((t) => ({
    id: t.id,
    transferNumber: t.transferNumber,
    fromWarehouseId: t.fromWarehouseId,
    toWarehouseId: t.toWarehouseId,
    fromWarehouseName: t.fromWarehouse?.name ?? null,
    fromWarehouseCode: t.fromWarehouse?.code ?? null,
    toWarehouseName: t.toWarehouse?.name ?? null,
    toWarehouseCode: t.toWarehouse?.code ?? null,
    status: t.status,
    transferDate: t.transferDate.toISOString(),
    completedDate: t.completedDate ? t.completedDate.toISOString() : null,
    notes: t.notes,
    createdBy: t.createdBy,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    itemCount: t._count?.items ?? 0,
  }))

  return NextResponse.json({ data })
}

// POST /api/inventory/transfers
//   Creates a new stock transfer in `draft` status.  Stock is NOT moved yet —
//   that only happens when the transfer is later PUT to `completed`, which
//   calls transferStock() for each item and stamps completedDate.
//
//   Body:
//     fromWarehouseId  required
//     toWarehouseId    required (must differ from fromWarehouseId)
//     notes?           optional
//     items            { productId, variantId?, quantity }[]  (>= 1 item)
//     createdBy?       optional actor (defaults 'admin')
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as {
    fromWarehouseId?: string
    toWarehouseId?: string
    notes?: string
    items?: { productId: string; variantId?: string | null; quantity: number }[]
    createdBy?: string
  }

  if (!body?.fromWarehouseId || !body?.toWarehouseId) {
    return NextResponse.json(
      { error: 'fromWarehouseId and toWarehouseId are required' },
      { status: 400 },
    )
  }
  if (body.fromWarehouseId === body.toWarehouseId) {
    return NextResponse.json(
      { error: 'Source and destination warehouse must differ' },
      { status: 400 },
    )
  }

  const items = (body.items ?? []).filter(
    (i) => i && i.productId && Number(i.quantity) > 0,
  )
  if (items.length === 0) {
    return NextResponse.json(
      { error: 'At least one item with a positive quantity is required' },
      { status: 400 },
    )
  }

  // Verify both warehouses exist so we fail fast with a clean 404.
  const [fromWh, toWh] = await Promise.all([
    db.warehouse.findUnique({ where: { id: body.fromWarehouseId } }),
    db.warehouse.findUnique({ where: { id: body.toWarehouseId } }),
  ])
  if (!fromWh || !toWh) {
    return NextResponse.json(
      { error: 'Source or destination warehouse not found' },
      { status: 404 },
    )
  }

  const transferNumber = generateReferenceNumber('TRF')

  const created = await db.stockTransfer.create({
    data: {
      transferNumber,
      fromWarehouseId: body.fromWarehouseId,
      toWarehouseId: body.toWarehouseId,
      status: 'draft',
      notes: body.notes?.trim() || null,
      createdBy: body.createdBy?.trim() || 'admin',
      items: {
        create: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId ?? null,
          quantity: Math.trunc(Number(i.quantity)),
        })),
      },
    },
    include: {
      fromWarehouse: { select: { id: true, name: true, code: true } },
      toWarehouse: { select: { id: true, name: true, code: true } },
      items: true,
      _count: { select: { items: true } },
    },
  })

  // StockTransferItem has no FK relation to Product in the schema, so we look
  // up product names separately to enrich the response.
  const productIds = Array.from(new Set(created.items.map((i) => i.productId).filter(Boolean))) as string[]
  const products = productIds.length
    ? await db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, productName: true } })
    : []
  const productNameById = new Map(products.map((p) => [p.id, p.productName]))

  return NextResponse.json(
    {
      id: created.id,
      transferNumber: created.transferNumber,
      fromWarehouseId: created.fromWarehouseId,
      toWarehouseId: created.toWarehouseId,
      fromWarehouseName: created.fromWarehouse?.name ?? null,
      fromWarehouseCode: created.fromWarehouse?.code ?? null,
      toWarehouseName: created.toWarehouse?.name ?? null,
      toWarehouseCode: created.toWarehouse?.code ?? null,
      status: created.status,
      transferDate: created.transferDate.toISOString(),
      completedDate: created.completedDate ? created.completedDate.toISOString() : null,
      notes: created.notes,
      createdBy: created.createdBy,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
      itemCount: created._count?.items ?? 0,
      items: created.items.map((it) => ({
        id: it.id,
        stockTransferId: it.stockTransferId,
        productId: it.productId,
        productName: productNameById.get(it.productId) ?? null,
        variantId: it.variantId,
        quantity: it.quantity,
      })),
    },
    { status: 201 },
  )
}
