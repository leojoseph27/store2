import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPassword, createSession, destroySession, getSession, validatePasswordPolicy, hashPassword } from '@/lib/auth'
import { logActivity, getRequestMeta } from '@/lib/activity'

// POST /api/auth/login
// Body: { email, password }
export async function POST(req: NextRequest) {
  const { email, password } = (await req.json()) as { email?: string; password?: string }
  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 })
  }
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } })
  if (!user || !user.isActive) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
  }
  const ok = await verifyPassword(password, user.passwordHash)
  if (!ok) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
  }
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  await createSession({
    id: user.id,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
  })
  const { ip, ua } = getRequestMeta(req)
  await logActivity({
    userId: user.id,
    userEmail: user.email,
    action: 'user.login',
    entity: 'User',
    entityId: user.id,
    ipAddress: ip,
    userAgent: ua,
  })
  return NextResponse.json({
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
  })
}

// DELETE /api/auth/login  -> logout
export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (session) {
    const { ip, ua } = getRequestMeta(req)
    await logActivity({
      userId: session.userId,
      userEmail: session.email,
      action: 'user.logout',
      entity: 'User',
      entityId: session.userId,
      ipAddress: ip,
      userAgent: ua,
    })
  }
  await destroySession()
  return NextResponse.json({ success: true })
}
