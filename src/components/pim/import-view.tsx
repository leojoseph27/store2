'use client'

import { useCallback, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import {
  UploadCloud,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  ArrowRight,
  RefreshCw,
  Table2,
  RefreshCcwDot,
  ArrowLeftRight,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type {
  ColumnMapping,
  ImportMatchBy,
  ImportMode,
  ImportPreviewResponse,
  ImportResultResponse,
} from '@/lib/types'
import { TARGET_FIELD_LABELS, TARGET_FIELDS } from '@/lib/excel'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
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

type Stage = 'idle' | 'parsing' | 'preview' | 'importing' | 'done'

type SummaryTone = 'neutral' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet'

const MODE_OPTIONS: {
  value: ImportMode
  label: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  {
    value: 'create',
    label: 'Create new products only',
    description: 'Skip or error on duplicates. Existing products are left untouched.',
    icon: UploadCloud,
  },
  {
    value: 'update',
    label: 'Update existing products only',
    description: 'Match by the selected key. Rows with no match are skipped or errored.',
    icon: RefreshCcwDot,
  },
  {
    value: 'upsert',
    label: 'Upsert (create + update)',
    description: 'Create new products AND update existing ones in a single pass.',
    icon: ArrowLeftRight,
  },
]

const MATCH_BY_OPTIONS: { value: ImportMatchBy; label: string }[] = [
  { value: 'barcode', label: 'Barcode' },
  { value: 'ndNumber', label: 'ND Number' },
  { value: 'itemCode', label: 'Item Code' },
]

export function ImportView() {
  const [stage, setStage] = useState<Stage>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping[]>([])
  const [skipErrors, setSkipErrors] = useState(true)
  const [mode, setMode] = useState<ImportMode>('create')
  const [matchBy, setMatchBy] = useState<ImportMatchBy>('barcode')
  const [result, setResult] = useState<ImportResultResponse | null>(null)
  const bumpList = useApp((s) => s.bumpList)

  const showUpdateWarning = mode === 'update' || mode === 'upsert'

  const onDrop = useCallback(async (accepted: File[]) => {
    const f = accepted[0]
    if (!f) return
    setFile(f)
    setStage('parsing')
    setPreview(null)
    setResult(null)
    try {
      const p = await api.previewImport(f)
      setPreview(p)
      setMapping(p.suggestedMappings)
      setStage('preview')
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to read file')
      setStage('idle')
    }
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    multiple: false,
  })

  const runImport = async () => {
    if (!file) return
    setStage('importing')
    try {
      const r = await api.runImport(file, mapping, skipErrors, { mode, matchBy })
      setResult(r)
      setStage('done')
      bumpList()
      if (r.errors > 0 && !skipErrors) {
        toast.error(`Import stopped: ${r.errors} error(s)`)
      } else {
        const parts: string[] = []
        if (r.imported > 0) parts.push(`Imported ${r.imported}`)
        if (r.updated > 0) parts.push(`Updated ${r.updated}`)
        if (parts.length === 0) parts.push('No changes')
        toast.success(parts.join(' · '))
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Import failed')
      setStage('preview')
    }
  }

  const reset = () => {
    setFile(null)
    setPreview(null)
    setMapping([])
    setResult(null)
    setStage('idle')
  }

  const importButtonLabel = (() => {
    if (stage === 'importing') return 'Importing…'
    const n = preview?.totalRows.toLocaleString() ?? ''
    if (mode === 'update') return `Update ${n} rows`
    if (mode === 'upsert') return `Upsert ${n} rows`
    return `Import ${n} rows`
  })()

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Upload zone */}
      {stage === 'idle' || stage === 'parsing' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-4 w-4" />
              Upload Excel file
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              {...getRootProps()}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-14 text-center transition-colors',
                isDragActive
                  ? 'border-primary bg-primary/5'
                  : 'border-muted-foreground/25 hover:border-muted-foreground/50',
              )}
            >
              <input {...getInputProps()} />
              {stage === 'parsing' ? (
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              ) : (
                <UploadCloud className="h-8 w-8 text-muted-foreground" />
              )}
              <p className="mt-3 text-sm font-medium">
                {stage === 'parsing'
                  ? 'Reading workbook & detecting columns…'
                  : isDragActive
                    ? 'Drop the file here'
                    : 'Drag & drop your .xlsx file here'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                The importer auto-detects columns, splits multi-value cells and validates each row.
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-3 text-xs">
              <div className="flex items-center gap-2">
                <Table2 className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  Supports batches of 50,000+ rows. Multi-value cells are split on
                </span>
                <code className="rounded bg-background px-1.5 py-0.5">|</code>
                <code className="rounded bg-background px-1.5 py-0.5">,</code>
                <code className="rounded bg-background px-1.5 py-0.5">;</code>
                <code className="rounded bg-background px-1.5 py-0.5">newline</code>
              </div>
              <Button variant="outline" size="sm" className="gap-1.5" asChild>
                <a href="/api/export/excel" download>
                  <Download className="h-3.5 w-3.5" />
                  Download current data as template
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Preview & mapping */}
      {(stage === 'preview' || stage === 'importing') && preview ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{file?.name}</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {preview.totalRows.toLocaleString()} rows · {preview.detectedColumns.length} columns detected
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={reset} className="gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Choose another file
                  </Button>
                  <Button size="sm" onClick={runImport} disabled={stage === 'importing'} className="gap-1.5">
                    {stage === 'importing' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
                    {importButtonLabel}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Summary chips */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <SummaryStat label="Total rows" value={preview.totalRows} icon={Table2} tone="neutral" />
                <SummaryStat label="Valid (preview)" value={preview.validRows} icon={CheckCircle2} tone="emerald" />
                <SummaryStat label="Errors (preview)" value={preview.errorRows} icon={AlertTriangle} tone="amber" />
                <SummaryStat label="Mapped columns" value={mapping.filter((m) => m.targetField).length} icon={FileSpreadsheet} tone="sky" />
              </div>

              {/* Mapping table */}
              <div>
                <h4 className="mb-2 text-sm font-semibold">Column mapping</h4>
                <p className="mb-3 text-xs text-muted-foreground">
                  Adjust the target field for each Excel column. Unmapped columns are skipped.
                </p>
                <div className="overflow-hidden rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead>Excel column</TableHead>
                        <TableHead className="w-[40%]">Target field</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {mapping.map((m, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{m.excelColumn}</TableCell>
                          <TableCell>
                            <Select
                              value={m.targetField || '__none__'}
                              onValueChange={(v) =>
                                setMapping((prev) =>
                                  prev.map((row, idx) =>
                                    idx === i ? { ...row, targetField: v === '__none__' ? '' : v } : row,
                                  ),
                                )
                              }
                            >
                              <SelectTrigger className="h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">— Skip —</SelectItem>
                                {TARGET_FIELDS.map((tf) => (
                                  <SelectItem key={tf} value={tf}>
                                    {TARGET_FIELD_LABELS[tf]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Import mode + match-by */}
              <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <div>
                  <h4 className="text-sm font-semibold">Import mode</h4>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Choose how the importer should handle rows whose match key already exists in the database.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {MODE_OPTIONS.map((opt) => {
                    const selected = mode === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setMode(opt.value)}
                        disabled={stage === 'importing'}
                        className={cn(
                          'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                          selected
                            ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                            : 'border-muted-foreground/20 hover:border-muted-foreground/40',
                        )}
                      >
                        <div
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-md',
                            selected
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground',
                          )}
                        >
                          <opt.icon className="h-4 w-4" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">{opt.label}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{opt.description}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Match by</label>
                    <Select
                      value={matchBy}
                      onValueChange={(v) => setMatchBy(v as ImportMatchBy)}
                      disabled={stage === 'importing' || mode === 'create'}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MATCH_BY_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {mode === 'create'
                        ? 'Match-by is only used in Update / Upsert mode.'
                        : `Existing products are matched by ${MATCH_BY_OPTIONS.find((o) => o.value === matchBy)?.label ?? matchBy}.`}
                    </p>
                  </div>
                </div>

                {showUpdateWarning ? (
                  <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <p className="text-amber-800 dark:text-amber-300">
                      <span className="font-semibold">
                        Update mode will overwrite matching products’ fields with Excel values.
                      </span>{' '}
                      Stock will be replaced (not incremented). This cannot be undone.
                    </p>
                  </div>
                ) : null}
              </div>

              {/* Options */}
              <label className="flex cursor-pointer items-center gap-2 rounded-md border bg-muted/30 p-3 text-sm">
                <Checkbox checked={skipErrors} onCheckedChange={(v) => setSkipErrors(v === true)} />
                <span>
                  <span className="font-medium">Skip rows with errors</span>
                  <span className="block text-xs text-muted-foreground">
                    When enabled, invalid rows are skipped and reported. When disabled, the import stops at the first error.
                  </span>
                </span>
              </label>

              {/* Preview rows */}
              {preview.previewRows.length > 0 && (
                <div>
                  <h4 className="mb-2 text-sm font-semibold">First {preview.previewRows.length} rows (preview)</h4>
                  <div className="max-h-80 overflow-auto rounded-md border">
                    <Table>
                      <TableHeader className="sticky top-0">
                        <TableRow className="bg-muted/60">
                          <TableHead className="w-12">#</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Product Name</TableHead>
                          <TableHead>ND Number</TableHead>
                          <TableHead>Price</TableHead>
                          <TableHead>Issues</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {preview.previewRows.map((r) => (
                          <TableRow key={r.rowIndex}>
                            <TableCell className="text-muted-foreground">{r.rowIndex}</TableCell>
                            <TableCell>
                              {r.valid ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <XCircle className="h-4 w-4 text-rose-500" />
                              )}
                            </TableCell>
                            <TableCell className="max-w-[200px] truncate">
                              {String(r.data.productName ?? '—')}
                            </TableCell>
                            <TableCell>{String(r.data.ndNumber ?? '—')}</TableCell>
                            <TableCell>{String(r.data.price ?? '—')}</TableCell>
                            <TableCell className="max-w-[260px] text-xs text-amber-600">
                              {r.errors.join('; ')}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Results */}
      {stage === 'done' && result ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              {result.mode === 'update'
                ? 'Update complete'
                : result.mode === 'upsert'
                  ? 'Upsert complete'
                  : 'Import complete'}
              <Badge variant="outline" className="ml-1 text-xs font-normal text-muted-foreground">
                {result.mode} · match by {result.matchBy}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <SummaryStat label="Imported" value={result.imported} icon={CheckCircle2} tone="emerald" />
              <SummaryStat label="Updated" value={result.updated} icon={RefreshCcwDot} tone="violet" />
              <SummaryStat label="Skipped" value={result.skipped} icon={AlertTriangle} tone="amber" />
              <SummaryStat label="Errors" value={result.errors} icon={XCircle} tone="rose" />
              <SummaryStat label="Total rows" value={result.totalRows} icon={Table2} tone="neutral" />
            </div>

            {result.errorDetails.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold">Error details ({result.errorDetails.length})</h4>
                <div className="max-h-72 overflow-auto rounded-md border">
                  <Table>
                    <TableHeader className="sticky top-0">
                      <TableRow className="bg-muted/60">
                        <TableHead className="w-16">Row</TableHead>
                        <TableHead>Message</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.errorDetails.map((e, i) => (
                        <TableRow key={i}>
                          <TableCell className="text-muted-foreground">{e.rowIndex}</TableCell>
                          <TableCell className="text-xs text-amber-600">{e.message}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={reset} variant="outline" className="gap-1.5">
                <UploadCloud className="h-4 w-4" />
                Import another file
              </Button>
              <Button onClick={() => useApp.getState().setView('products')} className="gap-1.5">
                View products
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Export card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="h-4 w-4" />
            Export to Excel
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Export the full catalogue back to the original supplier Excel format. Use the export buttons in the
            Products list to export a filtered subset or selected rows.
          </p>
          <Button asChild className="gap-1.5">
            <a href="/api/export/excel" download>
              <Download className="h-4 w-4" />
              Export all products
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

function SummaryStat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string
  value: number
  icon: React.ComponentType<{ className?: string }>
  tone: SummaryTone
}) {
  const tones: Record<SummaryTone, string> = {
    neutral: 'bg-muted text-muted-foreground',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-400',
  }
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div className={cn('flex h-9 w-9 items-center justify-center rounded-md', tones[tone])}>
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-lg font-semibold tabular-nums leading-tight">{value.toLocaleString()}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}
