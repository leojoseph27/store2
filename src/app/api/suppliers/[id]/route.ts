import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/suppliers/[id]
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const supplier = await db.supplier.findUnique({
    where: { id },
    include: { _count: { select: { purchaseOrders: true } } },
  })
  if (!supplier) {
    return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })
  }
  return NextResponse.json(serialize(supplier))
}

// PUT /api/suppliers/[id]  -> partial update.
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const body = (await req.json()) as {
    name?: string
    contactPerson?: string | null
    phone?: string | null
    email?: string | null
    website?: string | null
    address?: string | null
    country?: string | null
    notes?: string | null
    isActive?: boolean
  }

  const existing = await db.supplier.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })
  }

  // If renaming, make sure the new name is not already taken.
  if (body.name && body.name.trim() !== existing.name) {
    const clash = await db.supplier.findFirst({
      where: { name: body.name.trim(), NOT: { id } },
    })
    if (clash) {
      return NextResponse.json(
        { error: 'A supplier with that name already exists' },
        { status: 409 },
      )
    }
  }

  // Validate email format when provided.
  if (body.email !== undefined && body.email?.trim()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }
  }

  // Normalize website URL when provided.
  let website: string | null | undefined = undefined
  if (body.website !== undefined) {
    const w = body.website?.trim() ?? ''
    website = w ? (/^https?:\/\//i.test(w) ? w : `https://${w}`) : null
  }

  try {
    const updated = await db.supplier.update({
      where: { id },
      data: {
        name: body.name?.trim() ?? undefined,
        contactPerson:
          body.contactPerson !== undefined ? (body.contactPerson?.trim() || null) : undefined,
        phone: body.phone !== undefined ? (body.phone?.trim() || null) : undefined,
        email: body.email !== undefined ? (body.email?.trim() || null) : undefined,
        website,
        address: body.address !== undefined ? (body.address?.trim() || null) : undefined,
        country: body.country !== undefined ? (body.country?.trim() || null) : undefined,
        notes: body.notes !== undefined ? (body.notes?.trim() || null) : undefined,
        isActive: body.isActive,
      },
      include: { _count: { select: { purchaseOrders: true } } },
    })
    return NextResponse.json(serialize(updated))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.includes('Unique')) {
      return NextResponse.json(
        { error: 'A supplier with that name already exists' },
        { status: 409 },
      )
    }
    return NextResponse.json({ error: 'Failed to update supplier' }, { status: 500 })
  }
}

// DELETE /api/suppliers/[id]
// Deleting a supplier cascades to all its PurchaseOrders (and their items) per
// the Prisma schema (Supplier.purchaseOrders uses onDelete: Cascade).  We
// report the PO count back in the response so the UI can warn the operator.
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const existing = await db.supplier.findUnique({
    where: { id },
    include: { _count: { select: { purchaseOrders: true } } },
  })
  if (!existing) {
    return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })
  }
  const poCount = existing._count.purchaseOrders
  await db.supplier.delete({ where: { id } })
  return NextResponse.json({ success: true, cascaded: { purchaseOrders: poCount } })
}

function serialize(s: {
  id: string
  name: string
  contactPerson: string | null
  phone: string | null
  email: string | null
  website: string | null
  address: string | null
  country: string | null
  notes: string | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  _count?: { purchaseOrders: number }
}) {
  return {
    ...s,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }
}
