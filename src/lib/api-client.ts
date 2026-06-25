// Thin fetch wrapper used by every client component.  Centralizes JSON
// parsing, error handling and query-string building so views stay lean.

import type {
  Brand,
  BrandInput,
  Category,
  CategoryInput,
  Department,
  DepartmentInput,
  ImportMatchBy,
  ImportMode,
  ImportPreviewResponse,
  ImportResultResponse,
  Product,
  ProductInput,
  ProductListParams,
  ProductListResponse,
  ProductStats,
  InventoryDashboard,
  InventoryTransaction,
  PurchaseOrder,
  PurchaseOrderInput,
  ReviewStats,
  StockTransfer,
  StockTransferItem,
  Supplier,
  SupplierInput,
  UploadImageResponse,
  Warehouse,
  WarehouseInput,
} from './types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.error) message = typeof data.error === 'string' ? data.error : JSON.stringify(data.error)
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status)
  }
  if (res.status === 204) return undefined as unknown as T
  return (await res.json()) as T
}

function qs(params: Record<string, unknown>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const api = {
  // ----- products -----
  listProducts(params: ProductListParams): Promise<ProductListResponse> {
    return fetch(`/api/products${qs({
      search: params.search,
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      inStockOnly: params.inStockOnly,
      outOfStockOnly: params.outOfStockOnly,
      departmentId: params.departmentId,
      categoryId: params.categoryId,
      status: params.status,
      reviewFilter: params.reviewFilter,
      colors: params.colors?.join(','),
      materials: params.materials?.join(','),
      countries: params.countries?.join(','),
      visibility: params.visibility,
      stockStatus: params.stockStatus,
      ids: params.ids?.join(','),
    })}`).then(handle)
  },
  getProduct(id: string): Promise<Product> {
    return fetch(`/api/products/${id}`).then(handle)
  },
  // Live counts for the Products page filter chips (All / In Stock / Low
  // Stock / Out of Stock / Visible / Hidden).  Respects base filters but
  // ignores stockStatus + visibility themselves.
  productCounts(params: ProductListParams): Promise<{
    total: number
    inStock: number
    lowStock: number
    outOfStock: number
    visible: number
    hidden: number
  }> {
    return fetch(`/api/products/counts${qs({
      search: params.search,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      departmentId: params.departmentId,
      categoryId: params.categoryId,
      status: params.status,
      colors: params.colors?.join(','),
      materials: params.materials?.join(','),
      countries: params.countries?.join(','),
    })}`).then(handle)
  },
  // Facet values (distinct colors / materials / countries) with counts, for
  // the filter drawer.  Respects base filters but ignores the facet's own
  // selection so values don't disappear when checked.
  productFacets(params: ProductListParams): Promise<{
    colors: { value: string; count: number }[]
    materials: { value: string; count: number }[]
    countries: { value: string; count: number }[]
  }> {
    return fetch(`/api/products/facets${qs({
      search: params.search,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      departmentId: params.departmentId,
      categoryId: params.categoryId,
      status: params.status,
      visibility: params.visibility,
      stockStatus: params.stockStatus,
    })}`).then(handle)
  },
  createProduct(input: ProductInput): Promise<Product> {
    return fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  updateProduct(id: string, input: ProductInput): Promise<Product> {
    return fetch(`/api/products/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  deleteProduct(id: string): Promise<{ success: boolean }> {
    return fetch(`/api/products/${id}`, { method: 'DELETE' }).then(handle)
  },
  bulkDelete(ids: string[]): Promise<{ deleted: number }> {
    return fetch('/api/products/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', ids }),
    }).then(handle)
  },
  bulkMove(ids: string[], departmentId: string, categoryId: string): Promise<{ moved: number }> {
    return fetch('/api/products/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'move', ids, departmentId, categoryId }),
    }).then(handle)
  },
  bulkSetStatus(
    ids: string[],
    status: 'draft' | 'review' | 'enriched' | 'approved' | 'published' | 'archived',
  ): Promise<{ updated: number }> {
    return fetch('/api/products/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'setStatus', ids, status }),
    }).then(handle)
  },
  bulkAssignDepartment(ids: string[], departmentId: string): Promise<{ updated: number }> {
    return fetch('/api/products/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'assignDepartment', ids, departmentId }),
    }).then(handle)
  },
  bulkAssignCategory(ids: string[], categoryId: string): Promise<{ updated: number }> {
    return fetch('/api/products/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'assignCategory', ids, categoryId }),
    }).then(handle)
  },
  reviewStats(): Promise<ReviewStats> {
    return fetch('/api/products/review-stats').then(handle)
  },
  stats(): Promise<ProductStats> {
    return fetch('/api/products/stats').then(handle)
  },

  // ----- departments & categories -----
  listDepartments(withInactive = false): Promise<{ data: Department[] }> {
    return fetch(`/api/departments${withInactive ? '?withInactive=true' : ''}`).then(handle)
  },
  getDepartment(id: string): Promise<Department & { categories: Category[] }> {
    return fetch(`/api/departments/${id}`).then(handle)
  },
  createDepartment(input: DepartmentInput): Promise<Department> {
    return fetch('/api/departments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  updateDepartment(id: string, input: Partial<DepartmentInput>): Promise<Department> {
    return fetch(`/api/departments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  deleteDepartment(id: string): Promise<{ success: boolean }> {
    return fetch(`/api/departments/${id}`, { method: 'DELETE' }).then(handle)
  },
  listCategories(departmentId?: string, withInactive = false): Promise<{ data: Category[] }> {
    const sp = new URLSearchParams()
    if (departmentId) sp.set('departmentId', departmentId)
    if (withInactive) sp.set('withInactive', 'true')
    const s = sp.toString()
    return fetch(`/api/categories${s ? `?${s}` : ''}`).then(handle)
  },
  createCategory(input: CategoryInput): Promise<Category> {
    return fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  updateCategory(id: string, input: Partial<CategoryInput>): Promise<Category> {
    return fetch(`/api/categories/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  deleteCategory(id: string): Promise<{ success: boolean }> {
    return fetch(`/api/categories/${id}`, { method: 'DELETE' }).then(handle)
  },

  // ----- brands -----
  listBrands(withInactive = false): Promise<{ data: Brand[] }> {
    return fetch(`/api/brands${withInactive ? '?withInactive=true' : ''}`).then(handle)
  },
  createBrand(input: BrandInput): Promise<Brand> {
    return fetch('/api/brands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  updateBrand(id: string, input: Partial<BrandInput>): Promise<Brand> {
    return fetch(`/api/brands/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  deleteBrand(id: string): Promise<{ success: boolean }> {
    return fetch(`/api/brands/${id}`, { method: 'DELETE' }).then(handle)
  },

  // ----- warehouses (read-only; Showroom + Basement are fixed locations) -----
  listWarehouses(withInactive = false): Promise<{ data: Warehouse[] }> {
    return fetch(`/api/warehouses${withInactive ? '?withInactive=true' : ''}`).then(handle)
  },

  // ----- inventory operations (ledger, adjustments, transfers, dashboard) -----
  listInventoryTransactions(params?: {
    type?: string
    warehouseId?: string
    productId?: string
    limit?: number
    page?: number
    pageSize?: number
  }): Promise<{ data: InventoryTransaction[]; total: number; page: number; pageSize: number }> {
    return fetch(
      `/api/inventory/transactions${qs({
        type: params?.type,
        warehouseId: params?.warehouseId,
        productId: params?.productId,
        limit: params?.limit,
        page: params?.page,
        pageSize: params?.pageSize,
      })}`,
    ).then(handle)
  },
  recordAdjustment(input: {
    productId: string
    variantId?: string
    warehouseId: string
    type: string
    quantityChanged: number
    reason: string
    referenceNumber?: string
    notes?: string
    user?: string
  }): Promise<{
    transactionId: string
    quantityBefore: number
    quantityChanged: number
    quantityAfter: number
  }> {
    return fetch('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  listStockTransfers(): Promise<{ data: StockTransfer[] }> {
    return fetch('/api/inventory/transfers').then(handle)
  },
  getStockTransfer(id: string): Promise<StockTransfer & { items: StockTransferItem[] }> {
    return fetch(`/api/inventory/transfers/${id}`).then(handle)
  },
  createStockTransfer(input: {
    fromWarehouseId: string
    toWarehouseId: string
    notes?: string
    items: { productId: string; variantId?: string; quantity: number }[]
    createdBy?: string
  }): Promise<StockTransfer> {
    return fetch('/api/inventory/transfers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  updateStockTransfer(
    id: string,
    input: { status?: string; notes?: string | null },
  ): Promise<StockTransfer> {
    return fetch(`/api/inventory/transfers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  completeStockTransfer(id: string): Promise<StockTransfer> {
    return fetch(`/api/inventory/transfers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    }).then(handle)
  },
  inventoryDashboard(): Promise<InventoryDashboard> {
    return fetch('/api/inventory/dashboard').then(handle)
  },

  // ----- returns -----
  listReturns(params?: {
    status?: string
    orderId?: string
    customerId?: string
    search?: string
    page?: number
    pageSize?: number
  }): Promise<{ data: unknown[]; total: number; page: number; pageSize: number }> {
    return fetch(`/api/returns${qs(params as Record<string, unknown>)}`).then(handle)
  },
  getReturn(id: string): Promise<unknown> {
    return fetch(`/api/returns/${id}`).then(handle)
  },
  createReturn(input: {
    orderId: string
    reason: string
    notes?: string | null
    items: { orderItemId?: string | null; productId?: string | null; productName: string; quantity: number; condition?: string }[]
  }): Promise<unknown> {
    return fetch('/api/returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  approveReturn(id: string, notes?: string): Promise<unknown> {
    return fetch(`/api/returns/${id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes }),
    }).then(handle)
  },
  rejectReturn(id: string, rejectionReason: string): Promise<unknown> {
    return fetch(`/api/returns/${id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rejectionReason }),
    }).then(handle)
  },
  receiveReturn(id: string, notes?: string): Promise<unknown> {
    return fetch(`/api/returns/${id}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes }),
    }).then(handle)
  },
  inspectReturn(
    id: string,
    disposition: 'restock' | 'damaged' | 'scrap' | 'vendor_return',
    notes?: string,
  ): Promise<unknown> {
    return fetch(`/api/returns/${id}/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ disposition, notes }),
    }).then(handle)
  },

  // ----- recently viewed -----
  recordView(customerId: string, productId: string): Promise<{ success: boolean; id: string }> {
    return fetch('/api/recently-viewed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId, productId }),
    }).then(handle)
  },
  listRecentlyViewed(customerId: string, params?: { limit?: number; page?: number }): Promise<{ data: unknown[]; total: number; page: number; limit: number }> {
    const q = new URLSearchParams({ customerId: customerId, ...(params?.limit ? { limit: String(params.limit) } : {}), ...(params?.page ? { page: String(params.page) } : {}) }).toString()
    return fetch(`/api/recently-viewed?${q}`).then(handle)
  },

  // ----- wishlist -----
  toggleWishlist(customerId: string, productId: string): Promise<{ wishlisted: boolean; id: string | null }> {
    return fetch('/api/wishlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId, productId }),
    }).then(handle)
  },
  listWishlist(customerId: string, params?: { limit?: number; page?: number }): Promise<{ data: unknown[]; total: number; page: number; limit: number }> {
    const q = new URLSearchParams({ customerId: customerId, ...(params?.limit ? { limit: String(params.limit) } : {}), ...(params?.page ? { page: String(params.page) } : {}) }).toString()
    return fetch(`/api/wishlist?${q}`).then(handle)
  },
  removeWishlistItem(id: string): Promise<{ success: boolean }> {
    return fetch(`/api/wishlist/${id}`, { method: 'DELETE' }).then(handle)
  },

  // ----- refunds -----
  listRefunds(params?: {
    status?: string
    orderId?: string
    customerId?: string
    search?: string
    page?: number
    pageSize?: number
  }): Promise<{ data: unknown[]; total: number; page: number; pageSize: number }> {
    return fetch(`/api/refunds${qs(params as Record<string, unknown>)}`).then(handle)
  },
  getRefund(id: string): Promise<unknown> {
    return fetch(`/api/refunds/${id}`).then(handle)
  },
  createRefund(input: {
    orderId: string
    invoiceId?: string | null
    customerId: string
    amount: number
    reason: string
    notes?: string | null
  }): Promise<unknown> {
    return fetch('/api/refunds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }).then(handle)
  },
  approveRefund(id: string, notes?: string): Promise<unknown> {
    return fetch(`/api/refunds/${id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes }),
    }).then(handle)
  },
  rejectRefund(id: string, rejectionReason: string): Promise<unknown> {
    return fetch(`/api/refunds/${id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rejectionReason }),
    }).then(handle)
  },
  issueRefund(id: string, method: string, notes?: string): Promise<unknown> {
    return fetch(`/api/refunds/${id}/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, notes }),
    }).then(handle)
  },

  // ----- excel -----
  previewImport(file: File): Promise<ImportPreviewResponse> {
    const fd = new FormData()
    fd.append('file', file)
    return fetch('/api/import/preview', { method: 'POST', body: fd }).then(handle)
  },
  runImport(
    file: File,
    mapping: { excelColumn: string; targetField: string }[],
    skipErrors: boolean,
    options?: {
      mode?: ImportMode
      matchBy?: ImportMatchBy
    },
  ): Promise<ImportResultResponse> {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('mapping', JSON.stringify(mapping))
    fd.append('skipErrors', skipErrors ? 'true' : 'false')
    if (options?.mode) fd.append('mode', options.mode)
    if (options?.matchBy) fd.append('matchBy', options.matchBy)
    return fetch('/api/import/excel', { method: 'POST', body: fd }).then(handle)
  },
  exportUrl(params: {
    ids?: string[]
    search?: string
    sortBy?: string
    sortDir?: 'asc' | 'desc'
    minPrice?: number
    maxPrice?: number
    inStockOnly?: boolean
    departmentId?: string
    categoryId?: string
    colors?: string[]
    materials?: string[]
    countries?: string[]
    visibility?: 'visible' | 'hidden'
    stockStatus?: 'in' | 'low' | 'out'
  }): string {
    return `/api/export/excel${qs({
      ids: params.ids?.join(','),
      search: params.search,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      inStockOnly: params.inStockOnly,
      departmentId: params.departmentId,
      categoryId: params.categoryId,
      colors: params.colors?.join(','),
      materials: params.materials?.join(','),
      countries: params.countries?.join(','),
      visibility: params.visibility,
      stockStatus: params.stockStatus,
    })}`
  },

  // ----- uploads -----
  uploadImages(files: File[]): Promise<UploadImageResponse[]> {
    const fd = new FormData()
    files.forEach((f) => fd.append('files', f))
    return fetch('/api/upload/image', { method: 'POST', body: fd })
      .then(handle)
      .then((r: UploadImageResponse | { images: UploadImageResponse[] }) =>
        'images' in r ? r.images : [r],
      )
  },

  // ----- export jobs (embedded-image workbooks) -----
  listExportJobs(): Promise<{ data: ExportJobView[] }> {
    return fetch('/api/exports').then(handle)
  },
  createExport(
    mode: ExportMode,
    params: {
      imageMode?: ImageMode
      thumbnailSize?: ThumbnailSize
      search?: string
      ids?: string[]
      inStockOnly?: boolean
      outOfStockOnly?: boolean
      minPrice?: number
      maxPrice?: number
      country?: string
      departmentId?: string
      categoryId?: string
      createdFrom?: string
      createdTo?: string
    },
  ): Promise<ExportJobView> {
    return fetch(`/api/exports/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }).then(handle)
  },
  previewExport(
    mode: ExportMode,
    params: {
      imageMode?: ImageMode
      thumbnailSize?: ThumbnailSize
      search?: string
      ids?: string[]
      inStockOnly?: boolean
      outOfStockOnly?: boolean
      minPrice?: number
      maxPrice?: number
      country?: string
      departmentId?: string
      categoryId?: string
      createdFrom?: string
      createdTo?: string
    },
  ): Promise<ExportPreview> {
    return fetch('/api/exports/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, ...params }),
    }).then(handle)
  },
  getExportJob(id: string): Promise<ExportJobView> {
    return fetch(`/api/exports/${id}`).then(handle)
  },
  exportDownloadUrl(id: string): string {
    return `/api/exports/${id}/download`
  },
  deleteExportJob(id: string): Promise<{ success: boolean }> {
    return fetch(`/api/exports?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).then(handle)
  },
}

export type ExportMode = 'standard' | 'catalog' | 'full-catalog' | 'advanced'
export type ImageMode = 'none' | 'primary' | 'first3' | 'all'
export type ThumbnailSize = 'small' | 'medium' | 'large'

export interface ExportJobView {
  id: string
  mode: ExportMode
  status: 'pending' | 'running' | 'completed' | 'failed'
  fileName: string
  fileSize: number
  totalProducts: number
  processed: number
  error: string | null
  params: {
    mode: ExportMode
    imageMode: ImageMode
    thumbnailSize: ThumbnailSize
    filters: Record<string, unknown>
  }
  createdAt: string
  completedAt: string | null
}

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
