'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import {
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Download,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  Layers,
  RotateCw,
  Play,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  api,
  ApiError,
  type ExportJobView,
  type ExportMode,
  type ExportPreview,
  type ImageMode,
  type ThumbnailSize,
} from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { COUNTRIES } from '@/lib/options'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Checkbox } from '@/components/ui/checkbox'
import { ComboboxSingle } from '@/components/pim/combobox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatRelative } from '@/lib/format'

interface ModeDef {
  id: ExportMode
  name: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  hasImages: boolean
}

const MODES: ModeDef[] = [
  {
    id: 'standard',
    name: 'Standard',
    description: 'Fastest, data-only export. No images. For processing in other systems.',
    icon: FileSpreadsheet,
    hasImages: false,
  },
  {
    id: 'catalog',
    name: 'Catalog',
    description: 'Thumbnail image + core fields. For product browsing with embedded images.',
    icon: ImageIcon,
    hasImages: true,
  },
  {
    id: 'full-catalog',
    name: 'Full Catalog',
    description: 'All fields, multi-value text, embedded images + Features/Specs/Apps/Images sheets.',
    icon: Layers,
    hasImages: true,
  },
  {
    id: 'advanced',
    name: 'Visual Catalog',
    description: 'Management view with Arabic description, features & specs inline + embedded photo.',
    icon: Package,
    hasImages: true,
  },
]

const IMAGE_MODES: { id: ImageMode; label: string }[] = [
  { id: 'none', label: 'No Images' },
  { id: 'primary', label: 'Primary Image Only' },
  { id: 'first3', label: 'First 3 Images' },
  { id: 'all', label: 'All Images' },
]

const THUMB_SIZES: { id: ThumbnailSize; label: string; px: number }[] = [
  { id: 'small', label: 'Small', px: 80 },
  { id: 'medium', label: 'Medium', px: 120 },
  { id: 'large', label: 'Large', px: 180 },
]

interface FilterState {
  search: string
  inStockOnly: boolean
  outOfStockOnly: boolean
  minPrice: string
  maxPrice: string
  country: string
  departmentId: string
  categoryId: string
  createdFrom: string
  createdTo: string
}

const EMPTY_FILTERS: FilterState = {
  search: '',
  inStockOnly: false,
  outOfStockOnly: false,
  minPrice: '',
  maxPrice: '',
  country: '',
  departmentId: '',
  categoryId: '',
  createdFrom: '',
  createdTo: '',
}

