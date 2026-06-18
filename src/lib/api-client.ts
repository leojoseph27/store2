// Thin fetch wrapper used by every client component.  Centralizes JSON
// parsing, error handling and query-string building so views stay lean.

import type {
  ImportPreviewResponse,
  ImportResultResponse,
  Product,
  ProductInput,
  ProductListParams,
  ProductListResponse,
  ProductStats,
  UploadImageResponse,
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
      ids: params.ids?.join(','),
    })}`).then(handle)
  },
  getProduct(id: string): Promise<Product> {
    return fetch(`/api/products/${id}`).then(handle)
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
  stats(): Promise<ProductStats> {
    return fetch('/api/products/stats').then(handle)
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
  ): Promise<ImportResultResponse> {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('mapping', JSON.stringify(mapping))
    fd.append('skipErrors', skipErrors ? 'true' : 'false')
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
  }): string {
    return `/api/export/excel${qs({
      ids: params.ids?.join(','),
      search: params.search,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
      minPrice: params.minPrice,
      maxPrice: params.maxPrice,
      inStockOnly: params.inStockOnly,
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
}
