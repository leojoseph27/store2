import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeReturn, returnDetailInclude } from '@/lib/returns-api'

// POST /api/returns/[id]/approve
//
// Transitions a return from `requested` -> `approved`.
// - Validates the current status is `requested`.
// - Stamps approvedBy (user email) + approvedAt (now).
// - Logs `return.approved` to ActivityLog.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.return.findUnique({
    where: { id },
    include: {
      order: { select: { id: true, orderNumber: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
    },
  })
  if (!existing) return NextResponse.json({ error: 'Return not found' }, { status: 404 })

  if (existing.status !== 'requested') {
    return NextResponse.json(
      {
        error: `Return cannot be approved from status "${existing.status}". Only "requested" returns can be approved.`,
        currentStatus: existing.status,
      },
      { status: 409 },
    )
  }

  const updated = await db.return.update({
    where: { id },
    data: {
      status: 'approved',
      approvedBy: user.email,
      approvedAt: new Date(),
    },
    include: returnDetailInclude,
  })

  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'return.approved',
      entity: 'Return',
      entityId: id,
      newValue: JSON.stringify({
        returnNumber: existing.returnNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        approvedBy: user.email,
      }),
    },
  })

  return NextResponse.json(serializeReturn(updated))
}
