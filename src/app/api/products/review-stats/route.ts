import { getCurrentUser } from '@/lib/auth'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { productFullInclude } from '@/lib/product-include'
import { computeCompletion } from '@/lib/completion'
import type { ReviewStats, Product } from '@/lib/types'

// GET /api/products/review-stats
// Returns the Completion Dashboard metrics used by the Review Queue page.
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const products = await db.product.findMany({ include: productFullInclude })

  let totalScore = 0
  let missingImages = 0
  let missingArabic = 0
  let missingFeatures = 0
  let missingSpecs = 0
  let missingCategory = 0
  let missingDepartment = 0
  let missingDescription = 0
  let approved = 0
  let published = 0
  const statusCounts = new Map<string, number>()

  for (const p of products) {
    const completion = computeCompletion(p as unknown as Product)
    totalScore += completion.score
    if (!completion.hasImages) missingImages++
    if (!completion.hasArabic) missingArabic++
    if (!completion.hasFeatures) missingFeatures++
    if (!completion.hasSpecs) missingSpecs++
    if (!completion.hasCategory) missingCategory++
    if (!completion.hasDepartment) missingDepartment++
    if (!p.productOverview?.trim() || !p.shortDescription?.trim()) missingDescription++
    if (p.status === 'approved') approved++
    if (p.status === 'published') published++
    statusCounts.set(p.status, (statusCounts.get(p.status) ?? 0) + 1)
  }

  const body: ReviewStats = {
    totalProducts: products.length,
    approved,
    published,
    missingImages,
    missingArabic,
    missingFeatures,
    missingSpecs,
    missingCategory,
    missingDepartment,
    missingDescription,
    averageScore: products.length ? Math.round(totalScore / products.length) : 0,
    byStatus: Array.from(statusCounts.entries()).map(([status, count]) => ({ status, count })),
  }
  return NextResponse.json(body)
}
