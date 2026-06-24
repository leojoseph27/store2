'use client'

// Global Search — ⌘K command palette.
//
// Opens with ⌘K / Ctrl+K and closes with Escape.  Queries the unified
// /api/search endpoint (created in parallel) which returns grouped results
// across products, orders, customers, invoices, categories, departments,
// barcodes, ND numbers, and item codes.
//
// Type-aware routing:
//   product      → openEditor(id)
//   order        → setView('ecommerce')
//   customer     → setView('ecommerce')
//   invoice      → setView('ecommerce')
//   category     → openSettings('categories')
//   department   → openSettings('departments')
//
// All store hooks are accessed defensively because the parallel store update
// may not have landed yet.

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  Search,
  Package,
  ShoppingCart,
  Users,
  FileText,
  Tags,
  FolderTree,
  Barcode,
  Hash,
  Code,
  Loader2,
  SearchX,
  AlertCircle,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  type LucideProps,
} from 'lucide-react'
import { useApp } from '@/lib/store'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

type ResultType =
  | 'product'
  | 'order'
  | 'customer'
  | 'invoice'
  | 'category'
  | 'department'
  | 'barcode'
  | 'nd-number'
  | 'item-code'

interface SearchResult {
  id: string
  type: ResultType
  title: string
  subtitle?: string
  thumbnail?: string
  href?: string
  // The API returns `label` / `sublabel` — we map them to title/subtitle
  // in the fetch handler so the rest of the component can use the
  // friendlier `title` / `subtitle` names.
  label?: string
  sublabel?: string
}

interface SearchGroups {
  products?: SearchResult[]
  orders?: SearchResult[]
  customers?: SearchResult[]
  invoices?: SearchResult[]
  categories?: SearchResult[]
  departments?: SearchResult[]
  barcodes?: SearchResult[]
  ndNumbers?: SearchResult[]
  itemCodes?: SearchResult[]
}

interface SearchResponse {
  results?: SearchResult[]
  groups?: SearchGroups
}

interface ScopeDef {
  id: ResultType
  label: string
  icon: ComponentType<LucideProps>
  tone: string
}

const SCOPES: ScopeDef[] = [
  { id: 'product', label: 'Products', icon: Package, tone: 'text-emerald-600' },
  { id: 'order', label: 'Orders', icon: ShoppingCart, tone: 'text-sky-600' },
  { id: 'customer', label: 'Customers', icon: Users, tone: 'text-violet-600' },
  { id: 'invoice', label: 'Invoices', icon: FileText, tone: 'text-teal-600' },
  { id: 'category', label: 'Categories', icon: Tags, tone: 'text-amber-600' },
  { id: 'department', label: 'Departments', icon: FolderTree, tone: 'text-rose-600' },
  { id: 'barcode', label: 'Barcodes', icon: Barcode, tone: 'text-slate-600' },
  { id: 'nd-number', label: 'ND Numbers', icon: Hash, tone: 'text-slate-600' },
  { id: 'item-code', label: 'Item Codes', icon: Code, tone: 'text-slate-600' },
]

