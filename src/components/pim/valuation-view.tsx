'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  TrendingUp,
  Boxes,
  Scale,
  Info,
  AlertTriangle,
  RefreshCw,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type InventoryDashboard } from '@/lib/api-client'
import { formatPrice, formatNumber } from '@/lib/format'
import { CurrencyValue } from '@/components/pim/currency-value'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface ToneMap {
  [k: string]: string
}

const cardTone: ToneMap = {
  emerald: 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/20',
  sky: 'border-sky-200 bg-sky-50 dark:border-sky-900/50 dark:bg-sky-950/20',
  amber: 'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20',
  violet: 'border-violet-200 bg-violet-50 dark:border-violet-900/50 dark:bg-violet-950/20',
}

const iconTone: ToneMap = {
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  violet: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
}

export function ValuationView() {
  const [data, setData] = useState<InventoryDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.inventoryDashboard()
      setData(res)
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Failed to load inventory valuation'
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const totalValue = data?.totalValue ?? 0
  const totalUnits = data?.totalUnits ?? 0
  const avgPerUnit = totalUnits > 0 ? totalValue / totalUnits : 0

  const warehouses = (data?.byWarehouse ?? []).slice().sort((a, b) => b.value - a.value)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Inventory Valuation</h2>
          <p className="text-sm text-muted-foreground">
            Current value of stock across all warehouses.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          Refresh
        </Button>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Couldn’t load valuation</AlertTitle>
          <AlertDescription>
            {error}
            <div className="mt-2">
              <Button size="sm" variant="outline" onClick={load}>
                Try again
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i}>
              <CardContent className="space-y-3 p-6">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-40" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* Three big stat cards — 1 col on mobile/tablet, 3 cols on large
              screens.  Using 1 col up to lg keeps currency values readable
              (a 3-col layout at 1024px gives only ~143px per card). */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className={cn('relative border [container-type:inline-size]', cardTone.emerald)}>
              <CardContent className="min-w-0 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                      Total Inventory Value
                    </p>
                    <div className="mt-1">
                      <CurrencyValue value={totalValue} variant="kpi" />
                    </div>
                  </div>
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                      iconTone.emerald,
                    )}
                  >
                    <TrendingUp className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Sum of (on-hand units × unit cost) across every warehouse.
                </p>
              </CardContent>
            </Card>

            <Card className={cn('relative border [container-type:inline-size]', cardTone.sky)}>
              <CardContent className="min-w-0 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-sky-700 dark:text-sky-300">
                      Total Units
                    </p>
                    <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">
                      {formatNumber(totalUnits)}
                    </p>
                  </div>
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                      iconTone.sky,
                    )}
                  >
                    <Boxes className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Total quantity on hand across all SKUs and warehouses.
                </p>
              </CardContent>
            </Card>

            <Card className={cn('relative border [container-type:inline-size]', cardTone.violet)}>
              <CardContent className="min-w-0 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-violet-700 dark:text-violet-300">
                      Avg Value per Unit
                    </p>
                    <div className="mt-1">
                      <CurrencyValue value={avgPerUnit} variant="kpi" />
                    </div>
                  </div>
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                      iconTone.violet,
                    )}
                  >
                    <Scale className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Total inventory value ÷ total units.{' '}
                  {totalUnits === 0 && <span className="italic">(no units on hand)</span>}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Value by Warehouse table */}
          {warehouses.length === 0 ? (
            <Card className="border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20">
              <CardContent className="flex flex-col items-center justify-center gap-2 p-10 text-center">
                <AlertTriangle className="h-8 w-8 text-amber-500" />
                <p className="font-medium text-amber-800 dark:text-amber-200">
                  No inventory to value yet
                </p>
                <p className="text-sm text-amber-700/80 dark:text-amber-300/80">
                  Once you receive stock into a warehouse, valuations will appear here.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Value by Warehouse</CardTitle>
                <CardDescription>
                  Distribution of inventory value across each warehouse.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Warehouse</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead className="text-right">Units</TableHead>
                      <TableHead className="text-right">Value</TableHead>
                      <TableHead className="w-[180px]">% of Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {warehouses.map((w) => {
                      const pct = totalValue > 0 ? (w.value / totalValue) * 100 : 0
                      return (
                        <TableRow key={w.id}>
                          <TableCell className="font-medium">{w.name}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {w.code}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatNumber(w.units)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatPrice(w.value)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Progress value={pct} className="h-2 w-24" />
                              <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Valuation formula info */}
          <Card className="border-sky-200 bg-sky-50 dark:border-sky-900/50 dark:bg-sky-950/20">
            <CardContent className="flex items-start gap-3 p-4 text-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <div className="text-sky-800 dark:text-sky-200">
                <span className="font-medium">How is this calculated?</span>{' '}
                Inventory value is computed as the sum of <code>quantity × cost</code> for every
                product variant in every warehouse. Average value per unit divides total value by
                total units on hand.
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
