// Completion scoring engine for the Product Review workflow.
//
// Each product is scored against a weighted checklist of fields.  The
// weights sum to 100 so the score reads as a percentage.  The engine also
// returns the list of missing fields so the UI can show exactly what needs
// attention before a product can be approved.

import type { Product } from './types'

export type ProductStatus =
  | 'draft'
  | 'review'
  | 'enriched'
  | 'approved'
  | 'published'
  | 'archived'

export const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  review: 'Review',
  enriched: 'Enriched',
  approved: 'Approved',
  published: 'Published',
  archived: 'Archived',
}

export const STATUS_COLORS: Record<ProductStatus, string> = {
  draft: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300',
  review: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-400',
  enriched: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-400',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-400',
  published: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-400',
  archived: 'border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400',
}

interface FieldCheck {
  key: string
  label: string
  weight: number
  // Returns true when the field is considered "complete".
  check: (p: Product) => boolean
}

// Weights per the spec (sum = 100).
const FIELD_CHECKS: FieldCheck[] = [
  { key: 'productName', label: 'Product Name', weight: 10, check: (p) => !!p.productName?.trim() },
  { key: 'primaryImage', label: 'Primary Image', weight: 15, check: (p) => !!p.primaryImageUrl || (p.images ?? []).some((i) => i.isPrimary) },
  { key: 'department', label: 'Department', weight: 5, check: (p) => !!p.departmentId },
  { key: 'category', label: 'Category', weight: 5, check: (p) => !!p.categoryId },
  { key: 'productOverview', label: 'Overview', weight: 10, check: (p) => !!p.productOverview?.trim() },
  { key: 'shortDescription', label: 'Short Description', weight: 10, check: (p) => !!p.shortDescription?.trim() },
  { key: 'features', label: 'Features', weight: 10, check: (p) => (p.features ?? []).length > 0 },
  { key: 'specifications', label: 'Specifications', weight: 10, check: (p) => (p.specifications ?? []).length > 0 },
  { key: 'applications', label: 'Applications', weight: 10, check: (p) => (p.applications ?? []).length > 0 },
  { key: 'arabicDescription', label: 'Arabic Description', weight: 10, check: (p) => !!p.exceedArabicDescription?.trim() },
  { key: 'price', label: 'Price', weight: 5, check: (p) => p.price !== null && p.price !== undefined },
  { key: 'inventory', label: 'Inventory', weight: 10, check: (p) => p.totalWarehouses > 0 || p.shuwaikhShowroom > 0 || p.shuwaikhBasement > 0 },
]

export interface CompletionResult {
  score: number // 0-100
  missingFields: { key: string; label: string; weight: number }[]
  missingCount: number
  hasImages: boolean
  hasArabic: boolean
  hasFeatures: boolean
  hasSpecs: boolean
  hasDepartment: boolean
  hasCategory: boolean
}

export function computeCompletion(p: Product): CompletionResult {
  let score = 0
  const missingFields: { key: string; label: string; weight: number }[] = []
  let hasImages = false
  let hasArabic = false
  let hasFeatures = false
  let hasSpecs = false
  let hasDepartment = false
  let hasCategory = false

  for (const fc of FIELD_CHECKS) {
    if (fc.check(p)) {
      score += fc.weight
      if (fc.key === 'primaryImage') hasImages = true
      if (fc.key === 'arabicDescription') hasArabic = true
      if (fc.key === 'features') hasFeatures = true
      if (fc.key === 'specifications') hasSpecs = true
      if (fc.key === 'department') hasDepartment = true
      if (fc.key === 'category') hasCategory = true
    } else {
      missingFields.push({ key: fc.key, label: fc.label, weight: fc.weight })
    }
  }

  return {
    score: Math.min(100, Math.round(score)),
    missingFields,
    missingCount: missingFields.length,
    hasImages,
    hasArabic,
    hasFeatures,
    hasSpecs,
    hasDepartment,
    hasCategory,
  }
}

// Fields that MUST be present before a product can be approved.
const APPROVAL_REQUIRED = [
  'productName',
  'primaryImage',
  'department',
  'category',
  'price',
  'features',
  'specifications',
  'inventory',
]

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

export function validateForApproval(p: Product): ValidationResult {
  const errors: string[] = []
  const completion = computeCompletion(p)
  const missingKeys = new Set(completion.missingFields.map((f) => f.key))
  for (const key of APPROVAL_REQUIRED) {
    if (missingKeys.has(key)) {
      const label = FIELD_CHECKS.find((f) => f.key === key)?.label ?? key
      errors.push(`${label} is required for approval`)
    }
  }
  return { valid: errors.length === 0, errors }
}

/** Minimum completion score for a product to be publishable via public APIs. */
export const PUBLISH_MIN_SCORE = 80

/** A product is publishable when status is approved/published AND score >= 80. */
export function isPublishable(p: Product): boolean {
  if (p.status !== 'approved' && p.status !== 'published') return false
  return computeCompletion(p).score >= PUBLISH_MIN_SCORE
}
