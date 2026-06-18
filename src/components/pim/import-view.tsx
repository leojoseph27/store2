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
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type {
  ColumnMapping,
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

export function ImportView() {
  const [stage, setStage] = useState<Stage>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping[]>([])
  const [skipErrors, setSkipErrors] = useState(true)
  const [result, setResult] = useState<ImportResultResponse | null>(null)
  const bumpList = useApp((s) => s.bumpList)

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
      const r = await api.runImport(file, mapping, skipErrors)
      setResult(r)
      setStage('done')
      bumpList()
      if (r.errors > 0 && !skipErrors) {
        toast.error(`Import stopped: ${r.errors} error(s)`)
      } else {
        toast.success(`Imported ${r.imported} product(s)`)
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
                    {stage === 'importing' ? 'Importing…' : `Import ${preview.totalRows.toLocaleString()} rows`}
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
              Import complete
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SummaryStat label="Imported" value={result.imported} icon={CheckCircle2} tone="emerald" />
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
  tone: 'neutral' | 'emerald' | 'amber' | 'rose' | 'sky'
}) {
  const tones: Record<string, string> = {
    neutral: 'bg-muted text-muted-foreground',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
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
