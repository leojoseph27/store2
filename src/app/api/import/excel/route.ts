import { getCurrentUser } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { readWorkbook, rowToProductInput, suggestMappings, validateRow } from '@/lib/excel'
import type {
  ColumnMapping,
  ImportMatchBy,
  ImportMode,
  ImportResultResponse,
  ProductInput,
} from '@/lib/types'

// POST /api/import/excel
//
// Multipart form data:
//   file      -> the xlsx file
//   mapping   -> JSON string of ColumnMapping[] (defaults to suggested)
//   skipErrors -> 'true' to skip invalid rows instead of aborting
//   mode      -> 'create' | 'update' | 'upsert' (default 'create')
//   matchBy   -> 'ndNumber' | 'barcode' | 'itemCode' (default 'barcode')
//
// Behaviour per mode:
//   create  — only insert new products. Duplicates (matching barcode or
//             itemCode) produce errors (existing behaviour).
//   update  — only update existing products matched by `matchBy`. Rows whose
//             matchBy key is not found in the DB are skipped/errored.
//   upsert  — insert new products AND update existing ones (matched by
//             matchBy).
//
// Update semantics:
//   * Only fields that are present in the Excel row (i.e. whose target field
//     is in the column mapping) are written — unmapped fields keep their
//     current value.
//   * Multi-value collections (features, specs, applications, colors,
//     materials, additionalInfos, images) are fully replaced when their
//     target field is mapped.
//   * Stock (shuwaikhShowroom, shuwaikhBasement) is REPLACED (not
//     incremented) when mapped. An InventoryTransaction ledger row of type
//     'adjustment' with reason 'Excel import update' is written for every
//     warehouse whose stock actually changed.
//
// Imports are flushed in batches of 250 rows wrapped in a single transaction
// per batch — designed to handle tens of thousands of rows.

const BATCH_SIZE = 250

const ALLOWED_MODES: ImportMode[] = ['create', 'update', 'upsert']
const ALLOWED_MATCH_BY: ImportMatchBy[] = ['ndNumber', 'barcode', 'itemCode']

// Maps Excel target fields (the keys the user maps columns to in the UI) to
// the matching scalar key on ProductInput. Multi-value collections are
// handled separately in `buildUpdate` because they require replace semantics
// (delete-many + re-create).
const SCALAR_TARGET_TO_INPUT: Record<string, keyof ProductInput> = {
  sr: 'sr',
  productName: 'productName',
  productOverview: 'productOverview',
  shortDescription: 'shortDescription',
  exceedEnglishDescription: 'exceedEnglishDescription',
  exceedArabicDescription: 'exceedArabicDescription',
  ndNumber: 'ndNumber',
  barcode: 'barcode',
  length: 'length',
  width: 'width',
  height: 'height',
  diameter: 'diameter',
  volume: 'volume',
  madeIn: 'madeIn',
  pcs: 'pcs',
  price: 'price',
  itemCode: 'itemCode',
}

interface ExistingProduct {
  id: string
  ndNumber: string | null
  barcode: string | null
  itemCode: string | null
  shuwaikhShowroom: number
  shuwaikhBasement: number
}

interface LedgerEntry {
  productId: string
  warehouseId: string
  type: 'adjustment'
  quantityBefore: number
  quantityChanged: number
  quantityAfter: number
  reason: string
  notes: string
  user: string
}

interface PendingUpdate {
  id: string
  data: Record<string, unknown>
  ledgers: LedgerEntry[]
  // When a key is present (even as []), the corresponding child collection is
  // fully replaced (deleteMany + createMany). When undefined, it's left
  // untouched.
  replaceFeatures?: { feature: string; sortOrder: number }[]
  replaceSpecifications?: { specification: string; sortOrder: number }[]
  replaceApplications?: { application: string; sortOrder: number }[]
  replaceColors?: { color: string }[]
  replaceMaterials?: { material: string }[]
  replaceAdditionalInfos?: { info: string }[]
  replaceImages?: {
    imageUrl: string
    thumbUrl: string | null
    isPrimary: boolean
    sortOrder: number
  }[]
}

