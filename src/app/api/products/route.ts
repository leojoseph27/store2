import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude, resolveSortBy, type ProductWithRelations } from '@/lib/product-include'
import type { ProductInput, ProductListResponse } from '@/lib/types'

function serialize(product: ProductWithRelations) {
  return {
    ...product,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  }
}

// GET /api/products
// Supports: search, page, pageSize, sortBy, sortDir, minPrice, maxPrice,
// inStockOnly, ids (comma separated for bulk fetch / export selection).
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const search = params.get('search')?.trim() || undefined
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? '20')))
  const sortBy = resolveSortBy(params.get('sortBy') ?? undefined)
  const sortDir = (params.get('sortDir') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc'
  const minPrice = params.get('minPrice')
  const maxPrice = params.get('maxPrice')
  const inStockOnly = params.get('inStockOnly') === 'true'
  const outOfStockOnly = params.get('outOfStockOnly') === 'true'
  const departmentId = params.get('departmentId') || undefined
  const categoryId = params.get('categoryId') || undefined
  const idsParam = params.get('ids')

  const where: Record<string, unknown> = { AND: [] }
  if (search) {
    ;(where.AND as unknown[]).push({
      OR: [
        { productName: { contains: search } },
        { ndNumber: { contains: search } },
        { barcode: { contains: search } },
        { itemCode: { contains: search } },
        { shortDescription: { contains: search } },
      ],
    })
  }
  if (minPrice || maxPrice) {
    const priceFilter: Record<string, unknown> = {}
    if (minPrice) priceFilter.gte = Number(minPrice)
    if (maxPrice) priceFilter.lte = Number(maxPrice)
    ;(where.AND as unknown[]).push({ price: priceFilter })
  }
  if (inStockOnly) {
    ;(where.AND as unknown[]).push({ totalWarehouses: { gt: 0 } })
  }
  if (outOfStockOnly) {
    ;(where.AND as unknown[]).push({ totalWarehouses: 0 })
  }
  if (departmentId) {
    ;(where.AND as unknown[]).push({ departmentId })
  }
  if (categoryId) {
    ;(where.AND as unknown[]).push({ categoryId })
  }
  if (idsParam) {
    const ids = idsParam.split(',').map((id) => id.trim()).filter(Boolean)
    ;(where.AND as unknown[]).push({ id: { in: ids } })
  }

  const [total, rows] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      include: productFullInclude,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  const body: ProductListResponse = {
    data: rows.map(serialize),
    total,
    page,
    pageSize,
  }
  return NextResponse.json(body)
}

// POST /api/products  -> create a single product with all child collections.
export async function POST(req: NextRequest) {
  const input = (await req.json()) as ProductInput
  if (!input?.productName || !input.productName.trim()) {
    return NextResponse.json({ error: 'Product Name is required' }, { status: 400 })
  }

  // Uniqueness validation (ND Number is allowed to repeat).
  const conflicts: string[] = []
  if (input.barcode) {
    if (await db.product.findFirst({ where: { barcode: input.barcode } }))
      conflicts.push('Barcode already exists')
  }
  if (input.itemCode) {
    if (await db.product.findFirst({ where: { itemCode: input.itemCode } }))
      conflicts.push('ItemCode already exists')
  }
  if (conflicts.length) {
    return NextResponse.json({ error: conflicts.join('; ') }, { status: 409 })
  }

  const created = await db.product.create({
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
      totalWarehouses: input.totalWarehouses ?? 0,
      primaryImageUrl: input.images?.find((i) => i.isPrimary)?.imageUrl ?? input.images?.[0]?.imageUrl ?? null,
      departmentId: input.departmentId ?? null,
      categoryId: input.categoryId ?? null,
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
    },
    include: productFullInclude,
  })

  return NextResponse.json(serialize(created), { status: 201 })
}
