import { promises as fs } from 'node:fs'
import path from 'node:path'
import { db } from '@/lib/db'
import {
  buildWorkbook,
  type ExportMode,
  type ExportOptions,
  type ImageMode,
  type ThumbnailSize,
  type ExportFilters,
} from './export-engine'

// ---------------------------------------------------------------------------
// In-memory + database-backed export job manager.
//
// Jobs are persisted to the ExportJob table so history survives restarts,
// and mirrored in memory while running so the status endpoint can report
// live progress without hitting the DB on every poll.

const EXPORT_DIR = path.join(process.cwd(), 'exports')

interface RunningState {
  id: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  processed: number
  total: number
  error?: string
}

const running = new Map<string, RunningState>()

async function ensureDir() {
  await fs.mkdir(EXPORT_DIR, { recursive: true })
}

export interface CreateExportParams {
  mode: ExportMode
  imageMode: ImageMode
  thumbnailSize: ThumbnailSize
  filters: ExportFilters
}

export interface ExportJobView {
  id: string
  mode: ExportMode
  status: 'pending' | 'running' | 'completed' | 'failed'
  fileName: string
  fileSize: number
  totalProducts: number
  processed: number
  error: string | null
  params: ExportOptions
  createdAt: string
  completedAt: string | null
}

function modeLabel(mode: ExportMode): string {
  switch (mode) {
    case 'standard':
      return 'Standard'
    case 'catalog':
      return 'Catalog'
    case 'full-catalog':
      return 'Full Catalog'
    case 'advanced':
      return 'Visual Catalog'
    default:
      return String(mode)
  }
}

/** Create a job record and kick off the export in the background. */
export async function createExportJob(params: CreateExportParams): Promise<ExportJobView> {
  await ensureDir()
  const options: ExportOptions = {
    mode: params.mode,
    imageMode: params.imageMode,
    thumbnailSize: params.thumbnailSize,
    filters: params.filters,
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const fileName = `pim-${params.mode}-${stamp}.xlsx`

  const job = await db.exportJob.create({
    data: {
      mode: params.mode,
      fileName,
      params: JSON.stringify(options),
      status: 'pending',
    },
  })

  running.set(job.id, { id: job.id, status: 'pending', processed: 0, total: 0 })

  // Fire and forget — runs outside the request lifecycle.
  void runExportJob(job.id, options, fileName)

  return toView(job, 0, 0)
}

async function runExportJob(id: string, options: ExportOptions, fileName: string) {
  const state = running.get(id)!
  state.status = 'running'
  let knownTotal = 0
  try {
    await db.exportJob.update({ where: { id }, data: { status: 'running' } })
    const { buffer, total } = await buildWorkbook(options, (p) => {
      knownTotal = Math.max(knownTotal, p.total)
      state.processed = p.processed
      state.total = knownTotal
    })
    const filePath = path.join(EXPORT_DIR, `${id}.xlsx`)
    await fs.writeFile(filePath, buffer)

    state.processed = total
    state.total = total
    state.status = 'completed'

    await db.exportJob.update({
      where: { id },
      data: {
        status: 'completed',
        fileSize: buffer.length,
        totalProducts: total,
        processed: total,
        completedAt: new Date(),
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Export failed'
    state.status = 'failed'
    state.error = message
    await db.exportJob.update({
      where: { id },
      data: { status: 'failed', error: message, completedAt: new Date() },
    })
  }
}

/** Live status for a job (merges in-memory progress with DB record). */
export async function getExportJob(id: string): Promise<ExportJobView | null> {
  const job = await db.exportJob.findUnique({ where: { id } })
  if (!job) return null
  const live = running.get(id)
  return toView(job, live?.processed ?? job.processed, live?.total ?? job.totalProducts, live?.error)
}

/** List recent jobs (newest first). */
export async function listExportJobs(limit = 25): Promise<ExportJobView[]> {
  const jobs = await db.exportJob.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  return jobs.map((j) => {
    const live = running.get(j.id)
    return toView(j, live?.processed ?? j.processed, live?.total ?? j.totalProducts, live?.error)
  })
}

/** Resolve the on-disk file path for a completed job. */
export async function getExportFilePath(id: string): Promise<{ path: string; fileName: string } | null> {
  const job = await db.exportJob.findUnique({ where: { id } })
  if (!job || job.status !== 'completed') return null
  const filePath = path.join(EXPORT_DIR, `${id}.xlsx`)
  try {
    await fs.access(filePath)
  } catch {
    return null
  }
  return { path: filePath, fileName: job.fileName }
}

/** Delete a job and its file (housekeeping from the UI). */
export async function deleteExportJob(id: string): Promise<boolean> {
  const job = await db.exportJob.findUnique({ where: { id } })
  if (!job) return false
  const filePath = path.join(EXPORT_DIR, `${id}.xlsx`)
  try {
    await fs.unlink(filePath)
  } catch {
    /* ignore missing file */
  }
  running.delete(id)
  await db.exportJob.delete({ where: { id } })
  return true
}

function toView(
  job: {
    id: string
    mode: string
    fileName: string
    fileSize: number
    totalProducts: number
    processed: number
    status: string
    error: string | null
    params: string
    createdAt: Date
    completedAt: Date | null
  },
  processed: number,
  total: number,
  error?: string,
): ExportJobView {
  let parsed: ExportOptions
  try {
    parsed = JSON.parse(job.params) as ExportOptions
  } catch {
    parsed = {
      mode: 'standard',
      imageMode: 'none',
      thumbnailSize: 'medium',
      filters: {},
    }
  }
  return {
    id: job.id,
    mode: parsed.mode,
    status: job.status as ExportJobView['status'],
    fileName: job.fileName,
    fileSize: job.fileSize,
    totalProducts: total || job.totalProducts,
    processed,
    error: error ?? job.error,
    params: parsed,
    createdAt: job.createdAt.toISOString(),
    completedAt: job.completedAt?.toISOString() ?? null,
  }
}

export { modeLabel }
