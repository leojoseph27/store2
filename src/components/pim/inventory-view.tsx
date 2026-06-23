'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Warehouse as WarehouseIcon,
  ArrowLeftRight,
  ClipboardList,
  TrendingUp,
  AlertTriangle,
  PackageX,
  Plus,
  Loader2,
  RefreshCw,
  ArrowRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  Trash2,
  Package,
  Minus,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  api,
  ApiError,
  type InventoryDashboard,
  type InventoryTransaction,
  type Product,
  type StockTransfer,
  type Warehouse,
} from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { QuickStockUpdate } from '@/components/pim/quick-stock-update'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatPrice, formatNumber, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

// StockTransfer rows from the list endpoint also carry an `itemCount` and the
// from/to warehouse names — both optional in the base interface.
type TransferRow = StockTransfer & {
  itemCount?: number
  fromWarehouseName?: string
  fromWarehouseCode?: string
  toWarehouseName?: string
  toWarehouseCode?: string
}

type TransferStatus = 'draft' | 'pending' | 'approved' | 'completed' | 'cancelled'

const TRANSFER_STATUS_LABEL: Record<TransferStatus, string> = {
  draft: 'Draft',
  pending: 'Pending',
  approved: 'Approved',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const TRANSFER_STATUS_TONE: Record<TransferStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300',
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  approved: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  completed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  cancelled: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
}

// Ledger transaction types → badge tone.  Same palette idea as transfer status.
const TX_TYPE_TONE: Record<string, string> = {
  'stock-in': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'stock-out': 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  transfer: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  adjustment: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  return: 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
  damage: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
}

export function InventoryView() {
  const [dashboard, setDashboard] = useState<InventoryDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('stock')
  // Bump this counter to refresh dashboard + tab data after any mutation.
  const [refreshKey, setRefreshKey] = useState(0)
  const bump = useCallback(() => setRefreshKey((k) => k + 1), [])

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const d = await api.inventoryDashboard()
      setDashboard(d)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load inventory dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard, refreshKey])

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Inventory Operations</h2>
          <p className="text-sm text-muted-foreground">
            Stock ledger, warehouse transfers, adjustments and valuation.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={bump} disabled={loading}>
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Inventory Value"
          value={dashboard ? formatPrice(dashboard.totalValue) : undefined}
          loading={loading}
          icon={TrendingUp}
          tone="emerald"
          hint="KWD"
        />
        <StatCard
          label="Total Units"
          value={dashboard ? formatNumber(dashboard.totalUnits) : undefined}
          loading={loading}
          icon={Package}
          tone="sky"
        />
        <StatCard
          label="Low Stock"
          value={dashboard?.lowStockCount}
          loading={loading}
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          label="Out of Stock"
          value={dashboard?.outOfStockCount}
          loading={loading}
          icon={PackageX}
          tone="rose"
        />
      </div>

      {/* Stock by warehouse */}
      <WarehouseBreakdown dashboard={dashboard} loading={loading} />

      {/* Pending POs / Transfers mini stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat
          label="Pending Transfers"
          value={dashboard?.pendingTransfers}
          loading={loading}
          icon={ArrowLeftRight}
        />
        <MiniStat
          label="Pending POs"
          value={dashboard?.pendingPOs}
          loading={loading}
          icon={ClipboardList}
        />
      </div>

      {/* Top stocked products */}
      <TopStocked dashboard={dashboard} loading={loading} />

      {/* Tabs: Stock / Adjustments / Quick Stock Update */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="stock" className="gap-1.5">
            <ClipboardList className="h-4 w-4" />
            Stock
          </TabsTrigger>
          <TabsTrigger value="adjustments" className="gap-1.5">
            <TrendingUp className="h-4 w-4" />
            Adjustments
          </TabsTrigger>
          <TabsTrigger value="quick-stock" className="gap-1.5">
            <WarehouseIcon className="h-4 w-4" />
            Quick Stock Update
          </TabsTrigger>
        </TabsList>
        <TabsContent value="stock">
          <LedgerTab refreshKey={refreshKey} />
        </TabsContent>
        <TabsContent value="adjustments">
          <AdjustmentsTab onChanged={bump} />
        </TabsContent>
        <TabsContent value="quick-stock">
          <QuickStockUpdate />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stat cards
// ---------------------------------------------------------------------------

function StatCard({
  label,
  value,
  loading,
  icon: Icon,
  tone,
  hint,
}: {
  label: string
  value: number | string | undefined
  loading: boolean
  icon: React.ComponentType<{ className?: string }>
  tone: 'slate' | 'emerald' | 'sky' | 'amber' | 'rose'
  hint?: string
}) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-md', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          {loading ? (
            <Skeleton className="h-6 w-20" />
          ) : (
            <p className="truncate text-xl font-semibold tabular-nums leading-tight">{value}</p>
          )}
          <p className="text-xs text-muted-foreground">
            {label}
            {hint ? <span className="ml-1 opacity-70">({hint})</span> : null}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

