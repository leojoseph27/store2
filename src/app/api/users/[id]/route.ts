import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser, hashPassword, validatePasswordPolicy } from '@/lib/auth'
import { can } from '@/lib/rbac'
import { logActivity, getRequestMeta } from '@/lib/activity'
import { ROLE_LABELS } from '@/lib/rbac'

// PUT /api/users/[id] — update user (role, active, name, phone, optional password)
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const currentUser = await getCurrentUser()
  if (!currentUser || !can(currentUser.role, 'users.manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const target = await db.user.findUnique({ where: { id } })
  if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 })
  // Admins cannot modify super-admin accounts.
  if (target.role === 'super-admin' && currentUser.role !== 'super-admin') {
    return NextResponse.json({ error: 'Cannot modify a Super Admin account' }, { status: 403 })
  }
  const body = (await req.json()) as {
    firstName?: string
    lastName?: string
    email?: string
    phone?: string
    role?: string
    isActive?: boolean
    password?: string
  }
  if (body.role && !(body.role in ROLE_LABELS)) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  }
  if (body.role === 'super-admin' && currentUser.role !== 'super-admin') {
    return NextResponse.json({ error: 'Only Super Admins can assign the Super Admin role' }, { status: 403 })
  }
  let passwordHash: string | undefined
  if (body.password) {
    const policy = validatePasswordPolicy(body.password)
    if (!policy.valid) {
      return NextResponse.json({ error: policy.errors.join('; ') }, { status: 422 })
    }
    passwordHash = await hashPassword(body.password)
  }
  const updated = await db.user.update({
    where: { id },
    data: {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email?.toLowerCase(),
      phone: body.phone,
      role: body.role,
      isActive: body.isActive,
      passwordHash,
    },
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
  })
  const { ip, ua } = getRequestMeta(req)
  await logActivity({
    userId: currentUser.id,
    userEmail: currentUser.email,
    action: 'user.updated',
    entity: 'User',
    entityId: id,
    oldValue: { email: target.email, role: target.role, isActive: target.isActive },
    newValue: { email: updated.email, role: updated.role, isActive: updated.isActive },
    ipAddress: ip,
    userAgent: ua,
  })
  return NextResponse.json(updated)
}

// DELETE /api/users/[id] — deactivate (soft) or delete
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const currentUser = await getCurrentUser()
  if (!currentUser || !can(currentUser.role, 'users.manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (id === currentUser.id) {
    return NextResponse.json({ error: 'Cannot delete your own account' }, { status: 400 })
  }
  const target = await db.user.findUnique({ where: { id } })
  if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 })
  if (target.role === 'super-admin') {
    return NextResponse.json({ error: 'Cannot delete a Super Admin account' }, { status: 403 })
  }
  await db.user.delete({ where: { id } })
  const { ip, ua } = getRequestMeta(req)
  await logActivity({
    userId: currentUser.id,
    userEmail: currentUser.email,
    action: 'user.deleted',
    entity: 'User',
    entityId: id,
    oldValue: { email: target.email, role: target.role },
    ipAddress: ip,
    userAgent: ua,
  })
  return NextResponse.json({ success: true })
}
