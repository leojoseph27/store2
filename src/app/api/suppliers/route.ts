import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/suppliers  -> list all suppliers with PO counts.
// Pass ?withInactive=true to include disabled suppliers.
export async function GET(req: NextRequest) {
  const withInactive = req.nextUrl.searchParams.get('withInactive') === 'true'
  const suppliers = await db.supplier.findMany({
    where: withInactive ? undefined : { isActive: true },
    orderBy: [{ name: 'asc' }],
    include: {
      _count: { select: { purchaseOrders: true } },
    },
  })
  return NextResponse.json({ data: suppliers.map(serialize) })
}

// POST /api/suppliers  -> create a new supplier.
export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    name?: string
    contactPerson?: string
    phone?: string
    email?: string
    website?: string
    address?: string
    country?: string
    notes?: string
    isActive?: boolean
  }

  if (!body?.name?.trim()) {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  }

  // Light email validation when provided.
  if (body.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
  }

  // Normalize website URL: ensure it has a scheme.
  let website: string | null = null
  if (body.website?.trim()) {
    const w = body.website.trim()
    website = /^https?:\/\//i.test(w) ? w : `https://${w}`
  }

  try {
    const created = await db.supplier.create({
      data: {
        name: body.name!.trim(),
        contactPerson: body.contactPerson?.trim() || null,
        phone: body.phone?.trim() || null,
        email: body.email?.trim() || null,
        website,
        address: body.address?.trim() || null,
        country: body.country?.trim() || null,
        notes: body.notes?.trim() || null,
        isActive: body.isActive ?? true,
      },
      include: { _count: { select: { purchaseOrders: true } } },
    })
    return NextResponse.json(serialize(created), { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.includes('Unique')) {
      return NextResponse.json(
        { error: 'A supplier with that name already exists' },
        { status: 409 },
      )
    }
    return NextResponse.json({ error: 'Failed to create supplier' }, { status: 500 })
  }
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
