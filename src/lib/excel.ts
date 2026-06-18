import * as XLSX from 'xlsx'
import {
  parseInteger,
  parseNumber,
  parseString,
  splitMultiValue,
} from './parsing'
import type {
  ColumnMapping,
  ImportPreviewRow,
  ProductInput,
} from './types'

/**
 * Normalized field names the importer understands.  These match the keys of
 * ProductInput plus the multi-value collections.
 */
export const TARGET_FIELDS = [
  'sr',
  'productName',
  'productOverview',
  'keyFeatures',
  'specifications',
  'applications',
  'shortDescription',
  'exceedEnglishDescription',
  'exceedArabicDescription',
  'ndNumber',
  'barcode',
  'colour',
  'length',
  'width',
  'height',
  'diameter',
  'volume',
  'madeIn',
  'material',
  'additionalInfo',
  'pcs',
  'photo',
  'price',
  'itemCode',
  'shuwaikhShowroom',
  'shuwaikhBasement',
  'totalWarehouses',
  'department',
  'category',
] as const

export type TargetField = (typeof TARGET_FIELDS)[number]

// Human friendly labels for the mapping UI.
export const TARGET_FIELD_LABELS: Record<TargetField, string> = {
  sr: 'SR',
  productName: 'Product Name',
  productOverview: 'Product Overview',
  keyFeatures: 'Key Features (multi)',
  specifications: 'Specifications (multi)',
  applications: 'Applications (multi)',
  shortDescription: 'Short Description',
  exceedEnglishDescription: 'Exceed English Description',
  exceedArabicDescription: 'Exceed Arabic Description',
  ndNumber: 'ND Number',
  barcode: 'Barcode',
  colour: 'Colour (multi)',
  length: 'Length (cm)',
  width: 'Width (cm)',
  height: 'Height (cm)',
  diameter: 'Diameter (cm)',
  volume: 'Volume (L)',
  madeIn: 'Made In',
  material: 'Material (multi)',
  additionalInfo: 'Additional Info (multi)',
  pcs: 'PCS',
  photo: 'Photo (multi)',
  price: 'Price',
  itemCode: 'ItemCode',
  shuwaikhShowroom: 'Shuwaikh Showroom',
  shuwaikhBasement: 'مخزن الشويخ - السرداب',
  totalWarehouses: 'Total Warehouses',
  department: 'Department',
  category: 'Category',
}

const MULTI_VALUE_FIELDS: TargetField[] = [
  'keyFeatures',
  'specifications',
  'applications',
  'colour',
  'material',
  'additionalInfo',
  'photo',
]

/**
 * Aliases that map variants of an Excel header to a normalized target field.
 * Matching is case-insensitive and ignores most punctuation.
 */
const HEADER_ALIASES: Record<TargetField, string[]> = {
  sr: ['sr', 's.r', 's.no', 'serial', 'serialnumber', 'no'],
  productName: ['productname', 'name', 'title', 'product'],
  productOverview: ['overview', 'productoverview', 'description', 'productdescription'],
  keyFeatures: ['keyfeatures', 'features', 'feature'],
  specifications: ['specifications', 'specs', 'specification'],
  applications: ['applications', 'application', 'uses', 'usecases'],
  shortDescription: ['shortdescription', 'short'],
  exceedEnglishDescription: ['exceedenglishdescription', 'englishdescription', 'exceedenglish'],
  exceedArabicDescription: ['exceedarabicdescription', 'arabicdescription', 'exceedarabic', 'exceed_arabic_description'],
  ndNumber: ['ndnumber', 'nd', 'ndno', 'ndnum'],
  barcode: ['barcode', 'upc', 'ean', 'code'],
  colour: ['colour', 'color', 'colors', 'colours'],
  length: ['length', 'l', 'len'],
  width: ['width', 'w'],
  height: ['height', 'h'],
  diameter: ['diameter', 'dia', 'd'],
  volume: ['volume', 'vol', 'capacity', 'litre', 'liter', 'litres', 'liters'],
  madeIn: ['madein', 'origin', 'country', 'countryoforigin', 'made'],
  material: ['material', 'materials'],
  additionalInfo: ['additionalinfo', 'additional', 'extra', 'extra info', 'notes'],
  pcs: ['pcs', 'pieces', 'qty', 'quantity'],
  photo: ['photo', 'photos', 'image', 'images', 'picture', 'pictures', 'img'],
  price: ['price', 'cost', 'amount', 'unitprice'],
  itemCode: ['itemcode', 'item', 'sku', 'code'],
  shuwaikhShowroom: ['shuwaikhshowroom', 'showroom', 'shuwaikh'],
  shuwaikhBasement: ['shuwaikhbasement', 'basement', 'سرداب', 'مخزن الشويخ - السرداب'],
  totalWarehouses: ['totalwarehouses', 'total', 'warehouse', 'warehouses', 'stock'],
  department: ['department', 'dept', 'division', 'section'],
  category: ['category', 'cat', 'subcategory', 'subcat', 'type'],
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/[_\-\s]+/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]/g, '')
}

