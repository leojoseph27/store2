import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeReturn, returnDetailInclude } from '@/lib/returns-api'

// GET /api/returns/[id]
// Returns the full return record with order, customer, items (and the
// underlying product for each line item).
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const ret = await db.return.findUnique({ where: { id }, include: returnDetailInclude })
  if (!ret) return NextResponse.json({ error: 'Return not found' }, { status: 404 })
  return NextResponse.json(serializeReturn(ret))
}

// PUT /api/returns/[id]
// Body: { reason?, notes? }
// Only reason/notes are editable here.  Status transitions go through the
// dedicated /approve, /reject, /receive endpoints so the audit stamps stay
// consistent.
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.return.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Return not found' }, { status: 404 })

  const input = (await req.json().catch(() => ({}))) as {
    reason?: string
    notes?: string | null
  }

  const data: Record<string, unknown> = {}
  if (input.reason !== undefined) {
    if (!input.reason.trim()) {
      return NextResponse.json({ error: 'reason cannot be empty' }, { status: 400 })
    }
    data.reason = input.reason.trim()
  }
  if (input.notes !== undefined) {
    data.notes = input.notes?.trim() || null
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'No editable fields supplied (reason, notes)' }, { status: 400 })
  }

  const updated = await db.return.update({
    where: { id },
    data,
    include: returnDetailInclude,
  })

  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'return.updated',
      entity: 'Return',
      entityId: id,
      newValue: JSON.stringify({ updated: Object.keys(data) }),
    },
  })

  return NextResponse.json(serializeReturn(updated))
}
