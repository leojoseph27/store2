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
  SlidersHorizontal,
  Pencil,
  Package,
  AlertTriangle,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { Product, ProductListResponse } from '@/lib/types'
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Label } from '@/components/ui/label'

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
            <FiltersPopover />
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
    </div>
  )
}

function FiltersPopover() {
  const listQuery = useApp((s) => s.listQuery)
  const setListQuery = useApp((s) => s.setListQuery)
  const [min, setMin] = useState(listQuery.minPrice?.toString() ?? '')
  const [max, setMax] = useState(listQuery.maxPrice?.toString() ?? '')
  const [inStock, setInStock] = useState(listQuery.inStockOnly ?? false)

  const apply = () => {
    setListQuery({
      minPrice: min ? Number(min) : undefined,
      maxPrice: max ? Number(max) : undefined,
      inStockOnly: inStock,
      page: 1,
    })
  }

  const clear = () => {
    setMin('')
    setMax('')
    setInStock(false)
    setListQuery({ minPrice: undefined, maxPrice: undefined, inStockOnly: false, page: 1 })
  }

  const active =
    listQuery.minPrice !== undefined ||
    listQuery.maxPrice !== undefined ||
    listQuery.inStockOnly === true

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {active && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72" align="start">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs">Price range (USD)</Label>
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
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={inStock} onCheckedChange={(v) => setInStock(v === true)} />
            In stock only
          </label>
          <div className="flex justify-between gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={clear}>
              Clear
            </Button>
            <Button size="sm" onClick={apply}>
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
