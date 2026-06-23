import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { readWorkbook, suggestMappings, validateRow } from '@/lib/excel'
import type { ImportPreviewResponse } from '@/lib/types'

// POST /api/import/preview
// Accepts multipart form data with a single `file` field (xlsx).
// Returns detected columns, suggested mappings and a validated preview of
// the first 25 rows so the operator can adjust mappings before importing.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const form = await req.formData()
  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
  }
  if (!/\.xlsx?$/i.test(file.name)) {
    return NextResponse.json({ error: 'Only .xlsx or .xls files are supported' }, { status: 400 })
  }

  try {
    const buffer = await file.arrayBuffer()
    const { columns, rows } = readWorkbook(buffer)
    if (rows.length === 0) {
      return NextResponse.json({ error: 'The uploaded file has no rows' }, { status: 400 })
    }

    const suggestedMappings = suggestMappings(columns)
    const previewRows = rows.slice(0, 25).map((row, i) => validateRow(i + 2, row, suggestedMappings))

    const validRows = rows.length - previewRows.filter((r) => !r.valid).length
    const body: ImportPreviewResponse = {
      totalRows: rows.length,
      validRows,
      errorRows: previewRows.filter((r) => !r.valid).length,
      detectedColumns: columns,
      suggestedMappings,
      previewRows,
      errors: [],
    }
    return NextResponse.json(body)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to parse workbook'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
