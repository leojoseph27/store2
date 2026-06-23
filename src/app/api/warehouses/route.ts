import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/warehouses  -> list all warehouses (optionally including inactive).
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const withInactive = req.nextUrl.searchParams.get('withInactive') === 'true'
  const warehouses = await db.warehouse.findMany({
    where: withInactive ? undefined : { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: { select: { variantInventory: true, inventoryTransactions: true } },
    },
  })
  return NextResponse.json({ data: warehouses.map(serialize) })
}

// POST /api/warehouses  -> create a new warehouse.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as {
    name: string
    code: string
    address?: string
    isActive?: boolean
    sortOrder?: number
  }
  if (!body?.name?.trim()) {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  }
  if (!body?.code?.trim()) {
    return NextResponse.json({ error: 'Code is required' }, { status: 400 })
  }
  const code = body.code.trim().toUpperCase()
  try {
    const created = await db.warehouse.create({
      data: {
        name: body.name.trim(),
        code,
        address: body.address?.trim() || null,
        isActive: body.isActive ?? true,
        sortOrder: body.sortOrder ?? 0,
      },
      include: {
        _count: { select: { variantInventory: true, inventoryTransactions: true } },
      },
    })
    return NextResponse.json(serialize(created), { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.includes('Unique')) {
      return NextResponse.json(
        { error: 'A warehouse with that name or code already exists' },
        { status: 409 },
      )
    }
    return NextResponse.json({ error: 'Failed to create warehouse' }, { status: 500 })
  }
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
