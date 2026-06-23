import { getCurrentUser } from '@/lib/auth'
import { NextRequest } from 'next/server'
import { createExportForMode } from '../_shared'

export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  return createExportForMode(req, 'full-catalog')
}
