import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { recordTransaction } from '@/lib/inventory'

// POST /api/inventory/adjust
//   Records a manual inventory movement against a single product + warehouse.
//   All stock mutations go through `recordTransaction`, which writes the
//   immutable ledger row first and then upserts VariantInventory.
//
//   Body:
//     productId        required
//     variantId?       optional; defaults to first active variant of the product
//     warehouseId      required
//     type             'stock-in' | 'adjustment' | 'damage' | 'return'
//     quantityChanged  signed integer (negative for damage/loss, positive for
//                      arrival/correction/return).  Cannot be 0.
//     reason           required (free text — what happened)
//     referenceNumber? optional (e.g. supplier invoice #, PO #)
//     notes?           optional extra context
//     user?            optional actor name (defaults to 'system')
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as {
    productId?: string
    variantId?: string | null
    warehouseId?: string
    type?: string
    quantityChanged?: number
    reason?: string
    referenceNumber?: string
    notes?: string
    user?: string
  }

  if (!body?.productId) {
    return NextResponse.json({ error: 'productId is required' }, { status: 400 })
  }
  if (!body?.warehouseId) {
    return NextResponse.json({ error: 'warehouseId is required' }, { status: 400 })
  }

  const allowedTypes = ['stock-in', 'adjustment', 'damage', 'return']
  const type = body.type ?? 'adjustment'
  if (!allowedTypes.includes(type)) {
    return NextResponse.json(
      { error: `type must be one of: ${allowedTypes.join(', ')}` },
      { status: 400 },
    )
  }

  const qty = Number(body.quantityChanged)
  if (!Number.isFinite(qty) || qty === 0) {
    return NextResponse.json(
      { error: 'quantityChanged must be a non-zero number' },
      { status: 400 },
    )
  }

  const reason = body.reason?.trim()
  if (!reason) {
    return NextResponse.json({ error: 'reason is required' }, { status: 400 })
  }

  try {
    const result = await recordTransaction({
      productId: body.productId,
      variantId: body.variantId ?? null,
      warehouseId: body.warehouseId,
      type: type as 'stock-in' | 'adjustment' | 'damage' | 'return',
      quantityChanged: Math.trunc(qty),
      reason,
      referenceNumber: body.referenceNumber?.trim() || undefined,
      notes: body.notes?.trim() || undefined,
      user: body.user?.trim() || 'admin',
    })
    return NextResponse.json(
      {
        transactionId: result.transactionId,
        quantityBefore: result.quantityBefore,
        quantityChanged: result.quantityChanged,
        quantityAfter: result.quantityAfter,
      },
      { status: 201 },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    // recordTransaction throws "Insufficient stock: …" when a damage/remove
    // would push stock negative — surface that as 409 (conflict).
    if (message.includes('Insufficient stock')) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
