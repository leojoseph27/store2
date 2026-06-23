import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { can } from '@/lib/rbac'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

// POST /api/upload/image
// Multipart form-data with a `files` field (single or multiple).
//   - Validates MIME via magic bytes (jpg/png/webp/gif)
//   - Max 10 MB per file, max 10 files per request
//   - Compresses with sharp: 1200px max JPEG q80 + 300x300 webp thumbnail
//   - Saves to public/uploads/products/ and public/uploads/products/thumbs/
//   - Returns { images: [{ imageUrl, thumbUrl }], errors: [] }
// Requires the media.upload permission.
const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB
const MAX_FILES = 10
const PRODUCTS_DIR = path.join(process.cwd(), 'public', 'uploads', 'products')
const THUMBS_DIR = path.join(PRODUCTS_DIR, 'thumbs')

// Magic-byte signatures for the supported image formats.
function detectMime(buf: Buffer): string | null {
  if (buf.length < 4) return null
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) return 'image/png'
  // GIF: 47 49 46 38 (GIF8)
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif'
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf.length >= 12 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) return 'image/webp'
  return null
}

export async function POST(req: NextRequest) {
  const currentUser = await getCurrentUser()
  if (!currentUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(currentUser.role, 'media.upload')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Per-IP upload rate limit: 30 uploads per minute.
  const ip = getClientIp(req)
  if (checkRateLimit(`upload:${ip}`, 30, 60_000)) {
    return NextResponse.json(
      { error: 'Too many uploads. Please slow down and try again shortly.' },
      { status: 429 },
    )
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Expected multipart/form-data' }, { status: 400 })
  }

  const entries = form.getAll('files')
  if (entries.length === 0) {
    return NextResponse.json({ error: 'No files provided (use field name "files")' }, { status: 400 })
  }
  if (entries.length > MAX_FILES) {
    return NextResponse.json(
      { error: `Too many files (max ${MAX_FILES} per request)` },
      { status: 400 },
    )
  }

  // Ensure destination dirs exist (no-op if already present).
  await mkdir(PRODUCTS_DIR, { recursive: true })
  await mkdir(THUMBS_DIR, { recursive: true })

  const images: { imageUrl: string; thumbUrl: string }[] = []
  const errors: string[] = []

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (!(entry instanceof File)) {
      errors.push(`File ${i + 1}: not a valid file`)
      continue
    }

    if (entry.size === 0) {
      errors.push(`File ${i + 1}: empty file`)
      continue
    }
    if (entry.size > MAX_FILE_SIZE) {
      errors.push(`File ${i + 1}: exceeds 10 MB limit`)
      continue
    }

    const buf = Buffer.from(await entry.arrayBuffer())
    const mime = detectMime(buf)
    if (!mime) {
      errors.push(`File ${i + 1}: unsupported or corrupted image (allowed: jpg, png, webp, gif)`)
      continue
    }

    const id = randomUUID()
    const baseName = `${id}.jpg`
    const thumbName = `${id}.webp`
    const fullPath = path.join(PRODUCTS_DIR, baseName)
    const thumbPath = path.join(THUMBS_DIR, thumbName)

    try {
      // Main image: fit within 1200x1200, JPEG q80.
      const mainBuf = await sharp(buf)
        .rotate() // honor EXIF orientation
        .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer()
      await writeFile(fullPath, mainBuf)

      // Thumbnail: cover 300x300 webp.
      const thumbBuf = await sharp(buf)
        .rotate()
        .resize(300, 300, { fit: 'cover', position: 'centre' })
        .webp({ quality: 80 })
        .toBuffer()
      await writeFile(thumbPath, thumbBuf)

      images.push({
        imageUrl: `/uploads/products/${baseName}`,
        thumbUrl: `/uploads/products/thumbs/${thumbName}`,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sharp processing failed'
      errors.push(`File ${i + 1}: ${msg}`)
    }
  }

  return NextResponse.json({ images, errors }, { status: images.length ? 201 : 400 })
}
