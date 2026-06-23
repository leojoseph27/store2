'use client'

import { useCallback, useEffect, useState } from 'react'
import { RotateCcw, Trash2, Loader2, Info, Package } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { Product, ProductListResponse } from '@/lib/types'
import { useApp } from '@/lib/store'
import { formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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

export function RecycleBinView() {
  const bumpList = useApp((s) => s.bumpList)
  const setListQuery = useApp((s) => s.setListQuery)
  const setView = useApp((s) => s.setView)

  const [data, setData] = useState<ProductListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [restoreTarget, setRestoreTarget] = useState<Product | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadRecycleBin = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.listProducts({
        page: 1,
        pageSize: 50,
        status: 'archived',
        sortBy: 'updatedAt',
        sortDir: 'desc',
      })
      setData(res)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load recycle bin')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRecycleBin()
  }, [loadRecycleBin])

  const handleRestore = async (p: Product) => {
    setRestoring(true)
    try {
      const res = await api.bulkSetStatus([p.id], 'draft')
      toast.success(
        `Restored ${res.updated} product${res.updated === 1 ? '' : 's'} to draft`,
      )
      setRestoreTarget(null)
      await loadRecycleBin()
      bumpList()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Restore failed')
    } finally {
      setRestoring(false)
    }
  }

  const handleDeleteForever = async (p: Product) => {
    setDeleting(true)
    try {
      await api.deleteProduct(p.id)
      toast.success('Product permanently deleted')
      setDeleteTarget(null)
      await loadRecycleBin()
      bumpList()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Delete failed')
    } finally {
      setDeleting(false)
    }
  }

  const goBackToProducts = () => {
    setListQuery({ status: undefined, page: 1 })
    setView('products')
  }

  const items = data?.data ?? []

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Recycle Bin</h1>
          <p className="text-sm text-muted-foreground">
            Restore archived products or remove them permanently.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={goBackToProducts}>
          Back to products
        </Button>
      </div>

      <Card className="border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="text-amber-800 dark:text-amber-200">
            <span className="font-medium">Products with ‘archived’ status appear here.</span>{' '}
            Restoring a product moves it back to <span className="font-medium">draft</span>. Deleting
            forever cannot be undone.
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 p-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
              <Trash2 className="h-7 w-7 text-muted-foreground" />
            </div>
            <div>
              <p className="font-medium">Recycle bin is empty</p>
              <p className="text-sm text-muted-foreground">
                Archived products will show up here for recovery.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={goBackToProducts}>
              <Package className="mr-2 h-4 w-4" />
              Browse products
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="max-h-[70vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>ND Number</TableHead>
                    <TableHead>Archived Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {p.primaryImageUrl ? (
                            <img
                              src={p.primaryImageUrl}
                              alt={p.productName}
                              className="h-10 w-10 rounded border object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded border bg-muted">
                              <Package className="h-4 w-4 text-muted-foreground" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-medium">{p.productName}</div>
                            <div className="text-xs text-muted-foreground">
                              {p.itemCode || '—'}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {p.ndNumber || '—'}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatRelative(p.updatedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRestoreTarget(p)}
                          >
                            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                            Restore
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className={cn(
                              'border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800',
                              'dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/30',
                            )}
                            onClick={() => setDeleteTarget(p)}
                          >
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                            Delete Forever
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
              Showing {items.length} archived product{items.length === 1 ? '' : 's'}.
            </div>
          </CardContent>
        </Card>
      )}

      {/* Restore confirmation */}
      <AlertDialog
        open={!!restoreTarget}
        onOpenChange={(o) => !restoring && !o && setRestoreTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore this product?</AlertDialogTitle>
            <AlertDialogDescription>
              “{restoreTarget?.productName}” will be moved back to <strong>draft</strong> status so
              you can edit and republish it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoring}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={restoring}
              onClick={(e) => {
                e.preventDefault()
                if (restoreTarget) handleRestore(restoreTarget)
              }}
            >
              {restoring ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete forever confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !deleting && !o && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this product forever?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. “{deleteTarget?.productName}” and all of its variants,
              images and inventory rows will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-rose-600 text-white hover:bg-rose-700"
              onClick={(e) => {
                e.preventDefault()
                if (deleteTarget) handleDeleteForever(deleteTarget)
              }}
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete Forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
