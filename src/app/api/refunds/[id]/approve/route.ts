import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeRefund, refundDetailInclude } from '@/lib/returns-api'

// POST /api/refunds/[id]/approve
//
// Transitions a refund from `pending` -> `approved`.
// - Validates current status is `pending`.
// - Stamps approvedBy (user email) + approvedAt (now).
// - Logs `refund.approved` to ActivityLog.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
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
        error: `Refund cannot be approved from status "${existing.status}". Only "pending" refunds can be approved.`,
        currentStatus: existing.status,
      },
      { status: 409 },
    )
  }

  const updated = await db.refund.update({
    where: { id },
    data: {
      status: 'approved',
      approvedBy: user.email,
      approvedAt: new Date(),
    },
    include: refundDetailInclude,
  })

  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'refund.approved',
      entity: 'Refund',
      entityId: id,
      newValue: JSON.stringify({
        refundNumber: existing.refundNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        amount: existing.amount,
        approvedBy: user.email,
      }),
    },
  })

  return NextResponse.json(serializeRefund(updated))
}
