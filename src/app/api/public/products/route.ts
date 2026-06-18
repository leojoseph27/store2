import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude } from '@/lib/product-include'
import { computeCompletion, isPublishable, PUBLISH_MIN_SCORE } from '@/lib/completion'

// GET /api/public/products
//
// Public ecommerce API.  Only returns products that are publishable:
//   status = 'approved' or 'published'  AND  completion score >= 80%.
//
// Supports: department (slug), category (slug), search, page, pageSize.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const search = params.get('search')?.trim() || undefined
  const departmentSlug = params.get('department') || undefined
  const categorySlug = params.get('category') || undefined
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(100, Math.max(1, Number(params.get('pageSize') ?? '24')))

  const where: Record<string, unknown> = {
    AND: [{ status: { in: ['approved', 'published'] } }],
  }
  if (search) {
    ;(where.AND as unknown[]).push({
      OR: [
        { productName: { contains: search } },
        { ndNumber: { contains: search } },
        { shortDescription: { contains: search } },
      ],
    })
  }
  if (departmentSlug) {
    ;(where.AND as unknown[]).push({ department: { slug: departmentSlug } })
  }
  if (categorySlug) {
    ;(where.AND as unknown[]).push({ category: { slug: categorySlug } })
  }

  // Fetch all candidate products (approved/published), compute completion,
  // filter by score >= 80, then paginate.  This guarantees the publication
  // rule is enforced even though completion isn't a stored column.
  const candidates = await db.product.findMany({
    where,
    include: productFullInclude,
    orderBy: { productName: 'asc' },
  })

  const publishable = candidates.filter((p) => isPublishable(p as never))
  const total = publishable.length
  const start = (page - 1) * pageSize
  const page_rows = publishable.slice(start, start + pageSize)

  return NextResponse.json({
    data: page_rows.map((p) => ({
      id: p.id,
      productName: p.productName,
      slug: p.ndNumber,
      productOverview: p.productOverview,
      shortDescription: p.shortDescription,
      price: p.price,
      currency: 'KWD',
      stock: p.totalWarehouses,
      department: p.department ? { name: p.department.name, slug: p.department.slug } : null,
      category: p.category ? { name: p.category.name, slug: p.category.slug } : null,
      primaryImage: p.primaryImageUrl,
      images: p.images.map((i) => ({ url: i.imageUrl, isPrimary: i.isPrimary })),
      features: p.features.map((f) => f.feature),
      specifications: p.specifications.map((s) => s.specification),
      colors: p.colors.map((c) => c.color),
      materials: p.materials.map((m) => m.material),
      status: p.status,
      completionScore: computeCompletion(p as never).score,
    })),
    total,
    page,
    pageSize,
    publishMinScore: PUBLISH_MIN_SCORE,
  })
}
