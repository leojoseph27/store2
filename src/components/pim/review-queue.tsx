'use client'

import { useEffect, useState, useMemo } from 'react'
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  ImageIcon,
  FileText,
  Languages,
  ListChecks,
  Package,
  FolderTree,
  Tags,
  TrendingUp,
  Loader2,
  Check,
  Archive,
  FolderInput,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type Product, type ReviewStats } from '@/lib/api-client'
import {
  computeCompletion,
  STATUS_LABELS,
  STATUS_COLORS,
  type ProductStatus,
} from '@/lib/completion'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface ReviewFilterDef {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const REVIEW_FILTERS: ReviewFilterDef[] = [
  { id: 'all', label: 'All Products', icon: Package },
  { id: 'needs-review', label: 'Needs Review', icon: ClipboardCheck },
  { id: 'missing-images', label: 'Missing Images', icon: ImageIcon },
  { id: 'missing-desc', label: 'Missing Descriptions', icon: FileText },
  { id: 'missing-arabic', label: 'Missing Arabic Content', icon: Languages },
  { id: 'missing-features', label: 'Missing Features', icon: ListChecks },
  { id: 'missing-specs', label: 'Missing Specifications', icon: ListChecks },
  { id: 'missing-dept', label: 'Missing Department', icon: FolderTree },
  { id: 'missing-cat', label: 'Missing Category', icon: Tags },
  { id: 'low-score', label: 'Low Completion Score', icon: TrendingUp },
]

export function ReviewQueue() {
  const [stats, setStats] = useState<ReviewStats | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [assignOpen, setAssignOpen] = useState<'department' | 'category' | null>(null)
  const [acting, setActing] = useState(false)
  const bumpList = useApp((s) => s.bumpList)

  const pageSize = 24

  const fetchData = async () => {
    setLoading(true)
    try {
      const [statsRes, listRes] = await Promise.all([
        api.reviewStats(),
        api.listProducts({
          page,
          pageSize,
          reviewFilter: filter === 'all' ? undefined : filter,
          status: statusFilter === 'all' ? undefined : statusFilter,
          sortBy: 'updatedAt',
          sortDir: 'desc',
        }),
      ])
      setStats(statsRes)
      setProducts(listRes.data)
      setTotal(listRes.total)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
    setSelected({})
     
  }, [filter, page, statusFilter])

  const selectedIds = Object.keys(selected).filter((k) => selected[k])

  const handleBulkStatus = async (status: ProductStatus) => {
    if (selectedIds.length === 0) return
    setActing(true)
    try {
      const res = await api.bulkSetStatus(selectedIds, status)
      toast.success(`${res.updated} product(s) → ${STATUS_LABELS[status]}`)
      setSelected({})
      fetchData()
      bumpList()
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Action failed'
      toast.error(msg)
    } finally {
      setActing(false)
    }
  }

  const handleApprove = async () => {
    if (selectedIds.length === 0) return
    setActing(true)
    try {
      await api.bulkSetStatus(selectedIds, 'approved')
      toast.success('Selected products approved')
      setSelected({})
      fetchData()
      bumpList()
    } catch (e) {
      // The API returns 422 with blockers when products fail validation.
      const msg = e instanceof ApiError ? e.message : 'Approval failed'
      toast.error(msg)
    } finally {
      setActing(false)
    }
  }

  const handleArchive = () => handleBulkStatus('archived')
  const handleMoveToReview = () => handleBulkStatus('review')

  const allOnPageSelected = products.length > 0 && products.every((p) => selected[p.id])
  const toggleAll = () => {
    if (allOnPageSelected) {
      setSelected({})
    } else {
      const next: Record<string, boolean> = {}
      products.forEach((p) => (next[p.id] = true))
      setSelected(next)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* Stats widgets */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Total Products" value={stats?.totalProducts} loading={loading} icon={Package} tone="slate" />
        <StatCard label="Approved" value={stats?.approved} loading={loading} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Published" value={stats?.published} loading={loading} icon={CheckCircle2} tone="violet" />
        <StatCard label="Avg. Completion" value={stats ? `${stats.averageScore}%` : undefined} loading={loading} icon={TrendingUp} tone="sky" />
        <StatCard label="Missing Images" value={stats?.missingImages} loading={loading} icon={ImageIcon} tone="rose" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MiniStat label="Missing Arabic" value={stats?.missingArabic} loading={loading} />
        <MiniStat label="Missing Features" value={stats?.missingFeatures} loading={loading} />
        <MiniStat label="Missing Specs" value={stats?.missingSpecs} loading={loading} />
        <MiniStat label="Missing Desc" value={stats?.missingDescription} loading={loading} />
        <MiniStat label="Missing Dept" value={stats?.missingDepartment} loading={loading} />
        <MiniStat label="Missing Cat" value={stats?.missingCategory} loading={loading} />
      </div>

      {/* Filter chips + status filter */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {REVIEW_FILTERS.map((f) => {
                const Icon = f.icon
                const active = filter === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setFilter(f.id)
                      setPage(1)
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'hover:bg-muted/60',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {f.label}
                  </button>
                )
              })}
            </div>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(Object.keys(STATUS_LABELS) as ProductStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Bulk actions bar */}
      {selectedIds.length > 0 && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-2 p-3">
            <Badge variant="secondary" className="gap-1">
              {selectedIds.length} selected
            </Badge>
            <Button size="sm" className="gap-1.5" onClick={handleApprove} disabled={acting}>
              {acting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Approve
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={handleMoveToReview} disabled={acting}>
              <ClipboardCheck className="h-3.5 w-3.5" />
              Move to Review
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAssignOpen('department')} disabled={acting}>
              <FolderInput className="h-3.5 w-3.5" />
              Assign Dept
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAssignOpen('category')} disabled={acting}>
              <FolderInput className="h-3.5 w-3.5" />
              Assign Cat
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-destructive hover:text-destructive" onClick={handleArchive} disabled={acting}>
              <Archive className="h-3.5 w-3.5" />
              Archive
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Product grid */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {loading ? 'Loading…' : `${total} product${total === 1 ? '' : 's'}`}
        </p>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={allOnPageSelected} onCheckedChange={toggleAll} />
          Select all on page
        </label>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No products match this filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <ProductReviewCard
              key={p.id}
              product={p}
              selected={!!selected[p.id]}
              onToggle={() =>
                setSelected((s) => {
                  const next = { ...s }
                  if (next[p.id]) delete next[p.id]
                  else next[p.id] = true
                  return next
                })
              }
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > pageSize && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-sm tabular-nums">
            {page} / {Math.ceil(total / pageSize)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page * pageSize >= total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      <AssignDialog
        open={assignOpen}
        onOpenChange={(o) => setAssignOpen(o ? assignOpen : null)}
        ids={selectedIds}
        mode={assignOpen}
        onDone={() => {
          setAssignOpen(null)
          setSelected({})
          fetchData()
          bumpList()
        }}
      />
    </div>
  )
}

function StatCard({
  label,
  value,
  loading,
  icon: Icon,
  tone,
}: {
  label: string
  value: number | string | undefined
  loading: boolean
  icon: React.ComponentType<{ className?: string }>
  tone: 'slate' | 'emerald' | 'violet' | 'sky' | 'rose'
}) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-md', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          {loading ? (
            <Skeleton className="h-6 w-12" />
          ) : (
            <p className="text-xl font-semibold tabular-nums leading-tight">{value}</p>
          )}
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function MiniStat({ label, value, loading }: { label: string; value: number | undefined; loading: boolean }) {
  return (
    <Card>
      <CardContent className="p-3">
        {loading ? (
          <Skeleton className="h-5 w-10" />
        ) : (
          <p className="text-lg font-semibold tabular-nums">{value ?? 0}</p>
        )}
        <p className="text-[11px] text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  )
}

function ProductReviewCard({
  product,
  selected,
  onToggle,
}: {
  product: Product
  selected: boolean
  onToggle: () => void
}) {
  const openEditor = useApp((s) => s.openEditor)
  const completion = useMemo(() => computeCompletion(product), [product])
  const status = (product.status ?? 'draft') as ProductStatus
  const scoreColor =
    completion.score >= 80
      ? 'text-emerald-600'
      : completion.score >= 50
        ? 'text-amber-600'
        : 'text-rose-600'

  return (
    <Card className={cn('relative overflow-hidden', selected && 'ring-2 ring-primary')}>
      <div className="flex items-start gap-3 p-4">
        <Checkbox checked={selected} onCheckedChange={onToggle} className="mt-1" />
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {product.primaryImageUrl ? (
             
            <img src={product.primaryImageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-5 w-5 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <button
            className="block w-full truncate text-left font-medium hover:underline"
            onClick={() => openEditor(product.id)}
            title={product.productName}
          >
            {product.productName}
          </button>
          <div className="mt-0.5 flex items-center gap-2">
            <span className={cn('text-sm font-bold tabular-nums', scoreColor)}>{completion.score}%</span>
            <span className="text-xs text-muted-foreground">complete</span>
          </div>
          <div className="mt-1.5">
            <Badge variant="outline" className={cn('text-[10px] font-normal', STATUS_COLORS[status])}>
              {STATUS_LABELS[status]}
            </Badge>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5 border-t bg-muted/20 px-4 py-2.5 text-[11px]">
        <FieldFlag ok={completion.hasImages} label="Images" />
        <FieldFlag ok={completion.hasFeatures} label="Features" />
        <FieldFlag ok={completion.hasSpecs} label="Specs" />
        <FieldFlag ok={completion.hasArabic} label="Arabic" />
        <FieldFlag ok={completion.hasDepartment} label="Dept" />
        <FieldFlag ok={completion.hasCategory} label="Cat" />
      </div>
      {completion.missingCount > 0 && (
        <div className="border-t px-4 py-2 text-[11px] text-muted-foreground">
          Missing: {completion.missingFields.map((f) => f.label).join(', ')}
        </div>
      )}
    </Card>
  )
}

function FieldFlag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={cn('flex items-center gap-1', ok ? 'text-emerald-600' : 'text-rose-500')}>
      {ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
      {label}
    </span>
  )
}

function AssignDialog({
  open,
  onOpenChange,
  ids,
  mode,
  onDone,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  ids: string[]
  mode: 'department' | 'category' | null
  onDone: () => void
}) {
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([])
  const [cats, setCats] = useState<{ id: string; name: string; departmentId: string }[]>([])
  const [deptId, setDeptId] = useState('')
  const [catId, setCatId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      api.listDepartments().then((d) => setDepartments(d.data.map((x) => ({ id: x.id, name: x.name }))))
      api.listCategories(undefined, true).then((c) =>
        setCats(c.data.map((x) => ({ id: x.id, name: x.name, departmentId: x.departmentId }))),
      )
      setDeptId('')
      setCatId('')
    }
  }, [open])

  const availableCats = deptId ? cats.filter((c) => c.departmentId === deptId) : []

  const handleSave = async () => {
    setSaving(true)
    try {
      if (mode === 'department') {
        if (!deptId) {
          toast.error('Select a department')
          setSaving(false)
          return
        }
        await api.bulkAssignDepartment(ids, deptId)
      } else if (mode === 'category') {
        if (!catId) {
          toast.error('Select a category')
          setSaving(false)
          return
        }
        await api.bulkAssignCategory(ids, catId)
      }
      toast.success('Assignment updated')
      onDone()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === 'department' ? 'Assign department' : 'Assign category'} to {ids.length} products
          </DialogTitle>
          <DialogDescription>
            {mode === 'department'
              ? 'Set the department for all selected products.'
              : 'Set the category for all selected products.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {mode === 'department' && (
            <div className="space-y-1.5">
              <Label>Department</Label>
              <Select value={deptId} onValueChange={setDeptId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select department…" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {mode === 'category' && (
            <>
              <div className="space-y-1.5">
                <Label>Department (filter)</Label>
                <Select value={deptId} onValueChange={(v) => { setDeptId(v); setCatId('') }}>
                  <SelectTrigger>
                    <SelectValue placeholder="All departments" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={catId} onValueChange={setCatId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category…" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableCats.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving} className="gap-1.5">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? 'Saving…' : 'Assign'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
