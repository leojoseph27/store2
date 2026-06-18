// Authentication & session utilities.
//
// Passwords are hashed with bcrypt (12 rounds).  Sessions are stored in a
// signed HttpOnly cookie — a lightweight JWT-free approach that keeps the
// user id + role + email in a tamper-proof payload.  For a real production
// deployment you'd swap this for NextAuth or a JWT library, but the
// interface (getCurrentUser, requirePermission) stays the same.

import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { cookies } from 'next/headers'
import { createHmac } from 'node:crypto'

const SESSION_COOKIE = 'pim-session'
const SESSION_SECRET = process.env.SESSION_SECRET || 'pim-dev-secret-change-in-production'

const BCRYPT_ROUNDS = 12

// ----- Password policy & hashing -----------------------------------------

export interface PasswordPolicyResult {
  valid: boolean
  errors: string[]
}

/** Validate a password against the production policy (12+ chars, upper, lower, number, special). */
export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  const errors: string[] = []
  if (password.length < 12) errors.push('Password must be at least 12 characters')
  if (!/[A-Z]/.test(password)) errors.push('Password must contain an uppercase letter')
  if (!/[a-z]/.test(password)) errors.push('Password must contain a lowercase letter')
  if (!/[0-9]/.test(password)) errors.push('Password must contain a number')
  if (!/[^A-Za-z0-9]/.test(password)) errors.push('Password must contain a special character')
  return { valid: errors.length === 0, errors }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

// ----- Session management ------------------------------------------------

export interface SessionPayload {
  userId: string
  email: string
  role: string
  firstName: string
  lastName: string
  exp: number
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

function sign(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', SESSION_SECRET).update(body).digest('base64url')
  return `${body}.${sig}`
}

function verify(token: string): SessionPayload | null {
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const expectedSig = createHmac('sha256', SESSION_SECRET).update(body).digest('base64url')
  if (sig !== expectedSig) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as SessionPayload
    if (payload.exp < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

/** Create a session cookie for the given user. */
export async function createSession(user: { id: string; email: string; role: string; firstName: string; lastName: string }) {
  const payload: SessionPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    exp: Date.now() + SESSION_TTL_MS,
  }
  const token = sign(payload)
  const store = await cookies()
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  })
}

/** Destroy the session cookie (logout). */
export async function destroySession() {
  const store = await cookies()
  store.delete(SESSION_COOKIE)
}

/** Read + verify the current session from the cookie. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (!token) return null
  return verify(token)
}

/** Returns the current user record (or null if not authenticated). */
export async function getCurrentUser() {
  const session = await getSession()
  if (!session) return null
  const user = await db.user.findUnique({ where: { id: session.userId } })
  if (!user || !user.isActive) return null
  return user
}
