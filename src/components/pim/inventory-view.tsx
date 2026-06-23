'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Warehouse as WarehouseIcon,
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
  type Warehouse,
} from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { QuickStockUpdate } from '@/components/pim/quick-stock-update'
import { ProductSearchPopover } from '@/components/pim/product-search-popover'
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
import { CurrencyValue } from '@/components/pim/currency-value'
import { cn } from '@/lib/utils'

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

      {/* Stat cards — 2 cols on mobile/tablet, 4 cols on extra-large screens.
          Using 2 cols up to xl keeps currency values readable (a 4-col layout
          at 1024px gives only ~171px per card, which clips large KWD amounts
          like 9,999,999.999). */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Inventory Value"
          value={dashboard ? dashboard.totalValue : undefined}
          loading={loading}
          icon={TrendingUp}
          tone="emerald"
          isCurrency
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

      {/* Top stocked products */}
      <TopStocked dashboard={dashboard} loading={loading} />

      {/* Tabs: Stock Ledger / Stock Movements / Quick Stock Update */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="stock" className="gap-1.5">
            <ClipboardList className="h-4 w-4" />
            Stock Ledger
          </TabsTrigger>
          <TabsTrigger value="adjustments" className="gap-1.5">
            <TrendingUp className="h-4 w-4" />
            Stock Movements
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
  isCurrency,
}: {
  label: string
  value: number | string | undefined
  loading: boolean
  icon: React.ComponentType<{ className?: string }>
  tone: 'slate' | 'emerald' | 'sky' | 'amber' | 'rose'
  hint?: string
  isCurrency?: boolean
}) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
  }
  return (
    // container-type: inline-size lets CurrencyValue use cqi units so the
    // amount font shrinks on narrow cards without overflowing or clipping.
    <Card className="relative [container-type:inline-size]">
      <CardContent className="flex min-w-0 items-center gap-3 p-4">
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-md', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          {loading ? (
            <Skeleton className="h-6 w-24" />
          ) : isCurrency ? (
            <CurrencyValue value={value as number} variant="kpi" />
          ) : (
            <p className="text-xl font-semibold tabular-nums leading-tight">{value}</p>
          )}
          <p className="truncate text-xs text-muted-foreground">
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
// Adjustments tab — record a manual adjustment / damage / return
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Adjustments tab — record a manual adjustment / damage / return
// ---------------------------------------------------------------------------

function AdjustmentsTab({ onChanged }: { onChanged: () => void }) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [productId, setProductId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [type, setType] = useState<'stock-in' | 'adjustment' | 'damage' | 'return'>('stock-in')
  const [quantity, setQuantity] = useState('')
  const [sign, setSign] = useState<1 | -1>(1)
  const [reason, setReason] = useState('')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.listWarehouses(true).then((r) => setWarehouses(r.data)).catch(() => undefined)
  }, [])

  // Pre-fill the sign hint based on type: stock-in/return default to positive,
  // damage defaults to negative, adjustment leaves the operator's choice.
  useEffect(() => {
    if (type === 'damage') setSign(-1)
    if (type === 'stock-in' || type === 'return') setSign(1)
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
        referenceNumber: referenceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      })
      toast.success(
        `Recorded — stock now ${res.quantityAfter} unit(s) at this warehouse`,
      )
      // Reset the form for the next entry, keep warehouse + product selection.
      setQuantity('')
      setReason('')
      setReferenceNumber('')
      setNotes('')
      onChanged()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to record adjustment')
    } finally {
      setSaving(false)
    }
  }

  const typeLabel = {
    'stock-in': 'Stock Arrival',
    'adjustment': 'Adjustment',
    'damage': 'Damage / Loss',
    'return': 'Return Restock',
  }[type]

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Record Stock Movement</CardTitle>
        <CardDescription className="text-xs">
          Record stock arrivals, manual adjustments, damage write-offs, and return restocks.
          Every movement creates an immutable ledger entry with reason, reference, and user.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Product</Label>
            <ProductSearchPopover value={productId} onChange={setProductId} placeholder="Search product to adjust…" />
          </div>
          <div className="space-y-1.5">
            <Label>Stock Location</Label>
            <Select value={warehouseId} onValueChange={setWarehouseId}>
              <SelectTrigger>
                <SelectValue placeholder="Select location…" />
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
            <Label>Movement Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="stock-in">Stock Arrival</SelectItem>
                <SelectItem value="adjustment">Adjustment (correction)</SelectItem>
                <SelectItem value="damage">Damage / Loss</SelectItem>
                <SelectItem value="return">Return Restock</SelectItem>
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
              Use Add for arrivals / returns, Remove for damage / losses.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Quantity</Label>
            <Input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="e.g. 50"
            />
            <p className="text-[11px] text-muted-foreground">
              Recorded as <span className="font-mono">{sign === 1 ? '+' : '−'}{qty > 0 ? qty : 'N'}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>
              Reason <span className="text-destructive">*</span>
            </Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Stock received from ERP, broken in transit, cycle count adjustment"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Reference Number (optional)</Label>
            <Input
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. ERP-PO-12345, supplier invoice #, RMA-6789"
            />
            <p className="text-[11px] text-muted-foreground">
              Links this movement to an external document for audit.
            </p>
          </div>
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
            Recorded to ledger as &ldquo;{type}&rdquo; ({typeLabel}) — user + date auto-stamped.
          </p>
          <Button onClick={handleSave} disabled={!canSave} className="gap-1.5">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {saving ? 'Saving…' : 'Record movement'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
