import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'

// POST /api/wishlist
//   Body: { customerId, productId }
//   Toggle behaviour: if the (customerId, productId) pair already exists,
//   remove it (un-wishlist).  Otherwise create it (wishlist).
//   Returns { wishlisted: boolean } so the caller can update the UI instantly.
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

  // Check if already wishlisted
  const existing = await db.wishlistItem.findUnique({
    where: {
      customerId_productId: {
        customerId: body.customerId,
        productId: body.productId,
      },
    },
  })

  if (existing) {
    // Toggle off — remove
    await db.wishlistItem.delete({ where: { id: existing.id } })
    return NextResponse.json({ wishlisted: false, id: null })
  }

  // Toggle on — create
  const item = await db.wishlistItem.create({
    data: {
      customerId: body.customerId,
      productId: body.productId,
    },
  })
  return NextResponse.json({ wishlisted: true, id: item.id }, { status: 201 })
}

// GET /api/wishlist?customerId=...&page=1&limit=50
//   Returns all wishlist items for a customer, newest first.
//   Product details are joined (no N+1).
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = req.nextUrl.searchParams
  const customerId = params.get('customerId')?.trim()
  if (!customerId) {
    return NextResponse.json({ error: 'customerId is required' }, { status: 400 })
  }

  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const limit = Math.min(200, Math.max(1, Number(params.get('limit') ?? '50')))

  const [total, rows] = await Promise.all([
    db.wishlistItem.count({ where: { customerId } }),
    db.wishlistItem.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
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
      createdAt: r.createdAt.toISOString(),
      product: r.product,
    })),
    total,
    page,
    limit,
  })
}
