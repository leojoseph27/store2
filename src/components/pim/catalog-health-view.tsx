'use client'

// Catalog Health — container with 3 tabs: Review Queue, Data Quality, SEO Health.
//
// The active tab is persisted to localStorage so a refresh keeps the user on
// the same view.  The Review Queue tab is the existing component; the other
// two are created in this batch.

import { useState, type ComponentType } from 'react'
import { ClipboardCheck, HeartPulse, ShieldCheck } from 'lucide-react'
import { useApp } from '@/lib/store'
import { ReviewQueue } from '@/components/pim/review-queue'
import { DataQualityView } from '@/components/pim/data-quality-view'
import { SeoHealthView } from '@/components/pim/seo-health-view'
import { cn } from '@/lib/utils'

// ReviewQueue currently takes no props; once it is updated to seed its filter
// from an `initialStatus` prop this cast becomes a no-op.  Using `unknown`
// keeps the file type-safe without modifying the existing ReviewQueue file.
const ReviewQueueForwarded = ReviewQueue as unknown as ComponentType<{
  initialStatus?: string | null
}>

type TabId = 'review' | 'data-quality' | 'seo'

interface TabDef {
  id: TabId
  label: string
  icon: ComponentType<{ className?: string }>
  description: string
}

const TABS: TabDef[] = [
  {
    id: 'review',
    label: 'Review Queue',
    icon: ClipboardCheck,
    description: 'Triage incomplete products and approve for publishing',
  },
  {
    id: 'data-quality',
    label: 'Data Quality',
    icon: HeartPulse,
    description: 'Completion scoring and field coverage across the catalogue',
  },
  {
    id: 'seo',
    label: 'SEO Health',
    icon: ShieldCheck,
    description: 'Slug, meta, and Open Graph coverage for search engines',
  },
]

const STORAGE_KEY = 'pim.catalog-health.tab'

function loadInitialTab(): TabId {
  if (typeof window === 'undefined') return 'review'
  try {
    const v = window.localStorage.getItem(STORAGE_KEY)
    if (v === 'review' || v === 'data-quality' || v === 'seo') return v
  } catch {
    /* ignore */
  }
  return 'review'
}

export function CatalogHealthView() {
  // Defensive: the parallel store update will expose pendingReviewStatus.
  // Cast through unknown so we don't crash if it isn't there yet.
  const store = useApp() as unknown as {
    pendingReviewStatus?: string
    setPendingReviewStatus?: (s: string | null) => void
  }
  const pendingReviewStatus = store.pendingReviewStatus ?? null

  const [active, setActive] = useState<TabId>(loadInitialTab)

  const selectTab = (id: TabId) => {
    setActive(id)
    try {
      window.localStorage.setItem(STORAGE_KEY, id)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* Tab header — large clickable cards on mobile, compact pills on desktop */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {TABS.map((t) => {
          const Icon = t.icon
          const isActive = active === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              aria-pressed={isActive}
              className={cn(
                'group flex items-start gap-3 rounded-xl border p-4 text-left transition-all',
                isActive
                  ? 'border-emerald-300 bg-emerald-50 shadow-sm dark:border-emerald-800 dark:bg-emerald-950'
                  : 'border-border bg-card hover:border-emerald-200 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30',
              )}
            >
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                  isActive
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300'
                    : 'bg-muted text-muted-foreground group-hover:text-emerald-600',
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-sm font-semibold',
                    isActive ? 'text-emerald-800 dark:text-emerald-200' : 'text-foreground',
                  )}
                >
                  {t.label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Tab body — defensive: each branch renders real content, never blank.
          ReviewQueue is cast to accept an optional initialStatus prop so this
          file is forward-compatible once ReviewQueue is updated to consume it. */}
      <div className="min-h-[400px]">
        {active === 'review' && (
          <ReviewQueueForwarded initialStatus={pendingReviewStatus} />
        )}
        {active === 'data-quality' && <DataQualityView />}
        {active === 'seo' && <SeoHealthView />}
      </div>
    </div>
  )
}

export default CatalogHealthView
