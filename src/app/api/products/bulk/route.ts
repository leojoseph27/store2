import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude } from '@/lib/product-include'
import { validateForApproval } from '@/lib/completion'
import type { Product } from '@/lib/types'

// POST /api/products/bulk
// Supported actions:
//   { action: 'delete', ids }
//   { action: 'move', ids, departmentId, categoryId }   — reassign dept+cat
//   { action: 'setStatus', ids, status }                — change review status
//   { action: 'assignDepartment', ids, departmentId }
//   { action: 'assignCategory', ids, categoryId }
//
// Approval is special-cased: 'approve' validates every product against the
// required-field rules and returns 422 with a list of blockers if any fail.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as {
    action: 'delete' | 'move' | 'setStatus' | 'assignDepartment' | 'assignCategory'
    ids: string[]
    departmentId?: string
    categoryId?: string
    status?: string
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

  if (body.action === 'assignDepartment') {
    if (!body.departmentId) {
      return NextResponse.json({ error: 'departmentId is required' }, { status: 400 })
    }
    const result = await db.product.updateMany({
      where: { id: { in: body.ids } },
      data: { departmentId: body.departmentId },
    })
    return NextResponse.json({ updated: result.count })
  }

  if (body.action === 'assignCategory') {
    if (!body.categoryId) {
      return NextResponse.json({ error: 'categoryId is required' }, { status: 400 })
    }
    const result = await db.product.updateMany({
      where: { id: { in: body.ids } },
      data: { categoryId: body.categoryId },
    })
    return NextResponse.json({ updated: result.count })
  }

  if (body.action === 'setStatus') {
    if (!body.status) {
      return NextResponse.json({ error: 'status is required' }, { status: 400 })
    }
    // Approval gate: validate every selected product before flipping status.
    if (body.status === 'approved') {
      const products = await db.product.findMany({
        where: { id: { in: body.ids } },
        include: productFullInclude,
      })
      const blockers: { id: string; name: string; errors: string[] }[] = []
      for (const p of products) {
        const validation = validateForApproval(p as unknown as Product)
        if (!validation.valid) {
          blockers.push({ id: p.id, name: p.productName, errors: validation.errors })
        }
      }
      if (blockers.length > 0) {
        return NextResponse.json(
          {
            error: `${blockers.length} product(s) cannot be approved`,
            blockers,
          },
          { status: 422 },
        )
      }
    }
    const result = await db.product.updateMany({
      where: { id: { in: body.ids } },
      data: { status: body.status },
    })
    return NextResponse.json({ updated: result.count })
  }

  return NextResponse.json({ error: 'Unsupported action' }, { status: 400 })
}
