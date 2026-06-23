import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { previewExport, type ExportMode, type ImageMode, type ThumbnailSize, type ExportFilters } from '@/lib/export-engine'

// POST /api/exports/preview
// Returns an estimate of product count, image count, file size and time for
// the given export options WITHOUT generating the file.  Used by the Export
// Center to show a preview card before the operator commits.
export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await req.json()) as Record<string, unknown>
  const mode = (body.mode as ExportMode) ?? 'catalog'
  const imageMode = (body.imageMode as ImageMode) ?? 'primary'
  const thumbnailSize = (body.thumbnailSize as ThumbnailSize) ?? 'medium'
  if (!['standard', 'catalog', 'full-catalog', 'advanced'].includes(mode)) {
    return NextResponse.json({ error: 'Invalid mode' }, { status: 400 })
  }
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

  // Standard mode never embeds images.
  const effectiveImageMode: ImageMode = mode === 'standard' ? 'none' : imageMode

  const preview = await previewExport({ mode, imageMode: effectiveImageMode, thumbnailSize, filters })
  return NextResponse.json(preview)
}
