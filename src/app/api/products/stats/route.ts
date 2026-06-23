import { getCurrentUser } from '@/lib/auth'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/products/stats  -> dashboard counters with per-department and
// per-category inventory segregation.
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const [totalProducts, agg, withImages, lastImport, departments] = await Promise.all([
    db.product.count(),
    db.product.aggregate({
      _sum: { totalWarehouses: true, shuwaikhShowroom: true, shuwaikhBasement: true },
      _count: true,
    }),
    db.product.count({ where: { primaryImageUrl: { not: null } } }),
    db.importLog.findFirst({ orderBy: { createdAt: 'desc' } }),
    db.department.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        categories: { orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } },
      },
    }),
  ])

  // Products with no overview AND no short description count as "missing content".
  const missingContent = await db.product.count({
    where: {
      OR: [
        { productOverview: null },
        { productOverview: '' },
        { shortDescription: null },
        { shortDescription: '' },
      ],
    },
  })

  // Per-department aggregation.  We do this in JS rather than a giant groupBy
  // because SQLite + Prisma groupBy with multiple measures is awkward; the
  // catalogue is small enough that fetching per-department is fine and keeps
  // the code readable.
  const deptStats = await Promise.all(
    departments.map(async (dept) => {
      const [productCount, stockAgg, lowStock, missingImages, missingContentInDept, categoryCount] =
        await Promise.all([
          db.product.count({ where: { departmentId: dept.id } }),
          db.product.aggregate({
            where: { departmentId: dept.id },
            _sum: { totalWarehouses: true },
          }),
          db.product.count({ where: { departmentId: dept.id, totalWarehouses: { lte: 10 } } }),
          db.product.count({
            where: { departmentId: dept.id, primaryImageUrl: null },
          }),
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

      // Per-category metrics within the department.
      const categories = await Promise.all(
        dept.categories.map(async (cat) => {
          const [c, s, lastUp] = await Promise.all([
            db.product.aggregate({
              where: { categoryId: cat.id },
              _sum: { totalWarehouses: true },
              _avg: { price: true },
              _count: true,
            }),
            // stock value = sum(price * stock).  SQLite can't do that in one
            // aggregate, so fetch rows and sum in JS (small N per category).
            db.product.findMany({
              where: { categoryId: cat.id },
              select: { price: true, totalWarehouses: true, updatedAt: true },
            }),
            db.product.findFirst({
              where: { categoryId: cat.id },
              orderBy: { updatedAt: 'desc' },
              select: { updatedAt: true },
            }),
          ])
          const stockValue = s.reduce((acc, p) => acc + (p.price ?? 0) * p.totalWarehouses, 0)
          return {
            id: cat.id,
            name: cat.name,
            productCount: c._count,
            totalStock: c._sum.totalWarehouses ?? 0,
            stockValue: Math.round(stockValue * 1000) / 1000,
            avgPrice: Math.round((c._avg.price ?? 0) * 1000) / 1000,
            lastUpdated: lastUp?.updatedAt.toISOString() ?? null,
          }
        }),
      )

      return {
        id: dept.id,
        name: dept.name,
        slug: dept.slug,
        productCount,
        totalStock: stockAgg._sum.totalWarehouses ?? 0,
        categoryCount,
        lowStock,
        missingImages,
        missingContent: missingContentInDept,
        categories,
      }
    }),
  )

  const lowStock = await db.product.count({ where: { totalWarehouses: { lte: 10 } } })

  return NextResponse.json({
    totalProducts,
    totalStock: agg._sum.totalWarehouses ?? 0,
    showroomStock: agg._sum.shuwaikhShowroom ?? 0,
    basementStock: agg._sum.shuwaikhBasement ?? 0,
    lowStock,
    withImages,
    missingContent,
    lastImportAt: lastImport?.createdAt.toISOString() ?? null,
    departments: deptStats,
  })
}
