'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  Database,
  HardDrive,
  Clock,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldCheck,
  Package,
  Boxes,
  TrendingUp,
  CircleDot,
} from 'lucide-react'
import { formatNumber, formatPrice, formatRelative } from '@/lib/format'
import { CurrencyValue } from '@/components/pim/currency-value'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Progress } from '@/components/ui/progress'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { ValuationView } from './valuation-view'

interface HealthResponse {
  status: string
  timestamp: string
  uptime?: string
  database: {
    status: string
    latencyMs: number
    stats: { users: number; products: number }
    error?: string
  }
  storage: {
    status: string
    uploads: { files: number; sizeBytes: number }
    exports: { files: number; sizeBytes: number }
    error?: string
  }
}

interface ReviewStatsResponse {
  totalProducts: number
  approved: number
  published: number
  missingImages: number
  missingArabic: number
  missingFeatures: number
  missingSpecs: number
  missingCategory: number
  missingDepartment: number
  missingDescription: number
  averageScore: number
  byStatus: { status: string; count: number }[]
}

interface InventoryDashboardResponse {
  totalValue: number
  totalUnits: number
  byWarehouse: { id: string; name: string; code: string; units: number; value: number }[]
  lowStockCount: number
  outOfStockCount: number
  pendingPOs: number
  pendingTransfers: number
}

interface CombinedData {
  health: HealthResponse
  review: ReviewStatsResponse
  inventory: InventoryDashboardResponse
}

/** Convert a byte count to a human-readable label. */
function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`
}

/** Parse an uptime string like "12345s" into a friendly "1d 2h 3m" label. */
function formatUptime(raw?: string): string {
  if (!raw) return '—'
  const m = raw.match(/^(\d+)s$/)
  const totalSec = m ? parseInt(m[1], 10) : parseInt(raw, 10)
  if (Number.isNaN(totalSec)) return raw
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const parts: string[] = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`)
  return parts.join(' ')
}

function latencyTone(ms: number): 'emerald' | 'amber' | 'rose' {
  if (ms <= 50) return 'emerald'
  if (ms <= 200) return 'amber'
  return 'rose'
}

function statusBadge(status: string) {
  if (status === 'ok') {
    return (
      <Badge className="border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        OK
      </Badge>
    )
  }
  if (status === 'degraded') {
    return (
      <Badge className="border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
        <AlertTriangle className="h-3 w-3" />
        Degraded
      </Badge>
    )
  }
  return (
    <Badge className="border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
      <XCircle className="h-3 w-3" />
      Error
    </Badge>
  )
}

const toneMap: Record<string, string> = {
  emerald: 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/20',
  amber: 'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20',
  rose: 'border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20',
  sky: 'border-sky-200 bg-sky-50 dark:border-sky-900/50 dark:bg-sky-950/20',
  violet: 'border-violet-200 bg-violet-50 dark:border-violet-900/50 dark:bg-violet-950/20',
}

const iconTone: Record<string, string> = {
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  rose: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  violet: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
}

