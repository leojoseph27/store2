import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { transferStock } from '@/lib/inventory'

type TransferStatus = 'draft' | 'pending' | 'approved' | 'completed' | 'cancelled'

// GET /api/inventory/transfers/[id]
//   Returns a single transfer with all its items (product names joined).
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const t = await db.stockTransfer.findUnique({
    where: { id },
    include: {
      fromWarehouse: { select: { id: true, name: true, code: true } },
      toWarehouse: { select: { id: true, name: true, code: true } },
      items: { orderBy: { id: 'asc' } },
    },
  })
  if (!t) {
    return NextResponse.json({ error: 'Transfer not found' }, { status: 404 })
  }

  // StockTransferItem has no FK relation to Product/Variant — fetch names
  // separately to enrich the response.
  const productIds = Array.from(new Set(t.items.map((i) => i.productId).filter(Boolean))) as string[]
  const variantIds = Array.from(new Set(t.items.map((i) => i.variantId).filter(Boolean) as string[]))
  const [products, variants] = await Promise.all([
    productIds.length
      ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, productName: true } })
      : Promise.resolve([]),
    variantIds.length
      ? db.productVariant.findMany({ where: { id: { in: variantIds } }, select: { id: true, name: true, sku: true } })
      : Promise.resolve([]),
  ])
  const productNameById = new Map(products.map((p) => [p.id, p.productName]))
  const variantById = new Map(variants.map((v) => [v.id, v]))

  return NextResponse.json({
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
    items: t.items.map((it) => {
      const v = it.variantId ? variantById.get(it.variantId) : undefined
      return {
        id: it.id,
        stockTransferId: it.stockTransferId,
        productId: it.productId,
        productName: productNameById.get(it.productId) ?? null,
        variantId: it.variantId,
        variantName: v?.name ?? null,
        variantSku: v?.sku ?? null,
        quantity: it.quantity,
      }
    }),
  })
}

// PUT /api/inventory/transfers/[id]
//   Updates a transfer's status (and optionally notes).  When the status is
//   advanced to `completed`, we move stock for every item via transferStock()
//   — two ledger rows per item (stock-out from source, stock-in to dest)
//   linked by the transferNumber — then stamp completedDate.
//
//   Body:
//     status     one of: draft | pending | approved | completed | cancelled
//     notes?     optional new notes
//
//   A transfer can only be completed once.  Re-completing or completing an
//   already-cancelled transfer returns 409.
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const body = (await req.json()) as { status?: string; notes?: string | null }

  const existing = await db.stockTransfer.findUnique({
    where: { id },
    include: { items: true },
  })
  if (!existing) {
    return NextResponse.json({ error: 'Transfer not found' }, { status: 404 })
  }

  const allowed: TransferStatus[] = ['draft', 'pending', 'approved', 'completed', 'cancelled']
  const newStatus = body.status as TransferStatus | undefined
  if (newStatus && !allowed.includes(newStatus)) {
    return NextResponse.json(
      { error: `status must be one of: ${allowed.join(', ')}` },
      { status: 400 },
    )
  }

  // Guard: completing an already-terminal transfer is a no-op error.
  if (newStatus === 'completed' && existing.status === 'completed') {
    return NextResponse.json(
      { error: 'Transfer is already completed' },
      { status: 409 },
    )
  }
  if (newStatus === 'completed' && existing.status === 'cancelled') {
    return NextResponse.json(
      { error: 'Cannot complete a cancelled transfer' },
      { status: 409 },
    )
  }
  if (newStatus === 'completed' && existing.items.length === 0) {
    return NextResponse.json(
      { error: 'Cannot complete a transfer with no items' },
      { status: 400 },
    )
  }

  try {
    // If we're transitioning to completed, perform the actual stock movement
    // FIRST so a failure leaves the transfer in its prior state.
    if (newStatus === 'completed' && existing.status !== 'completed') {
      for (const item of existing.items) {
        await transferStock(
          item.productId,
          item.variantId,
          existing.fromWarehouseId,
          existing.toWarehouseId,
          item.quantity,
          existing.transferNumber,
          existing.notes ?? undefined,
          existing.createdBy,
        )
      }
    }

    const updated = await db.stockTransfer.update({
      where: { id },
      data: {
        status: newStatus ?? undefined,
        notes: body.notes !== undefined ? (body.notes?.trim() || null) : undefined,
        completedDate:
          newStatus === 'completed' ? new Date() : existing.completedDate,
      },
      include: {
        fromWarehouse: { select: { id: true, name: true, code: true } },
        toWarehouse: { select: { id: true, name: true, code: true } },
        items: true,
        _count: { select: { items: true } },
      },
    })

    // StockTransferItem has no FK relation to Product/Variant — fetch names
    // separately to enrich the response.
    const productIds = Array.from(new Set(updated.items.map((i) => i.productId).filter(Boolean))) as string[]
    const variantIds = Array.from(new Set(updated.items.map((i) => i.variantId).filter(Boolean) as string[]))
    const [products, variants] = await Promise.all([
      productIds.length
        ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, productName: true } })
        : Promise.resolve([]),
      variantIds.length
        ? db.productVariant.findMany({ where: { id: { in: variantIds } }, select: { id: true, name: true, sku: true } })
        : Promise.resolve([]),
    ])
    const productNameById = new Map(products.map((p) => [p.id, p.productName]))
    const variantById = new Map(variants.map((v) => [v.id, v]))

    return NextResponse.json({
      id: updated.id,
      transferNumber: updated.transferNumber,
      fromWarehouseId: updated.fromWarehouseId,
      toWarehouseId: updated.toWarehouseId,
      fromWarehouseName: updated.fromWarehouse?.name ?? null,
      fromWarehouseCode: updated.fromWarehouse?.code ?? null,
      toWarehouseName: updated.toWarehouse?.name ?? null,
      toWarehouseCode: updated.toWarehouse?.code ?? null,
      status: updated.status,
      transferDate: updated.transferDate.toISOString(),
      completedDate: updated.completedDate ? updated.completedDate.toISOString() : null,
      notes: updated.notes,
      createdBy: updated.createdBy,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      itemCount: updated._count?.items ?? 0,
      items: updated.items.map((it) => {
        const v = it.variantId ? variantById.get(it.variantId) : undefined
        return {
          id: it.id,
          stockTransferId: it.stockTransferId,
          productId: it.productId,
          productName: productNameById.get(it.productId) ?? null,
          variantId: it.variantId,
          variantName: v?.name ?? null,
          variantSku: v?.sku ?? null,
          quantity: it.quantity,
        }
      }),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    // Insufficient stock on a transfer-out → 409.
    if (message.includes('Insufficient stock')) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