function getMatchByValue(input: ProductInput, matchBy: ImportMatchBy): string | null {
  if (matchBy === 'ndNumber') return input.ndNumber ?? null
  if (matchBy === 'barcode') return input.barcode ?? null
  return input.itemCode ?? null
}

/**
 * Build a PendingUpdate for an existing product, including only the fields
 * that are present in the Excel mapping. Stock changes generate ledger
 * entries; multi-value collections are scheduled for full replacement.
 */
function buildUpdate(
  input: ProductInput,
  existing: ExistingProduct,
  mappedTargets: Set<string>,
  rowIndex: number,
  fileName: string,
  showroomWh: { id: string } | null,
  basementWh: { id: string } | null,
): PendingUpdate {
  const data: Record<string, unknown> = {}
  const ledgers: LedgerEntry[] = []
  const pending: PendingUpdate = { id: existing.id, data, ledgers }

  // --- Scalar fields ---
  for (const [targetField, inputKey] of Object.entries(SCALAR_TARGET_TO_INPUT)) {
    if (!mappedTargets.has(targetField)) continue
    const value = (input as unknown as Record<string, unknown>)[inputKey]
    data[inputKey] = value ?? null
  }

  // --- Department / Category (resolved by hierarchy in rowToProductInput) ---
  if (mappedTargets.has('department')) {
    data.departmentId = input.departmentId ?? null
  }
  if (mappedTargets.has('category')) {
    data.categoryId = input.categoryId ?? null
  }

  // --- Multi-value collections (replace when mapped) ---
  if (mappedTargets.has('keyFeatures')) {
    pending.replaceFeatures = (input.features ?? []).map((f, i) => ({
      feature: f.feature,
      sortOrder: f.sortOrder ?? i,
    }))
  }
  if (mappedTargets.has('specifications')) {
    pending.replaceSpecifications = (input.specifications ?? []).map((s, i) => ({
      specification: s.specification,
      sortOrder: s.sortOrder ?? i,
    }))
  }
  if (mappedTargets.has('applications')) {
    pending.replaceApplications = (input.applications ?? []).map((a, i) => ({
      application: a.application,
      sortOrder: a.sortOrder ?? i,
    }))
  }
  if (mappedTargets.has('colour')) {
    pending.replaceColors = (input.colors ?? []).map((c) => ({ color: c.color }))
  }
  if (mappedTargets.has('material')) {
    pending.replaceMaterials = (input.materials ?? []).map((m) => ({
      material: m.material,
    }))
  }
  if (mappedTargets.has('additionalInfo')) {
    pending.replaceAdditionalInfos = (input.additionalInfos ?? []).map((a) => ({
      info: a.info,
    }))
  }
  if (mappedTargets.has('photo')) {
    pending.replaceImages = (input.images ?? []).map((img, i) => ({
      imageUrl: img.imageUrl,
      thumbUrl: img.thumbUrl ?? null,
      isPrimary: img.isPrimary ?? i === 0,
      sortOrder: img.sortOrder ?? i,
    }))
    // Sync the denormalized primary image url as well.
    data.primaryImageUrl =
      input.images?.find((i) => i.isPrimary)?.imageUrl ?? input.images?.[0]?.imageUrl ?? null
  }

  // --- Stock (REPLACE, not increment) ---
  // If shuwaikhShowroom / shuwaikhBasement are mapped, the new value comes
  // from the Excel row. Otherwise we keep the existing value. totalWarehouses
  // is recomputed whenever either stock column changes.
  const newShowroom = mappedTargets.has('shuwaikhShowroom')
    ? (input.shuwaikhShowroom ?? 0)
    : existing.shuwaikhShowroom
  const newBasement = mappedTargets.has('shuwaikhBasement')
    ? (input.shuwaikhBasement ?? 0)
    : existing.shuwaikhBasement

  if (mappedTargets.has('shuwaikhShowroom')) {
    data.shuwaikhShowroom = newShowroom
    if (showroomWh) {
      const delta = newShowroom - existing.shuwaikhShowroom
      if (delta !== 0) {
        ledgers.push({
          productId: existing.id,
          warehouseId: showroomWh.id,
          type: 'adjustment',
          quantityBefore: existing.shuwaikhShowroom,
          quantityChanged: delta,
          quantityAfter: newShowroom,
          reason: 'Excel import update',
          notes: `Imported from ${fileName}, row ${rowIndex}`,
          user: 'import',
        })
      }
    }
  }
  if (mappedTargets.has('shuwaikhBasement')) {
    data.shuwaikhBasement = newBasement
    if (basementWh) {
      const delta = newBasement - existing.shuwaikhBasement
      if (delta !== 0) {
        ledgers.push({
          productId: existing.id,
          warehouseId: basementWh.id,
          type: 'adjustment',
          quantityBefore: existing.shuwaikhBasement,
          quantityChanged: delta,
          quantityAfter: newBasement,
          reason: 'Excel import update',
          notes: `Imported from ${fileName}, row ${rowIndex}`,
          user: 'import',
        })
      }
    }
  }
  if (
    mappedTargets.has('shuwaikhShowroom') ||
    mappedTargets.has('shuwaikhBasement') ||
    mappedTargets.has('totalWarehouses')
  ) {
    // Prefer the explicit totalWarehouses value from Excel if mapped;
    // otherwise recompute from showroom + basement.
    data.totalWarehouses = mappedTargets.has('totalWarehouses')
      ? (input.totalWarehouses ?? newShowroom + newBasement)
      : newShowroom + newBasement
  }

  return pending
}

