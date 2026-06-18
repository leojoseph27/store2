import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { promises as fs } from 'node:fs'
import path from 'node:path'

// GET /api/health — overall system health check.
// Returns the status of the database, storage, and basic stats.
export async function GET() {
  const checks = await Promise.allSettled([
    checkDatabase(),
    checkStorage(),
  ])
  const dbResult = checks[0].status === 'fulfilled' ? checks[0].value : { status: 'error', error: String(checks[0].reason) }
  const storageResult = checks[1].status === 'fulfilled' ? checks[1].value : { status: 'error', error: String(checks[1].reason) }
  const overall = dbResult.status === 'ok' && storageResult.status === 'ok' ? 'ok' : 'degraded'
  return NextResponse.json({
    status: overall,
    timestamp: new Date().toISOString(),
    uptime: process.uptime ? `${Math.round(process.uptime())}s` : undefined,
    database: dbResult,
    storage: storageResult,
  })
}

async function checkDatabase() {
  const start = Date.now()
  // A lightweight query to confirm DB connectivity.
  const userCount = await db.user.count()
  const productCount = await db.product.count()
  const latencyMs = Date.now() - start
  return {
    status: 'ok' as const,
    latencyMs,
    stats: { users: userCount, products: productCount },
  }
}

async function checkStorage() {
  const uploadsDir = path.join(process.cwd(), 'public', 'uploads')
  const exportsDir = path.join(process.cwd(), 'exports')
  let uploadsSize = 0
  let uploadsFiles = 0
  let exportsSize = 0
  let exportsFiles = 0
  try {
    const entries = await fs.readdir(uploadsDir, { withFileTypes: true, recursive: true })
    for (const entry of entries) {
      if (entry.isFile()) {
        try {
          const stat = await fs.stat(path.join(entry.parentPath ?? uploadsDir, entry.name))
          uploadsSize += stat.size
          uploadsFiles++
        } catch { /* ignore */ }
      }
    }
  } catch {
    // uploads dir may not exist yet
  }
  try {
    const entries = await fs.readdir(exportsDir, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.isFile()) {
        try {
          const stat = await fs.stat(path.join(exportsDir, entry.name))
          exportsSize += stat.size
          exportsFiles++
        } catch { /* ignore */ }
      }
    }
  } catch {
    // exports dir may not exist yet
  }
  return {
    status: 'ok' as const,
    uploads: { files: uploadsFiles, sizeBytes: uploadsSize },
    exports: { files: exportsFiles, sizeBytes: exportsSize },
  }
}
