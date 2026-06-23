'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type RowSelectionState,
} from '@tanstack/react-table'
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Trash2,
  Plus,
  Search,
  Pencil,
  Package,
  AlertTriangle,
  FolderInput,
  Loader2,
  Filter,
  X,
  Check,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { Department, Product, ProductListResponse } from '@/lib/types'
import { useApp } from '@/lib/store'
import { formatPrice, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'

export function ProductsView() {
  const listQuery = useApp((s) => s.listQuery)
  const setListQuery = useApp((s) => s.setListQuery)
  const listVersion = useApp((s) => s.listVersion)
  const openEditor = useApp((s) => s.openEditor)
  const bumpList = useApp((s) => s.bumpList)

  const [data, setData] = useState<ProductListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [sorting, setSorting] = useState<SortingState>([
    { id: listQuery.sortBy ?? 'updatedAt', desc: (listQuery.sortDir ?? 'desc') === 'desc' },
  ])
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [deleteTarget, setDeleteTarget] = useState<Product | 'bulk' | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)

  // Debounce search.
  const [searchInput, setSearchInput] = useState(listQuery.search ?? '')
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== (listQuery.search ?? '')) {
        setListQuery({ search: searchInput, page: 1 })
      }
    }, 350)
    return () => clearTimeout(t)
     
  }, [searchInput])

  useEffect(() => {
    setLoading(true)
    api
      .listProducts(listQuery)
      .then(setData)
      .catch((e) => {
        toast.error(e instanceof ApiError ? e.message : 'Failed to load products')
      })
      .finally(() => setLoading(false))
  }, [listQuery, listVersion])

  const columns = useMemo<ColumnDef<Product>[]>(
    () => [
      {
        id: 'select',
        size: 32,
        header: ({ table }) => (
          <Checkbox
            checked={
              data?.data.length ? table.getIsAllPageRowsSelected() : false
            }
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
            aria-label="Select all"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(v) => row.toggleSelected(!!v)}
            aria-label="Select row"
          />
        ),
        enableSorting: false,
      },
      {
        id: 'image',
        header: 'Image',
        size: 64,
        cell: ({ row }) => {
          const p = row.original
          return (
            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-md border bg-muted">
              {p.primaryImageUrl ? (
                 
                <img
                  src={p.primaryImageUrl}
                  alt={p.productName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Package className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
          )
        },
        enableSorting: false,
      },
      {
        accessorKey: 'productName',
        header: 'Product Name',
        cell: ({ row }) => {
          const p = row.original
          return (
            <button
              className="max-w-[280px] truncate text-left font-medium hover:underline sm:max-w-[360px]"
              onClick={() => openEditor(p.id)}
              title={p.productName}
            >
              {p.productName}
            </button>
          )
        },
      },
      {
        accessorKey: 'ndNumber',
        header: 'ND Number',
        cell: ({ row }) => row.original.ndNumber ?? <span className="text-muted-foreground">—</span>,
      },
      {
        id: 'department',
        header: 'Dept / Cat',
        cell: ({ row }) => {
          const p = row.original
          if (!p.department && !p.category) return <span className="text-muted-foreground">—</span>
          return (
            <div className="flex flex-col text-xs leading-tight">
              {p.department && <span className="font-medium">{p.department.name}</span>}
              {p.category && <span className="text-muted-foreground">{p.category.name}</span>}
            </div>
          )
        },
        enableSorting: false,
      },
      {
        accessorKey: 'barcode',
        header: 'Barcode',
        cell: ({ row }) => row.original.barcode ?? <span className="text-muted-foreground">—</span>,
      },
      {
        accessorKey: 'price',
        header: 'Price',
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">{formatPrice(row.original.price)}</span>
        ),
      },
      {
        accessorKey: 'totalWarehouses',
        header: 'Stock',
        cell: ({ row }) => {
          const v = row.original.totalWarehouses
          return (
            <Badge
              variant="outline"
              className={cn(
                'tabular-nums',
                v === 0
                  ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-400'
                  : v <= 10
                    ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-400'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-400',
              )}
            >
              {v <= 10 && <AlertTriangle className="mr-1 h-3 w-3" />}
              {v}
            </Badge>
          )
        },
      },
      {
        accessorKey: 'updatedAt',
        header: 'Updated',
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatRelative(row.original.updatedAt)}</span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => openEditor(row.original.id)}
              aria-label="Edit"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-destructive hover:text-destructive"
              onClick={() => setDeleteTarget(row.original)}
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ),
        enableSorting: false,
      },
    ],
    [data?.data.length, openEditor],
  )

  const table = useReactTable({
    data: data?.data ?? [],
    columns,
    state: { sorting, rowSelection },
    onSortingChange: (updater) => {
      setSorting(updater)
      const next = typeof updater === 'function' ? updater(sorting) : updater
      const first = next[0]
      if (first) {
        setListQuery({ sortBy: first.id, sortDir: first.desc ? 'desc' : 'asc', page: 1 })
      }
    },
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: true,
    enableRowSelection: true,
  })

  const selectedIds = Object.keys(rowSelection)
    .map((idx) => data?.data[Number(idx)]?.id)
    .filter(Boolean) as string[]

  const handleExport = (selectedOnly: boolean) => {
    const url = api.exportUrl({
      ids: selectedOnly ? selectedIds : undefined,
      search: listQuery.search,
      sortBy: listQuery.sortBy,
      sortDir: listQuery.sortDir,
      minPrice: listQuery.minPrice,
      maxPrice: listQuery.maxPrice,
      inStockOnly: listQuery.inStockOnly,
      departmentId: listQuery.departmentId,
      categoryId: listQuery.categoryId,
      colors: listQuery.colors,
      materials: listQuery.materials,
      countries: listQuery.countries,
      visibility: listQuery.visibility,
      stockStatus: listQuery.stockStatus,
    })
    window.location.href = url
    toast.success(selectedOnly ? `Exporting ${selectedIds.length} products` : 'Exporting all products')
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      if (deleteTarget === 'bulk') {
        const res = await api.bulkDelete(selectedIds)
        toast.success(`Deleted ${res.deleted} products`)
        setRowSelection({})
      } else if (deleteTarget) {
        await api.deleteProduct(deleteTarget.id)
        toast.success('Product deleted')
      }
      bumpList()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Delete failed')
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      {/* Toolbar */}
      <Card className="p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, ND, barcode, item code…"
                className="pl-9"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
            <DeptCategoryFilter />
            <FiltersButton />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <>
                <Badge variant="secondary" className="gap-1">
                  {selectedIds.length} selected
                </Badge>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setMoveOpen(true)}
                >
                  <FolderInput className="h-4 w-4" />
                  Move
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => handleExport(true)}
                >
                  <Download className="h-4 w-4" />
                  Export selected
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-destructive hover:text-destructive"
                  onClick={() => setDeleteTarget('bulk')}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => handleExport(false)}>
              <Download className="h-4 w-4" />
              Export all
            </Button>
            <Button size="sm" className="gap-1.5" onClick={() => openEditor(null)}>
              <Plus className="h-4 w-4" />
              Add product
            </Button>
          </div>
        </div>
      </Card>

      {/* Stock-status filter chips with live counts.  Clicking a chip toggles
          the stockStatus filter; counts stay live regardless of which chip is
          active so the user always sees the full distribution. */}
      <StockStatusChips />

      {/* Table */}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="bg-muted/40">
                {hg.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                  >
                    {header.isPlaceholder ? null : flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )}
                    {header.column.getCanSort() && (
                      <button
                        className="ml-1 inline-flex align-middle"
                        onClick={header.column.getToggleSortingHandler()}
                        aria-label="Sort"
                      >
                        <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground/70" />
                      </button>
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 9 }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : data && data.data.length > 0 ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() ? 'selected' : undefined}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-32 text-center text-muted-foreground">
                  No products found. Try adjusting your search or import an Excel file.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Pagination */}
      <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
        <p className="text-sm text-muted-foreground">
          {data
            ? `Showing ${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.total)} of ${data.total}`
            : 'Loading…'}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={listQuery.page === 1}
            onClick={() => setListQuery({ page: 1 })}
            aria-label="First page"
          >
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={listQuery.page === 1}
            onClick={() => setListQuery({ page: (listQuery.page ?? 1) - 1 })}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm tabular-nums">
            {listQuery.page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={listQuery.page === totalPages}
            onClick={() => setListQuery({ page: (listQuery.page ?? 1) + 1 })}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={listQuery.page === totalPages}
            onClick={() => setListQuery({ page: totalPages })}
            aria-label="Last page"
          >
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget === 'bulk'
                ? `Delete ${selectedIds.length} products?`
                : 'Delete this product?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The product(s) and all related features,
              specifications, images and child records will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BulkMoveDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        ids={selectedIds}
        onDone={() => {
          setRowSelection({})
          bumpList()
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stock-status filter chips with live counts (Phase 5).
// Shows All / In Stock / Low Stock / Out of Stock / Visible / Hidden with
// live product counts.  Counts respect base filters (search, dept, cat, etc.)
// but ignore the stockStatus filter itself so the distribution is always
// visible.  Clicking a chip toggles the stockStatus filter.
// ---------------------------------------------------------------------------

type CountData = {
  total: number
  inStock: number
  lowStock: number
  outOfStock: number
  visible: number
  hidden: number
}

function StockStatusChips() {
  const listQuery = useApp((s) => s.listQuery)
  const setListQuery = useApp((s) => s.setListQuery)
  const listVersion = useApp((s) => s.listVersion)
  const [counts, setCounts] = useState<CountData | null>(null)

  useEffect(() => {
    let active = true
    api
      .productCounts(listQuery)
      .then((c) => {
        if (active) setCounts(c)
      })
      .catch(() => {
        if (active) setCounts(null)
      })
    return () => {
      active = false
    }
     
  }, [
    listQuery.search,
    listQuery.minPrice,
    listQuery.maxPrice,
    listQuery.departmentId,
    listQuery.categoryId,
    listQuery.colors,
    listQuery.materials,
    listQuery.countries,
    listQuery.visibility,
    listVersion,
  ])

  const activeStock = listQuery.stockStatus
  const activeVis = listQuery.visibility

  const chip = (
    label: string,
    count: number | undefined,
    isActive: boolean,
    onClick: () => void,
    tone: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' = 'slate',
  ) => {
    const tones: Record<string, string> = {
      slate: isActive
        ? 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900',
      emerald: isActive
        ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900',
      amber: isActive
        ? 'border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300'
        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900',
      rose: isActive
        ? 'border-rose-300 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300'
        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900',
      sky: isActive
        ? 'border-sky-300 bg-sky-100 text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300'
        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900',
      violet: isActive
        ? 'border-violet-300 bg-violet-100 text-violet-700 dark:border-violet-900/50 dark:bg-violet-950/40 dark:text-violet-300'
        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900',
    }
    return (
      <button
        key={label}
        onClick={onClick}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
          tones[tone],
        )}
      >
        {label}
        <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums dark:bg-white/10">
          {count ?? '—'}
        </span>
      </button>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chip('All', counts?.total, !activeStock, () => setListQuery({ stockStatus: undefined, page: 1 }))}
      {chip('In Stock', counts?.inStock, activeStock === 'in', () => setListQuery({ stockStatus: activeStock === 'in' ? undefined : 'in', page: 1 }), 'emerald')}
      {chip('Low Stock', counts?.lowStock, activeStock === 'low', () => setListQuery({ stockStatus: activeStock === 'low' ? undefined : 'low', page: 1 }), 'amber')}
      {chip('Out of Stock', counts?.outOfStock, activeStock === 'out', () => setListQuery({ stockStatus: activeStock === 'out' ? undefined : 'out', page: 1 }), 'rose')}
      <span className="mx-1 h-4 w-px bg-border" />
      {chip('Visible', counts?.visible, activeVis === 'visible', () => setListQuery({ visibility: activeVis === 'visible' ? undefined : 'visible', page: 1 }), 'sky')}
      {chip('Hidden', counts?.hidden, activeVis === 'hidden', () => setListQuery({ visibility: activeVis === 'hidden' ? undefined : 'hidden', page: 1 }), 'violet')}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Filters button + Sheet drawer (Phase 2-3).
// The drawer contains all advanced filters: Department, Category, Color,
// Material, Country, Visibility, Price range.  Apply commits to the store;
// Clear resets everything.  Active-filter count shown on the button badge.
// ---------------------------------------------------------------------------

function FiltersButton() {
  const [open, setOpen] = useState(false)
  const listQuery = useApp((s) => s.listQuery)

  const activeCount =
    (listQuery.minPrice !== undefined ? 1 : 0) +
    (listQuery.maxPrice !== undefined ? 1 : 0) +
    (listQuery.colors?.length ?? 0 > 0 ? 1 : 0) +
    (listQuery.materials?.length ?? 0 > 0 ? 1 : 0) +
    (listQuery.countries?.length ?? 0 > 0 ? 1 : 0) +
    (listQuery.visibility ? 1 : 0) +
    (listQuery.stockStatus ? 1 : 0)

  return (
    <>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
        <Filter className="h-4 w-4" />
        Filters
        {activeCount > 0 && (
          <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
            {activeCount}
          </span>
        )}
      </Button>
      <FiltersSheet open={open} onOpenChange={setOpen} />
    </>
  )
}

function FiltersSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const listQuery = useApp((s) => s.listQuery)
  const setListQuery = useApp((s) => s.setListQuery)
  const listVersion = useApp((s) => s.listVersion)

  // Local draft state — committed to the store only on Apply.
  const [min, setMin] = useState(listQuery.minPrice?.toString() ?? '')
  const [max, setMax] = useState(listQuery.maxPrice?.toString() ?? '')
  const [colors, setColors] = useState<string[]>(listQuery.colors ?? [])
  const [materials, setMaterials] = useState<string[]>(listQuery.materials ?? [])
  const [countries, setCountries] = useState<string[]>(listQuery.countries ?? [])
  const [visibility, setVisibility] = useState<'visible' | 'hidden' | undefined>(listQuery.visibility)
  const [stockStatus, setStockStatus] = useState<'in' | 'low' | 'out' | undefined>(listQuery.stockStatus)

  // Facets (available color/material/country options with counts).
  const [facets, setFacets] = useState<{
    colors: { value: string; count: number }[]
    materials: { value: string; count: number }[]
    countries: { value: string; count: number }[]
  } | null>(null)

  // Sync local state when the drawer opens (so external changes are picked up).
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMin(listQuery.minPrice?.toString() ?? '')
      setMax(listQuery.maxPrice?.toString() ?? '')
      setColors(listQuery.colors ?? [])
      setMaterials(listQuery.materials ?? [])
      setCountries(listQuery.countries ?? [])
      setVisibility(listQuery.visibility)
      setStockStatus(listQuery.stockStatus)
    }
  }, [open])

  // Load facets when the drawer opens or base filters change.
  useEffect(() => {
    if (!open) return
    let active = true
    api
      .productFacets(listQuery)
      .then((f) => {
        if (active) setFacets(f)
      })
      .catch(() => {
        if (active) setFacets(null)
      })
    return () => {
      active = false
    }
     
  }, [
    open,
    listQuery.search,
    listQuery.departmentId,
    listQuery.categoryId,
    listQuery.visibility,
    listQuery.stockStatus,
    listVersion,
  ])

  const toggle = (arr: string[], val: string): string[] =>
    arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]

  const apply = () => {
    setListQuery({
      minPrice: min ? Number(min) : undefined,
      maxPrice: max ? Number(max) : undefined,
      colors: colors.length > 0 ? colors : undefined,
      materials: materials.length > 0 ? materials : undefined,
      countries: countries.length > 0 ? countries : undefined,
      visibility,
      stockStatus,
      page: 1,
    })
    onOpenChange(false)
  }

  const clear = () => {
    setMin('')
    setMax('')
    setColors([])
    setMaterials([])
    setCountries([])
    setVisibility(undefined)
    setStockStatus(undefined)
    setListQuery({
      minPrice: undefined,
      maxPrice: undefined,
      colors: undefined,
      materials: undefined,
      countries: undefined,
      visibility: undefined,
      stockStatus: undefined,
      page: 1,
    })
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4">
          <SheetTitle className="flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Filters
          </SheetTitle>
          <SheetDescription>
            Narrow the product list by stock status, color, material, country, and more.
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1">
          <div className="space-y-6 p-4">
            {/* Stock status */}
            <FilterSection title="Stock Status">
              <div className="flex flex-wrap gap-2">
                {(['in', 'low', 'out'] as const).map((s) => {
                  const labels = { in: 'In Stock', low: 'Low Stock', out: 'Out of Stock' }
                  const tones = {
                    in: 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
                    low: 'border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
                    out: 'border-rose-300 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
                  }
                  const inactive = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900'
                  return (
                    <button
                      key={s}
                      onClick={() => setStockStatus(stockStatus === s ? undefined : s)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        stockStatus === s ? tones[s] : inactive,
                      )}
                    >
                      {labels[s]}
                    </button>
                  )
                })}
              </div>
            </FilterSection>

            {/* Visibility */}
            <FilterSection title="Visibility">
              <div className="flex flex-wrap gap-2">
                {(['visible', 'hidden'] as const).map((v) => {
                  const labels = { visible: 'Visible', hidden: 'Hidden' }
                  const tones = {
                    visible: 'border-sky-300 bg-sky-100 text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300',
                    hidden: 'border-violet-300 bg-violet-100 text-violet-700 dark:border-violet-900/50 dark:bg-violet-950/40 dark:text-violet-300',
                  }
                  const inactive = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900'
                  return (
                    <button
                      key={v}
                      onClick={() => setVisibility(visibility === v ? undefined : v)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        visibility === v ? tones[v] : inactive,
                      )}
                    >
                      {labels[v]}
                    </button>
                  )
                })}
              </div>
            </FilterSection>

            {/* Price range */}
            <FilterSection title="Price Range (KWD)">
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  placeholder="Min"
                  value={min}
                  onChange={(e) => setMin(e.target.value)}
                  className="h-8"
                />
                <span className="text-muted-foreground">–</span>
                <Input
                  type="number"
                  placeholder="Max"
                  value={max}
                  onChange={(e) => setMax(e.target.value)}
                  className="h-8"
                />
              </div>
            </FilterSection>

            {/* Colors (multi-select with counts) */}
            <FilterSection title="Color">
              <MultiSelectFacet
                options={facets?.colors ?? []}
                selected={colors}
                onToggle={(v) => setColors((prev) => toggle(prev, v))}
                emptyText="No colors assigned to products yet. Add colors in the Product Editor."
              />
            </FilterSection>

            {/* Materials (multi-select with counts) */}
            <FilterSection title="Material">
              <MultiSelectFacet
                options={facets?.materials ?? []}
                selected={materials}
                onToggle={(v) => setMaterials((prev) => toggle(prev, v))}
                emptyText="No materials assigned to products yet. Add materials in the Product Editor."
              />
            </FilterSection>

            {/* Country of origin (multi-select with counts) */}
            <FilterSection title="Country of Origin">
              <MultiSelectFacet
                options={facets?.countries ?? []}
                selected={countries}
                onToggle={(v) => setCountries((prev) => toggle(prev, v))}
                emptyText="No country-of-origin data."
              />
            </FilterSection>
          </div>
        </ScrollArea>

        <SheetFooter className="border-t p-4">
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={clear}>
              Clear all
            </Button>
            <Button className="flex-1" onClick={apply}>
              Apply filters
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function FilterSection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </Label>
      {children}
    </div>
  )
}

