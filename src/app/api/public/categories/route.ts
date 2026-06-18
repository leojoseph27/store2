import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/public/categories?department=<slug>
// Returns active categories, optionally filtered by department slug.
export async function GET(req: NextRequest) {
  const departmentSlug = req.nextUrl.searchParams.get('department') || undefined
  const categories = await db.category.findMany({
    where: {
      isActive: true,
      ...(departmentSlug ? { department: { slug: departmentSlug } } : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      department: { select: { name: true, slug: true } },
      _count: { select: { products: { where: { status: { in: ['approved', 'published'] } } } } },
    },
  })
  return NextResponse.json({
    data: categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      image: c.image,
      department: c.department,
      productCount: c._count.products,
    })),
  })
}
