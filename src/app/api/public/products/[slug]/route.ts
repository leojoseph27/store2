import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude } from '@/lib/product-include'
import { computeCompletion, isPublishable } from '@/lib/completion'

// GET /api/public/products/[slug]
// Returns a single publishable product by slug (or id fallback).
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  const product = await db.product.findFirst({
    where: { OR: [{ slug }, { id: slug }] },
    include: productFullInclude,
  })
  if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 })
  if (!isPublishable(product as never)) {
    return NextResponse.json({ error: 'Product not available' }, { status: 404 })
  }
  const completion = computeCompletion(product as never)

  // Fetch related products (same category, excluding self).
  const related = await db.product.findMany({
    where: {
      status: { in: ['approved', 'published'] },
      categoryId: product.categoryId,
      NOT: { id: product.id },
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

  return NextResponse.json({
    id: product.id,
    productName: product.productName,
    slug: product.slug ?? product.id,
    productOverview: product.productOverview,
    shortDescription: product.shortDescription,
    exceedEnglishDescription: product.exceedEnglishDescription,
    exceedArabicDescription: product.exceedArabicDescription,
    ndNumber: product.ndNumber,
    barcode: product.barcode,
    itemCode: product.itemCode,
    price: product.price,
    currency: 'KWD',
    stock: product.totalWarehouses,
    length: product.length,
    width: product.width,
    height: product.height,
    diameter: product.diameter,
    volume: product.volume,
    madeIn: product.madeIn,
    department: product.department ? { name: product.department.name, slug: product.department.slug } : null,
    category: product.category ? { name: product.category.name, slug: product.category.slug } : null,
    brand: product.brand ? { name: product.brand.name, slug: product.brand.slug, logoUrl: product.brand.logoUrl } : null,
    primaryImage: product.primaryImageUrl,
    images: product.images.map((i) => ({ url: i.imageUrl, isPrimary: i.isPrimary })),
    features: product.features.map((f) => f.feature),
    specifications: product.specifications.map((s) => s.specification),
    applications: product.applications.map((a) => a.application),
    colors: product.colors.map((c) => c.color),
    materials: product.materials.map((m) => m.material),
    additionalInfos: product.additionalInfos.map((a) => a.info),
    variants: product.variants.map((v) => ({
      id: v.id,
      name: v.name,
      sku: v.sku,
      barcode: v.barcode,
      price: v.price,
      length: v.length,
      width: v.width,
      height: v.height,
      weight: v.weight,
      images: v.images.map((i) => ({ url: i.imageUrl, isPrimary: i.isPrimary })),
      inventory: v.inventory.map((inv) => ({
        warehouse: inv.warehouse.name,
        warehouseCode: inv.warehouse.code,
        quantity: inv.quantity,
      })),
    })),
    isFeatured: product.isFeatured,
    isBestSeller: product.isBestSeller,
    isNewArrival: product.isNewArrival,
    isPromotional: product.isPromotional,
    isClearance: product.isClearance,
    isRecommended: product.isRecommended,
    completionScore: completion.score,
    relatedProducts: related,
  })
}
