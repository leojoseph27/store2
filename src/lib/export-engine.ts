import ExcelJS from 'exceljs'
import sharp from 'sharp'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import { db } from '@/lib/db'
import { productFullInclude, type ProductWithRelations } from '@/lib/product-include'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ExportMode = 'standard' | 'catalog' | 'full-catalog' | 'advanced'
export type ImageMode = 'none' | 'primary' | 'first3' | 'all'
export type ThumbnailSize = 'small' | 'medium' | 'large'

export interface ExportFilters {
  search?: string
  ids?: string[]
  inStockOnly?: boolean
  outOfStockOnly?: boolean
  minPrice?: number
  maxPrice?: number
  country?: string
  departmentId?: string
  categoryId?: string
  createdFrom?: string // ISO date — products created on/after this date
  createdTo?: string // ISO date — products created on/before this date
}

export interface ExportOptions {
  mode: ExportMode
  imageMode: ImageMode
  thumbnailSize: ThumbnailSize
  filters: ExportFilters
}

export interface ExportProgress {
  processed: number
  total: number
}

const SIZE_PX: Record<ThumbnailSize, number> = {
  small: 80,
  medium: 120,
  large: 180,
}

// Row height in points (Excel uses points; 1px ≈ 0.75pt).
function pxToRowHeight(px: number): number {
  return Math.round(px * 0.75)
}
// Column width in "characters" (Excel default font ~7px per char).
function pxToColWidth(px: number): number {
  return Math.max(10, Math.round(px / 7))
}
// Dedicated Photo column width per the export spec (80→15, 120→20, 180→30).
const PHOTO_COL_WIDTH: Record<ThumbnailSize, number> = {
  small: 15,
  medium: 20,
  large: 30,
}

// ---------------------------------------------------------------------------
// Product loading (shared filter logic with the list endpoint)
// ---------------------------------------------------------------------------

export async function loadProductsForExport(
  filters: ExportFilters,
): Promise<ProductWithRelations[]> {
  const where: Record<string, unknown> = { AND: [] }
  if (filters.search) {
    ;(where.AND as unknown[]).push({
      OR: [
        { productName: { contains: filters.search } },
        { ndNumber: { contains: filters.search } },
        { barcode: { contains: filters.search } },
        { itemCode: { contains: filters.search } },
      ],
    })
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    const priceFilter: Record<string, unknown> = {}
    if (filters.minPrice !== undefined) priceFilter.gte = filters.minPrice
    if (filters.maxPrice !== undefined) priceFilter.lte = filters.maxPrice
    ;(where.AND as unknown[]).push({ price: priceFilter })
  }
  if (filters.inStockOnly) (where.AND as unknown[]).push({ totalWarehouses: { gt: 0 } })
  if (filters.outOfStockOnly) (where.AND as unknown[]).push({ totalWarehouses: 0 })
  if (filters.country) (where.AND as unknown[]).push({ madeIn: filters.country })
  if (filters.departmentId) (where.AND as unknown[]).push({ departmentId: filters.departmentId })
  if (filters.categoryId) (where.AND as unknown[]).push({ categoryId: filters.categoryId })
  if (filters.createdFrom) (where.AND as unknown[]).push({ createdAt: { gte: new Date(filters.createdFrom) } })
  if (filters.createdTo) (where.AND as unknown[]).push({ createdAt: { lte: new Date(filters.createdTo) } })
  if (filters.ids?.length) (where.AND as unknown[]).push({ id: { in: filters.ids } })

  return db.product.findMany({
    where,
    include: productFullInclude,
    orderBy: { productName: 'asc' },
  })
}

// ---------------------------------------------------------------------------
// Thumbnail generation
// ---------------------------------------------------------------------------

const thumbnailCache = new Map<string, Buffer>()

/**
 * Resolve a product image url (which may be a local `/uploads/...` path or
 * an absolute http(s) url) to a Buffer of bytes.
 */
