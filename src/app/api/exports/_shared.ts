import { NextRequest, NextResponse } from 'next/server'
import { createExportJob, type CreateExportParams } from '@/lib/export-jobs'
import type { ExportMode, ImageMode, ThumbnailSize, ExportFilters } from '@/lib/export-engine'

// Shared POST handler for /api/exports/{mode} — validates the body and
// kicks off the export job.  The `mode` is injected per-route so each
// endpoint enforces its own contract.
export async function createExportForMode(
  req: NextRequest,
  mode: ExportMode,
): Promise<Response> {
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const imageMode = (body.imageMode as ImageMode) ?? 'none'
  const thumbnailSize = (body.thumbnailSize as ThumbnailSize) ?? 'medium'
  if (!['none', 'primary', 'first3', 'all'].includes(imageMode)) {
    return NextResponse.json({ error: 'Invalid imageMode' }, { status: 400 })
  }
  if (!['small', 'medium', 'large'].includes(thumbnailSize)) {
    return NextResponse.json({ error: 'Invalid thumbnailSize' }, { status: 400 })
  }

  const filters: ExportFilters = {
    search: typeof body.search === 'string' ? body.search : undefined,
    ids: Array.isArray(body.ids) ? (body.ids as string[]) : undefined,
    inStockOnly: body.inStockOnly === true,
    outOfStockOnly: body.outOfStockOnly === true,
    minPrice: typeof body.minPrice === 'number' ? body.minPrice : undefined,
    maxPrice: typeof body.maxPrice === 'number' ? body.maxPrice : undefined,
    country: typeof body.country === 'string' && body.country ? body.country : undefined,
    departmentId: typeof body.departmentId === 'string' && body.departmentId ? body.departmentId : undefined,
    categoryId: typeof body.categoryId === 'string' && body.categoryId ? body.categoryId : undefined,
    createdFrom: typeof body.createdFrom === 'string' && body.createdFrom ? body.createdFrom : undefined,
    createdTo: typeof body.createdTo === 'string' && body.createdTo ? body.createdTo : undefined,
  }

  // Standard mode never embeds images, so force imageMode=none for it to
  // keep the export fast.
  const effectiveImageMode: ImageMode = mode === 'standard' ? 'none' : imageMode

  const params: CreateExportParams = {
    mode,
    imageMode: effectiveImageMode,
    thumbnailSize,
    filters,
  }
  const job = await createExportJob(params)
  return NextResponse.json(job, { status: 202 })
}
