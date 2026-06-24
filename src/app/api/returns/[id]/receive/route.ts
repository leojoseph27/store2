import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeReturn, returnDetailInclude } from '@/lib/returns-api'

// POST /api/returns/[id]/receive
//
// Transitions a return from `approved` -> `received`.
//
// IMPORTANT (Inspection Workflow):
// Receiving a return NO LONGER increases stock.  The returned items must first
// be physically inspected by warehouse staff.  On receive we:
//   1. Set status = "received" (stamps receivedBy / receivedAt).
//   2. Set inspectionStatus = "pending" (enters the Inspection Queue).
//   3. DO NOT touch Product stock columns.
//   4. DO NOT touch VariantInventory.
//   5. DO NOT create any stock-in ledger entry.
//
// Stock is only affected later, when warehouse staff choose a disposition via
// /api/returns/[id]/inspect with disposition = "restock" (the ONLY disposition
// that increases sellable stock).
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.return.findUnique({
    where: { id },
    include: {
      items: true,
      order: { select: { id: true, orderNumber: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
    },
  })
  if (!existing) return NextResponse.json({ error: 'Return not found' }, { status: 404 })

  if (existing.status !== 'approved') {
    return NextResponse.json(
      {
        error: `Return cannot be received from status "${existing.status}". Only "approved" returns can be received.`,
        currentStatus: existing.status,
      },
      { status: 409 },
    )
  }

  // Transition the return to received + enter the inspection queue.
  // NO stock mutation happens here.
  const updated = await db.return.update({
    where: { id },
    data: {
      status: 'received',
      receivedBy: user.email,
      receivedAt: new Date(),
      inspectionStatus: 'pending',
    },
    include: returnDetailInclude,
  })

  // Activity log: return.received (no restock summary — stock unchanged).
  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'return.received',
      entity: 'Return',
      entityId: id,
      newValue: JSON.stringify({
        returnNumber: existing.returnNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        receivedBy: user.email,
        itemCount: existing.items.length,
        inspectionStatus: 'pending',
        stockChanged: false,
        note: 'Return received — pending warehouse inspection before restock.',
      }),
    },
  })

  return NextResponse.json(serializeReturn(updated))
}
