import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'

// POST /api/recently-viewed
//   Body: { customerId, productId }
//   Upserts a RecentlyViewedProduct row — if the (customerId, productId) pair
//   already exists, only `viewedAt` is updated (no duplicate row created).
//   This is the endpoint a storefront product page calls automatically when a
//   customer opens a PDP.  No user interaction required.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as {
    customerId?: string
    productId?: string
  }

  if (!body.customerId || !body.productId) {
    return NextResponse.json(
      { error: 'customerId and productId are required' },
      { status: 400 },
    )
  }

  // Verify customer + product exist
  const [customer, product] = await Promise.all([
    db.customer.findUnique({ where: { id: body.customerId }, select: { id: true } }),
    db.product.findUnique({ where: { id: body.productId }, select: { id: true } }),
  ])
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 })
  if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 })

  // Upsert: update viewedAt if row exists, create if not.  The @@unique
  // constraint on (customerId, productId) guarantees no duplicates.
  const record = await db.recentlyViewedProduct.upsert({
    where: {
      customerId_productId: {
        customerId: body.customerId,
        productId: body.productId,
      },
    },
    update: { viewedAt: new Date() },
    create: {
      customerId: body.customerId,
      productId: body.productId,
      viewedAt: new Date(),
    },
  })

  return NextResponse.json({ success: true, id: record.id }, { status: 200 })
}

// GET /api/recently-viewed?customerId=...&limit=20&page=1
//   Returns the customer's recently viewed products, newest first.
//   Product details are joined in a single query (no N+1).
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = req.nextUrl.searchParams
  const customerId = params.get('customerId')?.trim()
  if (!customerId) {
    return NextResponse.json({ error: 'customerId is required' }, { status: 400 })
  }

  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const limit = Math.min(100, Math.max(1, Number(params.get('limit') ?? '20')))

  const [total, rows] = await Promise.all([
    db.recentlyViewedProduct.count({ where: { customerId } }),
    db.recentlyViewedProduct.findMany({
      where: { customerId },
      orderBy: { viewedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        product: {
          select: {
            id: true,
            productName: true,
            slug: true,
            price: true,
            totalWarehouses: true,
            lowStockThreshold: true,
            primaryImageUrl: true,
            isVisible: true,
            isDiscontinued: true,
            status: true,
            department: { select: { name: true } },
            category: { select: { name: true } },
          },
        },
      },
    }),
  ])

  return NextResponse.json({
    data: rows.map((r) => ({
      id: r.id,
      customerId: r.customerId,
      productId: r.productId,
      viewedAt: r.viewedAt.toISOString(),
      product: r.product,
    })),
    total,
    page,
    limit,
  })
}
