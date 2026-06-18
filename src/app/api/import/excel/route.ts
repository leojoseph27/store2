import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { readWorkbook, rowToProductInput, suggestMappings, validateRow, type ColumnMapping } from '@/lib/excel'
import type { ImportResultResponse } from '@/lib/types'

// POST /api/import/excel
// Multipart form data:
//   file   -> the xlsx file
//   mapping -> JSON string of ColumnMapping[] (defaults to suggested)
//   skipErrors -> 'true' to skip invalid rows instead of aborting
//
// Imports in batches of 250 products using createMany-style writes wrapped in
// a transaction per batch.  Designed to handle tens of thousands of rows.
export async function POST(req: NextRequest) {
  const form = await req.formData()
  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
  }
  const mappingRaw = form.get('mapping')
  let mapping: ColumnMapping[] = []
  if (typeof mappingRaw === 'string') {
    try {
      mapping = JSON.parse(mappingRaw) as ColumnMapping[]
    } catch {
      return NextResponse.json({ error: 'Invalid mapping JSON' }, { status: 400 })
    }
  }
  const skipErrors = form.get('skipErrors') === 'true'

  try {
    const buffer = await file.arrayBuffer()
    const { columns, rows } = readWorkbook(buffer)
    if (rows.length === 0) {
      return NextResponse.json({ error: 'No rows found in file' }, { status: 400 })
    }
    // Fall back to auto-detected mappings when the caller didn't supply any
    // (e.g. headless API usage).  The UI always sends an explicit mapping.
    if (mapping.length === 0) {
      mapping = suggestMappings(columns)
    }

    // Preload existing unique keys for fast duplicate detection.
    // ND Number is allowed to repeat, so only barcode + itemCode are tracked.
    const existing = await db.product.findMany({
      select: { barcode: true, itemCode: true },
    })
    const barcodes = new Set(existing.map((p) => p.barcode?.toLowerCase()).filter(Boolean) as string[])
    const itemCodes = new Set(existing.map((p) => p.itemCode?.toLowerCase()).filter(Boolean) as string[])

    // Preload the full Department → Category hierarchy so each row can be
    // resolved + validated in O(1) without extra DB hits.
    const allDepartments = await db.department.findMany({
      include: { categories: { select: { id: true, name: true } } },
    })
    const deptByName = new Map<string, { id: string; name: string; categories: Map<string, string> }>()
    for (const d of allDepartments) {
      const cats = new Map<string, string>()
      for (const c of d.categories) cats.set(c.name.toLowerCase(), c.id)
      deptByName.set(d.name.toLowerCase(), { id: d.id, name: d.name, categories: cats })
    }
    const hierarchy = {
      resolve(deptName: string | null, catName: string | null) {
        if (!deptName && !catName) return { departmentId: null, categoryId: null }
        if (!deptName) {
          return { departmentId: null, categoryId: null, error: 'Department is required when Category is provided' }
        }
        const dept = deptByName.get(deptName.toLowerCase())
        if (!dept) {
          return { departmentId: null, categoryId: null, error: `Department "${deptName}" not found` }
        }
        if (!catName) return { departmentId: dept.id, categoryId: null }
        const catId = dept.categories.get(catName.toLowerCase())
        if (!catId) {
          return { departmentId: dept.id, categoryId: null, error: `Category "${catName}" not found in department "${dept.name}"` }
        }
        return { departmentId: dept.id, categoryId: catId }
      },
    }

    let imported = 0
    let skipped = 0
    const errorDetails: { rowIndex: number; message: string }[] = []
    const BATCH_SIZE = 250
    const pendingInputs: Awaited<ReturnType<typeof rowToProductInput>>['input'][] = []

    const flush = async () => {
      if (pendingInputs.length === 0) return
      const batch = pendingInputs.splice(0, pendingInputs.length)
      await db.$transaction(
        batch.map((input) =>
          db.product.create({
            data: {
              sr: input.sr ?? null,
              productName: input.productName,
              productOverview: input.productOverview ?? null,
              shortDescription: input.shortDescription ?? null,
              exceedEnglishDescription: input.exceedEnglishDescription ?? null,
              exceedArabicDescription: input.exceedArabicDescription ?? null,
              ndNumber: input.ndNumber ?? null,
              barcode: input.barcode ?? null,
              length: input.length ?? null,
              width: input.width ?? null,
              height: input.height ?? null,
              diameter: input.diameter ?? null,
              volume: input.volume ?? null,
              madeIn: input.madeIn ?? null,
              pcs: input.pcs ?? null,
              price: input.price ?? null,
              itemCode: input.itemCode ?? null,
              shuwaikhShowroom: input.shuwaikhShowroom ?? 0,
              shuwaikhBasement: input.shuwaikhBasement ?? 0,
              totalWarehouses: input.totalWarehouses ?? 0,
              primaryImageUrl:
                input.images?.find((i) => i.isPrimary)?.imageUrl ?? input.images?.[0]?.imageUrl ?? null,
              departmentId: input.departmentId ?? null,
              categoryId: input.categoryId ?? null,
              features: input.features?.length
                ? { create: input.features.map((f, i) => ({ feature: f.feature, sortOrder: f.sortOrder ?? i })) }
                : undefined,
              specifications: input.specifications?.length
                ? { create: input.specifications.map((s, i) => ({ specification: s.specification, sortOrder: s.sortOrder ?? i })) }
                : undefined,
              applications: input.applications?.length
                ? { create: input.applications.map((a, i) => ({ application: a.application, sortOrder: a.sortOrder ?? i })) }
                : undefined,
              colors: input.colors?.length ? { create: input.colors.map((c) => ({ color: c.color })) } : undefined,
              materials: input.materials?.length ? { create: input.materials.map((m) => ({ material: m.material })) } : undefined,
              additionalInfos: input.additionalInfos?.length
                ? { create: input.additionalInfos.map((a) => ({ info: a.info })) }
                : undefined,
              images: input.images?.length
                ? {
                    create: input.images.map((img, i) => ({
                      imageUrl: img.imageUrl,
                      thumbUrl: img.thumbUrl ?? null,
                      isPrimary: img.isPrimary ?? i === 0,
                      sortOrder: img.sortOrder ?? i,
                    })),
                  }
                : undefined,
            },
          }),
        ),
        { timeout: 120000 },
      )
    }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const rowIndex = i + 2 // header is row 1
      const validation = validateRow(rowIndex, row, mapping)
      if (!validation.valid) {
        errorDetails.push({ rowIndex, message: validation.errors.join('; ') })
        if (skipErrors) {
          skipped++
          continue
        } else {
          const body: ImportResultResponse = {
            imported,
            skipped,
            errors: errorDetails.length,
            totalRows: rows.length,
            errorDetails,
            importLogId: '',
          }
          return NextResponse.json(body, { status: 422 })
        }
      }

      const { input, errors } = rowToProductInput(validation.data, {
        barcodes,
        itemCodes,
      }, { resolve: hierarchy.resolve })
      if (errors.length) {
        errorDetails.push({ rowIndex, message: errors.join('; ') })
        if (skipErrors) {
          skipped++
          continue
        } else {
          const body: ImportResultResponse = {
            imported,
            skipped,
            errors: errorDetails.length,
            totalRows: rows.length,
            errorDetails,
            importLogId: '',
          }
          return NextResponse.json(body, { status: 422 })
        }
      }

      // Track newly seen unique keys so duplicates within the same file are caught.
      if (input.barcode) barcodes.add(input.barcode.toLowerCase())
      if (input.itemCode) itemCodes.add(input.itemCode.toLowerCase())

      pendingInputs.push(input)
      imported++
      if (pendingInputs.length >= BATCH_SIZE) {
        await flush()
      }
    }
    await flush()

    const log = await db.importLog.create({
      data: {
        fileName: file.name,
        totalRows: rows.length,
        imported,
        skipped,
        errors: errorDetails.length,
        status: errorDetails.length > 0 && !skipErrors ? 'failed' : 'completed',
      },
    })

    const body: ImportResultResponse = {
      imported,
      skipped,
      errors: errorDetails.length,
      totalRows: rows.length,
      errorDetails: errorDetails.slice(0, 200),
      importLogId: log.id,
    }
    return NextResponse.json(body)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Import failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
