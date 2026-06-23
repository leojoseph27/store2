import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { slugify } from '@/lib/slug'

// GET /api/categories/[id]
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const cat = await db.category.findUnique({
    where: { id },
    include: {
      department: { select: { id: true, name: true, slug: true } },
      _count: { select: { products: true } },
    },
  })
  if (!cat) return NextResponse.json({ error: 'Category not found' }, { status: 404 })
  return NextResponse.json({
    ...cat,
    departmentName: cat.department?.name,
    createdAt: cat.createdAt.toISOString(),
    updatedAt: cat.updatedAt.toISOString(),
  })
}

// PUT /api/categories/[id]  -> edit (optionally move department).
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const body = (await req.json()) as {
    name?: string
    description?: string | null
    image?: string | null
    isActive?: boolean
    sortOrder?: number
    departmentId?: string // move to a different department
  }
  const existing = await db.category.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Category not found' }, { status: 404 })

  // If moving to a new department, validate + re-slug within that department.
  let slug = existing.slug
  let departmentId = existing.departmentId
  if (body.departmentId && body.departmentId !== existing.departmentId) {
    const dept = await db.department.findUnique({ where: { id: body.departmentId } })
    if (!dept) return NextResponse.json({ error: 'Department not found' }, { status: 404 })
    departmentId = dept.id
    const taken = await db.category.findFirst({
      where: { departmentId: dept.id, slug: slugify(body.name ?? existing.name), NOT: { id } },
    })
    if (taken) return NextResponse.json({ error: 'Slug already in use in target department' }, { status: 409 })
    slug = slugify(body.name ?? existing.name)
  } else if (body.name && body.name.trim() !== existing.name) {
    slug = slugify(body.name)
    const clash = await db.category.findFirst({
      where: { departmentId, slug, NOT: { id } },
    })
    if (clash) return NextResponse.json({ error: 'Slug already in use' }, { status: 409 })
  }

  const updated = await db.category.update({
    where: { id },
    data: {
      name: body.name?.trim() ?? undefined,
      slug,
      description: body.description !== undefined ? (body.description?.trim() || null) : undefined,
      image: body.image !== undefined ? (body.image || null) : undefined,
      isActive: body.isActive,
      sortOrder: body.sortOrder,
      departmentId,
    },
    include: {
      department: { select: { id: true, name: true, slug: true } },
      _count: { select: { products: true } },
    },
  })
  return NextResponse.json({
    ...updated,
    departmentName: updated.department?.name,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  })
}

// DELETE /api/categories/[id]  (products get SetNull on categoryId)
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const existing = await db.category.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Category not found' }, { status: 404 })
  await db.category.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
