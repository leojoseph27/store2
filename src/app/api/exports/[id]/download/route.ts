import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { getExportFilePath } from '@/lib/export-jobs'
import { readFile } from 'node:fs/promises'

// GET /api/exports/[id]/download — stream the generated xlsx file.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await ctx.params
  const info = await getExportFilePath(id)
  if (!info) return NextResponse.json({ error: 'File not ready' }, { status: 404 })
  const buffer = await readFile(info.path)
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(info.fileName)}"`,
      'Content-Length': String(buffer.length),
    },
  })
}
