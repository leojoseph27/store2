import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'

// GET /api/ecommerce/stats
// Returns aggregated commerce KPIs:
//   - ordersToday / ordersThisWeek / revenueToday / revenueThisMonth
//   - statusBreakdown (counts per order status)
//   - riskBreakdown (counts per customer risk level)
//   - totalCustomers / totalOrders / totalRevenue
//   - customerActivity: most viewed, most wishlisted, growth, active customers
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const now = new Date()

  // Today window (local midnight → now)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  // This week window (rolling last 7 days for portability)
  const startOfWeek = new Date(now)
  startOfWeek.setDate(now.getDate() - 6)
  startOfWeek.setHours(0, 0, 0, 0)
  // This month window
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)

  const [
    ordersTodayAgg,
    ordersThisWeekAgg,
    revenueTodayAgg,
    revenueThisMonthAgg,
    statusGroups,
    riskGroups,
    totalCustomers,
    totalOrdersAgg,
    totalRevenueAgg,
    // Customer activity analytics
    mostViewed,
    mostWishlisted,
    viewedTodayCount,
    wishlistThisWeekCount,
    totalWishlistItems,
    customersWithWishlist,
  ] = await Promise.all([
    db.order.aggregate({
      _count: { _all: true },
      where: { orderDate: { gte: startOfToday, lte: now } },
    }),
    db.order.aggregate({
      _count: { _all: true },
      where: { orderDate: { gte: startOfWeek, lte: now } },
    }),
    db.order.aggregate({
      _sum: { grandTotal: true },
      where: { orderDate: { gte: startOfToday, lte: now } },
    }),
    db.order.aggregate({
      _sum: { grandTotal: true },
      where: { orderDate: { gte: startOfMonth, lte: now } },
    }),
    db.order.groupBy({ by: ['status'], _count: { _all: true } }),
    db.customer.groupBy({ by: ['riskLevel'], _count: { _all: true } }),
    db.customer.count(),
    db.order.aggregate({ _count: { _all: true } }),
    db.order.aggregate({ _sum: { grandTotal: true } }),
    // Most viewed products (top 20) — group by productId, count views, join product
    db.recentlyViewedProduct.groupBy({
      by: ['productId'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    }),
    // Most wishlisted products (top 20)
    db.wishlistItem.groupBy({
      by: ['productId'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    }),
    // Recently viewed today
    db.recentlyViewedProduct.count({
      where: { viewedAt: { gte: startOfToday, lte: now } },
    }),
    // Wishlist growth (new items this week)
    db.wishlistItem.count({
      where: { createdAt: { gte: startOfWeek, lte: now } },
    }),
    // Total wishlist items
    db.wishlistItem.count(),
    // Distinct customers with at least one wishlist item
    db.wishlistItem.groupBy({ by: ['customerId'] }),
  ])

  const statusBreakdown: Record<string, number> = {
    pending: 0,
    confirmed: 0,
    processing: 0,
    packed: 0,
    shipped: 0,
    out_for_delivery: 0,
    delivered: 0,
    cancelled: 0,
  }
  for (const g of statusGroups) {
    statusBreakdown[g.status] = g._count._all
  }

  const riskBreakdown: Record<string, number> = {
    green: 0,
    yellow: 0,
    red: 0,
  }
  for (const g of riskGroups) {
    riskBreakdown[g.riskLevel] = g._count._all
  }

  // Fetch product names for the most-viewed + most-wishlisted lists (single query each, no N+1)
  const topViewedProductIds = mostViewed.map((m) => m.productId)
  const topWishlistedProductIds = mostWishlisted.map((m) => m.productId)
  const [viewedProducts, wishlistedProducts] = await Promise.all([
    topViewedProductIds.length > 0
      ? db.product.findMany({
          where: { id: { in: topViewedProductIds } },
          select: { id: true, productName: true, primaryImageUrl: true, price: true, totalWarehouses: true },
        })
      : [],
    topWishlistedProductIds.length > 0
      ? db.product.findMany({
          where: { id: { in: topWishlistedProductIds } },
          select: { id: true, productName: true, primaryImageUrl: true, price: true, totalWarehouses: true },
        })
      : [],
  ])
  const viewedProductMap = new Map(viewedProducts.map((p) => [p.id, p]))
  const wishlistedProductMap = new Map(wishlistedProducts.map((p) => [p.id, p]))

  const avgWishlistSize = customersWithWishlist.length > 0
    ? Math.round((totalWishlistItems / customersWithWishlist.length) * 100) / 100
    : 0

  return NextResponse.json({
    ordersToday: ordersTodayAgg._count._all,
    ordersThisWeek: ordersThisWeekAgg._count._all,
    revenueToday: revenueTodayAgg._sum.grandTotal ?? 0,
    revenueThisMonth: revenueThisMonthAgg._sum.grandTotal ?? 0,
    statusBreakdown,
    riskBreakdown,
    totalCustomers,
    totalOrders: totalOrdersAgg._count._all,
    totalRevenue: totalRevenueAgg._sum.grandTotal ?? 0,
    // Customer activity analytics (Ecommerce module)
    customerActivity: {
      mostViewedProducts: mostViewed.map((m) => ({
        productId: m.productId,
        productName: viewedProductMap.get(m.productId)?.productName ?? 'Unknown',
        primaryImageUrl: viewedProductMap.get(m.productId)?.primaryImageUrl ?? null,
        price: viewedProductMap.get(m.productId)?.price ?? null,
        stock: viewedProductMap.get(m.productId)?.totalWarehouses ?? 0,
        viewCount: m._count.id,
      })),
      mostWishlistedProducts: mostWishlisted.map((m) => ({
        productId: m.productId,
        productName: wishlistedProductMap.get(m.productId)?.productName ?? 'Unknown',
        primaryImageUrl: wishlistedProductMap.get(m.productId)?.primaryImageUrl ?? null,
        price: wishlistedProductMap.get(m.productId)?.price ?? null,
        stock: wishlistedProductMap.get(m.productId)?.totalWarehouses ?? 0,
        wishlistCount: m._count.id,
      })),
      viewedToday: viewedTodayCount,
      wishlistGrowthThisWeek: wishlistThisWeekCount,
      totalWishlistItems,
      avgWishlistSize,
      customersWithWishlists: customersWithWishlist.length,
    },
  })
}
