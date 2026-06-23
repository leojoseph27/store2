import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude, resolveSortBy } from '@/lib/product-include'
import { productsToWorkbook, workbookToBuffer } from '@/lib/excel'
import type { ProductWithRelations } from '@/lib/product-include'

// GET /api/export/excel
// Query: ids (comma separated) to export a subset, otherwise exports all.
//        Mirrors the /api/products list filters: search, sortBy, sortDir,
//        minPrice, maxPrice, inStockOnly, departmentId, categoryId, colors,
//        materials, countries, visibility, stockStatus.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const params = req.nextUrl.searchParams
  const search = params.get('search')?.trim() || undefined
  const sortBy = resolveSortBy(params.get('sortBy') ?? undefined)
  const sortDir = (params.get('sortDir') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc'
  const idsParam = params.get('ids')
  const minPrice = params.get('minPrice')
  const maxPrice = params.get('maxPrice')
  const inStockOnly = params.get('inStockOnly') === 'true'
  const departmentId = params.get('departmentId') || undefined
  const categoryId = params.get('categoryId') || undefined
  const visibility = params.get('visibility')?.trim() || undefined
  const stockStatus = params.get('stockStatus')?.trim() || undefined
  const colorsParam = params.get('colors')?.trim() || undefined
  const materialsParam = params.get('materials')?.trim() || undefined
  const countriesParam = params.get('countries')?.trim() || undefined
  const colors = colorsParam ? colorsParam.split(',').map((c) => c.trim()).filter(Boolean) : undefined
  const materials = materialsParam ? materialsParam.split(',').map((m) => m.trim()).filter(Boolean) : undefined
  const countries = countriesParam ? countriesParam.split(',').map((c) => c.trim()).filter(Boolean) : undefined

  const where: Record<string, unknown> = { AND: [] }
  if (search) {
    ;(where.AND as unknown[]).push({
      OR: [
        { productName: { contains: search } },
        { ndNumber: { contains: search } },
        { barcode: { contains: search } },
        { itemCode: { contains: search } },
      ],
    })
  }
  if (minPrice || maxPrice) {
    const priceFilter: Record<string, unknown> = {}
    if (minPrice) priceFilter.gte = Number(minPrice)
    if (maxPrice) priceFilter.lte = Number(maxPrice)
    ;(where.AND as unknown[]).push({ price: priceFilter })
  }
  if (inStockOnly) (where.AND as unknown[]).push({ totalWarehouses: { gt: 0 } })
  if (departmentId) (where.AND as unknown[]).push({ departmentId })
  if (categoryId) (where.AND as unknown[]).push({ categoryId })
  if (visibility === 'visible') (where.AND as unknown[]).push({ isVisible: true })
  else if (visibility === 'hidden') (where.AND as unknown[]).push({ isVisible: false })
  if (colors && colors.length > 0) {
    ;(where.AND as unknown[]).push({ colors: { some: { color: { in: colors } } } })
  }
  if (materials && materials.length > 0) {
    ;(where.AND as unknown[]).push({ materials: { some: { material: { in: materials } } } })
  }
  if (countries && countries.length > 0) {
    ;(where.AND as unknown[]).push({ madeIn: { in: countries } })
  }
  if (idsParam) {
    const ids = idsParam.split(',').map((id) => id.trim()).filter(Boolean)
    ;(where.AND as unknown[]).push({ id: { in: ids } })
  }

  let products = await db.product.findMany({
    where,
    include: productFullInclude,
    orderBy: { [sortBy]: sortDir },
  })

  // stockStatus post-filter (SQLite can't compare two columns in Prisma).
  if (stockStatus === 'in' || stockStatus === 'low' || stockStatus === 'out') {
    products = products.filter((p) => {
      const stock = p.totalWarehouses ?? 0
      const thresh = p.lowStockThreshold ?? 0
      const s = stock === 0 ? 'out' : stock <= thresh ? 'low' : 'in'
      return s === stockStatus
    })
  }

  const wb = productsToWorkbook(products as ProductWithRelations[])
  const buffer = Buffer.from(workbookToBuffer(wb))

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="products-export-${stamp}.xlsx"`,
    },
  })
}
