'use client'

// Stock-movement history shown inside the Product Editor's "History" tab.
//
// This is a read-only ledger view.  It lazy-loads transactions for the
// product being edited by calling listInventoryTransactions on mount.
// The parent only renders this component when the History tab is active,
// so we don't pay the API cost for users who never open the tab.

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, History, RefreshCw } from 'lucide-react'
import { api, ApiError } from '@/lib/api-client'
import type { InventoryTransaction } from '@/lib/types'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

// Action badge tones per the Product History spec.
//   stock-in    = emerald  (positive movement)
//   stock-out   = rose     (negative movement)
//   adjustment  = amber    (correction)
//   return      = sky      (customer return)
//   damage      = rose     (write-off)
//   transfer    = violet   (warehouse-to-warehouse)
const TX_TONE: Record<string, string> = {
  'stock-in': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'stock-out': 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  adjustment: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  return: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  damage: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  transfer: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
}

// Human-readable labels for the badge.
const TX_LABEL: Record<string, string> = {
  'stock-in': 'Stock In',
  'stock-out': 'Stock Out',
  adjustment: 'Adjustment',
  return: 'Return',
  damage: 'Damage',
  transfer: 'Transfer',
}

interface ProductHistoryTableProps {
  productId: string
}

export function ProductHistoryTable({ productId }: ProductHistoryTableProps) {
  const [rows, setRows] = useState<InventoryTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.listInventoryTransactions({ productId, pageSize: 100 })
      setRows(res.data)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load stock movement history')
    } finally {
      setLoading(false)
    }
  }, [productId])

  useEffect(() => {
    load()
  }, [load])

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold">Stock Movement History</h2>
            <p className="text-xs text-muted-foreground">
              Read-only ledger of every stock change recorded for this product.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={load}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
        </div>

        {loading ? (
          <HistorySkeleton />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : rows.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="max-h-[600px] overflow-y-auto rounded-md border">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow className="bg-muted/40">
                  <TableHead className="w-[170px]">Date</TableHead>
                  <TableHead className="w-[130px]">User</TableHead>
                  <TableHead className="w-[120px]">Action</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead className="text-right">Before</TableHead>
                  <TableHead className="text-right">After</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(t.createdAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {t.user || '—'}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          'inline-block rounded-md px-2 py-0.5 text-[11px] font-medium',
                          TX_TONE[t.type] ?? 'bg-muted text-muted-foreground',
                        )}
                      >
                        {TX_LABEL[t.type] ?? t.type}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-[260px] truncate text-sm text-muted-foreground">
                      {t.referenceNumber ?? t.reason ?? '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-mono text-xs text-muted-foreground">
                      {t.quantityBefore}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-mono text-xs font-semibold">
                      {t.quantityAfter}
                      <span
                        className={cn(
                          'ml-2 inline-block min-w-[42px] rounded px-1 text-[10px]',
                          t.quantityChanged >= 0
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
                        )}
                      >
                        {t.quantityChanged >= 0 ? '+' : ''}
                        {t.quantityChanged}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {!loading && !error && rows.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Showing {rows.length} transaction{rows.length === 1 ? '' : 's'}.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function HistorySkeleton() {
  return (
    <div className="space-y-2 rounded-md border p-2">
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: 8 }).map((_, i) => (
        <Skeleton key={i} className="h-8 w-full" />
      ))}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed py-12 text-center">
      <History className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm font-medium">No stock movements yet</p>
      <p className="max-w-sm text-xs text-muted-foreground">
        Stock-in, stock-out, adjustments, returns, and transfers for this product will appear here
        once recorded.
      </p>
    </div>
  )
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 py-12 text-center">
      <AlertCircle className="h-8 w-8 text-destructive" />
      <p className="text-sm font-medium text-destructive">Couldn&apos;t load history</p>
      <p className="max-w-sm text-xs text-muted-foreground">{message}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-1">
        Try again
      </Button>
    </div>
  )
}
