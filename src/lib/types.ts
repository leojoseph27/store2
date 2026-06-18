// Shared domain types for the PIM system.
// These mirror the Prisma models so the API and the frontend can speak the
// same language without importing the generated client on the client bundle.

export interface ProductFeature {
  id?: string
  feature: string
  sortOrder?: number
}

export interface ProductSpecification {
  id?: string
  specification: string
  sortOrder?: number
}

export interface ProductApplication {
  id?: string
  application: string
  sortOrder?: number
}

export interface ProductColor {
  id?: string
  color: string
}

export interface ProductMaterial {
  id?: string
  material: string
}

export interface ProductAdditionalInfo {
  id?: string
  info: string
}

export interface ProductImage {
  id?: string
  imageUrl: string
  thumbUrl?: string | null
  isPrimary: boolean
  sortOrder?: number
}

export interface Product {
  id: string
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
  primaryImageUrl: string | null
  createdAt: string
  updatedAt: string
  features: ProductFeature[]
  specifications: ProductSpecification[]
  applications: ProductApplication[]
  colors: ProductColor[]
  materials: ProductMaterial[]
  additionalInfos: ProductAdditionalInfo[]
  images: ProductImage[]
}

// Payload used when creating / updating a product through the API.
export interface ProductInput {
  sr?: number | null
  productName: string
  productOverview?: string | null
  shortDescription?: string | null
  exceedEnglishDescription?: string | null
  exceedArabicDescription?: string | null
  ndNumber?: string | null
  barcode?: string | null
  length?: number | null
  width?: number | null
  height?: number | null
  diameter?: number | null
  volume?: number | null
  madeIn?: string | null
  pcs?: number | null
  price?: number | null
  itemCode?: string | null
  shuwaikhShowroom?: number
  shuwaikhBasement?: number
  totalWarehouses?: number
  features?: ProductFeature[]
  specifications?: ProductSpecification[]
  applications?: ProductApplication[]
  colors?: ProductColor[]
  materials?: ProductMaterial[]
  additionalInfos?: ProductAdditionalInfo[]
  images?: ProductImage[]
}

export interface ProductListResponse {
  data: Product[]
  total: number
  page: number
  pageSize: number
}

export interface ProductListParams {
  search?: string
  page?: number
  pageSize?: number
  sortBy?: string
  sortDir?: 'asc' | 'desc'
  minPrice?: number
  maxPrice?: number
  inStockOnly?: boolean
  ids?: string[]
}

export interface ProductStats {
  totalProducts: number
  totalStock: number
  avgPrice: number
  lowStock: number
  withImages: number
  lastImportAt: string | null
}

// ----- Excel import / export -----

export interface ColumnMapping {
  excelColumn: string
  targetField: string
}

export interface ImportPreviewRow {
  rowIndex: number
  data: Record<string, unknown>
  errors: string[]
  valid: boolean
}

export interface ImportPreviewResponse {
  totalRows: number
  validRows: number
  errorRows: number
  detectedColumns: string[]
  suggestedMappings: ColumnMapping[]
  previewRows: ImportPreviewRow[]
  errors: string[]
}

export interface ImportResultResponse {
  imported: number
  skipped: number
  errors: number
  totalRows: number
  errorDetails: { rowIndex: number; message: string }[]
  importLogId: string
}

export interface UploadImageResponse {
  imageUrl: string
  thumbUrl: string
}
