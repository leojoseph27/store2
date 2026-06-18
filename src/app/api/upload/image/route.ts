import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { UploadImageResponse } from '@/lib/types'

// POST /api/upload/image
// Multipart form data: file (single image) or files (multiple).
// Stores the original under /public/uploads/products and a 300x300 thumbnail
// under /public/uploads/products/thumbs.  Returns public urls.
//
// The storage layer is isolated behind this route so we can later swap the
// filesystem writes for Cloudflare R2 / S3 without touching the frontend.

const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'products')
const THUMB_DIR = path.join(UPLOAD_DIR, 'thumbs')

async function ensureDirs() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true })
  await fs.mkdir(THUMB_DIR, { recursive: true })
}

async function saveOne(file: File): Promise<UploadImageResponse> {
  await ensureDirs()
  const buf = Buffer.from(await file.arrayBuffer())
  const ext = (path.extname(file.name) || '.jpg').toLowerCase()
  const id = randomUUID()
  const fullName = `${id}${ext}`
  const thumbName = `${id}_thumb.webp`

  // Compress + normalize the original (max 1200px wide, webp for efficiency
  // but keep the requested extension when it is jpg/png to preserve format).
  let pipeline = sharp(buf, { failOn: 'none' }).rotate()
  pipeline = pipeline.resize({ width: 1200, withoutEnlargement: true })

  if (ext === '.png') {
    await pipeline.png({ quality: 85 }).toFile(path.join(UPLOAD_DIR, fullName))
  } else if (ext === '.webp') {
    await pipeline.webp({ quality: 82 }).toFile(path.join(UPLOAD_DIR, fullName))
  } else {
    await pipeline.jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(UPLOAD_DIR, fullName))
  }

  // Thumbnail (300x300 cover, webp).
  await sharp(buf, { failOn: 'none' })
    .rotate()
    .resize({ width: 300, height: 300, fit: 'cover', position: 'centre' })
    .webp({ quality: 75 })
    .toFile(path.join(THUMB_DIR, thumbName))

  return {
    imageUrl: `/uploads/products/${fullName}`,
    thumbUrl: `/uploads/products/thumbs/${thumbName}`,
  }
}

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const files: File[] = []
  for (const [, value] of form.entries()) {
    if (value instanceof File) files.push(value)
  }
  if (files.length === 0) {
    return NextResponse.json({ error: 'No files uploaded' }, { status: 400 })
  }
  try {
    const results = await Promise.all(files.map(saveOne))
    if (results.length === 1) return NextResponse.json(results[0])
    return NextResponse.json({ images: results })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upload failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
