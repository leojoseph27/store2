import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { can } from '@/lib/rbac'

// GET /api/activity-log
// Paginated activity log.  Requires audit.view permission.
// Filters: ?action=, ?entity=, ?userId=, ?page=, ?pageSize=
export async function GET(req: NextRequest) {
  const currentUser = await getCurrentUser()
  if (!currentUser || !can(currentUser.role, 'audit.view')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const params = req.nextUrl.searchParams
  const action = params.get('action') || undefined
  const entity = params.get('entity') || undefined
  const userId = params.get('userId') || undefined
  const page = Math.max(1, Number(params.get('page') ?? '1'))
  const pageSize = Math.min(100, Math.max(1, Number(params.get('pageSize') ?? '50')))

  const where: Record<string, unknown> = { AND: [] }
  if (action) (where.AND as unknown[]).push({ action: { contains: action } })
  if (entity) (where.AND as unknown[]).push({ entity })
  if (userId) (where.AND as unknown[]).push({ userId })

  const [total, rows] = await Promise.all([
    db.activityLog.count({ where }),
    db.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])
  return NextResponse.json({
    data: rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  })
}
