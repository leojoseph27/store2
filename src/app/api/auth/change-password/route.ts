import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession, hashPassword, validatePasswordPolicy, verifyPassword } from '@/lib/auth'
import { logActivity, getRequestMeta } from '@/lib/activity'

// POST /api/auth/change-password
// Body: { currentPassword, newPassword }
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const { currentPassword, newPassword } = (await req.json()) as { currentPassword?: string; newPassword?: string }
  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: 'Current and new passwords are required' }, { status: 400 })
  }
  const policy = validatePasswordPolicy(newPassword)
  if (!policy.valid) {
    return NextResponse.json({ error: policy.errors.join('; ') }, { status: 422 })
  }
  const user = await db.user.findUnique({ where: { id: session.userId } })
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 })
  const ok = await verifyPassword(currentPassword, user.passwordHash)
  if (!ok) return NextResponse.json({ error: 'Current password is incorrect' }, { status: 401 })
  const hash = await hashPassword(newPassword)
  await db.user.update({ where: { id: user.id }, data: { passwordHash: hash } })
  const { ip, ua } = getRequestMeta(req)
  await logActivity({
    userId: user.id,
    userEmail: user.email,
    action: 'user.password_changed',
    entity: 'User',
    entityId: user.id,
    ipAddress: ip,
    userAgent: ua,
  })
  return NextResponse.json({ success: true })
}