/** Translate a ProductInput into the `data` payload for `db.product.create`. */
function buildCreateData(input: ProductInput) {
  return {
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
      ? {
          create: input.features.map((f, i) => ({
            feature: f.feature,
            sortOrder: f.sortOrder ?? i,
          })),
        }
      : undefined,
    specifications: input.specifications?.length
      ? {
          create: input.specifications.map((s, i) => ({
            specification: s.specification,
            sortOrder: s.sortOrder ?? i,
          })),
        }
      : undefined,
    applications: input.applications?.length
      ? {
          create: input.applications.map((a, i) => ({
            application: a.application,
            sortOrder: a.sortOrder ?? i,
          })),
        }
      : undefined,
    colors: input.colors?.length
      ? { create: input.colors.map((c) => ({ color: c.color })) }
      : undefined,
    materials: input.materials?.length
      ? { create: input.materials.map((m) => ({ material: m.material })) }
      : undefined,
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
  }
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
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

  // Parse + validate mode + matchBy.
  const rawMode = (form.get('mode') as string | null) ?? 'create'
  const mode: ImportMode = ALLOWED_MODES.includes(rawMode as ImportMode)
    ? (rawMode as ImportMode)
    : 'create'
  const rawMatchBy = (form.get('matchBy') as string | null) ?? 'barcode'
  const matchBy: ImportMatchBy = ALLOWED_MATCH_BY.includes(rawMatchBy as ImportMatchBy)
    ? (rawMatchBy as ImportMatchBy)
    : 'barcode'

  const includesUpdate = mode === 'update' || mode === 'upsert'
  const includesCreate = mode === 'create' || mode === 'upsert'

  try {
    const buffer = await file.arrayBuffer()
    const { columns, rows } = readWorkbook(buffer)
    if (rows.length === 0) {
      return NextResponse.json({ error: 'No rows found in file' }, { status: 400 })
    }
    // Fall back to auto-detected mappings when the caller didn't supply any.
    if (mapping.length === 0) {
      mapping = suggestMappings(columns)
    }

    // Set of target fields that are actually mapped by at least one column.
    // Used by `buildUpdate` to decide which fields to write.
    const mappedTargets = new Set(
      mapping.filter((m) => m.targetField).map((m) => m.targetField as string),
    )

    // --- Preload existing data ---
    //
    // For create + upsert modes we preload barcode → productId and
    // itemCode → productId maps so the create branch can detect both
    // within-file duplicates and conflicts against DB rows.
    //
    // For update + upsert modes we also preload the matchBy index so we can
    // resolve each Excel row to an existing product in O(1).
    const barcodes = new Set<string>()
    const itemCodes = new Set<string>()
    const existingByMatchBy = new Map<string, ExistingProduct>()

    if (includesCreate) {
      const existing = await db.product.findMany({
        select: { barcode: true, itemCode: true },
      })
      for (const p of existing) {
        if (p.barcode) barcodes.add(p.barcode.toLowerCase())
        if (p.itemCode) itemCodes.add(p.itemCode.toLowerCase())
      }
    }

    if (includesUpdate) {
      const matchField = matchBy
      const whereClause =
        matchField === 'ndNumber'
          ? { ndNumber: { not: null } }
          : matchField === 'barcode'
            ? { barcode: { not: null } }
            : { itemCode: { not: null } }
      const products = await db.product.findMany({
        where: whereClause,
        select: {
          id: true,
          ndNumber: true,
          barcode: true,
          itemCode: true,
          shuwaikhShowroom: true,
          shuwaikhBasement: true,
        },
      })
      for (const p of products) {
        const key =
          matchField === 'ndNumber'
            ? p.ndNumber
            : matchField === 'barcode'
              ? p.barcode
              : p.itemCode
        if (key && !existingByMatchBy.has(key.toLowerCase())) {
          existingByMatchBy.set(key.toLowerCase(), p)
        }
      }
    }

    // Resolve the Showroom + Basement warehouses once so each stock update
    // can write a ledger entry without an extra DB hit.
    let showroomWh: { id: string } | null = null
    let basementWh: { id: string } | null = null
    if (includesUpdate) {
      ;[showroomWh, basementWh] = await Promise.all([
        db.warehouse.findFirst({ where: { code: 'SHOWROOM' } }),
        db.warehouse.findFirst({ where: { code: 'BASEMENT' } }),
      ])
    }

    // Preload the Department → Category hierarchy so each row can be
    // resolved + validated in O(1) without extra DB hits.
    const allDepartments = await db.department.findMany({
      include: { categories: { select: { id: true, name: true } } },
    })
    const deptByName = new Map<
      string,
      { id: string; name: string; categories: Map<string, string> }
    >()
    for (const d of allDepartments) {
      const cats = new Map<string, string>()
      for (const c of d.categories) cats.set(c.name.toLowerCase(), c.id)
      deptByName.set(d.name.toLowerCase(), { id: d.id, name: d.name, categories: cats })
    }
    const hierarchy = {
      resolve(deptName: string | null, catName: string | null) {
        if (!deptName && !catName) return { departmentId: null, categoryId: null }
        if (!deptName) {
          return {
            departmentId: null,
            categoryId: null,
            error: 'Department is required when Category is provided',
          }
        }
        const dept = deptByName.get(deptName.toLowerCase())
        if (!dept) {
          return {
            departmentId: null,
            categoryId: null,
            error: `Department "${deptName}" not found`,
          }
        }
        if (!catName) return { departmentId: dept.id, categoryId: null }
        const catId = dept.categories.get(catName.toLowerCase())
        if (!catId) {
          return {
            departmentId: dept.id,
            categoryId: null,
            error: `Category "${catName}" not found in department "${dept.name}"`,
          }
        }
        return { departmentId: dept.id, categoryId: catId }
      },
    }

    let imported = 0
    let updated = 0
    let skipped = 0
    const errorDetails: { rowIndex: number; message: string }[] = []
    const pendingCreates: ProductInput[] = []
    const pendingUpdates: PendingUpdate[] = []
    // Within-file duplicate detection for the matchBy field (update/upsert).
    const seenMatchByInFile = new Set<string>()

    const abort = (): NextResponse => {
      const body: ImportResultResponse = {
        imported,
        updated,
        skipped,
        errors: errorDetails.length,
        totalRows: rows.length,
        mode,
        matchBy,
        errorDetails,
        importLogId: '',
      }
      return NextResponse.json(body, { status: 422 })
    }

    const flush = async () => {
      if (pendingCreates.length === 0 && pendingUpdates.length === 0) return
      const creates = pendingCreates.splice(0, pendingCreates.length)
      const updates = pendingUpdates.splice(0, pendingUpdates.length)

      await db.$transaction(
        async (tx) => {
          for (const input of creates) {
            await tx.product.create({ data: buildCreateData(input) })
          }

          for (const u of updates) {
            // Replace child collections first (deleteMany + createMany) so
            // the subsequent product.update only touches scalar fields.
            if (u.replaceFeatures !== undefined) {
              await tx.productFeature.deleteMany({ where: { productId: u.id } })
              if (u.replaceFeatures.length > 0) {
                await tx.productFeature.createMany({
                  data: u.replaceFeatures.map((f) => ({
                    productId: u.id,
                    feature: f.feature,
                    sortOrder: f.sortOrder,
                  })),
                })
              }
            }
            if (u.replaceSpecifications !== undefined) {
              await tx.productSpecification.deleteMany({ where: { productId: u.id } })
              if (u.replaceSpecifications.length > 0) {
                await tx.productSpecification.createMany({
                  data: u.replaceSpecifications.map((s) => ({
                    productId: u.id,
                    specification: s.specification,
                    sortOrder: s.sortOrder,
                  })),
                })
              }
            }
            if (u.replaceApplications !== undefined) {
              await tx.productApplication.deleteMany({ where: { productId: u.id } })
              if (u.replaceApplications.length > 0) {
                await tx.productApplication.createMany({
                  data: u.replaceApplications.map((a) => ({
                    productId: u.id,
                    application: a.application,
                    sortOrder: a.sortOrder,
                  })),
                })
              }
            }
            if (u.replaceColors !== undefined) {
              await tx.productColor.deleteMany({ where: { productId: u.id } })
              if (u.replaceColors.length > 0) {
                await tx.productColor.createMany({
                  data: u.replaceColors.map((c) => ({
                    productId: u.id,
                    color: c.color,
                  })),
                })
              }
            }
            if (u.replaceMaterials !== undefined) {
              await tx.productMaterial.deleteMany({ where: { productId: u.id } })
              if (u.replaceMaterials.length > 0) {
                await tx.productMaterial.createMany({
                  data: u.replaceMaterials.map((m) => ({
                    productId: u.id,
                    material: m.material,
                  })),
                })
              }
            }
            if (u.replaceAdditionalInfos !== undefined) {
              await tx.productAdditionalInfo.deleteMany({ where: { productId: u.id } })
              if (u.replaceAdditionalInfos.length > 0) {
                await tx.productAdditionalInfo.createMany({
                  data: u.replaceAdditionalInfos.map((a) => ({
                    productId: u.id,
                    info: a.info,
                  })),
                })
              }
            }
            if (u.replaceImages !== undefined) {
              await tx.productImage.deleteMany({ where: { productId: u.id } })
              if (u.replaceImages.length > 0) {
                await tx.productImage.createMany({
                  data: u.replaceImages.map((img) => ({
                    productId: u.id,
                    imageUrl: img.imageUrl,
                    thumbUrl: img.thumbUrl,
                    isPrimary: img.isPrimary,
                    sortOrder: img.sortOrder,
                  })),
                })
              }
            }

            // Apply the scalar field updates.
            if (Object.keys(u.data).length > 0) {
              await tx.product.update({ where: { id: u.id }, data: u.data })
            }

            // Write ledger rows for stock changes.
            for (const ledger of u.ledgers) {
              await tx.inventoryTransaction.create({ data: ledger })
            }
          }
        },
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
        }
        return abort()
      }

      // For update/upsert modes, pass empty uniqueness sets to
      // `rowToProductInput` so it doesn't generate "already exists" errors
      // for rows we're about to update. For create mode, pass the real
      // preloaded sets so duplicate barcodes / itemCodes are caught.
      const uniqueSets = includesUpdate
        ? { barcodes: new Set<string>(), itemCodes: new Set<string>() }
        : { barcodes, itemCodes }

      const { input, errors } = rowToProductInput(validation.data, uniqueSets, {
        resolve: hierarchy.resolve,
      })
      if (errors.length) {
        errorDetails.push({ rowIndex, message: errors.join('; ') })
        if (skipErrors) {
          skipped++
          continue
        }
        return abort()
      }

      if (includesUpdate) {
        // --- update / upsert branch ---
        const matchByValue = getMatchByValue(input, matchBy)
        if (!matchByValue) {
          errorDetails.push({
            rowIndex,
            message: `${matchBy} is required for ${mode} mode`,
          })
          if (skipErrors) {
            skipped++
            continue
          }
          return abort()
        }
        const matchKey = matchByValue.toLowerCase()
        if (seenMatchByInFile.has(matchKey)) {
          errorDetails.push({
            rowIndex,
            message: `Duplicate ${matchBy} "${matchByValue}" within file (already processed in a previous row)`,
          })
          if (skipErrors) {
            skipped++
            continue
          }
          return abort()
        }
        const existingProduct = existingByMatchBy.get(matchKey)
        if (existingProduct) {
          // Found → UPDATE.
          pendingUpdates.push(
            buildUpdate(
              input,
              existingProduct,
              mappedTargets,
              rowIndex,
              file.name,
              showroomWh,
              basementWh,
            ),
          )
          updated++
          seenMatchByInFile.add(matchKey)
          // Track barcode/itemCode so subsequent create rows in the same
          // file don't collide with this product's keys.
          if (input.barcode) barcodes.add(input.barcode.toLowerCase())
          if (input.itemCode) itemCodes.add(input.itemCode.toLowerCase())
          if (pendingUpdates.length >= BATCH_SIZE) await flush()
        } else if (includesCreate) {
          // Not found + upsert → CREATE.
          // Enforce barcode/itemCode uniqueness against DB + within-file.
          if (input.barcode && barcodes.has(input.barcode.toLowerCase())) {
            errorDetails.push({
              rowIndex,
              message: `Barcode "${input.barcode}" already exists`,
            })
            if (skipErrors) {
              skipped++
              continue
            }
            return abort()
          }
          if (input.itemCode && itemCodes.has(input.itemCode.toLowerCase())) {
            errorDetails.push({
              rowIndex,
              message: `ItemCode "${input.itemCode}" already exists`,
            })
            if (skipErrors) {
              skipped++
              continue
            }
            return abort()
          }
          if (input.barcode) barcodes.add(input.barcode.toLowerCase())
          if (input.itemCode) itemCodes.add(input.itemCode.toLowerCase())
          pendingCreates.push(input)
          imported++
          seenMatchByInFile.add(matchKey)
          if (pendingCreates.length >= BATCH_SIZE) await flush()
        } else {
          // Not found + update-only → error.
          errorDetails.push({
            rowIndex,
            message: `Product not found for ${matchBy} "${matchByValue}"`,
          })
          if (skipErrors) {
            skipped++
            continue
          }
          return abort()
        }
      } else {
        // --- create-only branch (existing behaviour) ---
        // Track newly seen unique keys so duplicates within the same file
        // are caught.
        if (input.barcode) barcodes.add(input.barcode.toLowerCase())
        if (input.itemCode) itemCodes.add(input.itemCode.toLowerCase())
        pendingCreates.push(input)
        imported++
        if (pendingCreates.length >= BATCH_SIZE) await flush()
      }
    }
    await flush()

    const log = await db.importLog.create({
      data: {
        fileName: file.name,
        totalRows: rows.length,
        imported,
        updated,
        skipped,
        errors: errorDetails.length,
        mode,
        matchBy,
        status: errorDetails.length > 0 && !skipErrors ? 'failed' : 'completed',
      },
    })

    const body: ImportResultResponse = {
      imported,
      updated,
      skipped,
      errors: errorDetails.length,
      totalRows: rows.length,
      mode,
      matchBy,
      errorDetails: errorDetails.slice(0, 200),
      importLogId: log.id,
    }
    return NextResponse.json(body)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Import failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
