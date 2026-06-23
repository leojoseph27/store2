import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { slugify, uniqueSlug } from '@/lib/slug'

// GET /api/categories?departmentId=...  (optionally filter by department)
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const departmentId = req.nextUrl.searchParams.get('departmentId') || undefined
  const withInactive = req.nextUrl.searchParams.get('withInactive') === 'true'
  const categories = await db.category.findMany({
    where: {
      ...(departmentId ? { departmentId } : {}),
      ...(withInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      department: { select: { id: true, name: true, slug: true } },
      _count: { select: { products: true } },
    },
  })
  return NextResponse.json({
    data: categories.map((c) => ({
      ...c,
      departmentName: c.department?.name,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  })
}

// POST /api/categories  -> create a category under a department.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as {
    departmentId: string
    name: string
    description?: string
    image?: string
    isActive?: boolean
    sortOrder?: number
  }
  if (!body?.departmentId || !body?.name?.trim()) {
    return NextResponse.json({ error: 'departmentId and name are required' }, { status: 400 })
  }
  const dept = await db.department.findUnique({ where: { id: body.departmentId } })
  if (!dept) return NextResponse.json({ error: 'Department not found' }, { status: 404 })

  const existing = await db.category.findMany({
    where: { departmentId: dept.id },
    select: { slug: true },
  })
  const slug = uniqueSlug(slugify(body.name), new Set(existing.map((c) => c.slug)))

  const created = await db.category.create({
    data: {
      departmentId: dept.id,
      name: body.name.trim(),
      slug,
      description: body.description?.trim() || null,
      image: body.image || null,
      isActive: body.isActive ?? true,
      sortOrder: body.sortOrder ?? existing.length,
    },
    include: {
      department: { select: { id: true, name: true, slug: true } },
      _count: { select: { products: true } },
    },
  })
  return NextResponse.json(
    {
      ...created,
      departmentName: created.department?.name,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    },
    { status: 201 },
  )
}
