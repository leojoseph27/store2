import { NextRequest, NextResponse } from 'next/server'
import { getExportJob } from '@/lib/export-jobs'

// GET /api/exports/[id] — live status of a single export job.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const job = await getExportJob(id)
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  return NextResponse.json(job)
}
