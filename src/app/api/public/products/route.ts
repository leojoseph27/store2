import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude } from '@/lib/product-include'
import { computeCompletion, isPublishable, PUBLISH_MIN_SCORE } from '@/lib/completion'

// GET /api/public/products
//
// Public ecommerce API.  Only returns products that are publishable:
//   status = 'approved' or 'published'  AND  completion score >= 80%.
//
// Query params:
//   search       — partial match on name, ND, barcode, item code, description
//   department   — department slug
//   category     — category slug
//   brand        — brand slug
//   featured     — "true" to filter isFeatured
//   newArrival   — "true" to filter isNewArrival
//   bestSeller   — "true" to filter isBestSeller
//   promotional  — "true" to filter isPromotional
//   clearance    — "true" to filter isClearance
//   recommended  — "true" to filter isRecommended
//   page, pageSize
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const search = params.get('search')?.trim() || undefined
  const departmentSlug = params.get('department') || undefined
  const categorySlug = params.get('category') || undefined
  const brandSlug = params.get('brand') || undefined
  const featured = params.get('featured') === 'true'
  const newArrival = params.get('newArrival') === 'true'
  const bestSeller = params.get('bestSeller') === 'true'
  const promotional = params.get('promotional') === 'true'
  const clearance = params.get('clearance') === 'true'
  const recommended = params.get('recommended') === 'true'
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(100, Math.max(1, Number(params.get('pageSize') ?? '24')))

  const where: Record<string, unknown> = {
    AND: [
      { status: { in: ['approved', 'published'] } },
      // CRITICAL: hidden products (isVisible=false) must NEVER appear on the
      // public website.  This is the single source of truth for storefront
      // visibility.
      { isVisible: true },
      // Discontinued products are also invisible on the website.
      { isDiscontinued: false },
    ],
  }
  if (search) {
    ;(where.AND as unknown[]).push({
      OR: [
        { productName: { contains: search } },
        { ndNumber: { contains: search } },
        { barcode: { contains: search } },
        { itemCode: { contains: search } },
        { shortDescription: { contains: search } },
        { productOverview: { contains: search } },
      ],
    })
  }
  if (departmentSlug) (where.AND as unknown[]).push({ department: { slug: departmentSlug } })
  if (categorySlug) (where.AND as unknown[]).push({ category: { slug: categorySlug } })
  if (brandSlug) (where.AND as unknown[]).push({ brand: { slug: brandSlug } })
  if (featured) (where.AND as unknown[]).push({ isFeatured: true })
  if (newArrival) (where.AND as unknown[]).push({ isNewArrival: true })
  if (bestSeller) (where.AND as unknown[]).push({ isBestSeller: true })
  if (promotional) (where.AND as unknown[]).push({ isPromotional: true })
  if (clearance) (where.AND as unknown[]).push({ isClearance: true })
  if (recommended) (where.AND as unknown[]).push({ isRecommended: true })

  // Fetch all candidate products, compute completion, filter by score >= 80,
  // then paginate.  Completion isn't a stored column so we filter in JS.
  const candidates = await db.product.findMany({
    where,
    include: productFullInclude,
    orderBy: { productName: 'asc' },
  })

  const publishable = candidates.filter((p) => isPublishable(p as never))
  const total = publishable.length
  const start = (page - 1) * pageSize
  const pageRows = publishable.slice(start, start + pageSize)

  return NextResponse.json({
    data: pageRows.map((p) => ({
      id: p.id,
      productName: p.productName,
      slug: p.slug ?? p.id,
      productOverview: p.productOverview,
      shortDescription: p.shortDescription,
      price: p.price,
      currency: 'KWD',
      stock: p.totalWarehouses,
      // Availability flags for the storefront:
      //   inStock: true if any stock on hand
      //   availability: "in-stock" | "low-stock" | "out-of-stock"
      //   purchasable: false when out of stock (website should disable Add to Cart)
      inStock: p.totalWarehouses > 0,
      availability: p.totalWarehouses === 0 ? 'out-of-stock' : p.totalWarehouses <= p.lowStockThreshold ? 'low-stock' : 'in-stock',
      purchasable: p.totalWarehouses > 0,
      lowStockThreshold: p.lowStockThreshold,
      department: p.department ? { name: p.department.name, slug: p.department.slug } : null,
      category: p.category ? { name: p.category.name, slug: p.category.slug } : null,
      brand: p.brand ? { name: p.brand.name, slug: p.brand.slug, logoUrl: p.brand.logoUrl } : null,
      primaryImage: p.primaryImageUrl,
      images: p.images.map((i) => ({ url: i.imageUrl, isPrimary: i.isPrimary })),
      features: p.features.map((f) => f.feature),
      specifications: p.specifications.map((s) => s.specification),
      colors: p.colors.map((c) => c.color),
      materials: p.materials.map((m) => m.material),
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isNewArrival: p.isNewArrival,
      isPromotional: p.isPromotional,
      isClearance: p.isClearance,
      isRecommended: p.isRecommended,
      variants: p.variants.map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku,
        price: v.price,
        barcode: v.barcode,
      })),
      status: p.status,
      completionScore: computeCompletion(p as never).score,
    })),
    total,
    page,
    pageSize,
    publishMinScore: PUBLISH_MIN_SCORE,
  })
}
