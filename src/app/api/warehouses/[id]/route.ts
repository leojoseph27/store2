import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/warehouses/[id]  (id may be the cuid or the code)
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const warehouse = await db.warehouse.findFirst({
    where: {
      OR: [{ id }, { code: id.toUpperCase() }],
    },
    include: {
      _count: { select: { variantInventory: true, inventoryTransactions: true } },
    },
  })
  if (!warehouse) {
    return NextResponse.json({ error: 'Warehouse not found' }, { status: 404 })
  }
  return NextResponse.json(serialize(warehouse))
}

// PUT /api/warehouses/[id]
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const body = (await req.json()) as {
    name?: string
    code?: string
    address?: string | null
    isActive?: boolean
    sortOrder?: number
  }
  const existing = await db.warehouse.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Warehouse not found' }, { status: 404 })
  }

  // Pre-check uniqueness when changing name or code (gives clearer 409 errors
  // than catching Prisma's generic Unique constraint error).
  if (body.name && body.name.trim() !== existing.name) {
    const clash = await db.warehouse.findFirst({ where: { name: body.name.trim(), NOT: { id } } })
    if (clash) {
      return NextResponse.json({ error: 'A warehouse with that name already exists' }, { status: 409 })
    }
  }
  if (body.code && body.code.trim().toUpperCase() !== existing.code) {
    const clash = await db.warehouse.findFirst({
      where: { code: body.code.trim().toUpperCase(), NOT: { id } },
    })
    if (clash) {
      return NextResponse.json({ error: 'A warehouse with that code already exists' }, { status: 409 })
    }
  }

  try {
    const updated = await db.warehouse.update({
      where: { id },
      data: {
        name: body.name?.trim() ?? undefined,
        code: body.code ? body.code.trim().toUpperCase() : undefined,
        address: body.address !== undefined ? (body.address?.trim() || null) : undefined,
        isActive: body.isActive,
        sortOrder: body.sortOrder,
      },
      include: {
        _count: { select: { variantInventory: true, inventoryTransactions: true } },
      },
    })
    return NextResponse.json(serialize(updated))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.includes('Unique')) {
      return NextResponse.json(
        { error: 'A warehouse with that name or code already exists' },
        { status: 409 },
      )
    }
    return NextResponse.json({ error: 'Failed to update warehouse' }, { status: 500 })
  }
}

// DELETE /api/warehouses/[id]
// Deleting a warehouse cascades to VariantInventory + InventoryTransaction
// (per Prisma schema, both use onDelete: Cascade / SetNull).  We block the
// operation if any stock-on-hand is still recorded to avoid silent data loss.
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const existing = await db.warehouse.findUnique({
    where: { id },
    include: {
      _count: { select: { variantInventory: true, inventoryTransactions: true } },
    },
  })
  if (!existing) {
    return NextResponse.json({ error: 'Warehouse not found' }, { status: 404 })
  }
  if (existing._count.variantInventory > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete: ${existing._count.variantInventory} inventory record(s) still reference this warehouse. Reassign or zero out stock first.`,
      },
      { status: 409 },
    )
  }
  await db.warehouse.delete({ where: { id } })
  return NextResponse.json({ success: true })
}

function serialize(w: {
  id: string
  name: string
  code: string
  address: string | null
  isActive: boolean
  sortOrder: number
  createdAt: Date
  updatedAt: Date
  _count?: { variantInventory: number; inventoryTransactions: number }
}) {
  return {
    ...w,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  }
}