function MiniStat({
  label,
  value,
  loading,
  icon: Icon,
}: {
  label: string
  value: number | undefined
  loading: boolean
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-2.5 p-3">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <div>
          {loading ? (
            <Skeleton className="h-5 w-8" />
          ) : (
            <p className="text-lg font-semibold tabular-nums leading-none">{value ?? 0}</p>
          )}
          <p className="text-[11px] text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Stock by warehouse breakdown
// ---------------------------------------------------------------------------

function WarehouseBreakdown({
  dashboard,
  loading,
}: {
  dashboard: InventoryDashboard | null
  loading: boolean
}) {
  const rows = dashboard?.byWarehouse ?? []
  const maxUnits = useMemo(() => Math.max(1, ...rows.map((r) => r.units)), [rows])

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <WarehouseIcon className="h-4 w-4 text-muted-foreground" />
          Stock by Warehouse
        </CardTitle>
        <CardDescription className="text-xs">
          Units on hand and valuation per warehouse location.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No stock recorded at any warehouse yet.
          </p>
        ) : (
          rows.map((w) => {
            const pct = Math.max(2, Math.round((w.units / maxUnits) * 100))
            return (
              <div key={w.id} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{w.name}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {w.code}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-muted-foreground">{formatNumber(w.units)} units</span>
                    <span className="font-medium">{formatPrice(w.value)}</span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/70 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Top stocked products
// ---------------------------------------------------------------------------

function TopStocked({
  dashboard,
  loading,
}: {
  dashboard: InventoryDashboard | null
  loading: boolean
}) {
  const rows = dashboard?.topStocked ?? []
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Package className="h-4 w-4 text-muted-foreground" />
          Top Stocked Products
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No stock-on-hand recorded yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Units</TableHead>
                <TableHead className="text-right">Value (KWD)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.productId}>
                  <TableCell className="max-w-[420px] truncate font-medium">
                    {p.productName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(p.totalUnits)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatPrice(p.value)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Ledger tab — recent transactions table with filters + pagination
// ---------------------------------------------------------------------------

function LedgerTab({ refreshKey }: { refreshKey: number }) {
  const [rows, setRows] = useState<InventoryTransaction[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [warehouseFilter, setWarehouseFilter] = useState<string>('all')
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const pageSize = 25

  useEffect(() => {
    api.listWarehouses(true).then((r) => setWarehouses(r.data)).catch(() => undefined)
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      try {
        const res = await api.listInventoryTransactions({
          page,
          pageSize,
          type: typeFilter === 'all' ? undefined : typeFilter,
          warehouseId: warehouseFilter === 'all' ? undefined : warehouseFilter,
        })
        if (cancelled) return
        setRows(res.data)
        setTotal(res.total)
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof ApiError ? e.message : 'Failed to load ledger')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [page, typeFilter, warehouseFilter, refreshKey])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base">Inventory Ledger</CardTitle>
            <CardDescription className="text-xs">
              Immutable audit trail of every stock movement.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={typeFilter}
              onValueChange={(v) => {
                setTypeFilter(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="stock-in">Stock-in</SelectItem>
                <SelectItem value="stock-out">Stock-out</SelectItem>
                <SelectItem value="transfer">Transfer</SelectItem>
                <SelectItem value="adjustment">Adjustment</SelectItem>
                <SelectItem value="return">Return</SelectItem>
                <SelectItem value="damage">Damage</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={warehouseFilter}
              onValueChange={(v) => {
                setWarehouseFilter(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="All warehouses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All warehouses</SelectItem>
                {warehouses.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {loading ? 'Loading…' : `${total} transaction${total === 1 ? '' : 's'}`}
        </p>
        <div className="max-h-[520px] overflow-y-auto rounded-md border">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow className="bg-muted/40">
                <TableHead className="w-[140px]">Date</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>User</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={7}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    No transactions recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((t) => {
                  const positive = (t.quantityChanged ?? 0) >= 0
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatRelative(t.createdAt)}
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        <div className="truncate font-medium">
                          {t.productName ?? '—'}
                        </div>
                        {t.variantName ? (
                          <div className="text-[11px] text-muted-foreground">{t.variantName}</div>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {t.warehouseName ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            'border-transparent text-[10px] font-normal',
                            TX_TYPE_TONE[t.type] ??
                              'bg-muted text-muted-foreground',
                          )}
                        >
                          {t.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-mono text-xs">
                        <span className="text-muted-foreground">{t.quantityBefore}</span>
                        <span className="mx-1 text-muted-foreground">→</span>
                        <span className="font-semibold">{t.quantityAfter}</span>
                        <span
                          className={cn(
                            'ml-2 inline-block min-w-[42px] rounded px-1 text-[10px]',
                            positive
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
                          )}
                        >
                          {positive ? '+' : ''}
                          {t.quantityChanged}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate text-sm text-muted-foreground">
                        {t.reason ?? t.referenceNumber ?? '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {t.user}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {total > pageSize && (
          <div className="flex items-center justify-center gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1 || loading}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="text-sm tabular-nums">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page * pageSize >= total || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Transfers tab — list + create dialog + view/complete dialog
// ---------------------------------------------------------------------------

function TransfersTab({
  refreshKey,
  onChanged,
}: {
  refreshKey: number
  onChanged: () => void
}) {
  const [transfers, setTransfers] = useState<TransferRow[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [viewId, setViewId] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.listStockTransfers()
      setTransfers(res.data as TransferRow[])
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load transfers')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch, refreshKey])

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Stock Transfers</CardTitle>
            <CardDescription className="text-xs">
              Move stock between warehouses.  Drafts do not move stock until completed.
            </CardDescription>
          </div>
          <Button size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Transfer
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {loading ? 'Loading…' : `${transfers.length} transfer${transfers.length === 1 ? '' : 's'}`}
        </p>
        <div className="max-h-[520px] overflow-y-auto rounded-md border">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow className="bg-muted/40">
                <TableHead>Transfer #</TableHead>
                <TableHead>Route</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Items</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={6}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : transfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                    No transfers yet — click “New Transfer” to create one.
                  </TableCell>
                </TableRow>
              ) : (
                transfers.map((t) => {
                  const status = t.status as TransferStatus
                  return (
                    <TableRow key={t.id} className="cursor-pointer" onClick={() => setViewId(t.id)}>
                      <TableCell className="font-mono text-xs">{t.transferNumber}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-sm">
                          <span className="truncate">{t.fromWarehouseName ?? '—'}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                          <span className="truncate">{t.toWarehouseName ?? '—'}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            'border-transparent text-[10px] font-normal',
                            TRANSFER_STATUS_TONE[status],
                          )}
                        >
                          {TRANSFER_STATUS_LABEL[status] ?? status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{t.itemCount ?? 0}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatRelative(t.transferDate)}
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        {(status === 'draft' || status === 'pending' || status === 'approved') && (
                          <CompleteButton id={t.id} onDone={() => { fetch(); onChanged() }} />
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <TransferCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          setCreateOpen(false)
          fetch()
          onChanged()
        }}
      />
      {viewId && (
        <TransferDetailDialog
          id={viewId}
          onOpenChange={(o) => !o && setViewId(null)}
          onChanged={() => {
            fetch()
            onChanged()
          }}
        />
      )}
    </Card>
  )
}

function CompleteButton({ id, onDone }: { id: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const handle = async () => {
    setBusy(true)
    try {
      await api.completeStockTransfer(id)
      toast.success('Transfer completed — stock moved')
      onDone()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to complete transfer')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" variant="outline" className="gap-1.5" onClick={handle} disabled={busy}>
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
      Complete
    </Button>
  )
}

// ---------------------------------------------------------------------------
// Transfer create dialog — from/to warehouse, dynamic items, notes
// ---------------------------------------------------------------------------

interface TransferItemDraft {
  key: string
  productId: string
  quantity: string
}

function TransferCreateDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onCreated: () => void
}) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<TransferItemDraft[]>([
    { key: Math.random().toString(36).slice(2), productId: '', quantity: '1' },
  ])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      api.listWarehouses(true).then((r) => setWarehouses(r.data)).catch(() => undefined)
      api
        .listProducts({ page: 1, pageSize: 200, sortBy: 'productName', sortDir: 'asc' })
        .then((r) => setProducts(r.data))
        .catch(() => undefined)
      setFromId('')
      setToId('')
      setNotes('')
      setItems([
        { key: Math.random().toString(36).slice(2), productId: '', quantity: '1' },
      ])
    }
  }, [open])

  const updateItem = (key: string, patch: Partial<TransferItemDraft>) => {
    setItems((arr) => arr.map((it) => (it.key === key ? { ...it, ...patch } : it)))
  }
  const removeItem = (key: string) =>
    setItems((arr) => (arr.length === 1 ? arr : arr.filter((it) => it.key !== key)))
  const addItem = () =>
    setItems((arr) => [
      ...arr,
      { key: Math.random().toString(36).slice(2), productId: '', quantity: '1' },
    ])

  const canSave =
    fromId &&
    toId &&
    fromId !== toId &&
    items.some((i) => i.productId && Number(i.quantity) > 0) &&
    !saving

  const handleSave = async () => {
    if (!fromId || !toId) {
      toast.error('Select source and destination warehouses')
      return
    }
    if (fromId === toId) {
      toast.error('Source and destination must differ')
      return
    }
    const cleanItems = items
      .filter((i) => i.productId && Number(i.quantity) > 0)
      .map((i) => ({ productId: i.productId, quantity: Math.trunc(Number(i.quantity)) }))
    if (cleanItems.length === 0) {
      toast.error('Add at least one item with a positive quantity')
      return
    }
    setSaving(true)
    try {
      await api.createStockTransfer({
        fromWarehouseId: fromId,
        toWarehouseId: toId,
        notes: notes.trim() || undefined,
        items: cleanItems,
      })
      toast.success('Transfer created as draft')
      onCreated()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to create transfer')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New Stock Transfer</DialogTitle>
          <DialogDescription>
            Move stock between warehouses.  Created as draft — stock moves only when the transfer
            is marked completed.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>From warehouse</Label>
              <Select value={fromId} onValueChange={setFromId}>
                <SelectTrigger>
                  <SelectValue placeholder="Source warehouse…" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>To warehouse</Label>
              <Select value={toId} onValueChange={setToId}>
                <SelectTrigger>
                  <SelectValue placeholder="Destination warehouse…" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses
                    .filter((w) => w.id !== fromId)
                    .map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Items</Label>
              <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={addItem}>
                <Plus className="h-3.5 w-3.5" />
                Add item
              </Button>
            </div>
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {items.map((it) => (
                <div key={it.key} className="flex items-center gap-2">
                  <Select
                    value={it.productId}
                    onValueChange={(v) => updateItem(it.key, { productId: v })}
                  >
                    <SelectTrigger className="min-w-0 flex-1">
                      <SelectValue placeholder="Select product…" />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.productName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min={1}
                    value={it.quantity}
                    onChange={(e) => updateItem(it.key, { quantity: e.target.value })}
                    className="w-20"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeItem(it.key)}
                    disabled={items.length === 1}
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notes (optional)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Reference, reason, special instructions…"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!canSave} className="gap-1.5">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? 'Creating…' : 'Create draft'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Transfer detail dialog — view items + complete
// ---------------------------------------------------------------------------

function TransferDetailDialog({
  id,
  onOpenChange,
  onChanged,
}: {
  id: string
  onOpenChange: (o: boolean) => void
  onChanged: () => void
}) {
  const [transfer, setTransfer] = useState<
    (StockTransfer & { items?: { productId: string; productName?: string | null; variantName?: string | null; quantity: number }[] }) | null
  >(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      try {
        const t = await api.getStockTransfer(id)
        if (!cancelled) setTransfer(t)
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof ApiError ? e.message : 'Failed to load transfer')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [id])

  const status = transfer?.status as TransferStatus | undefined
  const canComplete =
    status && ['draft', 'pending', 'approved'].includes(status) && (transfer?.items?.length ?? 0) > 0

  const handleComplete = async () => {
    setBusy(true)
    try {
      await api.completeStockTransfer(id)
      toast.success('Transfer completed — stock moved')
      onChanged()
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to complete transfer')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>Transfer</span>
            {transfer && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {transfer.transferNumber}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {transfer
              ? `${transfer.fromWarehouseName ?? '—'} → ${transfer.toWarehouseName ?? '—'}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-2 py-4">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </div>
        ) : transfer ? (
          <div className="space-y-4 py-1">
            <div className="flex flex-wrap items-center gap-3">
              <Badge
                variant="outline"
                className={cn('border-transparent', TRANSFER_STATUS_TONE[status as TransferStatus])}
              >
                {TRANSFER_STATUS_LABEL[status as TransferStatus] ?? status}
              </Badge>
              <span className="text-xs text-muted-foreground">
                Created {formatRelative(transfer.transferDate)}
              </span>
              {transfer.completedDate && (
                <span className="text-xs text-muted-foreground">
                  Completed {formatRelative(transfer.completedDate)}
                </span>
              )}
              <span className="text-xs text-muted-foreground">by {transfer.createdBy}</span>
            </div>

            {transfer.notes && (
              <div className="rounded-md border bg-muted/30 p-3 text-sm">{transfer.notes}</div>
            )}

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Product</TableHead>
                    <TableHead>Variant</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(transfer.items ?? []).map((it, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{it.productName ?? '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {it.variantName ?? '—'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                    </TableRow>
                  ))}
                  {(!transfer.items || transfer.items.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={3} className="py-6 text-center text-sm text-muted-foreground">
                        No items on this transfer.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Close
          </Button>
          {canComplete && (
            <Button onClick={handleComplete} disabled={busy} className="gap-1.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Complete &amp; move stock
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Adjustments tab — record a manual adjustment / damage / return
// ---------------------------------------------------------------------------

function AdjustmentsTab({ onChanged }: { onChanged: () => void }) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [productId, setProductId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [type, setType] = useState<'adjustment' | 'damage' | 'return'>('adjustment')
  const [quantity, setQuantity] = useState('')
  const [sign, setSign] = useState<1 | -1>(1)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.listWarehouses(true).then((r) => setWarehouses(r.data)).catch(() => undefined)
    api
      .listProducts({ page: 1, pageSize: 200, sortBy: 'productName', sortDir: 'asc' })
      .then((r) => setProducts(r.data))
      .catch(() => undefined)
  }, [])

  // Pre-fill the sign hint based on type: damage defaults to negative,
  // return defaults to positive, adjustment leaves the operator's choice.
  useEffect(() => {
    if (type === 'damage') setSign(-1)
    if (type === 'return') setSign(1)
  }, [type])

  const qty = Number(quantity)
  const canSave =
    productId &&
    warehouseId &&
    Number.isFinite(qty) &&
    qty > 0 &&
    reason.trim().length > 0 &&
    !saving

  const handleSave = async () => {
    if (!canSave) return
    setSaving(true)
    try {
      const res = await api.recordAdjustment({
        productId,
        warehouseId,
        type,
        quantityChanged: sign * Math.trunc(qty),
        reason: reason.trim(),
        notes: notes.trim() || undefined,
      })
      toast.success(
        `Recorded — stock now ${res.quantityAfter} unit(s) at this warehouse`,
      )
      // Reset the form for the next entry, keep warehouse + product selection.
      setQuantity('')
      setReason('')
      setNotes('')
      onChanged()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to record adjustment')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Record Adjustment</CardTitle>
        <CardDescription className="text-xs">
          Manually correct stock for damage, customer returns or cycle-count adjustments.  Every
          change is written to the immutable ledger.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Product</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger>
                <SelectValue placeholder="Select product…" />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.productName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Warehouse</Label>
            <Select value={warehouseId} onValueChange={setWarehouseId}>
              <SelectTrigger>
                <SelectValue placeholder="Select warehouse…" />
              </SelectTrigger>
              <SelectContent>
                {warehouses.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="adjustment">Adjustment (correction)</SelectItem>
                <SelectItem value="damage">Damage / loss</SelectItem>
                <SelectItem value="return">Customer return</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Direction</Label>
            <div className="flex gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={sign === 1 ? 'default' : 'outline'}
                className="flex-1 gap-1"
                onClick={() => setSign(1)}
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                Add (+)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={sign === -1 ? 'default' : 'outline'}
                className="flex-1 gap-1"
                onClick={() => setSign(-1)}
              >
                <ArrowUpFromLine className="h-3.5 w-3.5" />
                Remove (−)
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Use Add for returns / corrections, Remove for damage / losses.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Quantity</Label>
            <Input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="e.g. 5"
            />
            <p className="text-[11px] text-muted-foreground">
              Recorded as <span className="font-mono">{sign === 1 ? '+' : '−'}{qty > 0 ? qty : 'N'}</span>
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>
            Reason <span className="text-destructive">*</span>
          </Label>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Broken in transit, cycle count adjustment, customer return RMA-1234"
          />
        </div>

        <div className="space-y-1.5">
          <Label>Notes (optional)</Label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Additional context for the audit trail…"
          />
        </div>

        <div className="flex items-center justify-between border-t pt-3">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            Recorded to ledger as “{type}” with reference to “{reason || '—'}”.
          </p>
          <Button onClick={handleSave} disabled={!canSave} className="gap-1.5">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {saving ? 'Saving…' : 'Record adjustment'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
