import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude, resolveSortBy } from '@/lib/product-include'
import { productsToWorkbook, workbookToBuffer } from '@/lib/excel'
import type { ProductWithRelations } from '@/lib/product-include'

// GET /api/export/excel
// Query: ids (comma separated) to export a subset, otherwise exports all.
//        search/sortBy/sortDir/minPrice/maxPrice/inStockOnly mirror the list.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const search = params.get('search')?.trim() || undefined
  const sortBy = resolveSortBy(params.get('sortBy') ?? undefined)
  const sortDir = (params.get('sortDir') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc'
  const idsParam = params.get('ids')
  const minPrice = params.get('minPrice')
  const maxPrice = params.get('maxPrice')
  const inStockOnly = params.get('inStockOnly') === 'true'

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
  if (idsParam) {
    const ids = idsParam.split(',').map((id) => id.trim()).filter(Boolean)
    ;(where.AND as unknown[]).push({ id: { in: ids } })
  }

  const products = await db.product.findMany({
    where,
    include: productFullInclude,
    orderBy: { [sortBy]: sortDir },
  })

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
