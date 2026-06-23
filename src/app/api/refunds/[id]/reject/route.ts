import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeRefund, refundDetailInclude } from '@/lib/returns-api'

// POST /api/refunds/[id]/reject
// Body: { rejectionReason }
//
// Transitions `pending` -> `rejected`.
// - rejectionReason is required.
// - Stamps rejectedBy (user email) + rejectedAt (now) + rejectionReason.
// - Logs `refund.rejected` to ActivityLog.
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

  const existing = await db.refund.findUnique({
    where: { id },
    include: {
      order: { select: { id: true, orderNumber: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
    },
  })
  if (!existing) return NextResponse.json({ error: 'Refund not found' }, { status: 404 })

  if (existing.status !== 'pending') {
    return NextResponse.json(
      {
        error: `Refund cannot be rejected from status "${existing.status}". Only "pending" refunds can be rejected.`,
        currentStatus: existing.status,
      },
      { status: 409 },
    )
  }

  const updated = await db.refund.update({
    where: { id },
    data: {
      status: 'rejected',
      rejectedBy: user.email,
      rejectedAt: new Date(),
      rejectionReason,
    },
    include: refundDetailInclude,
  })

  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'refund.rejected',
      entity: 'Refund',
      entityId: id,
      newValue: JSON.stringify({
        refundNumber: existing.refundNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        rejectedBy: user.email,
        rejectionReason,
      }),
    },
  })

  return NextResponse.json(serializeRefund(updated))
}
