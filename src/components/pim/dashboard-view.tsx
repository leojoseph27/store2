'use client'

import { useEffect, useState } from 'react'
import {
  Package,
  Warehouse,
  AlertTriangle,
  ImageIcon,
  Clock,
  ArrowRight,
  TrendingUp,
  FileText,
  FolderTree,
  ChevronRight,
} from 'lucide-react'
import { api } from '@/lib/api-client'
import type { ProductStats } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useApp } from '@/lib/store'
import { formatNumber, formatPrice, formatRelative } from '@/lib/format'

interface StatDef {
  key: keyof ProductStats
  label: string
  icon: React.ComponentType<{ className?: string }>
  format: (v: number | string | null) => string
  accent: string
}

const STATS: StatDef[] = [
  {
    key: 'totalProducts',
    label: 'Total Products',
    icon: Package,
    format: (v) => formatNumber(v as number),
    accent: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
  },
  {
    key: 'totalStock',
    label: 'Warehouse Stock',
    icon: Warehouse,
    format: (v) => formatNumber(v as number),
    accent: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
  },
  {
    key: 'lowStock',
    label: 'Low Stock (≤10)',
    icon: AlertTriangle,
    format: (v) => formatNumber(v as number),
    accent: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
  },
  {
    key: 'withImages',
    label: 'With Images',
    icon: ImageIcon,
    format: (v) => formatNumber(v as number),
    accent: 'bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-400',
  },
  {
    key: 'missingContent',
    label: 'Missing Content',
    icon: FileText,
    format: (v) => formatNumber(v as number),
    accent: 'bg-orange-50 text-orange-600 dark:bg-orange-950 dark:text-orange-400',
  },
]

export function DashboardView() {
  const [stats, setStats] = useState<ProductStats | null>(null)
  const [loading, setLoading] = useState(true)
  const setView = useApp((s) => s.setView)
  const listVersion = useApp((s) => s.listVersion)

  useEffect(() => {
    let active = true
    // setLoading(true) would trigger a cascading render; instead we only flip
    // loading to false once data arrives, and use a ref-less guard so the
    // very first paint shows the skeletons via the initial state.
    api
      .stats()
      .then((s) => {
        if (!active) return
        setStats(s)
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [listVersion])

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
        {STATS.map((s) => {
          const Icon = s.icon
          return (
            <Card key={s.key} className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">{s.label}</CardTitle>
                <div className={`flex h-8 w-8 items-center justify-center rounded-md ${s.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-7 w-20" />
                ) : (
                  <p className="text-2xl font-semibold tabular-nums">
                    {s.format(stats ? stats[s.key] : null)}
                  </p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
              Stock breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : (
              <StockBars
                showroom={stats?.showroomStock ?? 0}
                basement={stats?.basementStock ?? 0}
                total={stats?.totalStock ?? 1}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-muted-foreground" />
              Last import
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <Skeleton className="h-6 w-32" />
            ) : (
              <p className="text-sm text-muted-foreground">{formatRelative(stats?.lastImportAt)}</p>
            )}
            <div className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-between"
                onClick={() => setView('import')}
              >
                Import from Excel
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="w-full justify-between"
                onClick={() => setView('products')}
              >
                Manage products
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Per-department inventory segregation */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FolderTree className="h-4 w-4 text-muted-foreground" />
            Inventory by Department → Category
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full" />
              ))}
            </div>
          ) : stats && stats.departments.length > 0 ? (
            <div className="space-y-4">
              {stats.departments.map((dept) => (
                <DepartmentBlock key={dept.id} dept={dept} />
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No departments configured yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function DepartmentBlock({
  dept,
}: {
  dept: ProductStats['departments'][number]
}) {
  const setView = useApp((s) => s.setView)
  const setListQuery = useApp((s) => s.setListQuery)
  const [expanded, setExpanded] = useState(true)

  return (
    <div className="rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="text-muted-foreground hover:text-foreground"
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            <ChevronRight className={`h-4 w-4 transition-transform ${expanded ? 'rotate-90' : ''}`} />
          </button>
          <span className="font-semibold">{dept.name}</span>
          <span className="text-xs text-muted-foreground">
            {formatNumber(dept.productCount)} products · {formatNumber(dept.totalStock)} in stock
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              setListQuery({ departmentId: dept.id, categoryId: undefined, page: 1 })
              setView('products')
            }}
          >
            View products
          </Button>
        </div>
      </div>
      {expanded && (
        <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {dept.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setListQuery({ departmentId: dept.id, categoryId: cat.id, page: 1 })
                setView('products')
              }}
              className="flex flex-col rounded-md border bg-card p-3 text-left transition-colors hover:bg-muted/40"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{cat.name}</span>
                <span className="text-xs text-muted-foreground">
                  {formatNumber(cat.productCount)} products
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>{formatNumber(cat.totalStock)} stock</span>
                <span>{formatPrice(cat.stockValue)} value</span>
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                avg {formatPrice(cat.avgPrice)}
                {cat.lastUpdated && ` · updated ${formatRelative(cat.lastUpdated)}`}
              </div>
            </button>
          ))}
          {dept.categories.length === 0 && (
            <p className="col-span-full py-4 text-center text-xs text-muted-foreground">
              No categories in this department.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function StockBars({ showroom, basement, total }: { showroom: number; basement: number; total: number }) {
  const bars = [
    { label: 'Shuwaikh Showroom', value: showroom, color: 'bg-emerald-500' },
    { label: 'Shuwaikh Basement', value: basement, color: 'bg-sky-500' },
  ]
  return (
    <div className="space-y-4">
      {bars.map((b) => {
        const pct = total > 0 ? Math.round((b.value / total) * 100) : 0
        return (
          <div key={b.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{b.label}</span>
              <span className="font-medium tabular-nums">
                {formatNumber(b.value)} · {pct}%
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${b.color}`} style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