function MultiSelectFacet({
  options,
  selected,
  onToggle,
  emptyText,
}: {
  options: { value: string; count: number }[]
  selected: string[]
  onToggle: (value: string) => void
  emptyText: string
}) {
  if (options.length === 0) {
    return <p className="text-xs text-muted-foreground">{emptyText}</p>
  }
  return (
    <div className="space-y-1">
      {options.map((opt) => {
        const isSelected = selected.includes(opt.value)
        return (
          <label
            key={opt.value}
            className="flex cursor-pointer items-center justify-between rounded-md border p-2 text-sm hover:bg-muted/50"
          >
            <div className="flex items-center gap-2">
              <Checkbox
                checked={isSelected}
                onCheckedChange={() => onToggle(opt.value)}
              />
              <span>{opt.value}</span>
            </div>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {opt.count}
            </span>
          </label>
        )
      })}
    </div>
  )
}

/** Quick Department → Category cascading filter shown in the toolbar. */
function DeptCategoryFilter() {
  const listQuery = useApp((s) => s.listQuery)
  const setListQuery = useApp((s) => s.setListQuery)
  const [departments, setDepartments] = useState<Department[]>([])
  const [cats, setCats] = useState<{ id: string; name: string; departmentId: string }[]>([])

  useEffect(() => {
    Promise.all([api.listDepartments(), api.listCategories(undefined, true)])
      .then(([d, c]) => {
        setDepartments(d.data)
        setCats(c.data.map((x) => ({ id: x.id, name: x.name, departmentId: x.departmentId })))
      })
      .catch(() => {})
  }, [])

  const availableCats = listQuery.departmentId
    ? cats.filter((c) => c.departmentId === listQuery.departmentId)
    : cats

  return (
    <div className="flex items-center gap-2">
      <Select
        value={listQuery.departmentId ?? 'all'}
        onValueChange={(v) =>
          setListQuery({
            departmentId: v === 'all' ? undefined : v,
            categoryId: undefined,
            page: 1,
          })
        }
      >
        <SelectTrigger className="h-9 w-[160px]">
          <SelectValue placeholder="All departments" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All departments</SelectItem>
          {departments.map((d) => (
            <SelectItem key={d.id} value={d.id}>
              {d.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={listQuery.categoryId ?? 'all'}
        onValueChange={(v) =>
          setListQuery({ categoryId: v === 'all' ? undefined : v, page: 1 })
        }
      >
        <SelectTrigger className="h-9 w-[160px]">
          <SelectValue placeholder="All categories" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All categories</SelectItem>
          {availableCats.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Modal that bulk-moves selected products to a new department + category. */
function BulkMoveDialog({
  open,
  onOpenChange,
  ids,
  onDone,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  ids: string[]
  onDone: () => void
}) {
  const [departments, setDepartments] = useState<Department[]>([])
  const [allCats, setAllCats] = useState<{ id: string; name: string; departmentId: string }[]>([])
  const [deptId, setDeptId] = useState('')
  const [catId, setCatId] = useState('')
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    if (open) {
      Promise.all([api.listDepartments(), api.listCategories(undefined, true)])
        .then(([d, c]) => {
          setDepartments(d.data)
          setAllCats(c.data.map((x) => ({ id: x.id, name: x.name, departmentId: x.departmentId })))
        })
        .catch(() => {})
      setDeptId('')
      setCatId('')
    }
  }, [open])

  const cats = deptId ? allCats.filter((c) => c.departmentId === deptId) : []

  const handleMove = async () => {
    if (!deptId || !catId) {
      toast.error('Select both department and category')
      return
    }
    setMoving(true)
    try {
      const res = await api.bulkMove(ids, deptId, catId)
      toast.success(`Moved ${res.moved} product${res.moved === 1 ? '' : 's'}`)
      onOpenChange(false)
      onDone()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Move failed')
    } finally {
      setMoving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move {ids.length} products</DialogTitle>
          <DialogDescription>
            Reassign the selected products to a new department and category. The category must belong to the chosen department.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Move to department</Label>
            <Select value={deptId} onValueChange={(v) => { setDeptId(v); setCatId('') }}>
              <SelectTrigger>
                <SelectValue placeholder="Select department…" />
              </SelectTrigger>
              <SelectContent>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={catId} onValueChange={setCatId} disabled={!deptId}>
              <SelectTrigger>
                <SelectValue placeholder={deptId ? 'Select category…' : 'Select department first'} />
              </SelectTrigger>
              <SelectContent>
                {cats.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={moving}>
            Cancel
          </Button>
          <Button onClick={handleMove} disabled={moving || !deptId || !catId} className="gap-1.5">
            {moving ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderInput className="h-4 w-4" />}
            {moving ? 'Moving…' : `Move ${ids.length} product${ids.length === 1 ? '' : 's'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
