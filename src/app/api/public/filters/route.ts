import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { isPublishable } from '@/lib/completion'

// GET /api/public/filters
// Returns available filter facets (departments, categories, brands, price range)
// computed from the set of publishable products.  The ecommerce frontend uses
// this to build its filter sidebar.
export async function GET(_req: NextRequest) {
  const candidates = await db.product.findMany({
    where: { status: { in: ['approved', 'published'] } },
    select: {
      id: true,
      price: true,
      department: { select: { id: true, name: true, slug: true } },
      category: { select: { id: true, name: true, slug: true, departmentId: true } },
      brand: { select: { id: true, name: true, slug: true } },
    },
  })
  const publishable = candidates.filter((p) => isPublishable(p as never))

  const deptMap = new Map<string, { id: string; name: string; slug: string; count: number }>()
  const catMap = new Map<string, { id: string; name: string; slug: string; departmentId: string; count: number }>()
  const brandMap = new Map<string, { id: string; name: string; slug: string; count: number }>()
  let minPrice = Infinity
  let maxPrice = 0

  for (const p of publishable) {
    if (p.department) {
      const key = p.department.id
      const existing = deptMap.get(key)
      if (existing) existing.count++
      else deptMap.set(key, { ...p.department, count: 1 })
    }
    if (p.category) {
      const key = p.category.id
      const existing = catMap.get(key)
      if (existing) existing.count++
      else catMap.set(key, { ...p.category, count: 1 })
    }
    if (p.brand) {
      const key = p.brand.id
      const existing = brandMap.get(key)
      if (existing) existing.count++
      else brandMap.set(key, { ...p.brand, count: 1 })
    }
    if (p.price !== null) {
      if (p.price < minPrice) minPrice = p.price
      if (p.price > maxPrice) maxPrice = p.price
    }
  }

  return NextResponse.json({
    departments: Array.from(deptMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    categories: Array.from(catMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    brands: Array.from(brandMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    priceRange: {
      min: minPrice === Infinity ? 0 : Math.floor(minPrice),
      max: Math.ceil(maxPrice),
    },
    totalProducts: publishable.length,
  })
}