/** Build the suggested mapping from detected excel columns to target fields. */
export function suggestMappings(excelColumns: string[]): ColumnMapping[] {
  const normalized = excelColumns.map((c) => ({ raw: c, norm: normalizeHeader(c) }))
  const usedTargets = new Set<TargetField>()
  const mappings: ColumnMapping[] = []

  for (const { raw, norm } of normalized) {
    let matched: TargetField | null = null
    // Exact normalized match first.
    for (const target of TARGET_FIELDS) {
      if (usedTargets.has(target)) continue
      if (HEADER_ALIASES[target].some((alias) => normalizeHeader(alias) === norm)) {
        matched = target
        break
      }
    }
    // Fuzzy: contains.
    if (!matched) {
      for (const target of TARGET_FIELDS) {
        if (usedTargets.has(target)) continue
        if (HEADER_ALIASES[target].some((alias) => norm.includes(normalizeHeader(alias)))) {
          matched = target
          break
        }
      }
    }
    if (matched) usedTargets.add(matched)
    mappings.push({ excelColumn: raw, targetField: matched ?? '' })
  }
  return mappings
}

export function isMultiValueField(field: string): boolean {
  return (MULTI_VALUE_FIELDS as string[]).includes(field)
}

/** Parse an xlsx Buffer into an array of row objects keyed by header. */
export function readWorkbook(buffer: ArrayBuffer): {
  columns: string[]
  rows: Record<string, unknown>[]
} {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const firstSheetName = workbook.SheetNames[0]
  if (!firstSheetName) return { columns: [], rows: [] }
  const sheet = workbook.Sheets[firstSheetName]
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
    raw: true,
  })
  if (json.length === 0) return { columns: [], rows: [] }
  // Preserve column order from the header row.
  const columns = Object.keys(json[0])
  return { columns, rows: json }
}

/** Validate a single raw row given a column mapping. */
export function validateRow(
  rowIndex: number,
  row: Record<string, unknown>,
  mapping: ColumnMapping[],
): ImportPreviewRow {
  const errors: string[] = []
  const data: Record<string, unknown> = {}

  for (const { excelColumn, targetField } of mapping) {
    if (!targetField) continue
    const value = row[excelColumn]
    data[targetField] = value

    if (targetField === 'productName' && !parseString(value)) {
      errors.push('Product Name is required')
    }
    if (targetField === 'price') {
      const n = parseNumber(value)
      if (value !== null && value !== undefined && value !== '' && (n === null || n < 0)) {
        errors.push('Price must be a non-negative number')
      }
    }
    if (['length', 'width', 'height', 'diameter', 'volume'].includes(targetField)) {
      const n = parseNumber(value)
      if (value !== null && value !== undefined && value !== '' && (n === null || n < 0)) {
        errors.push(`${targetField} must be a non-negative number`)
      }
    }
    if (['shuwaikhShowroom', 'shuwaikhBasement', 'totalWarehouses', 'pcs', 'sr'].includes(targetField)) {
      const n = parseInteger(value)
      if (value !== null && value !== undefined && value !== '' && (n === null || n < 0)) {
        errors.push(`${targetField} must be a non-negative integer`)
      }
    }
  }

  return {
    rowIndex,
    data,
    errors,
    valid: errors.length === 0,
  }
}

/** Convert a validated raw row into a ProductInput ready for the database. */
export function rowToProductInput(
  data: Record<string, unknown>,
  existingUnique: { barcodes: Set<string>; itemCodes: Set<string> },
  hierarchy?: {
    resolve: (deptName: string | null, catName: string | null) => {
      departmentId: string | null
      categoryId: string | null
      error?: string
    }
  },
): { input: ProductInput; errors: string[] } {
  const errors: string[] = []

  const productName = parseString(data.productName) ?? 'Untitled Product'
  const ndNumber = parseString(data.ndNumber)
  const barcode = parseString(data.barcode)
  const itemCode = parseString(data.itemCode)

  // Uniqueness checks (ND Number is allowed to repeat).
  if (barcode && existingUnique.barcodes.has(barcode.toLowerCase())) {
    errors.push(`Barcode "${barcode}" already exists`)
  }
  if (itemCode && existingUnique.itemCodes.has(itemCode.toLowerCase())) {
    errors.push(`ItemCode "${itemCode}" already exists`)
  }

  // Department / Category resolution + validation.
  const deptName = parseString(data.department)
  const catName = parseString(data.category)
  let departmentId: string | null = null
  let categoryId: string | null = null
  if (hierarchy) {
    const r = hierarchy.resolve(deptName, catName)
    departmentId = r.departmentId
    categoryId = r.categoryId
    if (r.error) errors.push(r.error)
  }

  const features = splitMultiValue(data.keyFeatures).map((feature, sortOrder) => ({
    feature,
    sortOrder,
  }))
  const specifications = splitMultiValue(data.specifications).map((specification, sortOrder) => ({
    specification,
    sortOrder,
  }))
  const applications = splitMultiValue(data.applications).map((application, sortOrder) => ({
    application,
    sortOrder,
  }))
  const colors = splitMultiValue(data.colour).map((color) => ({ color }))
  const materials = splitMultiValue(data.material).map((material) => ({ material }))
  const additionalInfos = splitMultiValue(data.additionalInfo).map((info) => ({ info }))
  const photoRaw = splitMultiValue(data.photo)
  const images = photoRaw.map((imageUrl, sortOrder) => ({
    imageUrl,
    isPrimary: sortOrder === 0,
    sortOrder,
  }))

  const input: ProductInput = {
    sr: parseInteger(data.sr),
    productName,
    productOverview: parseString(data.productOverview),
    shortDescription: parseString(data.shortDescription),
    exceedEnglishDescription: parseString(data.exceedEnglishDescription),
    exceedArabicDescription: parseString(data.exceedArabicDescription),
    ndNumber,
    barcode,
    length: parseNumber(data.length),
    width: parseNumber(data.width),
    height: parseNumber(data.height),
    diameter: parseNumber(data.diameter),
    volume: parseNumber(data.volume),
    madeIn: parseString(data.madeIn),
    pcs: parseInteger(data.pcs),
    price: parseNumber(data.price),
    itemCode,
    shuwaikhShowroom: parseInteger(data.shuwaikhShowroom) ?? 0,
    shuwaikhBasement: parseInteger(data.shuwaikhBasement) ?? 0,
    totalWarehouses: parseInteger(data.totalWarehouses) ?? 0,
    departmentId,
    categoryId,
    features,
    specifications,
    applications,
    colors,
    materials,
    additionalInfos,
    images,
  }

  return { input, errors }
}

