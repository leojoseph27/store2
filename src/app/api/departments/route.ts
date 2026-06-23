import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { slugify, uniqueSlug } from '@/lib/slug'

// GET /api/departments  -> list all departments with category + product counts.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const withInactive = req.nextUrl.searchParams.get('withInactive') === 'true'
  const departments = await db.department.findMany({
    where: withInactive ? undefined : { isActive: true },
    orderBy: { sortOrder: 'asc' },
    include: {
      _count: { select: { categories: true, products: true } },
    },
  })
  return NextResponse.json({ data: departments.map(serialize) })
}

// POST /api/departments  -> create a new department.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as { name: string; description?: string; isActive?: boolean; sortOrder?: number }
  if (!body?.name?.trim()) {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  }
  const existing = await db.department.findMany({ select: { slug: true } })
  const slug = uniqueSlug(slugify(body.name), new Set(existing.map((d) => d.slug)))
  try {
    const created = await db.department.create({
      data: {
        name: body.name.trim(),
        slug,
        description: body.description?.trim() || null,
        isActive: body.isActive ?? true,
        sortOrder: body.sortOrder ?? existing.length,
      },
      include: { _count: { select: { categories: true, products: true } } },
    })
    return NextResponse.json(serialize(created), { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: 'Department already exists' }, { status: 409 })
  }
}

function serialize(d: {
  id: string
  name: string
  slug: string
  description: string | null
  isActive: boolean
  sortOrder: number
  createdAt: Date
  updatedAt: Date
  _count?: { categories: number; products: number }
}) {
  return {
    ...d,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  }
}
