import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// POST /api/products/bulk
// Supported actions:
//   { action: 'delete', ids: string[] }
//   { action: 'move', ids: string[], departmentId: string, categoryId: string }
//     - moves products to a new department + category.  Validates that the
//       category actually belongs to the chosen department.
export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    action: 'delete' | 'move'
    ids: string[]
    departmentId?: string
    categoryId?: string
  }
  if (!body?.ids?.length) {
    return NextResponse.json({ error: 'ids are required' }, { status: 400 })
  }

  if (body.action === 'delete') {
    const result = await db.product.deleteMany({ where: { id: { in: body.ids } } })
    return NextResponse.json({ deleted: result.count })
  }

  if (body.action === 'move') {
    if (!body.departmentId || !body.categoryId) {
      return NextResponse.json({ error: 'departmentId and categoryId are required' }, { status: 400 })
    }
    // Validate the category belongs to the department.
    const cat = await db.category.findUnique({
      where: { id: body.categoryId },
      select: { departmentId: true },
    })
    if (!cat || cat.departmentId !== body.departmentId) {
      return NextResponse.json(
        { error: 'Category does not belong to the selected department' },
        { status: 422 },
      )
    }
    const result = await db.product.updateMany({
      where: { id: { in: body.ids } },
      data: { departmentId: body.departmentId, categoryId: body.categoryId },
    })
    return NextResponse.json({ moved: result.count })
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 })
}
