import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { slugify } from '@/lib/slug'

// GET /api/departments/[id]  (id may be the cuid or the slug)
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const dept = await db.department.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    include: {
      categories: { orderBy: { sortOrder: 'asc' }, include: { _count: { select: { products: true } } } },
      _count: { select: { products: true } },
    },
  })
  if (!dept) return NextResponse.json({ error: 'Department not found' }, { status: 404 })
  return NextResponse.json({
    ...dept,
    createdAt: dept.createdAt.toISOString(),
    updatedAt: dept.updatedAt.toISOString(),
    categories: dept.categories.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  })
}

// PUT /api/departments/[id]
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const body = (await req.json()) as { name?: string; description?: string | null; isActive?: boolean; sortOrder?: number }
  const existing = await db.department.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Department not found' }, { status: 404 })

  let slug = existing.slug
  if (body.name && body.name.trim() !== existing.name) {
    slug = slugify(body.name)
    const clash = await db.department.findFirst({ where: { slug, NOT: { id } } })
    if (clash) return NextResponse.json({ error: 'Slug already in use' }, { status: 409 })
  }

  const updated = await db.department.update({
    where: { id },
    data: {
      name: body.name?.trim() ?? undefined,
      slug,
      description: body.description !== undefined ? (body.description?.trim() || null) : undefined,
      isActive: body.isActive,
      sortOrder: body.sortOrder,
    },
    include: { _count: { select: { categories: true, products: true } } },
  })
  return NextResponse.json({ ...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() })
}

// DELETE /api/departments/[id]  (cascade deletes categories; products get SetNull)
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const existing = await db.department.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Department not found' }, { status: 404 })
  await db.department.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
