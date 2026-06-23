import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeRefund, refundDetailInclude } from '@/lib/returns-api'

// GET /api/refunds/[id]
// Returns the full refund record with order, customer, and (optional) invoice.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const refund = await db.refund.findUnique({ where: { id }, include: refundDetailInclude })
  if (!refund) return NextResponse.json({ error: 'Refund not found' }, { status: 404 })
  return NextResponse.json(serializeRefund(refund))
}
