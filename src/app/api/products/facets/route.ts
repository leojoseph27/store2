import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/products/facets
// Returns the available filter facets (distinct colors, materials, countries)
// for the Products page filter drawer.  Each facet value includes a count of
// how many products have it, so the drawer can show "Black (12)" etc.
//
// The counts respect the "base" filters (search, department, category, price,
// visibility, stockStatus) so the facets narrow as the user filters — but
// they deliberately IGNORE the facet's own selection (so checking "Black"
// doesn't make "Silver" disappear).
//
// Response:
//   {
//     colors:    [{ value: "Black", count: 12 }, ...],
//     materials: [{ value: "Steel", count: 8 }, ...],
//     countries: [{ value: "China", count: 20 }, ...]
//   }

export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const params = req.nextUrl.searchParams
  const search = params.get('search')?.trim() || undefined
  const minPrice = params.get('minPrice')
  const maxPrice = params.get('maxPrice')
  const departmentId = params.get('departmentId') || undefined
  const categoryId = params.get('categoryId') || undefined
  const status = params.get('status') || undefined
  const visibility = params.get('visibility')?.trim() || undefined
  const stockStatus = params.get('stockStatus')?.trim() || undefined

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
  if (departmentId) {
    ;(where.AND as unknown[]).push({ departmentId })
  }
  if (categoryId) {
    ;(where.AND as unknown[]).push({ categoryId })
  }
  if (status) {
    ;(where.AND as unknown[]).push({ status })
  }
  if (visibility === 'visible') {
    ;(where.AND as unknown[]).push({ isVisible: true })
  } else if (visibility === 'hidden') {
    ;(where.AND as unknown[]).push({ isVisible: false })
  }

  // For stockStatus, we need to filter in JS (can't compare columns in SQL).
  // Build a set of product IDs matching the stock status, then use it in the
  // facet queries.
  let stockStatusIds: Set<string> | null = null
  if (stockStatus === 'in' || stockStatus === 'low' || stockStatus === 'out') {
    const products = await db.product.findMany({
      where,
      select: { id: true, totalWarehouses: true, lowStockThreshold: true },
    })
    stockStatusIds = new Set(
      products
        .filter((p) => {
          const stock = p.totalWarehouses ?? 0
          const thresh = p.lowStockThreshold ?? 0
          const s = stock === 0 ? 'out' : stock <= thresh ? 'low' : 'in'
          return s === stockStatus
        })
        .map((p) => p.id),
    )
  }

  const facetWhere =
    stockStatusIds !== null
      ? { ...where, id: { in: Array.from(stockStatusIds) } }
      : where

  // Fetch distinct colors + counts.
  const colorRows = await db.productColor.groupBy({
    by: ['color'],
    where: { product: { ...facetWhere } },
    _count: { _all: true },
    orderBy: { _count: { color: 'desc' } },
  })
  // Fetch distinct materials + counts.
  const materialRows = await db.productMaterial.groupBy({
    by: ['material'],
    where: { product: { ...facetWhere } },
    _count: { _all: true },
    orderBy: { _count: { material: 'desc' } },
  })
  // Fetch distinct countries (madeIn) + counts.
  const countryRows = await db.product.groupBy({
    by: ['madeIn'],
    where: { ...facetWhere, madeIn: { not: null } },
    _count: { _all: true },
    orderBy: { _count: { madeIn: 'desc' } },
  })

  return NextResponse.json({
    colors: colorRows.map((r) => ({ value: r.color, count: r._count._all })),
    materials: materialRows.map((r) => ({ value: r.material, count: r._count._all })),
    countries: countryRows.map((r) => ({ value: r.madeIn ?? '', count: r._count._all })),
  })
}
