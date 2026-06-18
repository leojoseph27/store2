import { NextRequest } from 'next/server'
import { createExportForMode } from '../_shared'

export async function POST(req: NextRequest) {
  return createExportForMode(req, 'full-catalog')
}
