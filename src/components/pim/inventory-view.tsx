'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Warehouse as WarehouseIcon,
  ClipboardList,
  ClipboardCheck,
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
  RotateCcw,
  Ban,
  Scissors,
  Truck,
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

      {/* Tabs: Stock Ledger / Stock Movements / Quick Stock Update / Return Inspection */}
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
          <TabsTrigger value="inspection" className="gap-1.5">
            <ClipboardCheck className="h-4 w-4" />
            Return Inspection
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
        <TabsContent value="inspection">
          <ReturnInspectionTab onChanged={bump} />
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

// ---------------------------------------------------------------------------
// Return Inspection Queue
// ---------------------------------------------------------------------------
// Shows every received return awaiting warehouse inspection (status=received,
// inspectionStatus=pending) PLUS recently-inspected returns for context.
// Warehouse staff choose a disposition per return:
//   Restock (sellable)   → increases showroom + total stock
//   Damaged (not sellable) → no stock change
//   Scrap (discarded)      → no stock change
//   Return to Vendor       → no stock change
// Only "Restock" may affect sellable inventory.

interface InspectionReturn {
  id: string
  returnNumber: string
  status: string
  inspectionStatus: string
  inspectionNotes?: string | null
  inspectedBy?: string | null
  inspectedAt?: string | null
  receivedAt?: string | null
  receivedBy?: string | null
  reason: string
  customerName?: string | null
  orderNumber?: string | null
  items: {
    id: string
    productName: string
    quantity: number
    condition: string
    restocked: boolean
    productId?: string | null
  }[]
}

const INSPECTION_STATUS_TONE: Record<string, string> = {
  pending: 'border-amber-200 bg-amber-50 text-amber-700',
  restocked: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  damaged: 'border-rose-200 bg-rose-50 text-rose-700',
  scrapped: 'border-slate-200 bg-slate-100 text-slate-600',
  vendor_returned: 'border-violet-200 bg-violet-50 text-violet-700',
}

const INSPECTION_STATUS_LABEL: Record<string, string> = {
  pending: 'Pending Inspection',
  restocked: 'Restocked',
  damaged: 'Damaged',
  scrapped: 'Scrapped',
  vendor_returned: 'Vendor Returned',
}