export function ExportCenter() {
  const [mode, setMode] = useState<ExportMode>('catalog')
  const [imageMode, setImageMode] = useState<ImageMode>('primary')
  const [thumbSize, setThumbSize] = useState<ThumbnailSize>('medium')
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [jobs, setJobs] = useState<ExportJobView[]>([])
  const [loadingJobs, setLoadingJobs] = useState(true)
  const [creating, setCreating] = useState(false)
  const [preview, setPreview] = useState<ExportPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchJobs = useCallback(async () => {
    try {
      const res = await api.listExportJobs()
      setJobs(res.data)
    } catch (e) {
      // silent
    } finally {
      setLoadingJobs(false)
    }
  }, [])

  useEffect(() => {
    fetchJobs()
  }, [fetchJobs])

  // Poll while any job is pending/running.
  const hasActive = jobs.some((j) => j.status === 'pending' || j.status === 'running')
  useEffect(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
    if (hasActive) {
      pollRef.current = setInterval(fetchJobs, 1500)
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [hasActive, fetchJobs])

  const selectedMode = MODES.find((m) => m.id === mode)!
  const effectiveImageMode: ImageMode = mode === 'standard' ? 'none' : imageMode

  const buildParams = () => ({
    imageMode: effectiveImageMode,
    thumbnailSize: thumbSize,
    search: filters.search || undefined,
    inStockOnly: filters.inStockOnly,
    outOfStockOnly: filters.outOfStockOnly,
    minPrice: filters.minPrice ? Number(filters.minPrice) : undefined,
    maxPrice: filters.maxPrice ? Number(filters.maxPrice) : undefined,
    country: filters.country || undefined,
    departmentId: filters.departmentId || undefined,
    categoryId: filters.categoryId || undefined,
    createdFrom: filters.createdFrom || undefined,
    createdTo: filters.createdTo || undefined,
  })

  const handlePreview = async () => {
    setPreviewLoading(true)
    try {
      const p = await api.previewExport(mode, buildParams())
      setPreview(p)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to preview')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleCreate = async () => {
    setCreating(true)
    try {
      await api.createExport(mode, buildParams())
      toast.success('Export started — progress will update below.')
      await fetchJobs()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to start export')
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await api.deleteExportJob(id)
      setJobs((prev) => prev.filter((j) => j.id !== id))
      toast.success('Export removed')
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to delete')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: configuration */}
        <div className="space-y-5 lg:col-span-2">
          {/* Mode selection */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">1. Export mode</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                {MODES.map((m) => {
                  const Icon = m.icon
                  const active = mode === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMode(m.id)
                        if (!m.hasImages) setImageMode('none')
                      }}
                      className={cn(
                        'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                        active
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'hover:border-muted-foreground/40 hover:bg-muted/40',
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-md',
                          active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{m.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{m.description}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Image options */}
          {selectedMode.hasImages && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">2. Image options</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="text-xs">Image mode</Label>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {IMAGE_MODES.map((im) => (
                      <button
                        key={im.id}
                        type="button"
                        onClick={() => setImageMode(im.id)}
                        className={cn(
                          'rounded-md border px-3 py-2 text-xs font-medium transition-colors',
                          imageMode === im.id
                            ? 'border-primary bg-primary/5 text-primary'
                            : 'hover:bg-muted/40',
                        )}
                      >
                        {im.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Thumbnail size</Label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {THUMB_SIZES.map((ts) => (
                      <button
                        key={ts.id}
                        type="button"
                        onClick={() => setThumbSize(ts.id)}
                        className={cn(
                          'rounded-md border px-3 py-2 text-xs font-medium transition-colors',
                          thumbSize === ts.id
                            ? 'border-primary bg-primary/5 text-primary'
                            : 'hover:bg-muted/40',
                        )}
                      >
                        {ts.label}
                        <span className="block text-[10px] text-muted-foreground">{ts.px}×{ts.px}px</span>
                      </button>
                    ))}
                  </div>
                </div>
                <p className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
                  Thumbnails are generated on the fly with sharp: white background, aspect
                  ratio preserved, JPEG quality 80. Original images are never embedded —
                  keeping 1,000+ product exports a manageable file size.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Filters */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{selectedMode.hasImages ? '3' : '2'}. Product filters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-xs">Search</Label>
                <Input
                  className="mt-1.5"
                  placeholder="Name, ND, barcode, item code…"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Min price (KWD)</Label>
                  <Input
                    type="number"
                    step="0.001"
                    className="mt-1.5"
                    value={filters.minPrice}
                    onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Max price (KWD)</Label>
                  <Input
                    type="number"
                    step="0.001"
                    className="mt-1.5"
                    value={filters.maxPrice}
                    onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Country of origin</Label>
                <div className="mt-1.5">
                  <ComboboxSingle
                    options={COUNTRIES}
                    extraValues={[filters.country]}
                    value={filters.country}
                    onChange={(v) => setFilters((f) => ({ ...f, country: v }))}
                    placeholder="All countries"
                  />
                </div>
              </div>
              <DeptCategoryRow filters={filters} setFilters={setFilters} />
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Created from</Label>
                  <Input
                    type="date"
                    className="mt-1.5"
                    value={filters.createdFrom}
                    onChange={(e) => setFilters((f) => ({ ...f, createdFrom: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Created to</Label>
                  <Input
                    type="date"
                    className="mt-1.5"
                    value={filters.createdTo}
                    onChange={(e) => setFilters((f) => ({ ...f, createdTo: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={filters.inStockOnly}
                    onCheckedChange={(v) =>
                      setFilters((f) => ({ ...f, inStockOnly: v === true, outOfStockOnly: false }))
                    }
                  />
                  In stock only
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={filters.outOfStockOnly}
                    onCheckedChange={(v) =>
                      setFilters((f) => ({ ...f, outOfStockOnly: v === true, inStockOnly: false }))
                    }
                  />
                  Out of stock only
                </label>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: summary + run */}
        <div className="space-y-5">
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle className="text-base">Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Row label="Mode" value={selectedMode.name} />
              <Row
                label="Images"
                value={
                  selectedMode.hasImages
                    ? IMAGE_MODES.find((i) => i.id === effectiveImageMode)!.label
                    : 'None (data-only)'
                }
              />
              {selectedMode.hasImages && (
                <Row
                  label="Thumbnail"
                  value={`${THUMB_SIZES.find((t) => t.id === thumbSize)!.label} (${THUMB_SIZES.find((t) => t.id === thumbSize)!.px}px)`}
                />
              )}
              <Row label="Filters" value={describeFilters(filters)} />
              <Button
                variant="outline"
                className="w-full gap-1.5"
                onClick={handlePreview}
                disabled={previewLoading}
              >
                {previewLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
                {previewLoading ? 'Estimating…' : 'Preview estimate'}
              </Button>
              {preview && (
                <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                  <Row label="Products selected" value={preview.productCount.toLocaleString()} />
                  <Row label="Images included" value={preview.imagesIncluded ? `Yes (${preview.imageCount})` : 'No'} />
                  {preview.imagesIncluded && (
                    <Row label="Thumbnail" value={`${preview.thumbnailPx}×${preview.thumbnailPx}px`} />
                  )}
                  <Row label="Est. file size" value={preview.estimatedFileSizeLabel} />
                  <Row label="Est. time" value={preview.estimatedTimeLabel} />
                </div>
              )}
              <Button
                className="w-full gap-1.5"
                onClick={handleCreate}
                disabled={creating}
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {creating ? 'Starting…' : 'Generate export'}
              </Button>
              <p className="text-xs text-muted-foreground">
                Runs in the background. Progress appears in the history below — you can
                continue working while it builds.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* History */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Export history</CardTitle>
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={fetchJobs}>
              <RotateCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loadingJobs ? (
            <Skeleton className="h-40 w-full" />
          ) : jobs.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No exports yet. Configure a mode above and click “Generate export”.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Status</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Progress</TableHead>
                    <TableHead>File</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jobs.map((job) => (
                    <JobRow key={job.id} job={job} onDelete={() => handleDelete(job.id)} />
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  )
}

function describeFilters(f: FilterState): string {
  const parts: string[] = []
  if (f.departmentId) parts.push('dept filter')
  if (f.categoryId) parts.push('cat filter')
  if (f.search) parts.push(`"${f.search}"`)
  if (f.country) parts.push(f.country)
  if (f.minPrice) parts.push(`≥ ${f.minPrice} KWD`)
  if (f.maxPrice) parts.push(`≤ ${f.maxPrice} KWD`)
  if (f.inStockOnly) parts.push('in stock')
  if (f.outOfStockOnly) parts.push('out of stock')
  return parts.length ? parts.join(' · ') : 'All products'
}

function JobRow({ job, onDelete }: { job: ExportJobView; onDelete: () => void }) {
  const pct = job.totalProducts > 0 ? Math.round((job.processed / job.totalProducts) * 100) : 0
  return (
    <TableRow>
      <TableCell>
        <StatusBadge status={job.status} />
      </TableCell>
      <TableCell className="font-medium capitalize">{job.params.mode.replace('-', ' ')}</TableCell>
      <TableCell>
        {job.status === 'running' || job.status === 'pending' ? (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">
              {job.processed}/{job.totalProducts || '…'}
            </span>
          </div>
        ) : job.status === 'completed' ? (
          <span className="text-xs text-muted-foreground">{job.totalProducts} products</span>
        ) : (
          <span className="text-xs text-destructive">failed</span>
        )}
      </TableCell>
      <TableCell>
        <div className="text-xs">
          <p className="max-w-[200px] truncate font-medium" title={job.fileName}>
            {job.fileName}
          </p>
          {job.fileSize > 0 && (
            <p className="text-muted-foreground">{formatBytes(job.fileSize)}</p>
          )}
        </div>
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">{formatRelative(job.createdAt)}</TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1">
          {job.status === 'completed' && (
            <Button asChild size="icon" variant="ghost" className="h-8 w-8">
              <a href={api.exportDownloadUrl(job.id)} download={job.fileName} aria-label="Download">
                <Download className="h-4 w-4" />
              </a>
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
            onClick={onDelete}
            aria-label="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
}

function StatusBadge({ status }: { status: ExportJobView['status'] }) {
  const map = {
    pending: { icon: Clock, label: 'Pending', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
    running: { icon: Loader2, label: 'Running', cls: 'border-sky-200 bg-sky-50 text-sky-700' },
    completed: { icon: CheckCircle2, label: 'Completed', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
    failed: { icon: XCircle, label: 'Failed', cls: 'border-rose-200 bg-rose-50 text-rose-700' },
  } as const
  const m = map[status]
  const Icon = m.icon
  return (
    <Badge variant="outline" className={cn('gap-1 font-normal', m.cls)}>
      <Icon className={cn('h-3 w-3', status === 'running' && 'animate-spin')} />
      {m.label}
    </Badge>
  )
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

/** Cascading Department → Category filter row for the export filters card. */
function DeptCategoryRow({
  filters,
  setFilters,
}: {
  filters: FilterState
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>
}) {
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([])
  const [cats, setCats] = useState<{ id: string; name: string; departmentId: string }[]>([])

  useEffect(() => {
    Promise.all([api.listDepartments(), api.listCategories(undefined, true)])
      .then(([d, c]) => {
        setDepartments(d.data.map((x) => ({ id: x.id, name: x.name })))
        setCats(c.data.map((x) => ({ id: x.id, name: x.name, departmentId: x.departmentId })))
      })
      .catch(() => {})
  }, [])

  const availableCats = filters.departmentId
    ? cats.filter((c) => c.departmentId === filters.departmentId)
    : cats

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <Label className="text-xs">Department</Label>
        <Select
          value={filters.departmentId || 'all'}
          onValueChange={(v) =>
            setFilters((f) => ({ ...f, departmentId: v === 'all' ? '' : v, categoryId: '' }))
          }
        >
          <SelectTrigger className="mt-1.5">
            <SelectValue placeholder="All departments" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label className="text-xs">Category</Label>
        <Select
          value={filters.categoryId || 'all'}
          onValueChange={(v) => setFilters((f) => ({ ...f, categoryId: v === 'all' ? '' : v }))}
        >
          <SelectTrigger className="mt-1.5">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {availableCats.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
