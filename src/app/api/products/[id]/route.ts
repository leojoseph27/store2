import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude, type ProductWithRelations } from '@/lib/product-include'
import { validateForApproval } from '@/lib/completion'
import type { ProductInput, Product } from '@/lib/types'

function serialize(product: ProductWithRelations) {
  return {
    ...product,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  }
}

// GET /api/products/[id]
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const product = await db.product.findUnique({ where: { id }, include: productFullInclude })
  if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 })
  return NextResponse.json(serialize(product))
}

// PUT /api/products/[id]
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const input = (await req.json()) as ProductInput
  const existing = await db.product.findUnique({ where: { id }, include: productFullInclude })
  if (!existing) return NextResponse.json({ error: 'Product not found' }, { status: 404 })

  if (!input.productName?.trim()) {
    return NextResponse.json({ error: 'Product Name is required' }, { status: 400 })
  }

  // Uniqueness checks (excluding self). ND Number may repeat.
  const conflicts: string[] = []
  if (input.barcode) {
    const c = await db.product.findFirst({ where: { barcode: input.barcode, NOT: { id } } })
    if (c) conflicts.push('Barcode already exists')
  }
  if (input.itemCode) {
    const c = await db.product.findFirst({ where: { itemCode: input.itemCode, NOT: { id } } })
    if (c) conflicts.push('ItemCode already exists')
  }
  if (conflicts.length) {
    return NextResponse.json({ error: conflicts.join('; ') }, { status: 409 })
  }

  // Approval gate: a product cannot be set to 'approved' unless it passes
  // the required-field validation.  We synthesize a Product-shaped object
  // from the input to run the validator against the post-save state.
  if (input.status === 'approved') {
    const synthetic: Product = {
      ...existing,
      ...input,
      department: existing.department,
      category: existing.category,
      features: input.features ?? existing.features,
      specifications: input.specifications ?? existing.specifications,
      applications: input.applications ?? existing.applications,
      colors: input.colors ?? existing.colors,
      materials: input.materials ?? existing.materials,
      images: input.images ?? existing.images,
      primaryImageUrl: input.images?.find((i) => i.isPrimary)?.imageUrl ?? input.images?.[0]?.imageUrl ?? existing.primaryImageUrl,
    } as unknown as Product
    const validation = validateForApproval(synthetic)
    if (!validation.valid) {
      return NextResponse.json(
        { error: `Cannot approve: ${validation.errors.join('; ')}` },
        { status: 422 },
      )
    }
  }

  // Replace child collections atomically.
  await db.productFeature.deleteMany({ where: { productId: id } })
  await db.productSpecification.deleteMany({ where: { productId: id } })
  await db.productApplication.deleteMany({ where: { productId: id } })
  await db.productColor.deleteMany({ where: { productId: id } })
  await db.productMaterial.deleteMany({ where: { productId: id } })
  await db.productAdditionalInfo.deleteMany({ where: { productId: id } })
  await db.productImage.deleteMany({ where: { productId: id } })
  // Replace variants (their images + inventory cascade on delete).
  await db.productVariant.deleteMany({ where: { productId: id } })

  const updated = await db.product.update({
    where: { id },
    data: {
      sr: input.sr ?? null,
      productName: input.productName.trim(),
      productOverview: input.productOverview ?? null,
      shortDescription: input.shortDescription ?? null,
      exceedEnglishDescription: input.exceedEnglishDescription ?? null,
      exceedArabicDescription: input.exceedArabicDescription ?? null,
      ndNumber: input.ndNumber ?? null,
      barcode: input.barcode ?? null,
      length: input.length ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      diameter: input.diameter ?? null,
      volume: input.volume ?? null,
      madeIn: input.madeIn ?? null,
      pcs: input.pcs ?? null,
      price: input.price ?? null,
      itemCode: input.itemCode ?? null,
      shuwaikhShowroom: input.shuwaikhShowroom ?? 0,
      shuwaikhBasement: input.shuwaikhBasement ?? 0,
      totalWarehouses: (input.shuwaikhShowroom ?? 0) + (input.shuwaikhBasement ?? 0),
      lowStockThreshold: input.lowStockThreshold ?? existing.lowStockThreshold,
      isVisible: input.isVisible ?? existing.isVisible,
      isDiscontinued: input.isDiscontinued ?? existing.isDiscontinued,
      primaryImageUrl:
        input.images?.find((i) => i.isPrimary)?.imageUrl ?? input.images?.[0]?.imageUrl ?? null,
      departmentId: input.departmentId ?? null,
      categoryId: input.categoryId ?? null,
      brandId: input.brandId ?? null,
      status: input.status ?? existing.status,
      // SEO
      slug: input.slug ?? null,
      metaTitle: input.metaTitle ?? null,
      metaDescription: input.metaDescription ?? null,
      keywords: input.keywords ?? null,
      canonicalUrl: input.canonicalUrl ?? null,
      ogTitle: input.ogTitle ?? null,
      ogDescription: input.ogDescription ?? null,
      ogImage: input.ogImage ?? null,
      // Homepage flags
      isFeatured: input.isFeatured ?? false,
      isBestSeller: input.isBestSeller ?? false,
      isNewArrival: input.isNewArrival ?? false,
      isPromotional: input.isPromotional ?? false,
      isClearance: input.isClearance ?? false,
      isRecommended: input.isRecommended ?? false,
      features: input.features?.length
        ? { create: input.features.map((f, i) => ({ feature: f.feature, sortOrder: f.sortOrder ?? i })) }
        : undefined,
      specifications: input.specifications?.length
        ? { create: input.specifications.map((s, i) => ({ specification: s.specification, sortOrder: s.sortOrder ?? i })) }
        : undefined,
      applications: input.applications?.length
        ? { create: input.applications.map((a, i) => ({ application: a.application, sortOrder: a.sortOrder ?? i })) }
        : undefined,
      colors: input.colors?.length ? { create: input.colors.map((c) => ({ color: c.color })) } : undefined,
      materials: input.materials?.length ? { create: input.materials.map((m) => ({ material: m.material })) } : undefined,
      additionalInfos: input.additionalInfos?.length
        ? { create: input.additionalInfos.map((a) => ({ info: a.info })) }
        : undefined,
      images: input.images?.length
        ? {
            create: input.images.map((img, i) => ({
              imageUrl: img.imageUrl,
              thumbUrl: img.thumbUrl ?? null,
              isPrimary: img.isPrimary ?? i === 0,
              sortOrder: img.sortOrder ?? i,
            })),
          }
        : undefined,
      variants: input.variants?.length
        ? {
            create: input.variants.map((v, i) => ({
              name: v.name,
              sku: v.sku ?? null,
              barcode: v.barcode ?? null,
              price: v.price ?? null,
              length: v.length ?? null,
              width: v.width ?? null,
              height: v.height ?? null,
              weight: v.weight ?? null,
              isActive: v.isActive ?? true,
              sortOrder: v.sortOrder ?? i,
              images: v.images?.length
                ? {
                    create: v.images.map((vi, j) => ({
                      imageUrl: vi.imageUrl,
                      isPrimary: vi.isPrimary ?? j === 0,
                      sortOrder: vi.sortOrder ?? j,
                    })),
                  }
                : undefined,
            })),
          }
        : undefined,
    },
    include: productFullInclude,
  })

  return NextResponse.json(serialize(updated))
}

// DELETE /api/products/[id]
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const existing = await db.product.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Product not found' }, { status: 404 })
  // Cascade deletes handle the child tables.
  await db.product.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