const TYPE_META: Record<ResultType, { label: string; tone: string }> = {
  product: { label: 'Product', tone: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  order: { label: 'Order', tone: 'border-sky-200 bg-sky-50 text-sky-700' },
  customer: { label: 'Customer', tone: 'border-violet-200 bg-violet-50 text-violet-700' },
  invoice: { label: 'Invoice', tone: 'border-teal-200 bg-teal-50 text-teal-700' },
  category: { label: 'Category', tone: 'border-amber-200 bg-amber-50 text-amber-700' },
  department: { label: 'Department', tone: 'border-rose-200 bg-rose-50 text-rose-700' },
  barcode: { label: 'Barcode', tone: 'border-slate-200 bg-slate-50 text-slate-700' },
  'nd-number': { label: 'ND Number', tone: 'border-slate-200 bg-slate-50 text-slate-700' },
  'item-code': { label: 'Item Code', tone: 'border-slate-200 bg-slate-50 text-slate-700' },
}

const MIN_QUERY = 2
const DEBOUNCE_MS = 200

export function GlobalSearch() {
  // Defensive store access — the parallel store update will expose these.
  const store = useApp() as unknown as {
    searchOpen?: boolean
    setSearchOpen?: (open: boolean) => void
    openEditor?: (id: string | null) => void
    openSettings?: (section: string) => void
    setView?: (v: string) => void
    setListQuery?: (patch: Record<string, unknown>) => void
  }

  // Local fallback open state so the dialog still works if the store hasn't
  // been updated yet.  We sync to the store when it's available.
  const [localOpen, setLocalOpen] = useState(false)
  const open = store.searchOpen ?? localOpen
  const setOpen = useCallback(
    (v: boolean) => {
      if (store.setSearchOpen) store.setSearchOpen(v)
      else setLocalOpen(v)
    },
    [store],
  )

  const [query, setQuery] = useState('')
  const [activeScope, setActiveScope] = useState<ResultType | 'all'>('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flat, setFlat] = useState<SearchResult[]>([])
  const [groups, setGroups] = useState<SearchGroups>({})
  const [activeIndex, setActiveIndex] = useState(0)

  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // ⌘K / Ctrl+K to open, Escape to close (Escape handled by Dialog).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  // Focus the input when the dialog opens.
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 50)
      return () => clearTimeout(t)
    }
    // Reset state when closing.  The synchronous setStates here are guarded
    // by the `open` branch above so they only run when the dialog transitions
    // to closed, which is a legitimate external-state sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery('')
    setActiveScope('all')
    setFlat([])
    setGroups({})
    setError(null)
    setActiveIndex(0)
  }, [open])

  // Debounced search with AbortController.
  const runSearch = useCallback(
    (q: string, scope: ResultType | 'all') => {
      if (abortRef.current) abortRef.current.abort()
      if (q.trim().length < MIN_QUERY) {
        setLoading(false)
        setFlat([])
        setGroups({})
        setError(null)
        return
      }
      setLoading(true)
      setError(null)
      const ac = new AbortController()
      abortRef.current = ac
      const url = `/api/search?q=${encodeURIComponent(q.trim())}${scope !== 'all' ? `&scope=${scope}` : ''}`
      fetch(url, { signal: ac.signal })
        .then(async (r) => {
          if (!r.ok) {
            const body = await r.json().catch(() => ({}))
            throw new Error(body?.error || `Search failed (${r.status})`)
          }
          return r.json() as Promise<SearchResponse>
        })
        .then((data) => {
          const g = data.groups ?? {}
          setGroups(g)
          // Flatten groups in scope order so keyboard nav is predictable.
          // DEFENSIVE: the API may return `groups` as either:
          //   (a) arrays of results (preferred shape), or
          //   (b) numeric counts (legacy/alternate shape).
          // Spreading a number/string/null crashes with
          // "Spread syntax requires ...iterable[Symbol.iterator] to be a function".
          // Coerce every group value to a SearchResult[] before spreading.
          const ordered: SearchResult[] = []
          const groupKeys: (keyof SearchGroups)[] = [
            'products',
            'orders',
            'customers',
            'invoices',
            'categories',
            'departments',
            'barcodes',
            'ndNumbers',
            'itemCodes',
          ]
          for (const k of groupKeys) {
            const v = g[k]
            if (Array.isArray(v)) ordered.push(...v)
          }
          // If the API only returns `results`, use that.
          if (ordered.length === 0 && Array.isArray(data.results)) {
            ordered.push(...data.results)
          }
          // Map API field names (label/sublabel) to UI field names (title/subtitle)
          // so the rendering code can use the friendlier names.
          for (const r of ordered) {
            if (!r.title && r.label) r.title = r.label
            if (!r.subtitle && r.sublabel) r.subtitle = r.sublabel
          }
          setFlat(ordered)
          setActiveIndex(0)
        })
        .catch((e) => {
          if (e?.name === 'AbortError') return
          setError(e instanceof Error ? e.message : 'Search failed')
          setFlat([])
          setGroups({})
        })
        .finally(() => {
          if (!ac.signal.aborted) setLoading(false)
        })
    },
    [],
  )

  // Debounce the query + scope changes.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      runSearch(query, activeScope)
    }, DEBOUNCE_MS)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, activeScope, runSearch])

  const visibleResults = useMemo(() => {
    if (activeScope === 'all') return flat
    return flat.filter((r) => r.type === activeScope)
  }, [flat, activeScope])

  const handleSelect = useCallback(
    (r: SearchResult) => {
      setOpen(false)
      const openEditor = store.openEditor
      const openSettings = store.openSettings
      const setView = store.setView
      const setListQuery = store.setListQuery
      switch (r.type) {
        case 'product':
          openEditor?.(r.id)
          break
        case 'order':
        case 'customer':
        case 'invoice':
          setView?.('ecommerce')
          break
        case 'category':
          openSettings?.('categories')
          break
        case 'department':
          openSettings?.('departments')
          break
        case 'barcode':
        case 'nd-number':
        case 'item-code':
          // These point to a product; open the editor.
          openEditor?.(r.id)
          break
        default:
          setView?.('products')
      }
      // For product-type searches, also seed the list query so the products
      // view can show context if the user navigates there.
      if (r.type === 'product' || r.type === 'barcode' || r.type === 'nd-number' || r.type === 'item-code') {
        setListQuery?.({ search: r.title, page: 1 })
      }
    },
    [setOpen, store],
  )

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, visibleResults.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const r = visibleResults[activeIndex]
      if (r) handleSelect(r)
    }
  }

  // Scroll active item into view.
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${activeIndex}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const hasQuery = query.trim().length >= MIN_QUERY
  const showEmpty = hasQuery && !loading && !error && visibleResults.length === 0
  const groupEntries = useMemo(() => {
    return (Object.entries(groups) as [keyof SearchGroups, unknown][])
      .filter(([, v]) => Array.isArray(v) && (v as SearchResult[]).length > 0)
      .map(([key, v]) => ({
        key,
        label: scopeLabelFromKey(key),
        items: v as SearchResult[],
      }))
  }, [groups])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Global Search</DialogTitle>
        <DialogDescription className="sr-only">
          Search products, orders, customers, invoices, categories, departments, barcodes, ND numbers, and item codes.
        </DialogDescription>

        {/* Search input */}
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search everything…  (min 2 characters)"
            className="h-12 border-0 px-0 shadow-none focus-visible:ring-0"
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>

        {/* Scope chips */}
        <div className="flex flex-wrap gap-1.5 border-b bg-muted/30 px-3 py-2">
          <ScopeChip
            active={activeScope === 'all'}
            onClick={() => setActiveScope('all')}
            label="All"
            icon={Search}
            tone="text-slate-600"
          />
          {SCOPES.map((s) => (
            <ScopeChip
              key={s.id}
              active={activeScope === s.id}
              onClick={() => setActiveScope(s.id)}
              label={s.label}
              icon={s.icon}
              tone={s.tone}
            />
          ))}
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[60vh] overflow-y-auto p-2">
          {!hasQuery && (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <Search className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Start typing to search across the entire system.
              </p>
              <p className="text-[11px] text-muted-foreground/70">
                Products · Orders · Customers · Invoices · Categories · Departments · Barcodes · ND Numbers · Item Codes
              </p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Search error</p>
                <p className="text-xs">{error}</p>
              </div>
            </div>
          )}

          {loading && (
            <div className="space-y-2 p-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          )}

          {showEmpty && (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <SearchX className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm font-medium">No matches found</p>
              <p className="text-xs text-muted-foreground">
                Try a different query or switch scopes.
              </p>
            </div>
          )}

          {!loading && !error && hasQuery && visibleResults.length > 0 && (
            <div className="space-y-3">
              {groupEntries.length > 0 && activeScope === 'all' ? (
                groupEntries.map((g) => (
                  <div key={g.key as string} className="space-y-1">
                    <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {g.label} ({g.items.length})
                    </p>
                    {g.items.map((r) => {
                      const idx = visibleResults.indexOf(r)
                      return (
                        <ResultRow
                          key={`${r.type}-${r.id}`}
                          result={r}
                          active={idx === activeIndex}
                          onSelect={() => handleSelect(r)}
                          onHover={() => setActiveIndex(idx)}
                          dataIdx={idx}
                        />
                      )
                    })}
                  </div>
                ))
              ) : (
                visibleResults.map((r, idx) => (
                  <ResultRow
                    key={`${r.type}-${r.id}`}
                    result={r}
                    active={idx === activeIndex}
                    onSelect={() => handleSelect(r)}
                    onHover={() => setActiveIndex(idx)}
                    dataIdx={idx}
                  />
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between border-t bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <ArrowUp className="h-3 w-3" />
              <ArrowDown className="h-3 w-3" />
              navigate
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" />
              open
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border bg-background px-1 font-mono">esc</kbd>
              close
            </span>
          </div>
          <span>{visibleResults.length} result{visibleResults.length === 1 ? '' : 's'}</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ScopeChip({
  active,
  onClick,
  label,
  icon: Icon,
  tone,
}: {
  active: boolean
  onClick: () => void
  label: string
  icon: ComponentType<LucideProps>
  tone: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-background hover:bg-muted',
      )}
    >
      <Icon className={cn('h-3 w-3', active ? 'text-primary-foreground' : tone)} />
      {label}
    </button>
  )
}

function ResultRow({
  result,
  active,
  onSelect,
  onHover,
  dataIdx,
}: {
  result: SearchResult
  active: boolean
  onSelect: () => void
  onHover: () => void
  dataIdx: number
}) {
  const meta = TYPE_META[result.type]
  const Icon = SCOPES.find((s) => s.id === result.type)?.icon ?? Package
  return (
    <button
      type="button"
      data-idx={dataIdx}
      onClick={onSelect}
      onMouseEnter={onHover}
      className={cn(
        'flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors',
        active ? 'border-primary bg-accent' : 'border-transparent hover:bg-muted/60',
      )}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
        {result.thumbnail ? (
          <img src={result.thumbnail} alt="" className="h-full w-full object-cover" />
        ) : (
          <Icon className="h-4 w-4 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{result.title}</p>
        {result.subtitle && (
          <p className="truncate text-xs text-muted-foreground">{result.subtitle}</p>
        )}
      </div>
      <Badge variant="outline" className={cn('text-[10px] font-normal', meta.tone)}>
        {meta.label}
      </Badge>
    </button>
  )
}

function scopeLabelFromKey(key: keyof SearchGroups): string {
  const map: Record<keyof SearchGroups, string> = {
    products: 'Products',
    orders: 'Orders',
    customers: 'Customers',
    invoices: 'Invoices',
    categories: 'Categories',
    departments: 'Departments',
    barcodes: 'Barcodes',
    ndNumbers: 'ND Numbers',
    itemCodes: 'Item Codes',
  }
  return map[key] ?? String(key)
}

export default GlobalSearch
