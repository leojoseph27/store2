import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getCurrentUser, hashPassword, validatePasswordPolicy } from '@/lib/auth'
import { can } from '@/lib/rbac'
import { logActivity, getRequestMeta } from '@/lib/activity'
import { ROLE_LABELS } from '@/lib/rbac'

// GET /api/users — list all users (requires users.manage)
export async function GET() {
  const currentUser = await getCurrentUser()
  if (!currentUser || !can(currentUser.role, 'users.manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const users = await db.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
    },
  })
  return NextResponse.json({ data: users })
}

// POST /api/users — create a new user (requires users.manage)
export async function POST(req: NextRequest) {
  const currentUser = await getCurrentUser()
  if (!currentUser || !can(currentUser.role, 'users.manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const body = (await req.json()) as {
    firstName: string
    lastName: string
    email: string
    phone?: string
    role: string
    password: string
    isActive?: boolean
  }
  if (!body.firstName || !body.lastName || !body.email || !body.password || !body.role) {
    return NextResponse.json({ error: 'All required fields must be provided' }, { status: 400 })
  }
  if (!(body.role in ROLE_LABELS)) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  }
  // Admins cannot create super-admin accounts.
  if (body.role === 'super-admin' && currentUser.role !== 'super-admin') {
    return NextResponse.json({ error: 'Only Super Admins can create Super Admin accounts' }, { status: 403 })
  }
  const policy = validatePasswordPolicy(body.password)
  if (!policy.valid) {
    return NextResponse.json({ error: policy.errors.join('; ') }, { status: 422 })
  }
  const existing = await db.user.findUnique({ where: { email: body.email.toLowerCase() } })
  if (existing) {
    return NextResponse.json({ error: 'Email already in use' }, { status: 409 })
  }
  const passwordHash = await hashPassword(body.password)
  const user = await db.user.create({
    data: {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email.toLowerCase(),
      phone: body.phone ?? null,
      role: body.role,
      passwordHash,
      isActive: body.isActive ?? true,
    },
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, isActive: true, createdAt: true },
  })
  const { ip, ua } = getRequestMeta(req)
  await logActivity({
    userId: currentUser.id,
    userEmail: currentUser.email,
    action: 'user.created',
    entity: 'User',
    entityId: user.id,
    newValue: { email: user.email, role: user.role },
    ipAddress: ip,
    userAgent: ua,
  })
  return NextResponse.json(user, { status: 201 })
}