/**
 * Build an Excel workbook from a list of products, matching the original
 * supplier format (single sheet, headers in the legacy order).
 */
export function productsToWorkbook(products: Array<{
  sr: number | null
  productName: string
  productOverview: string | null
  shortDescription: string | null
  exceedEnglishDescription: string | null
  exceedArabicDescription: string | null
  ndNumber: string | null
  barcode: string | null
  length: number | null
  width: number | null
  height: number | null
  diameter: number | null
  volume: number | null
  madeIn: string | null
  pcs: number | null
  price: number | null
  itemCode: string | null
  shuwaikhShowroom: number
  shuwaikhBasement: number
  totalWarehouses: number
  features: { feature: string }[]
  specifications: { specification: string }[]
  applications: { application: string }[]
  colors: { color: string }[]
  materials: { material: string }[]
  additionalInfos: { info: string }[]
  images: { imageUrl: string; isPrimary: boolean }[]
}>): XLSX.WorkBook {
  const headerOrder = [
    'sr',
    'Product Name',
    'Product Overview',
    'Key Features',
    'Specifications',
    'Applications',
    'Short Description',
    'Exceed English Description',
    'Exceed Arabic Description',
    'ND Number',
    'Barcode',
    'Colour',
    'Length',
    'Width',
    'Height',
    'Diameter',
    'Volume',
    'Made In',
    'Material',
    'Additional Info',
    'PCS',
    'Photo',
    'Price',
    'ItemCode',
    'Shuwaikh Showroom',
    'مخزن الشويخ - السرداب',
    'Total Warehouses',
  ]

  const rows = products.map((p) => ({
    sr: p.sr ?? '',
    'Product Name': p.productName,
    'Product Overview': p.productOverview ?? '',
    'Key Features': p.features.map((f) => f.feature).join(' | '),
    Specifications: p.specifications.map((s) => s.specification).join(' | '),
    Applications: p.applications.map((a) => a.application).join(' | '),
    'Short Description': p.shortDescription ?? '',
    'Exceed English Description': p.exceedEnglishDescription ?? '',
    'Exceed Arabic Description': p.exceedArabicDescription ?? '',
    'ND Number': p.ndNumber ?? '',
    Barcode: p.barcode ?? '',
    Colour: p.colors.map((c) => c.color).join(' | '),
    Length: p.length ?? '',
    Width: p.width ?? '',
    Height: p.height ?? '',
    Diameter: p.diameter ?? '',
    Volume: p.volume ?? '',
    'Made In': p.madeIn ?? '',
    Material: p.materials.map((m) => m.material).join(' | '),
    'Additional Info': p.additionalInfos.map((i) => i.info).join(' | '),
    PCS: p.pcs ?? '',
    Photo: p.images.map((i) => i.imageUrl).join(' | '),
    Price: p.price ?? '',
    ItemCode: p.itemCode ?? '',
    'Shuwaikh Showroom': p.shuwaikhShowroom,
    'مخزن الشويخ - السرداب': p.shuwaikhBasement,
    'Total Warehouses': p.totalWarehouses,
  }))

  const sheet = XLSX.utils.json_to_sheet(rows, { header: headerOrder })
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheet, 'Products')
  return wb
}

export function workbookToBuffer(wb: XLSX.WorkBook): Buffer {
  // `type: 'buffer'` returns a Node Buffer directly, which is the safest
  // cross-runtime option and avoids the ArrayBuffer-vs-Uint8Array ambiguity.
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as unknown as Buffer
}
