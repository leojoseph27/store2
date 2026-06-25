import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'

// DELETE /api/wishlist/[id]
//   Removes a single wishlist item by its id.
//   Returns 200 on success, 404 if not found.
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await ctx.params
  const existing = await db.wishlistItem.findUnique({ where: { id } })
  if (!existing) {
    return NextResponse.json({ error: 'Wishlist item not found' }, { status: 404 })
  }

  await db.wishlistItem.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
