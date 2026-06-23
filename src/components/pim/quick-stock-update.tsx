'use client'

// Quick Stock Update — spreadsheet-like bulk stock ADJUSTMENTS (not replacement).
//
// Columns: Product, Current Stock, Stock Change (editable, +/-), Resulting Stock (auto).
// Search (debounced 300ms) by name/ND/barcode/itemCode.
// Sort + filter dropdowns.
// Scrollable table with sticky header.
// Sticky save footer.
// Save → POST /api/products/bulk-stock with { updates: [{ id, adjustment }] }.
// Validation: resulting stock >= 0.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Package,
  Search,
  Save,
  Loader2,
  AlertCircle,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
  CheckCircle2,
  XCircle,
  Inbox,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { Product } from '@/lib/types'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatNumber, formatRelative } from '@/lib/format'

// ---------- Local stock-status helpers ----------
// Inlined to keep this batch to exactly 7 new files (the shared
// @/lib/stock-status module is not part of this batch's deliverables).
// These mirror the spec: getStockStatus / STOCK_STATUS_COLORS / STOCK_STATUS_LABELS.

type StockStatus = 'in-stock' | 'low-stock' | 'out-of-stock'

const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  'in-stock': 'In Stock',
  'low-stock': 'Low Stock',
  'out-of-stock': 'Out of Stock',
}

const STOCK_STATUS_COLORS: Record<StockStatus, string> = {
  'in-stock': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'low-stock': 'border-amber-200 bg-amber-50 text-amber-700',
  'out-of-stock': 'border-rose-200 bg-rose-50 text-rose-700',
}

function getStockStatus(qty: number, threshold = 10): StockStatus {
  if (qty <= 0) return 'out-of-stock'
  if (qty <= threshold) return 'low-stock'
  return 'in-stock'
}

// ---------- Sort & filter options ----------

type SortKey =
  | 'recently-updated'
  | 'recently-created'
  | 'lowest-stock'
  | 'highest-stock'
  | 'name-asc'
  | 'name-desc'

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'recently-updated', label: 'Recently Updated' },
  { value: 'recently-created', label: 'Recently Created' },
  { value: 'lowest-stock', label: 'Lowest Stock' },
  { value: 'highest-stock', label: 'Highest Stock' },
  { value: 'name-asc', label: 'Name A-Z' },
  { value: 'name-desc', label: 'Name Z-A' },
]

type FilterKey = 'all' | 'in-stock' | 'low-stock' | 'out-of-stock' | 'visible' | 'hidden'

const FILTER_OPTIONS: { value: FilterKey; label: string }[] = [
  { value: 'all', label: 'All Products' },
  { value: 'in-stock', label: 'In Stock' },
  { value: 'low-stock', label: 'Low Stock' },
  { value: 'out-of-stock', label: 'Out of Stock' },
  { value: 'visible', label: 'Visible' },
  { value: 'hidden', label: 'Hidden' },
]

const DEBOUNCE_MS = 300
const LOW_STOCK_THRESHOLD = 10

interface RowState {
  adjustment: number
  dirty: boolean
}

