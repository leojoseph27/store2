'use client'

// Data Quality view — second tab of Catalog Health.
//
// Combines the review-stats endpoint (aggregate counters) with a fresh pull of
// the first 100 products so we can compute completion-score buckets, surface
// the top issues, and list the worst-scoring products with a quick Edit link.

import { useEffect, useMemo, useState, type ComponentType } from 'react'
import {
  HeartPulse,
  TrendingUp,
  ClipboardCheck,
  ImageIcon,
  Languages,
  ListChecks,
  FolderTree,
  Tags,
  FileText,
  Package,
  PartyPopper,
  AlertCircle,
  RefreshCw,
  Pencil,
  Loader2,
  type LucideProps,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { Product, ReviewStats } from '@/lib/types'
import { computeCompletion } from '@/lib/completion'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
import { cn } from '@/lib/utils'

interface BucketDef {
  id: string
  label: string
  min: number
  max: number
  tone: string
  bar: string
}

const BUCKETS: BucketDef[] = [
  { id: 'excellent', label: 'Excellent', min: 90, max: 100, tone: 'text-emerald-700 dark:text-emerald-300', bar: 'bg-emerald-500' },
  { id: 'good', label: 'Good', min: 70, max: 89, tone: 'text-sky-700 dark:text-sky-300', bar: 'bg-sky-500' },
  { id: 'fair', label: 'Fair', min: 50, max: 69, tone: 'text-amber-700 dark:text-amber-300', bar: 'bg-amber-500' },
  { id: 'poor', label: 'Poor', min: 0, max: 49, tone: 'text-rose-700 dark:text-rose-300', bar: 'bg-rose-500' },
]

interface IssueDef {
  id: string
  label: string
  icon: ComponentType<LucideProps>
  reviewFilter: string
  tone: string
}

const ISSUES: IssueDef[] = [
  { id: 'images', label: 'Missing Images', icon: ImageIcon, reviewFilter: 'missing-images', tone: 'text-rose-600' },
  { id: 'arabic', label: 'Missing Arabic Content', icon: Languages, reviewFilter: 'missing-arabic', tone: 'text-amber-600' },
  { id: 'features', label: 'Missing Features', icon: ListChecks, reviewFilter: 'missing-features', tone: 'text-sky-600' },
  { id: 'specs', label: 'Missing Specifications', icon: ListChecks, reviewFilter: 'missing-specs', tone: 'text-sky-600' },
  { id: 'dept', label: 'Missing Department', icon: FolderTree, reviewFilter: 'missing-dept', tone: 'text-violet-600' },
  { id: 'cat', label: 'Missing Category', icon: Tags, reviewFilter: 'missing-cat', tone: 'text-teal-600' },
]

interface UiState {
  loading: boolean
  error: string | null
  stats: ReviewStats | null
  products: Product[]
}

export function DataQualityView() {
  const [state, setState] = useState<UiState>({
    loading: true,
    error: null,
    stats: null,
    products: [],
  })

  const loadData = async () => {
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const [stats, list] = await Promise.all([
        api.reviewStats(),
        api.listProducts({ page: 1, pageSize: 100, sortBy: 'updatedAt', sortDir: 'desc' }),
      ])
      setState({ loading: false, error: null, stats, products: list.data ?? [] })
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Failed to load data quality metrics'
      setState((s) => ({ ...s, loading: false, error: msg }))
      toast.error(msg)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [])

  const computed = useMemo(() => {
    const scored = state.products.map((p) => ({
      product: p,
      completion: computeCompletion(p),
    }))
    const buckets = BUCKETS.map((b) => ({
      ...b,
      count: scored.filter((s) => s.completion.score >= b.min && s.completion.score <= b.max).length,
    }))
    const worst = [...scored]
      .sort((a, b) => a.completion.score - b.completion.score)
      .slice(0, 10)
    return { scored, buckets, worst }
  }, [state.products])

  if (state.loading) {
    return <DataQualitySkeleton />
  }

  if (state.error && state.products.length === 0) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Couldn&apos;t load data quality</AlertTitle>
          <AlertDescription>
            {state.error}
            <div className="mt-3">
              <Button size="sm" variant="outline" onClick={loadData} className="gap-1.5">
                <RefreshCw className="h-3.5 w-3.5" />
                Try again
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  const total = state.products.length
  const avgScore = state.stats?.averageScore ?? 0
  const needsReview =
    (state.stats?.missingDescription ?? 0) +
    (state.stats?.missingImages ?? 0) +
    (state.stats?.missingArabic ?? 0) > 0
      ? Math.max(
          state.stats?.missingImages ?? 0,
          state.stats?.missingArabic ?? 0,
          state.stats?.missingDescription ?? 0,
        )
      : 0
  const missingImages = state.stats?.missingImages ?? 0
  const missingArabic = state.stats?.missingArabic ?? 0

  return (
    <div className="space-y-5">
      {/* 4 stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Avg Completion"
          value={`${avgScore}%`}
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard
          label="Need Review"
          value={String(needsReview)}
          icon={ClipboardCheck}
          tone="amber"
        />
        <StatCard
          label="Missing Images"
          value={String(missingImages)}
          icon={ImageIcon}
          tone="rose"
        />
        <StatCard
          label="Missing Arabic"
          value={String(missingArabic)}
          icon={Languages}
          tone="violet"
        />
      </div>

      {/* Quality distribution + Top issues */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HeartPulse className="h-4 w-4 text-emerald-600" />
              Quality Distribution
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {total === 0 ? (
              <p className="text-sm text-muted-foreground">No products to analyse.</p>
            ) : (
              BUCKETS.map((b) => {
                const count = computed.buckets.find((x) => x.id === b.id)?.count ?? 0
                const pct = total > 0 ? Math.round((count / total) * 100) : 0
                return (
                  <div key={b.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className={cn('font-medium', b.tone)}>{b.label}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {count} <span className="text-xs">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn('h-full rounded-full transition-all', b.bar)}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {b.min}–{b.max}% completion
                    </p>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheck className="h-4 w-4 text-amber-600" />
              Top Issues
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {ISSUES.map((issue) => {
              const Icon = issue.icon
              const count = issueCount(issue.id, state.stats)
              return (
                <div
                  key={issue.id}
                  className="flex items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={cn('h-4 w-4', issue.tone)} />
                    <div>
                      <p className="text-sm font-medium">{issue.label}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {count} product{count === 1 ? '' : 's'} affected
                      </p>
                    </div>
                  </div>
                  <ViewProductsButton filter={issue.reviewFilter} count={count} />
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      {/* Worst products table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-rose-600" />
            Worst Products — Lowest Completion
          </CardTitle>
        </CardHeader>
        <CardContent>
          {total === 0 ? (
            <EmptyCelebration />
          ) : (
            <div className="max-h-[480px] overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0">
                  <TableRow className="bg-muted/60">
                    <TableHead className="w-16">Image</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead className="w-32">Score</TableHead>
                    <TableHead className="w-64">Missing Fields</TableHead>
                    <TableHead className="w-24 text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {computed.worst.map(({ product, completion }) => (
                    <WorstProductRow key={product.id} product={product} completion={completion} />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

interface WorstProductRowProps {
  product: Product
  completion: ReturnType<typeof computeCompletion>
}

function WorstProductRow({ product, completion }: WorstProductRowProps) {
  const openEditor = useApp((s) => s.openEditor)
  const tone =
    completion.score >= 90
      ? 'text-emerald-600'
      : completion.score >= 70
        ? 'text-sky-600'
        : completion.score >= 50
          ? 'text-amber-600'
          : 'text-rose-600'
  return (
    <TableRow>
      <TableCell>
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {product.primaryImageUrl ? (
            <img src={product.primaryImageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </TableCell>
      <TableCell>
        <button
          className="block max-w-xs truncate text-left font-medium hover:underline"
          onClick={() => openEditor(product.id)}
          title={product.productName}
        >
          {product.productName}
        </button>
        {product.ndNumber && (
          <p className="text-[11px] text-muted-foreground">ND: {product.ndNumber}</p>
        )}
      </TableCell>
      <TableCell>
        <span className={cn('text-lg font-bold tabular-nums', tone)}>{completion.score}%</span>
      </TableCell>
      <TableCell>
        {completion.missingFields.length === 0 ? (
          <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
            Complete
          </Badge>
        ) : (
          <div className="flex flex-wrap gap-1">
            {completion.missingFields.slice(0, 3).map((f) => (
              <Badge
                key={f.key}
                variant="outline"
                className="border-rose-200 bg-rose-50 text-[10px] text-rose-700"
              >
                {f.label}
              </Badge>
            ))}
            {completion.missingFields.length > 3 && (
              <span className="text-[11px] text-muted-foreground">
                +{completion.missingFields.length - 3} more
              </span>
            )}
          </div>
        )}
      </TableCell>
      <TableCell className="text-right">
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openEditor(product.id)}>
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
      </TableCell>
    </TableRow>
  )
}

function ViewProductsButton({ filter, count }: { filter: string; count: number }) {
  const store = useApp() as unknown as {
    setView?: (v: string) => void
    setListQuery?: (patch: Record<string, unknown>) => void
  }
  const go = () => {
    store.setListQuery?.({ reviewFilter: filter, page: 1 })
    store.setView?.('products')
  }
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={go}
      disabled={count === 0}
      className="gap-1.5"
    >
      View products
    </Button>
  )
}

function issueCount(id: string, stats: ReviewStats | null): number {
  if (!stats) return 0
  switch (id) {
    case 'images':
      return stats.missingImages
    case 'arabic':
      return stats.missingArabic
    case 'features':
      return stats.missingFeatures
    case 'specs':
      return stats.missingSpecs
    case 'dept':
      return stats.missingDepartment
    case 'cat':
      return stats.missingCategory
    default:
      return 0
  }
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string
  value: string
  icon: ComponentType<LucideProps>
  tone: 'emerald' | 'amber' | 'rose' | 'violet'
}) {
  const tones: Record<string, string> = {
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-400',
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-md', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="break-all text-xl font-semibold tabular-nums leading-tight">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function EmptyCelebration() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
        <PartyPopper className="h-7 w-7" />
      </div>
      <div>
        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          All products are in great shape!
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          No low-completion products found. Your catalogue is well enriched.
        </p>
      </div>
    </div>
  )
}

function DataQualitySkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  )
}

export default DataQualityView