async function fetchImageBuffer(imageUrl: string): Promise<Buffer | null> {
  try {
    if (/^https?:\/\//i.test(imageUrl)) {
      const res = await fetch(imageUrl)
      if (!res.ok) return null
      return Buffer.from(await res.arrayBuffer())
    }
    // Local path: strip leading slash and resolve under public/.
    const rel = imageUrl.replace(/^\//, '')
    const abs = path.join(process.cwd(), 'public', rel)
    return await fs.readFile(abs)
  } catch {
    return null
  }
}

/**
 * Generate a square thumbnail with a white background and the source image
 * centered, preserving aspect ratio.  Cached per (imageUrl,size) for the
 * lifetime of the export process.
 */
export async function generateThumbnail(
  imageUrl: string,
  size: ThumbnailSize,
): Promise<Buffer | null> {
  const px = SIZE_PX[size]
  const cacheKey = `${imageUrl}@${px}`
  const cached = thumbnailCache.get(cacheKey)
  if (cached) return cached

  const src = await fetchImageBuffer(imageUrl)
  if (!src) return null

  try {
    // Fit inside size×size preserving aspect, then composite onto white.
    const resized = await sharp(src, { failOn: 'none' })
      .rotate()
      .resize({ width: px, height: px, fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer()
    thumbnailCache.set(cacheKey, resized)
    return resized
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Join a multi-value child collection into a single cell using line breaks. */
function multiValueLines(items: { value: string }[]): string {
  return items.map((i) => i.value).filter(Boolean).join('\n')
}

function featuresLines(p: ProductWithRelations): string {
  return multiValueLines(p.features.map((f) => ({ value: f.feature })))
}
function specsLines(p: ProductWithRelations): string {
  return multiValueLines(p.specifications.map((s) => ({ value: s.specification })))
}
function appsLines(p: ProductWithRelations): string {
  return multiValueLines(p.applications.map((a) => ({ value: a.application })))
}
function colorsLines(p: ProductWithRelations): string {
  return multiValueLines(p.colors.map((c) => ({ value: c.color })))
}
function materialsLines(p: ProductWithRelations): string {
  return multiValueLines(p.materials.map((m) => ({ value: m.material })))
}

interface HeaderStyle {
  fill?: string
  fontColor?: string
}

function styleHeaderRow(ws: ExcelJS.Worksheet, colCount: number, opts: HeaderStyle = {}) {
  const fill = opts.fill ?? 'FF1F2937' // dark slate
  const fontColor = opts.fontColor ?? 'FFFFFFFF'
  for (let c = 1; c <= colCount; c++) {
    const cell = ws.getCell(1, c)
    cell.font = { bold: true, color: { argb: fontColor }, size: 11 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    }
  }
  ws.getRow(1).height = 24
}

function applySheetFeatures(ws: ExcelJS.Worksheet, colCount: number) {
  // Freeze header row + enable autofilter.
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  const lastCol = ws.getColumn(colCount).letter
  ws.autoFilter = { from: 'A1', to: `${lastCol}1` }
}

function setColWidths(ws: ExcelJS.Worksheet, widths: number[]) {
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w
  })
}

function boxBorder(cell: ExcelJS.Cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
    bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
    left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
    right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
  }
}

/** Return the images to embed for a product given the image mode. */
function imagesForProduct(p: ProductWithRelations, mode: ImageMode) {
  if (mode === 'none') return []
  const sorted = [...p.images].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  if (mode === 'primary') {
    const primary = sorted.find((i) => i.isPrimary) ?? sorted[0]
    return primary ? [primary] : []
  }
  if (mode === 'first3') return sorted.slice(0, 3)
  return sorted
}

function fmtPrice(p: ProductWithRelations): string {
  return p.price !== null ? `${p.price.toFixed(3)} KWD` : ''
}

// ---------------------------------------------------------------------------
// 1. Standard Export (no images, fastest)
// ---------------------------------------------------------------------------

const STANDARD_HEADERS = [
  'Product Name',
  'ND Number',
  'Barcode',
  'Price (KWD)',
  'Stock',
  'Department',
  'Category',
  'Country',
  'ItemCode',
]

export async function buildStandardWorkbook(
  products: ProductWithRelations[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'PIM Studio'
  wb.created = new Date()
  const ws = wb.addWorksheet('Products')
  ws.getRow(1).values = STANDARD_HEADERS
  styleHeaderRow(ws, STANDARD_HEADERS.length)
  setColWidths(ws, [32, 14, 16, 13, 9, 20, 22, 14, 16])
  applySheetFeatures(ws, STANDARD_HEADERS.length)

  products.forEach((p, i) => {
    const row = ws.getRow(i + 2)
    row.values = [
      p.productName,
      p.ndNumber ?? '',
      p.barcode ?? '',
      p.price !== null ? Number(p.price.toFixed(3)) : '',
      p.totalWarehouses,
      p.department?.name ?? '',
      p.category?.name ?? '',
      p.madeIn ?? '',
      p.itemCode ?? '',
    ]
    row.getCell(4).numFmt = '0.000'
    row.height = 18
    for (let c = 1; c <= STANDARD_HEADERS.length; c++) boxBorder(row.getCell(c))
  })

  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ---------------------------------------------------------------------------
// 2. Catalog Export (embedded thumbnail, one image per product)
// ---------------------------------------------------------------------------

const CATALOG_HEADERS = ['Image', 'Product Name', 'ND Number', 'Barcode', 'Price (KWD)', 'Stock']

export async function buildCatalogWorkbook(
  products: ProductWithRelations[],
  options: ExportOptions,
  onProgress?: (p: ExportProgress) => void,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'PIM Studio'
  wb.created = new Date()
  const ws = wb.addWorksheet('Products')
  ws.getRow(1).values = CATALOG_HEADERS
  styleHeaderRow(ws, CATALOG_HEADERS.length)
  const px = SIZE_PX[options.thumbnailSize]
  setColWidths(ws, [PHOTO_COL_WIDTH[options.thumbnailSize], 32, 14, 16, 13, 9])
  applySheetFeatures(ws, CATALOG_HEADERS.length)

  const rowHeight = pxToRowHeight(px + 6)
  const total = products.length

  for (let i = 0; i < products.length; i++) {
    const p = products[i]
    const excelRow = i + 2
    const row = ws.getRow(excelRow)
    row.height = rowHeight
    row.values = [
      '', // image cell placeholder
      p.productName,
      p.ndNumber ?? '',
      p.barcode ?? '',
      p.price !== null ? Number(p.price.toFixed(3)) : '',
      p.totalWarehouses,
    ]
    row.getCell(5).numFmt = '0.000'
    row.alignment = { vertical: 'middle' }
    for (let c = 1; c <= CATALOG_HEADERS.length; c++) boxBorder(row.getCell(c))

    // Embed the primary image as a thumbnail in column A.
    if (options.imageMode !== 'none') {
      const imgs = imagesForProduct(p, options.imageMode === 'none' ? 'primary' : 'primary')
      if (imgs.length > 0) {
        const thumb = await generateThumbnail(imgs[0].imageUrl, options.thumbnailSize)
        if (thumb) {
          const imageId = wb.addImage({ buffer: thumb, extension: 'jpeg' })
          ws.addImage(imageId, {
            tl: { col: 0, row: excelRow - 1 },
            ext: { width: px, height: px },
            editAs: 'oneCell',
          })
        }
      }
    }

    if (onProgress && (i % 25 === 0 || i === total - 1)) {
      onProgress({ processed: i + 1, total })
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ---------------------------------------------------------------------------
// 3. Full Catalog Export (formatted, multi-value, multi-sheet)
// ---------------------------------------------------------------------------

const FULL_HEADERS = [
  'Photo',
  'Product Name',
  'Product Overview',
  'Short Description',
  'ND Number',
  'Barcode',
  'Item Code',
  'Department',
  'Category',
  'Color',
  'Material',
  'Length',
  'Width',
  'Height',
  'Made In',
  'Price (KWD)',
  'Stock',
  'Key Features',
  'Specifications',
  'Applications',
]

export async function buildFullCatalogWorkbook(
  products: ProductWithRelations[],
  options: ExportOptions,
  onProgress?: (p: ExportProgress) => void,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'PIM Studio'
  wb.created = new Date()

  const px = SIZE_PX[options.thumbnailSize]
  const photoWidth = PHOTO_COL_WIDTH[options.thumbnailSize]

  // ---- Sheet 1: Products ----
  const ws = wb.addWorksheet('Products')
  ws.getRow(1).values = FULL_HEADERS
  styleHeaderRow(ws, FULL_HEADERS.length)
  setColWidths(ws, [
    photoWidth, // Photo (A)
    28, // Product Name
    40, // Product Overview
    30, // Short Description
    14, // ND Number
    16, // Barcode
    16, // Item Code
    20, // Department
    22, // Category
    20, // Color
    22, // Material
    9, // Length
    9, // Width
    9, // Height
    14, // Made In
    13, // Price
    9, // Stock
    34, // Key Features
    34, // Specifications
    26, // Applications
  ])
  applySheetFeatures(ws, FULL_HEADERS.length)

  const total = products.length
  const imageColCount = options.imageMode === 'all' ? 4 : options.imageMode === 'first3' ? 3 : options.imageMode === 'primary' ? 1 : 0

  for (let i = 0; i < products.length; i++) {
    const p = products[i]
    const excelRow = i + 2
    const row = ws.getRow(excelRow)
    row.values = [
      '', // Photo placeholder (image embedded below)
      p.productName,
      p.productOverview ?? '',
      p.shortDescription ?? '',
      p.ndNumber ?? '',
      p.barcode ?? '',
      p.itemCode ?? '',
      p.department?.name ?? '',
      p.category?.name ?? '',
      colorsLines(p),
      materialsLines(p),
      p.length ?? '',
      p.width ?? '',
      p.height ?? '',
      p.madeIn ?? '',
      p.price !== null ? Number(p.price.toFixed(3)) : '',
      p.totalWarehouses,
      featuresLines(p),
      specsLines(p),
      appsLines(p),
    ]
    row.getCell(16).numFmt = '0.000' // Price column
    // Wrap text for long fields, top-aligned.
    for (let c = 2; c <= FULL_HEADERS.length; c++) {
      const cell = row.getCell(c)
      cell.alignment = { wrapText: true, vertical: 'top' }
      boxBorder(cell)
    }
    row.getCell(1).alignment = { vertical: 'top' }
    boxBorder(row.getCell(1))
    // Estimate row height from the longest multi-value field.
    const longest = Math.max(
      p.features.length,
      p.specifications.length,
      p.applications.length,
      p.colors.length,
      p.materials.length,
      1,
    )
    row.height = Math.max(pxToRowHeight(px + 6), longest * 16 + 6)

    // Embed image(s) into the Photo column (column A).
    if (imageColCount > 0) {
      const imgs = imagesForProduct(p, options.imageMode)
      for (let k = 0; k < Math.min(imgs.length, imageColCount); k++) {
        const thumb = await generateThumbnail(imgs[k].imageUrl, options.thumbnailSize)
        if (thumb) {
          const imageId = wb.addImage({ buffer: thumb, extension: 'jpeg' })
          ws.addImage(imageId, {
            tl: { col: 0, row: excelRow - 1 },
            ext: { width: px, height: px },
            editAs: 'oneCell',
          })
        }
      }
    }

    if (onProgress && (i % 25 === 0 || i === total - 1)) {
      onProgress({ processed: i + 1, total })
    }
  }

  // ---- Sheet 2: Features ----
  buildChildSheet(wb, 'Features', ['Product ID', 'Product Name', 'Feature'], products, (p) =>
    p.features.map((f) => [p.id, p.productName, f.feature]),
  )
  // ---- Sheet 3: Specifications ----
  buildChildSheet(wb, 'Specifications', ['Product ID', 'Product Name', 'Specification'], products, (p) =>
    p.specifications.map((s) => [p.id, p.productName, s.specification]),
  )
  // ---- Sheet 4: Applications ----
  buildChildSheet(wb, 'Applications', ['Product ID', 'Product Name', 'Application'], products, (p) =>
    p.applications.map((a) => [p.id, p.productName, a.application]),
  )
  // ---- Sheet 5: Images ----
  buildChildSheet(
    wb,
    'Images',
    ['Product ID', 'Product Name', 'Image Path', 'Image Order', 'Primary Image'],
    products,
    (p) =>
      [...p.images]
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((img) => [p.id, p.productName, img.imageUrl, img.sortOrder ?? 0, img.isPrimary ? 'Yes' : 'No']),
  )

  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ---------------------------------------------------------------------------
// 4. Advanced Visual Catalog (with Arabic name + features/specs inline)
// ---------------------------------------------------------------------------

const ADVANCED_HEADERS = [
  'Product Photo',
  'Product Name',
  'Arabic Description',
  'ND Number',
  'Barcode',
  'Price (KWD)',
  'Key Features',
  'Specifications',
  'Stock',
]

export async function buildAdvancedCatalogWorkbook(
  products: ProductWithRelations[],
  options: ExportOptions,
  onProgress?: (p: ExportProgress) => void,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'PIM Studio'
  wb.created = new Date()
  const ws = wb.addWorksheet('Catalog')
  ws.getRow(1).values = ADVANCED_HEADERS
  styleHeaderRow(ws, ADVANCED_HEADERS.length, { fill: 'FF0F766E', fontColor: 'FFFFFFFF' })
  const px = SIZE_PX[options.thumbnailSize]
  setColWidths(ws, [
    PHOTO_COL_WIDTH[options.thumbnailSize], // photo
    30, // name
    36, // arabic
    14, // nd
    16, // barcode
    13, // price
    38, // features
    38, // specs
    9, // stock
  ])
  applySheetFeatures(ws, ADVANCED_HEADERS.length)

  const total = products.length
  for (let i = 0; i < products.length; i++) {
    const p = products[i]
    const excelRow = i + 2
    const row = ws.getRow(excelRow)
    row.values = [
      '',
      p.productName,
      p.exceedArabicDescription ?? '',
      p.ndNumber ?? '',
      p.barcode ?? '',
      p.price !== null ? Number(p.price.toFixed(3)) : '',
      featuresLines(p),
      specsLines(p),
      p.totalWarehouses,
    ]
    row.getCell(6).numFmt = '0.000'
    // Arabic cell right-to-left.
    row.getCell(3).alignment = { wrapText: true, vertical: 'top', horizontal: 'right', readingOrder: 'rtl' as unknown as ExcelJS.Alignment['readingOrder'] }
    for (let c = 1; c <= ADVANCED_HEADERS.length; c++) {
      if (c !== 3) row.getCell(c).alignment = { wrapText: true, vertical: 'top' }
      boxBorder(row.getCell(c))
    }
    const longest = Math.max(p.features.length, p.specifications.length, 1)
    row.height = Math.max(pxToRowHeight(px + 6), longest * 16 + 6)

    if (options.imageMode !== 'none') {
      const imgs = imagesForProduct(p, 'primary')
      if (imgs.length > 0) {
        const thumb = await generateThumbnail(imgs[0].imageUrl, options.thumbnailSize)
        if (thumb) {
          const imageId = wb.addImage({ buffer: thumb, extension: 'jpeg' })
          ws.addImage(imageId, {
            tl: { col: 0, row: excelRow - 1 },
            ext: { width: px, height: px },
            editAs: 'oneCell',
          })
        }
      }
    }

    if (onProgress && (i % 25 === 0 || i === total - 1)) {
      onProgress({ processed: i + 1, total })
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ---------------------------------------------------------------------------
// Child sheet helper (Features / Specs / Applications / Images)
// ---------------------------------------------------------------------------

function buildChildSheet(
  wb: ExcelJS.Workbook,
  name: string,
  headers: string[],
  products: ProductWithRelations[],
  rowsFor: (p: ProductWithRelations) => (string | number | boolean)[][],
) {
  const ws = wb.addWorksheet(name)
  ws.getRow(1).values = headers
  styleHeaderRow(ws, headers.length, { fill: 'FF374151' })
  setColWidths(
    ws,
    headers.map((h) => (h === 'Product ID' ? 28 : h === 'Product Name' ? 32 : 44)),
  )
  applySheetFeatures(ws, headers.length)

  let r = 2
  for (const p of products) {
    const rows = rowsFor(p)
    if (rows.length === 0) {
      // Still emit a row so the product is visible even without children.
      const row = ws.getRow(r)
      row.values = [p.id, p.productName, '—']
      for (let c = 1; c <= headers.length; c++) boxBorder(row.getCell(c))
      r++
      continue
    }
    for (const values of rows) {
      const row = ws.getRow(r)
      row.values = values as ExcelJS.CellValue[]
      for (let c = 1; c <= headers.length; c++) {
        row.getCell(c).alignment = { wrapText: true, vertical: 'top' }
        boxBorder(row.getCell(c))
      }
      r++
    }
  }
}

// ---------------------------------------------------------------------------
// Export preview — estimate product count, file size and time without
// generating the file.  Used by the Export Center to show a preview card
// before the operator commits to a (potentially large) image export.
// ---------------------------------------------------------------------------

export interface ExportPreview {
  productCount: number
  imageCount: number
  imagesIncluded: boolean
  thumbnailSize: ThumbnailSize
  thumbnailPx: number
  estimatedFileSizeBytes: number
  estimatedFileSizeLabel: string
  estimatedSeconds: number
  estimatedTimeLabel: string
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.ceil(seconds)} sec`
  const m = Math.floor(seconds / 60)
  const s = Math.ceil(seconds % 60)
  return `${m} min ${s} sec`
}

export async function previewExport(options: ExportOptions): Promise<ExportPreview> {
  const products = await loadProductsForExport(options.filters)
  const productCount = products.length
  const px = SIZE_PX[options.thumbnailSize]

  // Count images that would be embedded.
  let imageCount = 0
  if (options.mode !== 'standard' && options.imageMode !== 'none') {
    for (const p of products) {
      const imgs = imagesForProduct(p, options.imageMode)
      const limit = options.imageMode === 'all' ? imgs.length : options.imageMode === 'first3' ? Math.min(imgs.length, 3) : imgs.length ? 1 : 0
      imageCount += limit
    }
  }
  const imagesIncluded = imageCount > 0

  // Rough size model:
  //  - base data row ≈ 600 bytes
  //  - JPEG thumbnail: small≈3KB, medium≈5KB, large≈8KB (after sharp q80)
  //  - xlsx zip overhead ≈ 1.35x
  const thumbBytes = options.thumbnailSize === 'small' ? 3000 : options.thumbnailSize === 'medium' ? 5000 : 8000
  const rawDataBytes = productCount * 600
  const imageBytes = imageCount * thumbBytes
  const estimatedFileSizeBytes = Math.round((rawDataBytes + imageBytes) * 1.35)

  // Time model: ~50 products/sec for data-only, ~15 products/sec with images
  // (sharp thumbnail generation is the bottleneck).
  const throughput = imagesIncluded ? 15 : 50
  const estimatedSeconds = productCount > 0 ? productCount / throughput : 0

  return {
    productCount,
    imageCount,
    imagesIncluded,
    thumbnailSize: options.thumbnailSize,
    thumbnailPx: px,
    estimatedFileSizeBytes,
    estimatedFileSizeLabel: formatBytes(estimatedFileSizeBytes),
    estimatedSeconds,
    estimatedTimeLabel: formatDuration(estimatedSeconds),
  }
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

export async function buildWorkbook(
  options: ExportOptions,
  onProgress?: (p: ExportProgress) => void,
): Promise<{ buffer: Buffer; total: number }> {
  const products = await loadProductsForExport(options.filters)
  let buffer: Buffer
  switch (options.mode) {
    case 'standard':
      buffer = await buildStandardWorkbook(products)
      onProgress?.({ processed: products.length, total: products.length })
      break
    case 'catalog':
      buffer = await buildCatalogWorkbook(products, options, onProgress)
      break
    case 'full-catalog':
      buffer = await buildFullCatalogWorkbook(products, options, onProgress)
      break
    case 'advanced':
      buffer = await buildAdvancedCatalogWorkbook(products, options, onProgress)
      break
    default:
      throw new Error(`Unknown export mode: ${options.mode as string}`)
  }
  return { buffer, total: products.length }
}