export function QuickStockUpdate() {
  const bumpList = useApp((s) => s.bumpList)
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortKey>('recently-updated')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [rows, setRows] = useState<Record<string, RowState>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const loadProducts = useCallback(
    async (q: string) => {
      setLoading(true)
      setError(null)
      if (abortRef.current) abortRef.current.abort()
      const ac = new AbortController()
      abortRef.current = ac
      try {
        const res = await api.listProducts({
          page: 1,
          pageSize: 200,
          search: q.trim() || undefined,
          sortBy: 'updatedAt',
          sortDir: 'desc',
        })
        if (!ac.signal.aborted) {
          setProducts(res.data ?? [])
        }
      } catch (e) {
        if (!ac.signal.aborted) {
          const msg = e instanceof ApiError ? e.message : 'Failed to load products'
          setError(msg)
        }
      } finally {
        if (!ac.signal.aborted) setLoading(false)
      }
    },
    [],
  )

  // Initial load.
  useEffect(() => {
    loadProducts('')
  }, [loadProducts])

  // Debounced search.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      loadProducts(search)
    }, DEBOUNCE_MS)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [search, loadProducts])

  // Filtered + sorted rows.
  const visible = useMemo(() => {
    let arr = [...products]
    // Filter
    arr = arr.filter((p) => {
      const status = getStockStatus(p.totalWarehouses, LOW_STOCK_THRESHOLD)
      switch (filter) {
        case 'in-stock':
          return status === 'in-stock'
        case 'low-stock':
          return status === 'low-stock'
        case 'out-of-stock':
          return status === 'out-of-stock'
        case 'visible':
          return p.status !== 'archived'
        case 'hidden':
          return p.status === 'archived'
        default:
          return true
      }
    })
    // Sort
    arr.sort((a, b) => {
      switch (sort) {
        case 'recently-updated':
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        case 'recently-created':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        case 'lowest-stock':
          return a.totalWarehouses - b.totalWarehouses
        case 'highest-stock':
          return b.totalWarehouses - a.totalWarehouses
        case 'name-asc':
          return a.productName.localeCompare(b.productName)
        case 'name-desc':
          return b.productName.localeCompare(a.productName)
        default:
          return 0
      }
    })
    return arr
  }, [products, filter, sort])

  // Helpers for row adjustments.
  const setAdjustment = (id: string, adj: number) => {
    setRows((r) => ({
      ...r,
      [id]: { adjustment: Number.isNaN(adj) ? 0 : adj, dirty: true },
    }))
  }

  const increment = (id: string, current: number) => {
    const cur = rows[id]?.adjustment ?? 0
    const next = cur + 1
    if (current + next < 0) return
    setAdjustment(id, next)
  }

  const decrement = (id: string, current: number) => {
    const cur = rows[id]?.adjustment ?? 0
    const next = cur - 1
    if (current + next < 0) return
    setAdjustment(id, next)
  }

  const resetRow = (id: string) => {
    setRows((r) => {
      const next = { ...r }
      delete next[id]
      return next
    })
  }

  const dirtyEntries = useMemo(() => {
    return Object.entries(rows)
      .filter(([, v]) => v.dirty && v.adjustment !== 0)
      .map(([id, v]) => ({ id, adjustment: v.adjustment }))
  }, [rows])

  const invalidCount = useMemo(() => {
    return dirtyEntries.filter((e) => {
      const p = products.find((x) => x.id === e.id)
      if (!p) return true
      return p.totalWarehouses + e.adjustment < 0
    }).length
  }, [dirtyEntries, products])

  const handleSave = async () => {
    if (dirtyEntries.length === 0) {
      toast.info('No changes to save')
      return
    }
    if (invalidCount > 0) {
      toast.error(`${invalidCount} row(s) would result in negative stock`)
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const res = await fetch('/api/products/bulk-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates: dirtyEntries }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || `Save failed (${res.status})`)
      }
      const data = await res.json()
      toast.success(`Updated ${data.updated ?? dirtyEntries.length} product(s)`)
      setRows({})
      // Reload to reflect new stock.
      loadProducts(search)
      bumpList()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Save failed'
      setSaveError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  if (loading && products.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-9 w-40" />
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  if (error && products.length === 0) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Couldn&apos;t load products</AlertTitle>
        <AlertDescription>
          {error}
          <div className="mt-3">
            <Button size="sm" variant="outline" onClick={() => loadProducts(search)} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              Try again
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, ND, barcode, item code…"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filter} onValueChange={(v) => setFilter(v as FilterKey)}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FILTER_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                onClick={() => loadProducts(search)}
                aria-label="Refresh"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Package className="h-4 w-4 text-emerald-600" />
              Stock Adjustments
              <Badge variant="secondary" className="ml-1">
                {visible.length}
              </Badge>
            </CardTitle>
            {dirtyEntries.length > 0 && (
              <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                {dirtyEntries.length} pending change{dirtyEntries.length === 1 ? '' : 's'}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {visible.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <Inbox className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm font-medium">No products match</p>
              <p className="text-xs text-muted-foreground">
                Try a different search or filter.
              </p>
            </div>
          ) : (
            <div className="max-h-[55vh] overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow className="bg-muted/80 backdrop-blur">
                    <TableHead className="min-w-[200px]">Product</TableHead>
                    <TableHead className="w-32 text-right">Current</TableHead>
                    <TableHead className="w-40">Change</TableHead>
                    <TableHead className="w-32 text-right">Resulting</TableHead>
                    <TableHead className="w-32">Status</TableHead>
                    <TableHead className="w-24 text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((p) => {
                    const rowState = rows[p.id]
                    const adj = rowState?.adjustment ?? 0
                    const resulting = p.totalWarehouses + adj
                    const invalid = resulting < 0
                    const status = getStockStatus(resulting, LOW_STOCK_THRESHOLD)
                    const dirty = rowState?.dirty && adj !== 0
                    return (
                      <TableRow key={p.id} className={cn(dirty && 'bg-amber-50/40 dark:bg-amber-950/20')}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                              {p.primaryImageUrl ? (
                                <img src={p.primaryImageUrl} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <Package className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{p.productName}</p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {p.ndNumber ? `ND ${p.ndNumber}` : ''}
                                {p.barcode ? ` · ${p.barcode}` : ''}
                                {p.itemCode ? ` · ${p.itemCode}` : ''}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="font-semibold tabular-nums">
                            {formatNumber(p.totalWarehouses)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => decrement(p.id, p.totalWarehouses)}
                              disabled={p.totalWarehouses + adj - 1 < 0}
                              aria-label="Decrease"
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <Input
                              type="number"
                              className="h-7 w-16 text-center tabular-nums"
                              value={adj}
                              onChange={(e) => setAdjustment(p.id, parseInt(e.target.value, 10))}
                              invalid={invalid}
                            />
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => increment(p.id, p.totalWarehouses)}
                              aria-label="Increase"
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <span
                            className={cn(
                              'font-bold tabular-nums',
                              invalid
                                ? 'text-rose-600'
                                : adj > 0
                                  ? 'text-emerald-600'
                                  : adj < 0
                                    ? 'text-rose-600'
                                    : '',
                            )}
                          >
                            {invalid ? '—' : formatNumber(resulting)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn('text-[10px] font-normal', STOCK_STATUS_COLORS[status])}>
                            {STOCK_STATUS_LABELS[status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {dirty ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 text-xs"
                              onClick={() => resetRow(p.id)}
                            >
                              <XCircle className="h-3 w-3" />
                              Clear
                            </Button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">
                              {formatRelative(p.updatedAt)}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sticky save footer */}
      {dirtyEntries.length > 0 && (
        <div className="sticky bottom-0 z-20 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur lg:-mx-6 lg:px-6">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 text-sm">
              <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                {dirtyEntries.length} change{dirtyEntries.length === 1 ? '' : 's'}
              </Badge>
              {invalidCount > 0 ? (
                <span className="flex items-center gap-1.5 text-rose-600">
                  <AlertCircle className="h-4 w-4" />
                  {invalidCount} row(s) invalid (negative stock)
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                  All changes valid
                </span>
              )}
              {saveError && (
                <span className="text-rose-600">{saveError}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRows({})}
                disabled={saving}
              >
                Reset all
              </Button>
              <Button
                size="sm"
                onClick={handleSave}
                disabled={saving || invalidCount > 0}
                className="gap-1.5"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? 'Saving…' : `Save All Stock Changes (${dirtyEntries.length})`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default QuickStockUpdate
