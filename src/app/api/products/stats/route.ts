import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/products/stats  -> dashboard counters.
export async function GET() {
  const [totalProducts, agg, withImages, lastImport] = await Promise.all([
    db.product.count(),
    db.product.aggregate({
      _sum: { totalWarehouses: true, shuwaikhShowroom: true, shuwaikhBasement: true },
      _avg: { price: true },
      _min: { totalWarehouses: true },
    }),
    db.product.count({ where: { primaryImageUrl: { not: null } } }),
    db.importLog.findFirst({ orderBy: { createdAt: 'desc' } }),
  ])

  const lowStock = await db.product.count({ where: { totalWarehouses: { lte: 10 } } })

  return NextResponse.json({
    totalProducts,
    totalStock: agg._sum.totalWarehouses ?? 0,
    showroomStock: agg._sum.shuwaikhShowroom ?? 0,
    basementStock: agg._sum.shuwaikhBasement ?? 0,
    avgPrice: Math.round((agg._avg.price ?? 0) * 100) / 100,
    lowStock,
    withImages,
    lastImportAt: lastImport?.createdAt.toISOString() ?? null,
  })
}
