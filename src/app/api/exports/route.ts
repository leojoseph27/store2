import { getCurrentUser } from '@/lib/auth'
import { NextResponse } from 'next/server'
import { listExportJobs, deleteExportJob } from '@/lib/export-jobs'

// GET /api/exports — list recent export jobs (history).
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const jobs = await listExportJobs()
  return NextResponse.json({ data: jobs })
}

// DELETE /api/exports?id=... — remove a job + its file.
export async function DELETE(req: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
  const ok = await deleteExportJob(id)
  if (!ok) return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  return NextResponse.json({ success: true })
}
