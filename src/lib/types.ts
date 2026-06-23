// Shared domain types for the PIM system.
// These mirror the Prisma models so the API and the frontend can speak the
// same language without importing the generated client on the client bundle.

export interface Department {
  id: string
  name: string
  slug: string
  description: string | null
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
  _count?: { categories: number; products: number }
}

export interface Category {
  id: string
  departmentId: string
  departmentName?: string
  name: string
  slug: string
  description: string | null
  image: string | null
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
  _count?: { products: number }
}

export interface DepartmentInput {
  name: string
  description?: string | null
  isActive?: boolean
  sortOrder?: number
}

export interface CategoryInput {
  departmentId: string
  name: string
  description?: string | null
  image?: string | null
  isActive?: boolean
  sortOrder?: number
}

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

export interface Brand {
  id: string
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  country: string | null
  website: string | null
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
  _count?: { products: number }
}

export interface BrandInput {
  name: string
  description?: string | null
  logoUrl?: string | null
  country?: string | null
  website?: string | null
  isActive?: boolean
  sortOrder?: number
}

export interface Warehouse {
  id: string
  name: string
  code: string
  address: string | null
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface WarehouseInput {
  name: string
  code: string
  address?: string | null
  isActive?: boolean
  sortOrder?: number
}

export interface ProductVariant {
  id?: string
  productId?: string
  name: string
  sku?: string | null
  barcode?: string | null
  price?: number | null
  length?: number | null
  width?: number | null
  height?: number | null
  weight?: number | null
  isActive?: boolean
  sortOrder?: number
  images?: VariantImage[]
  inventory?: VariantInventory[]
}

export interface VariantImage {
  id?: string
  imageUrl: string
  isPrimary?: boolean
  sortOrder?: number
}

export interface VariantInventory {
  id?: string
  warehouseId: string
  warehouseName?: string
  quantity: number
}

export interface InventoryTransaction {
  id: string
  productId: string | null
  variantId: string | null
  warehouseId: string | null
  type: string
  quantityBefore: number
  quantityChanged: number
  quantityAfter: number
  reason: string | null
  referenceNumber: string | null
  notes: string | null
  user: string
  createdAt: string
  productName?: string
  variantName?: string
  warehouseName?: string
}

// ----- Suppliers, Purchase Orders, Inventory operations -----

export interface Supplier {
  id: string
  name: string
  contactPerson: string | null
  phone: string | null
  email: string | null
  website: string | null
  address: string | null
  country: string | null
  notes: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
  _count?: { purchaseOrders: number }
}

export interface SupplierInput {
  name: string
  contactPerson?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  address?: string | null
  country?: string | null
  notes?: string | null
  isActive?: boolean
}

export interface PurchaseOrder {
  id: string
  poNumber: string
  supplierId: string
  supplierName?: string
  status: 'draft' | 'sent' | 'partially-received' | 'received' | 'cancelled'
  orderDate: string
  expectedDeliveryDate: string | null
  receivedDate: string | null
  subtotal: number
  tax: number
  shipping: number
  discount: number
  grandTotal: number
  notes: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
  items?: PurchaseOrderItem[]
  _count?: { items: number }
}

export interface PurchaseOrderItem {
  id?: string
  purchaseOrderId?: string
  productId: string
  productName?: string
  variantId?: string | null
  variantName?: string
  quantity: number
  receivedQty: number
  unitCost: number
}

export interface PurchaseOrderInput {
  supplierId: string
  expectedDeliveryDate?: string | null
  notes?: string | null
  tax?: number
  shipping?: number
  discount?: number
  items: { productId: string; variantId?: string | null; quantity: number; unitCost: number }[]
}

export interface StockTransfer {
  id: string
  transferNumber: string
  fromWarehouseId: string
  toWarehouseId: string
  fromWarehouseName?: string
  toWarehouseName?: string
  status: 'draft' | 'pending' | 'approved' | 'completed' | 'cancelled'
  transferDate: string
  completedDate: string | null
  notes: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
  items?: StockTransferItem[]
}

export interface StockTransferItem {
  id?: string
  stockTransferId?: string
  productId: string
  productName?: string
  variantId?: string | null
  quantity: number
}

export interface InventoryDashboard {
  totalValue: number
  totalUnits: number
  byWarehouse: { id: string; name: string; code: string; units: number; value: number }[]
  lowStockCount: number
  outOfStockCount: number
  pendingPOs: number
  pendingTransfers: number
  recentTransactions: InventoryTransaction[]
  topStocked: { productId: string; productName: string; totalUnits: number; value: number }[]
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
  lowStockThreshold: number
  isVisible: boolean
  isDiscontinued: boolean
  primaryImageUrl: string | null
  departmentId: string | null
  categoryId: string | null
  brandId: string | null
  status: 'draft' | 'review' | 'enriched' | 'approved' | 'published' | 'archived'
  // SEO
  slug: string | null
  metaTitle: string | null
  metaDescription: string | null
  keywords: string | null
  canonicalUrl: string | null
  ogTitle: string | null
  ogDescription: string | null
  ogImage: string | null
  // Homepage flags
  isFeatured: boolean
  isBestSeller: boolean
  isNewArrival: boolean
  isPromotional: boolean
  isClearance: boolean
  isRecommended: boolean
  department?: Department | null
  category?: Category | null
  brand?: Brand | null
  createdAt: string
  updatedAt: string
  features: ProductFeature[]
  specifications: ProductSpecification[]
  applications: ProductApplication[]
  colors: ProductColor[]
  materials: ProductMaterial[]
  additionalInfos: ProductAdditionalInfo[]
  images: ProductImage[]
  variants?: ProductVariant[]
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
  lowStockThreshold?: number
  isVisible?: boolean
  isDiscontinued?: boolean
  departmentId?: string | null
  categoryId?: string | null
  brandId?: string | null
  status?: 'draft' | 'review' | 'enriched' | 'approved' | 'published' | 'archived'
  // SEO
  slug?: string | null
  metaTitle?: string | null
  metaDescription?: string | null
  keywords?: string | null
  canonicalUrl?: string | null
  ogTitle?: string | null
  ogDescription?: string | null
  ogImage?: string | null
  // Homepage flags
  isFeatured?: boolean
  isBestSeller?: boolean
  isNewArrival?: boolean
  isPromotional?: boolean
  isClearance?: boolean
  isRecommended?: boolean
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
  outOfStockOnly?: boolean
  departmentId?: string
  categoryId?: string
  brandId?: string
  status?: string
  reviewFilter?: string // needs-review | missing-images | missing-desc | missing-arabic | missing-features | missing-specs | missing-dept | missing-cat | low-score
  ids?: string[]
  // Advanced ecommerce filters (Phase 2 — applied at DB level):
  //   colors: comma-separated color names → products having ANY of these colors
  //   materials: comma-separated material names → products having ANY of these materials
  //   countries: comma-separated country-of-origin names → products madeIn ANY
  //   visibility: 'visible' | 'hidden' → filters on isVisible
  //   stockStatus: 'in' | 'low' | 'out' → uses per-product lowStockThreshold
  colors?: string[]
  materials?: string[]
  countries?: string[]
  visibility?: 'visible' | 'hidden'
  stockStatus?: 'in' | 'low' | 'out'
}

export interface ProductStats {
  totalProducts: number
  totalStock: number
  lowStock: number
  withImages: number
  missingContent: number
  lastImportAt: string | null
  departments: {
    id: string
    name: string
    slug: string
    productCount: number
    totalStock: number
    categoryCount: number
    lowStock: number
    missingImages: number
    missingContent: number
    categories: {
      id: string
      name: string
      productCount: number
      totalStock: number
      stockValue: number
      avgPrice: number
      lastUpdated: string | null
    }[]
  }[]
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
  updated: number
  skipped: number
  errors: number
  totalRows: number
  mode: ImportMode
  matchBy: ImportMatchBy
  errorDetails: { rowIndex: number; message: string }[]
  importLogId: string
}

// Import mode controls how the Excel processor handles rows whose matchBy
// key already exists in the database.
//   create  — only insert new products; duplicates are skipped/errored
//   update  — only update existing products; new rows are skipped/errored
//   upsert  — insert new products AND update existing ones
export type ImportMode = 'create' | 'update' | 'upsert'

// Field used to match an Excel row to an existing Product for update/upsert.
//   ndNumber — match by Product.ndNumber (may match multiple; first wins)
//   barcode  — match by Product.barcode (unique; most precise)
//   itemCode — match by Product.itemCode (unique)
export type ImportMatchBy = 'ndNumber' | 'barcode' | 'itemCode'

export interface UploadImageResponse {
  imageUrl: string
  thumbUrl: string
}

export interface ReviewStats {
  totalProducts: number
  approved: number
  published: number
  missingImages: number
  missingArabic: number
  missingFeatures: number
  missingSpecs: number
  missingCategory: number
  missingDepartment: number
  missingDescription: number
  averageScore: number
  byStatus: { status: string; count: number }[]
}
