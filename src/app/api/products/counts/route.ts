import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/products/counts
// Returns live product counts for the Products page filter chips, broken
// down by stock status (using each product's own lowStockThreshold) and
// visibility.  The counts respect the "base" filters (search, department,
// category, price, colors, materials, countries) so the chips show how many
// products match each status WITHIN the current view — but they deliberately
// IGNORE the stockStatus + visibility filters themselves (otherwise selecting
// "Low Stock" would make the "In Stock" chip show 0).
//
// Response:
//   {
//     total: number,        // all products matching base filters
//     inStock: number,      // stock > threshold
//     lowStock: number,     // 0 < stock <= threshold
//     outOfStock: number,   // stock = 0
//     visible: number,      // isVisible = true
//     hidden: number        // isVisible = false
//   }
//
// stockStatus is computed in JS because SQLite/Prisma can't compare two
// columns (totalWarehouses <= lowStockThreshold) directly.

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
  if (colors && colors.length > 0) {
    ;(where.AND as unknown[]).push({ colors: { some: { color: { in: colors } } } })
  }
  if (materials && materials.length > 0) {
    ;(where.AND as unknown[]).push({ materials: { some: { material: { in: materials } } } })
  }
  if (countries && countries.length > 0) {
    ;(where.AND as unknown[]).push({ madeIn: { in: countries } })
  }

  // Fetch all matching products with just the stock + threshold + visibility
  // columns (lightweight — no relations needed for counting).
  const products = await db.product.findMany({
    where,
    select: {
      totalWarehouses: true,
      lowStockThreshold: true,
      isVisible: true,
    },
  })

  let inStock = 0
  let lowStock = 0
  let outOfStock = 0
  let visible = 0
  let hidden = 0

  for (const p of products) {
    const stock = p.totalWarehouses ?? 0
    const thresh = p.lowStockThreshold ?? 0
    if (stock === 0) outOfStock++
    else if (stock <= thresh) lowStock++
    else inStock++
    if (p.isVisible) visible++
    else hidden++
  }

  return NextResponse.json({
    total: products.length,
    inStock,
    lowStock,
    outOfStock,
    visible,
    hidden,
  })
}
