import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { serializeRefund, refundDetailInclude } from '@/lib/returns-api'

// POST /api/refunds/[id]/issue
//
// Transitions a refund from `approved` -> `refunded` AND marks the linked
// invoice + order as refunded.
//
// Side effects:
//   - If the refund has an invoiceId, the Invoice status is set to `refunded`.
//   - The Order's paymentStatus is set to `refunded`.
//   - Stamps refundedBy (user email) + refundedAt (now).
//
// All writes run inside a single transaction so the refund record, invoice,
// and order never drift apart.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.refund.findUnique({
    where: { id },
    include: {
      order: { select: { id: true, orderNumber: true, paymentStatus: true } },
      customer: { select: { id: true, firstName: true, lastName: true } },
      invoice: { select: { id: true, invoiceNumber: true, status: true } },
    },
  })
  if (!existing) return NextResponse.json({ error: 'Refund not found' }, { status: 404 })

  if (existing.status !== 'approved') {
    return NextResponse.json(
      {
        error: `Refund cannot be issued from status "${existing.status}". Only "approved" refunds can be issued.`,
        currentStatus: existing.status,
      },
      { status: 409 },
    )
  }

  const updated = await db.$transaction(async (tx) => {
    // 1) Transition the refund itself.
    const refund = await tx.refund.update({
      where: { id },
      data: {
        status: 'refunded',
        refundedBy: user.email,
        refundedAt: new Date(),
      },
      include: refundDetailInclude,
    })

    // 2) Mark the linked invoice (if any) as refunded.
    if (existing.invoiceId) {
      await tx.invoice.updateMany({
        where: { id: existing.invoiceId },
        data: { status: 'refunded' },
      })
    }

    // 3) Mark the order's payment status as refunded.
    await tx.order.update({
      where: { id: existing.orderId },
      data: { paymentStatus: 'refunded' },
    })

    return refund
  })

  await db.activityLog.create({
    data: {
      userId: user.id,
      userEmail: user.email,
      action: 'refund.issued',
      entity: 'Refund',
      entityId: id,
      newValue: JSON.stringify({
        refundNumber: existing.refundNumber,
        orderNumber: existing.order?.orderNumber ?? null,
        amount: existing.amount,
        refundedBy: user.email,
        invoiceNumber: existing.invoice?.invoiceNumber ?? null,
        orderPaymentStatusBefore: existing.order?.paymentStatus ?? null,
        orderPaymentStatusAfter: 'refunded',
      }),
    },
  })

  return NextResponse.json(serializeRefund(updated))
}
