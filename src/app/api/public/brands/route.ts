import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/public/brands
// Returns active brands with product counts (publishable only).
export async function GET(_req: NextRequest) {
  const brands = await db.brand.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    include: {
      _count: { select: { products: { where: { status: { in: ['approved', 'published'] } } } } },
    },
  })
  return NextResponse.json({
    data: brands.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      description: b.description,
      logoUrl: b.logoUrl,
      country: b.country,
      website: b.website,
      productCount: b._count.products,
    })),
  })
}
