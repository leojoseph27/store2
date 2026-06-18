'use client'

import { useEffect, useState } from 'react'
import {
  Activity, Database, HardDrive, Users, ShieldCheck, AlertCircle, CheckCircle2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatRelative, formatNumber, formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'

interface HealthResponse {
  status: string
  timestamp: string
  uptime: string | undefined
  database: { status: string; latencyMs: number; stats: { users: number; products: number } }
  storage: { status: string; uploads: { files: number; sizeBytes: number }; exports: { files: number; sizeBytes: number } }
}

interface ReviewStatsResponse {
  totalProducts: number
  approved: number
  published: number
}

export function ProductionDashboard() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [review, setReview] = useState<ReviewStatsResponse | null>(null)
  const [userCount, setUserCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/health').then((r) => r.json()),
      fetch('/api/products/review-stats').then((r) => r.json()),
      fetch('/api/users').then((r) => r.json()).catch(() => ({ data: [] })),
    ])
      .then(([h, rs, u]) => {
        setHealth(h)
        setReview(rs)
        setUserCount(u.data?.length ?? 0)
      })
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* System health */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="System Status"
          value={loading ? null : health?.status ?? '—'}
          icon={Activity}
          tone={health?.status === 'ok' ? 'emerald' : health?.status === 'degraded' ? 'amber' : 'rose'}
          loading={loading}
        />
        <MetricCard
          label="Database Latency"
          value={loading ? null : health ? `${health.database.latencyMs}ms` : '—'}
          icon={Database}
          tone="sky"
          loading={loading}
        />
        <MetricCard
          label="Active Users"
          value={loading ? null : userCount}
          icon={Users}
          tone="violet"
          loading={loading}
        />
        <MetricCard
          label="Published Products"
          value={loading ? null : review?.published}
          icon={ShieldCheck}
          tone="emerald"
          loading={loading}
        />
      </div>

      {/* Detailed health */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4 text-muted-foreground" />
              Database
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {loading ? (
              <Skeleton className="h-16 w-full" />
            ) : health ? (
              <>
                <Row label="Status" value={<StatusBadge status={health.database.status} />} />
                <Row label="Latency" value={`${health.database.latencyMs} ms`} />
                <Row label="Users" value={formatNumber(health.database.stats.users)} />
                <Row label="Products" value={formatNumber(health.database.stats.products)} />
                <Row label="Uptime" value={health.uptime ?? '—'} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No data</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HardDrive className="h-4 w-4 text-muted-foreground" />
              Storage
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {loading ? (
              <Skeleton className="h-16 w-full" />
            ) : health ? (
              <>
                <Row label="Upload files" value={formatNumber(health.storage.uploads.files)} />
                <Row label="Upload size" value={formatBytes(health.storage.uploads.sizeBytes)} />
                <Row label="Export files" value={formatNumber(health.storage.exports.files)} />
                <Row label="Export size" value={formatBytes(health.storage.exports.sizeBytes)} />
                <Row
                  label="Total storage"
                  value={formatBytes(health.storage.uploads.sizeBytes + health.storage.exports.sizeBytes)}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No data</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Product status overview */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Catalog Overview</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : review ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <StatBox label="Total Products" value={formatNumber(review.totalProducts)} />
              <StatBox label="Approved" value={formatNumber(review.approved)} tone="emerald" />
              <StatBox label="Published" value={formatNumber(review.published)} tone="violet" />
              <StatBox
                label="Needs Review"
                value={formatNumber(Math.max(0, review.totalProducts - review.approved - review.published))}
                tone="amber"
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
  loading,
}: {
  label: string
  value: string | number | null
  icon: React.ComponentType<{ className?: string }>
  tone: 'emerald' | 'amber' | 'rose' | 'sky' | 'violet'
  loading: boolean
}) {
  const tones: Record<string, string> = {
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-400',
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-md', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          {loading ? (
            <Skeleton className="h-6 w-16" />
          ) : (
            <p className="text-xl font-semibold capitalize tabular-nums leading-tight">{value}</p>
          )}
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

function StatBox({ label, value, tone }: { label: string; value: string; tone?: 'emerald' | 'violet' | 'amber' }) {
  const tones: Record<string, string> = {
    emerald: 'text-emerald-600',
    violet: 'text-violet-600',
    amber: 'text-amber-600',
  }
  return (
    <div className="rounded-md border p-3">
      <p className={cn('text-2xl font-bold tabular-nums', tone ? tones[tone] : '')}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'ok') return <Badge className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-3 w-3" />OK</Badge>
  return <Badge className="gap-1 border-rose-200 bg-rose-50 text-rose-700"><AlertCircle className="h-3 w-3" />Error</Badge>
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}
