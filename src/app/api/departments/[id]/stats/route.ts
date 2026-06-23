import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/departments/[id]/stats
// Returns counts for the department dashboard.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const dept = await db.department.findFirst({ where: { OR: [{ id }, { slug: id }] } })
  if (!dept) return NextResponse.json({ error: 'Department not found' }, { status: 404 })

  const [totalProducts, stockAgg, lowStock, missingImages, missingContent, totalCategories] =
    await Promise.all([
      db.product.count({ where: { departmentId: dept.id } }),
      db.product.aggregate({
        where: { departmentId: dept.id },
        _sum: { totalWarehouses: true },
      }),
      db.product.count({ where: { departmentId: dept.id, totalWarehouses: { lte: 10 } } }),
      db.product.count({ where: { departmentId: dept.id, primaryImageUrl: null } }),
      db.product.count({
        where: {
          departmentId: dept.id,
          OR: [
            { productOverview: null },
            { productOverview: '' },
            { shortDescription: null },
            { shortDescription: '' },
          ],
        },
      }),
      db.category.count({ where: { departmentId: dept.id } }),
    ])

  return NextResponse.json({
    id: dept.id,
    name: dept.name,
    slug: dept.slug,
    totalProducts,
    totalStock: stockAgg._sum.totalWarehouses ?? 0,
    totalCategories,
    lowStock,
    missingImages,
    missingContent,
  })
}
