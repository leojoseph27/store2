import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude } from '@/lib/product-include'
import { isPublishable } from '@/lib/completion'

// GET /api/public/products/related?productId=<id>&type=<type>
// Returns related products via ProductRelationship table or same-category fallback.
// type: related | accessories | replacement | alternative | cross-sell | upsell | frequently-bought-together
export async function GET(req: NextRequest) {
  const productId = req.nextUrl.searchParams.get('productId')
  const type = req.nextUrl.searchParams.get('type') || 'related'
  if (!productId) return NextResponse.json({ error: 'productId is required' }, { status: 400 })

  // Explicit relationships first.
  const rels = await db.productRelationship.findMany({
    where: { fromProductId: productId, type },
    orderBy: { sortOrder: 'asc' },
    take: 12,
  })
  const toIds = rels.map((r) => r.toProductId)

  let products: unknown[] = []
  if (toIds.length > 0) {
    const found = await db.product.findMany({
      where: { id: { in: toIds }, status: { in: ['approved', 'published'] } },
      include: productFullInclude,
    })
    products = found.filter((p) => isPublishable(p as never))
  }

  // Fallback: same category if no explicit relationships.
  if (products.length === 0) {
    const parent = await db.product.findUnique({
      where: { id: productId },
      select: { categoryId: true },
    })
    if (parent?.categoryId) {
      const cats = await db.product.findMany({
        where: {
          status: { in: ['approved', 'published'] },
          categoryId: parent.categoryId,
          NOT: { id: productId },
        },
        take: 6,
        select: {
          id: true,
          productName: true,
          slug: true,
          price: true,
          primaryImageUrl: true,
          brand: { select: { name: true, slug: true } },
        },
      })
      products = cats.filter((p) => isPublishable(p as never))
    }
  }

  return NextResponse.json({ data: products })
}
