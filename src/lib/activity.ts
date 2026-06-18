// Activity logging — writes audit trail entries for important actions.
//
// Every call creates an immutable ActivityLog row with the acting user,
// action verb, affected entity, old/new value snapshots, and request
// metadata (IP, user agent).  API routes call logActivity() after
// successful mutations.

import { db } from '@/lib/db'

export interface LogActivityInput {
  userId?: string | null
  userEmail?: string | null
  action: string // e.g. "product.created", "inventory.adjusted", "user.login"
  entity?: string | null // e.g. "Product", "PurchaseOrder"
  entityId?: string | null
  oldValue?: unknown // will be JSON.stringified
  newValue?: unknown
  ipAddress?: string | null
  userAgent?: string | null
}

export async function logActivity(input: LogActivityInput): Promise<void> {
  try {
    await db.activityLog.create({
      data: {
        userId: input.userId ?? null,
        userEmail: input.userEmail ?? null,
        action: input.action,
        entity: input.entity ?? null,
        entityId: input.entityId ?? null,
        oldValue: input.oldValue ? JSON.stringify(input.oldValue) : null,
        newValue: input.newValue ? JSON.stringify(input.newValue) : null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    })
  } catch (err) {
    // Activity logging must never break the main operation.
    console.error('Failed to log activity:', err)
  }
}

/** Extract IP + user agent from a Next.js request for audit logging. */
export function getRequestMeta(req: Request): { ip: string | null; ua: string | null } {
  const headers = new Headers(req.headers)
  return {
    ip: headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? headers.get('x-real-ip') ?? null,
    ua: headers.get('user-agent'),
  }
}
