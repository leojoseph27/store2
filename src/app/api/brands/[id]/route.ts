import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { slugify } from '@/lib/slug'

// GET /api/brands/[id]  (id may be the cuid or the slug)
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const brand = await db.brand.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    include: { _count: { select: { products: true } } },
  })
  if (!brand) return NextResponse.json({ error: 'Brand not found' }, { status: 404 })
  return NextResponse.json({
    ...brand,
    createdAt: brand.createdAt.toISOString(),
    updatedAt: brand.updatedAt.toISOString(),
  })
}

// PUT /api/brands/[id]  -> update a brand.
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const body = (await req.json()) as {
    name?: string
    description?: string | null
    logoUrl?: string | null
    country?: string | null
    website?: string | null
    isActive?: boolean
    sortOrder?: number
  }
  const existing = await db.brand.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Brand not found' }, { status: 404 })

  let slug = existing.slug
  if (body.name && body.name.trim() !== existing.name) {
    slug = slugify(body.name)
    const clash = await db.brand.findFirst({ where: { slug, NOT: { id } } })
    if (clash) return NextResponse.json({ error: 'Slug already in use' }, { status: 409 })
  }

  // Normalize website URL when provided.
  let website: string | null | undefined = undefined
  if (body.website !== undefined) {
    const w = body.website?.trim() ?? ''
    website = w ? (/^https?:\/\//i.test(w) ? w : `https://${w}`) : null
  }

  const updated = await db.brand.update({
    where: { id },
    data: {
      name: body.name?.trim() ?? undefined,
      slug,
      description:
        body.description !== undefined ? (body.description?.trim() || null) : undefined,
      logoUrl: body.logoUrl !== undefined ? (body.logoUrl || null) : undefined,
      country: body.country !== undefined ? (body.country?.trim() || null) : undefined,
      website,
      isActive: body.isActive,
      sortOrder: body.sortOrder,
    },
    include: { _count: { select: { products: true } } },
  })
  return NextResponse.json({
    ...updated,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  })
}

// DELETE /api/brands/[id]  (products get SetNull on brandId)
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const existing = await db.brand.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Brand not found' }, { status: 404 })
  await db.brand.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
