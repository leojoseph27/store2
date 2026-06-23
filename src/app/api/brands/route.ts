import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { slugify, uniqueSlug } from '@/lib/slug'

// GET /api/brands  -> list all brands with product counts.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const withInactive = req.nextUrl.searchParams.get('withInactive') === 'true'
  const brands = await db.brand.findMany({
    where: withInactive ? undefined : { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: { select: { products: true } },
    },
  })
  return NextResponse.json({ data: brands.map(serialize) })
}

// POST /api/brands  -> create a new brand (slug auto-generated from name).
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as {
    name: string
    description?: string
    logoUrl?: string
    country?: string
    website?: string
    isActive?: boolean
    sortOrder?: number
  }
  if (!body?.name?.trim()) {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  }
  const existing = await db.brand.findMany({ select: { slug: true } })
  const slug = uniqueSlug(slugify(body.name), new Set(existing.map((b) => b.slug)))

  // Light website validation: if provided, ensure it has a scheme.
  let website: string | null = null
  if (body.website?.trim()) {
    const w = body.website.trim()
    website = /^https?:\/\//i.test(w) ? w : `https://${w}`
  }

  try {
    const created = await db.brand.create({
      data: {
        name: body.name.trim(),
        slug,
        description: body.description?.trim() || null,
        logoUrl: body.logoUrl || null,
        country: body.country?.trim() || null,
        website,
        isActive: body.isActive ?? true,
        sortOrder: body.sortOrder ?? existing.length,
      },
      include: { _count: { select: { products: true } } },
    })
    return NextResponse.json(serialize(created), { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: 'Brand already exists' }, { status: 409 })
  }
}

function serialize(b: {
  id: string
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  country: string | null
  website: string | null
  isActive: boolean
  sortOrder: number
  createdAt: Date
  updatedAt: Date
  _count?: { products: number }
}) {
  return {
    ...b,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }
}
