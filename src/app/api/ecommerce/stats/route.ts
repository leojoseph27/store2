import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'

// GET /api/ecommerce/stats
// Returns aggregated commerce KPIs:
//   - ordersToday / ordersThisWeek / revenueToday / revenueThisMonth
//   - statusBreakdown (counts per order status)
//   - riskBreakdown (counts per customer risk level)
//   - totalCustomers / totalOrders / totalRevenue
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
  })
}