function ReturnInspectionTab({ onChanged }: { onChanged: () => void }) {
  const [filter, setFilter] = useState<'pending' | 'all' | 'restocked' | 'damaged' | 'scrapped' | 'vendor_returned'>('pending')
  const [rows, setRows] = useState<InspectionReturn[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState<string | null>(null)
  const [dialogReturn, setDialogReturn] = useState<InspectionReturn | null>(null)

  const fetchRows = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = { pageSize: '100' }
      if (filter === 'pending') {
        params.status = 'received'
        params.inspectionStatus = 'pending'
      } else if (filter === 'all') {
        // no filter
      } else {
        params.inspectionStatus = filter
      }
      const qs = new URLSearchParams(params).toString()
      const res = await api.listReturns(Object.fromEntries(new URLSearchParams(qs)))
      setRows((res.data as unknown as InspectionReturn[]) ?? [])
      setTotal(res.total)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load inspection queue')
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    fetchRows()
  }, [fetchRows])

  const handleDisposition = useCallback(
    async (
      ret: InspectionReturn,
      disposition: 'restock' | 'damaged' | 'scrap' | 'vendor_return',
      notes?: string,
    ) => {
      setActing(ret.id)
      try {
        await api.inspectReturn(ret.id, disposition, notes)
        toast.success(
          `Return ${ret.returnNumber} → ${INSPECTION_STATUS_LABEL[DISPOSITION_TO_STATUS[disposition]]}`,
        )
        setDialogReturn(null)
        fetchRows()
        onChanged()
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Inspection failed')
      } finally {
        setActing(null)
      }
    },
    [fetchRows, onChanged],
  )

  const pendingCount = rows.filter((r) => r.inspectionStatus === 'pending').length

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheck className="h-4 w-4 text-amber-600" />
              Return Inspection Queue
            </CardTitle>
            <CardDescription className="text-xs">
              Received returns awaiting warehouse inspection. Only &quot;Restock&quot; increases sellable stock.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
              <SelectTrigger className="h-8 w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending Inspection</SelectItem>
                <SelectItem value="all">All Returns</SelectItem>
                <SelectItem value="restocked">Restocked</SelectItem>
                <SelectItem value="damaged">Damaged</SelectItem>
                <SelectItem value="scrapped">Scrapped</SelectItem>
                <SelectItem value="vendor_returned">Vendor Returned</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={fetchRows} disabled={loading}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            <p className="text-sm font-medium">
              {filter === 'pending' ? 'No returns pending inspection' : 'No returns in this view'}
            </p>
            <p className="text-xs text-muted-foreground">
              {filter === 'pending'
                ? 'All received returns have been inspected.'
                : 'Try a different filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Return #</TableHead>
                  <TableHead>Order #</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Received</TableHead>
                  <TableHead>Age</TableHead>
                  <TableHead>Inspection</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const ageDays = r.receivedAt
                    ? Math.floor((Date.now() - new Date(r.receivedAt).getTime()) / 86400000)
                    : null
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.returnNumber}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {r.orderNumber ?? '—'}
                      </TableCell>
                      <TableCell className="text-sm">{r.customerName ?? '—'}</TableCell>
                      <TableCell className="text-sm">
                        {r.items.length} item{r.items.length === 1 ? '' : 's'}
                        <span className="text-xs text-muted-foreground">
                          {' '}({r.items.reduce((s, it) => s + it.quantity, 0)} qty)
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.receivedAt ? formatRelative(r.receivedAt) : '—'}
                      </TableCell>
                      <TableCell>
                        {ageDays !== null ? (
                          <span className={cn('text-xs font-medium', ageDays >= 3 ? 'text-rose-600' : ageDays >= 1 ? 'text-amber-600' : 'text-muted-foreground')}>
                            {ageDays}d
                          </span>
                        ) : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={INSPECTION_STATUS_TONE[r.inspectionStatus] ?? ''}>
                          {INSPECTION_STATUS_LABEL[r.inspectionStatus] ?? r.inspectionStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {r.inspectionStatus === 'pending' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => setDialogReturn(r)}
                            disabled={acting === r.id}
                          >
                            {acting === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ClipboardCheck className="h-3.5 w-3.5" />}
                            Inspect
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="gap-1.5"
                            onClick={() => setDialogReturn(r)}
                          >
                            View
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <div className="border-t px-4 py-2 text-xs text-muted-foreground">
              Showing {rows.length} of {total} returns
              {pendingCount > 0 && filter !== 'pending' && (
                <span className="ml-2 font-medium text-amber-600">{pendingCount} pending</span>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <InspectionDialog
        ret={dialogReturn}
        acting={acting === dialogReturn?.id}
        onClose={() => setDialogReturn(null)}
        onDecide={handleDisposition}
      />
    </Card>
  )
}

const DISPOSITION_TO_STATUS: Record<'restock' | 'damaged' | 'scrap' | 'vendor_return', string> = {
  restock: 'restocked',
  damaged: 'damaged',
  scrap: 'scrapped',
  vendor_return: 'vendor_returned',
}

function InspectionDialog({
  ret,
  acting,
  onClose,
  onDecide,
}: {
  ret: InspectionReturn | null
  acting: boolean
  onClose: () => void
  onDecide: (
    ret: InspectionReturn,
    disposition: 'restock' | 'damaged' | 'scrap' | 'vendor_return',
    notes?: string,
  ) => void
}) {
  if (!ret) return null
  return <InspectionDialogInner key={ret.id} ret={ret} acting={acting} onClose={onClose} onDecide={onDecide} />
}

function InspectionDialogInner({
  ret,
  acting,
  onClose,
  onDecide,
}: {
  ret: InspectionReturn
  acting: boolean
  onClose: () => void
  onDecide: (
    ret: InspectionReturn,
    disposition: 'restock' | 'damaged' | 'scrap' | 'vendor_return',
    notes?: string,
  ) => void
}) {
  const [notes, setNotes] = useState('')
  const isPending = ret.inspectionStatus === 'pending'

  return (
    <Dialog open={!!ret} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-amber-600" />
            {ret.returnNumber}
          </DialogTitle>
          <DialogDescription>
            {isPending
              ? 'Inspect the returned items and choose a disposition. Only "Restock" increases sellable stock.'
              : `Inspection complete — ${INSPECTION_STATUS_LABEL[ret.inspectionStatus]}`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryCell label="Order" value={ret.orderNumber ?? '—'} />
            <SummaryCell label="Customer" value={ret.customerName ?? '—'} />
            <SummaryCell label="Received" value={ret.receivedAt ? formatRelative(ret.receivedAt) : '—'} />
            <SummaryCell label="Received By" value={ret.receivedBy ?? '—'} />
          </div>

          {/* Items */}
          <div>
            <h4 className="mb-2 text-sm font-medium">Returned Items</h4>
            <div className="overflow-hidden rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead>Condition</TableHead>
                    <TableHead>Restocked</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ret.items.map((it) => (
                    <TableRow key={it.id}>
                      <TableCell className="text-sm">{it.productName}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{it.quantity}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs capitalize">{it.condition}</Badge>
                      </TableCell>
                      <TableCell>
                        {it.restocked ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Inspection notes */}
          {isPending && (
            <div>
              <Label htmlFor="inspection-notes" className="text-sm">Inspection Notes</Label>
              <Textarea
                id="inspection-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Packaging intact, item tested and working. / Item scratched, not sellable."
                className="mt-1"
                rows={2}
              />
            </div>
          )}

          {/* Existing inspection result */}
          {!isPending && (
            <Card className="border-muted">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Inspection Result</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <div>
                  <span className="text-muted-foreground">Disposition:</span>{' '}
                  <Badge variant="outline" className={INSPECTION_STATUS_TONE[ret.inspectionStatus] ?? ''}>
                    {INSPECTION_STATUS_LABEL[ret.inspectionStatus] ?? ret.inspectionStatus}
                  </Badge>
                </div>
                {ret.inspectedBy && (
                  <div><span className="text-muted-foreground">Inspected by:</span> {ret.inspectedBy}</div>
                )}
                {ret.inspectedAt && (
                  <div><span className="text-muted-foreground">Inspected at:</span> {formatRelative(ret.inspectedAt)}</div>
                )}
                {ret.inspectionNotes && (
                  <div><span className="text-muted-foreground">Notes:</span> {ret.inspectionNotes}</div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Disposition buttons */}
          {isPending && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <DispositionButton
                icon={RotateCcw}
                label="Restock"
                description="Sellable"
                tone="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                disabled={acting}
                onClick={() => onDecide(ret, 'restock', notes)}
              />
              <DispositionButton
                icon={Ban}
                label="Damaged"
                description="Not sellable"
                tone="border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                disabled={acting}
                onClick={() => onDecide(ret, 'damaged', notes)}
              />
              <DispositionButton
                icon={Scissors}
                label="Scrap"
                description="Discard"
                tone="border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200"
                disabled={acting}
                onClick={() => onDecide(ret, 'scrap', notes)}
              />
              <DispositionButton
                icon={Truck}
                label="Vendor"
                description="Warranty claim"
                tone="border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
                disabled={acting}
                onClick={() => onDecide(ret, 'vendor_return', notes)}
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function SummaryCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/30 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate font-semibold text-sm tabular-nums">{value}</p>
    </div>
  )
}

function DispositionButton({
  icon: Icon,
  label,
  description,
  tone,
  disabled,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  description: string
  tone: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex flex-col items-center gap-1 rounded-md border px-3 py-3 text-center transition-colors disabled:opacity-50',
        tone,
      )}
    >
      <Icon className="h-5 w-5" />
      <span className="text-sm font-medium">{label}</span>
      <span className="text-[10px] opacity-80">{description}</span>
    </button>
  )
}
