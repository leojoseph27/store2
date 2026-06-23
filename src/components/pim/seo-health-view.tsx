'use client'

// SEO Health view — third tab of Catalog Health.
//
// Pulls the first 100 products and computes SEO field coverage (slug, meta
// title, meta description, keywords, og:image, canonical URL) plus a "Critical
// Issues" table of products missing the most important fields.

import { useEffect, useMemo, useState, type ComponentType } from 'react'
import {
  ShieldCheck,
  Search,
  Link2,
  Type,
  FileText,
  Image as ImageIcon,
  Globe,
  PartyPopper,
  AlertCircle,
  RefreshCw,
  Pencil,
  TrendingUp,
  type LucideProps,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { Product } from '@/lib/types'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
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

interface FieldDef {
  key: keyof Product
  label: string
  icon: ComponentType<LucideProps>
  tone: string
  critical?: boolean
}

const FIELDS: FieldDef[] = [
  { key: 'slug', label: 'URL Slug', icon: Link2, tone: 'text-emerald-600', critical: true },
  { key: 'metaTitle', label: 'Meta Title', icon: Type, tone: 'text-sky-600', critical: true },
  { key: 'metaDescription', label: 'Meta Description', icon: FileText, tone: 'text-amber-600', critical: true },
  { key: 'keywords', label: 'Keywords', icon: Search, tone: 'text-violet-600' },
  { key: 'ogImage', label: 'OG Image', icon: ImageIcon, tone: 'text-rose-600' },
  { key: 'canonicalUrl', label: 'Canonical URL', icon: Globe, tone: 'text-teal-600' },
]

interface UiState {
  loading: boolean
  error: string | null
  products: Product[]
}

export function SeoHealthView() {
  const [state, setState] = useState<UiState>({
    loading: true,
    error: null,
    products: [],
  })

  const loadData = async () => {
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const list = await api.listProducts({ page: 1, pageSize: 100, sortBy: 'updatedAt', sortDir: 'desc' })
      setState({ loading: false, error: null, products: list.data ?? [] })
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Failed to load SEO data'
      setState((s) => ({ ...s, loading: false, error: msg }))
      toast.error(msg)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [])

  const computed = useMemo(() => {
    const total = state.products.length
    const coverage = FIELDS.map((f) => {
      const filled = state.products.filter((p) => {
        const v = p[f.key]
        return typeof v === 'string' ? v.trim().length > 0 : !!v
      }).length
      const pct = total > 0 ? Math.round((filled / total) * 100) : 0
      return { ...f, filled, total, pct }
    })

    // SEO score = average of the 6 field coverages.
    const score =
      coverage.length > 0
        ? Math.round(coverage.reduce((sum, c) => sum + c.pct, 0) / coverage.length)
        : 0

    const withSlugs = coverage.find((c) => c.key === 'slug')?.filled ?? 0
    const missingMetaTitle = (coverage.find((c) => c.key === 'metaTitle')?.total ?? 0) - (coverage.find((c) => c.key === 'metaTitle')?.filled ?? 0)
    const missingMetaDesc = (coverage.find((c) => c.key === 'metaDescription')?.total ?? 0) - (coverage.find((c) => c.key === 'metaDescription')?.filled ?? 0)

    // Critical issues: products missing slug, metaTitle, OR metaDescription,
    // ranked by how many of those 3 they're missing (desc) then by name.
    const critical = state.products
      .map((p) => {
        let missing = 0
        const missingList: string[] = []
        for (const f of FIELDS.filter((x) => x.critical)) {
          const v = p[f.key]
          const has = typeof v === 'string' ? v.trim().length > 0 : !!v
          if (!has) {
            missing++
            missingList.push(f.label)
          }
        }
        return { product: p, missing, missingList }
      })
      .filter((x) => x.missing > 0)
      .sort((a, b) => b.missing - a.missing || a.product.productName.localeCompare(b.product.productName))
      .slice(0, 15)

    return { total, coverage, score, withSlugs, missingMetaTitle, missingMetaDesc, critical }
  }, [state.products])

  if (state.loading) {
    return <SeoSkeleton />
  }

  if (state.error && state.products.length === 0) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Couldn&apos;t load SEO data</AlertTitle>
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
    )
  }

  const { total, coverage, score, withSlugs, missingMetaTitle, missingMetaDesc, critical } = computed

  return (
    <div className="space-y-5">
      {/* 4 stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="SEO Score" value={`${score}%`} icon={TrendingUp} tone="emerald" />
        <StatCard label="With Slugs" value={String(withSlugs)} icon={Link2} tone="sky" />
        <StatCard label="Missing Meta Titles" value={String(missingMetaTitle)} icon={Type} tone="amber" />
        <StatCard label="Missing Meta Descriptions" value={String(missingMetaDesc)} icon={FileText} tone="rose" />
      </div>

      {/* Coverage card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            SEO Field Coverage
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {total === 0 ? (
            <p className="text-sm text-muted-foreground">No products to analyse.</p>
          ) : (
            coverage.map((c) => {
              const Icon = c.icon
              const barTone =
                c.pct >= 80
                  ? 'bg-emerald-500'
                  : c.pct >= 50
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
              const textTone =
                c.pct >= 80
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : c.pct >= 50
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-rose-700 dark:text-rose-300'
              return (
                <div key={c.key as string} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Icon className={cn('h-4 w-4', c.tone)} />
                      <span className="font-medium">{c.label}</span>
                      {c.critical && (
                        <Badge variant="outline" className="border-rose-200 bg-rose-50 text-[9px] text-rose-700">
                          CRITICAL
                        </Badge>
                      )}
                    </div>
                    <span className={cn('font-semibold tabular-nums', textTone)}>
                      {c.filled}/{c.total} <span className="text-xs">({c.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full transition-all', barTone)}
                      style={{ width: `${c.pct}%` }}
                    />
                  </div>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {/* Critical issues table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertCircle className="h-4 w-4 text-rose-600" />
            Critical Issues — Missing Slug / Meta Title / Meta Description
          </CardTitle>
        </CardHeader>
        <CardContent>
          {critical.length === 0 ? (
            <EmptyCelebration />
          ) : (
            <div className="max-h-[480px] overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0">
                  <TableRow className="bg-muted/60">
                    <TableHead className="w-16">Image</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead className="w-64">Missing Fields</TableHead>
                    <TableHead className="w-24 text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {critical.map(({ product, missingList }) => (
                    <CriticalRow key={product.id} product={product} missingList={missingList} />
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

function CriticalRow({ product, missingList }: { product: Product; missingList: string[] }) {
  const openEditor = useApp((s) => s.openEditor)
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
        {product.slug && (
          <p className="text-[11px] text-muted-foreground">/{product.slug}</p>
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {missingList.map((m) => (
            <Badge
              key={m}
              variant="outline"
              className="border-rose-200 bg-rose-50 text-[10px] text-rose-700"
            >
              {m}
            </Badge>
          ))}
        </div>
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

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string
  value: string
  icon: ComponentType<LucideProps>
  tone: 'emerald' | 'sky' | 'amber' | 'rose'
}) {
  const tones: Record<string, string> = {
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
          SEO is looking great!
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Every product has a slug, meta title, and meta description. Well done.
        </p>
      </div>
    </div>
  )
}

function SeoSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  )
}

export default SeoHealthView
