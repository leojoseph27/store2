import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/public/departments
// Returns active departments with category + product counts (publishable only).
export async function GET(_req: NextRequest) {
  const departments = await db.department.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    include: {
      categories: {
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, slug: true, image: true },
      },
      _count: { select: { products: { where: { status: { in: ['approved', 'published'] } } } } },
    },
  })
  return NextResponse.json({
    data: departments.map((d) => ({
      id: d.id,
      name: d.name,
      slug: d.slug,
      description: d.description,
      productCount: d._count.products,
      categories: d.categories,
    })),
  })
}
