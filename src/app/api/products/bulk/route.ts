import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// POST /api/products/bulk
// Body: { action: 'delete', ids: string[] }
export async function POST(req: NextRequest) {
  const body = (await req.json()) as { action: 'delete'; ids: string[] }
  if (!body?.ids?.length) {
    return NextResponse.json({ error: 'ids are required' }, { status: 400 })
  }
  if (body.action === 'delete') {
    const result = await db.product.deleteMany({ where: { id: { in: body.ids } } })
    return NextResponse.json({ deleted: result.count })
  }
  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 })
}