export function SystemMonitorView() {
  const [data, setData] = useState<CombinedData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const fetchingRef = useRef(false)

  const loadAll = useCallback(async () => {
    if (fetchingRef.current) return
    fetchingRef.current = true
    try {
      const [h, r, inv] = await Promise.all([
        fetch('/api/health', { cache: 'no-store' }),
        fetch('/api/products/review-stats', { cache: 'no-store' }),
        fetch('/api/inventory/dashboard', { cache: 'no-store' }),
      ])
      if (!h.ok || !r.ok || !inv.ok) {
        throw new Error(
          `Failed to load system data (${h.status}/${r.status}/${inv.status})`,
        )
      }
      const [health, review, inventory] = await Promise.all([
        h.json(),
        r.json(),
        inv.json(),
      ])
      setData({ health, review, inventory })
      setError(null)
      setLastUpdated(new Date())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load system health')
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Auto-refresh every 10 seconds.
  useEffect(() => {
    if (!autoRefresh) return
    const t = setInterval(() => {
      loadAll()
    }, 10_000)
    return () => clearInterval(t)
  }, [autoRefresh, loadAll])

  const totalStorageBytes =
    (data?.health.storage.uploads.sizeBytes ?? 0) +
    (data?.health.storage.exports.sizeBytes ?? 0)
  const uploadsPct =
    totalStorageBytes > 0
      ? ((data?.health.storage.uploads.sizeBytes ?? 0) / totalStorageBytes) * 100
      : 0
  const exportsPct =
    totalStorageBytes > 0
      ? ((data?.health.storage.exports.sizeBytes ?? 0) / totalStorageBytes) * 100
      : 0

  const needsReviewCount = data
    ? data.review.totalProducts - data.review.approved - data.review.published
    : 0

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">System Monitor</h1>
            <p className="text-sm text-muted-foreground">
              Real-time health of the database, storage and catalog.
            </p>
          </div>
          <Badge className="ml-2 border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            <span className="relative mr-1.5 flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-xs text-muted-foreground">
              Updated {formatRelative(lastUpdated)}
            </span>
          )}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Auto-refresh</span>
            <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
          </div>
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Couldn’t load system data</AlertTitle>
          <AlertDescription>
            {error}
            <div className="mt-2">
              <Button size="sm" variant="outline" onClick={loadAll}>
                Try again
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* 4 stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Overall Status"
          loading={loading}
          icon={Activity}
          iconTone="sky"
          value={
            data ? (
              <span className="capitalize">{data.health.status}</span>
            ) : null
          }
          badge={data ? statusBadge(data.health.status) : null}
          className={data ? toneMap[data.health.status === 'ok' ? 'emerald' : data.health.status === 'degraded' ? 'amber' : 'rose'] : ''}
        />
        <StatCard
          label="DB Latency"
          loading={loading}
          icon={Database}
          iconTone={data ? latencyTone(data.health.database.latencyMs) : 'sky'}
          value={
            data ? (
              <span>
                {data.health.database.latencyMs}
                <span className="ml-1 text-base font-normal text-muted-foreground">ms</span>
              </span>
            ) : null
          }
          className={data ? toneMap[latencyTone(data.health.database.latencyMs)] : ''}
        />
        <StatCard
          label="Storage Used"
          loading={loading}
          icon={HardDrive}
          iconTone="violet"
          value={data ? formatBytes(totalStorageBytes) : null}
          className={data ? toneMap.violet : ''}
        />
        <StatCard
          label="Uptime"
          loading={loading}
          icon={Clock}
          iconTone="emerald"
          value={data ? formatUptime(data.health.uptime) : null}
          className={data ? toneMap.emerald : ''}
        />
      </div>

      {/* 3-col grid: Database / Storage / Services */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4 text-muted-foreground" />
              Database
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : data ? (
              <>
                <Row label="Status" value={statusBadge(data.health.database.status)} />
                <Row label="Latency" value={`${data.health.database.latencyMs} ms`} />
                <Row label="Users" value={formatNumber(data.health.database.stats.users)} />
                <Row label="Products" value={formatNumber(data.health.database.stats.products)} />
                <Row label="Uptime" value={formatUptime(data.health.uptime)} />
              </>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HardDrive className="h-4 w-4 text-muted-foreground" />
              Storage
            </CardTitle>
            <CardDescription>Disk usage of uploads and exports.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {loading ? (
              <Skeleton className="h-32 w-full" />
            ) : data ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Uploads</span>
                    <span className="font-medium tabular-nums">
                      {formatBytes(data.health.storage.uploads.sizeBytes)} ·{' '}
                      {formatNumber(data.health.storage.uploads.files)} files
                    </span>
                  </div>
                  <Progress value={uploadsPct} className="h-2" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Exports</span>
                    <span className="font-medium tabular-nums">
                      {formatBytes(data.health.storage.exports.sizeBytes)} ·{' '}
                      {formatNumber(data.health.storage.exports.files)} files
                    </span>
                  </div>
                  <Progress value={exportsPct} className="h-2" />
                </div>
                <div className="flex items-center justify-between border-t pt-3">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-semibold tabular-nums">
                    {formatBytes(totalStorageBytes)}
                  </span>
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleDot className="h-4 w-4 text-muted-foreground" />
              Services
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {loading ? (
              <Skeleton className="h-32 w-full" />
            ) : data ? (
              <>
                <ServiceRow
                  label="Database"
                  ok={data.health.database.status === 'ok'}
                />
                <ServiceRow
                  label="Storage (uploads)"
                  ok={data.health.storage.status === 'ok'}
                />
                <ServiceRow
                  label="Storage (exports)"
                  ok={data.health.storage.status === 'ok'}
                />
                <ServiceRow
                  label="Inventory API"
                  ok={!!data.inventory}
                />
                <ServiceRow
                  label="Review stats API"
                  ok={!!data.review}
                />
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Catalog Overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-4 w-4 text-muted-foreground" />
            Catalog Overview
          </CardTitle>
          <CardDescription>Product review and publishing pipeline.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : data ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MiniStat
                icon={Package}
                tone="sky"
                label="Total Products"
                value={formatNumber(data.review.totalProducts)}
              />
              <MiniStat
                icon={ShieldCheck}
                tone="emerald"
                label="Approved"
                value={formatNumber(data.review.approved)}
              />
              <MiniStat
                icon={CheckCircle2}
                tone="emerald"
                label="Published"
                value={formatNumber(data.review.published)}
              />
              <MiniStat
                icon={AlertTriangle}
                tone="amber"
                label="Needs Review"
                value={formatNumber(Math.max(0, needsReviewCount))}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Inventory Value */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Boxes className="h-4 w-4 text-muted-foreground" />
            Inventory Value
          </CardTitle>
          <CardDescription>Stock on hand across all warehouses.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : data ? (
            <div className="grid grid-cols-2 gap-3">
              <MiniStat
                icon={TrendingUp}
                tone="emerald"
                label="Total Value"
                value={<CurrencyValue value={data.inventory.totalValue} variant="kpi" />}
              />
              <MiniStat
                icon={Boxes}
                tone="sky"
                label="Total Units"
                value={formatNumber(data.inventory.totalUnits)}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Inventory Valuation report (embedded) */}
      <ValuationView />
    </div>
  )
}

interface StatCardProps {
  label: string
  value: React.ReactNode
  badge?: React.ReactNode
  loading?: boolean
  icon: React.ComponentType<{ className?: string }>
  iconTone: 'emerald' | 'amber' | 'rose' | 'sky' | 'violet'
  className?: string
}

function StatCard({
  label,
  value,
  badge,
  loading,
  icon: Icon,
  iconTone: it,
  className,
}: StatCardProps) {
  return (
    <Card className={cn('transition-colors', className)}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <div
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-lg',
              iconTone[it],
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2">
          {loading ? (
            <Skeleton className="h-7 w-24" />
          ) : (
            <p className="text-2xl font-bold tracking-tight">{value ?? '—'}</p>
          )}
          {badge}
        </div>
      </CardContent>
    </Card>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

function ServiceRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
      <span className="font-medium">{label}</span>
      {ok ? (
        <Badge className="border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          Operational
        </Badge>
      ) : (
        <Badge className="border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          <XCircle className="h-3 w-3" />
          Down
        </Badge>
      )}
    </div>
  )
}

interface MiniStatProps {
  icon: React.ComponentType<{ className?: string }>
  tone: 'emerald' | 'amber' | 'rose' | 'sky' | 'violet'
  label: string
  value: React.ReactNode
}

function MiniStat({ icon: Icon, tone, label, value }: MiniStatProps) {
  return (
    <div
      className={cn(
        'relative min-w-0 rounded-lg border p-3 [container-type:inline-size]',
        toneMap[tone],
      )}
    >
      <div className="flex items-center gap-2">
        <div
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
            iconTone[tone],
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
      </div>
      <div className="mt-2 min-w-0">
        {typeof value === 'string' ? (
          <p className="text-xl font-bold tabular-nums">{value}</p>
        ) : (
          value
        )}
      </div>
    </div>
  )
}
