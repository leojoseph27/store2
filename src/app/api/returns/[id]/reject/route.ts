import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeReturn, returnDetailInclude } from '@/lib/returns-api'

// POST /api/returns/[id]/reject
// Body: { rejectionReason }
//
// Transitions ANY status -> `rejected`.
// - rejectionReason is required.
// - Stamps rejectedBy (user email) + rejectedAt (now) + rejectionReason.
// - Logs `return.rejected` to ActivityLog.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { rejectionReason?: string }
  const rejectionReason = body?.rejectionReason?.trim()
  if (!rejectionReason) {
    return NextResponse.json(
      { error: 'rejectionReason is required' },
      { status: 400 },
    )
  }

  const existing = await db.return.findUnique({
    where: { id },
    include: {
      order: { select: { id: true, orderNumber: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
    },
  })
  if (!existing) return NextResponse.json({ error: 'Return not found' }, { status: 404 })

  if (existing.status === 'rejected') {
    return NextResponse.json(
      { error: 'Return is already rejected', currentStatus: existing.status },
      { status: 409 },
    )
  }

  const updated = await db.return.update({
    where: { id },
    data: {
      status: 'rejected',
      rejectedBy: user.email,
      rejectedAt: new Date(),
      rejectionReason,
    },
    include: returnDetailInclude,
  })

  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'return.rejected',
      entity: 'Return',
      entityId: id,
      newValue: JSON.stringify({
        returnNumber: existing.returnNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        previousStatus: existing.status,
        rejectedBy: user.email,
        rejectionReason,
      }),
    },
  })

  return NextResponse.json(serializeReturn(updated))
}
