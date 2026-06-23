'use client'

// Product Search Popover — searchable product picker using Popover + Command.
//
// Props: { value, onChange, placeholder? }
// Button trigger shows the selected product name or placeholder.
// 200ms debounced search via api.listProducts.
// Results show product name + ND number + stock badge.
// Keyboard nav, clear (X) button.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Package,
  Search,
  Loader2,
  X,
  ChevronsUpDown,
  ImageIcon,
  Check,
} from 'lucide-react'
import { api, ApiError } from '@/lib/api-client'
import type { Product } from '@/lib/types'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

// ---------- Local stock-status helpers ----------
// Inlined to keep this batch to exactly 7 new files.

type StockStatus = 'in-stock' | 'low-stock' | 'out-of-stock'

const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  'in-stock': 'In Stock',
  'low-stock': 'Low Stock',
  'out-of-stock': 'Out of Stock',
}

const STOCK_STATUS_COLORS: Record<StockStatus, string> = {
  'in-stock': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'low-stock': 'border-amber-200 bg-amber-50 text-amber-700',
  'out-of-stock': 'border-rose-200 bg-rose-50 text-rose-700',
}

function getStockStatus(qty: number, threshold = 10): StockStatus {
  if (qty <= 0) return 'out-of-stock'
  if (qty <= threshold) return 'low-stock'
  return 'in-stock'
}

interface ProductSearchPopoverProps {
  value: string
  onChange: (id: string) => void
  placeholder?: string
}

const DEBOUNCE_MS = 200

export function ProductSearchPopover({
  value,
  onChange,
  placeholder = 'Select a product…',
}: ProductSearchPopoverProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [selected, setSelected] = useState<Product | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Load the selected product's display name when `value` changes externally.
  useEffect(() => {
    if (!value) {
      setSelected(null)
      return
    }
    if (selected?.id === value) return
    let active = true
    api
      .getProduct(value)
      .then((p) => {
        if (active) setSelected(p)
      })
      .catch(() => {
        if (active) setSelected(null)
      })
    return () => {
      active = false
    }
  }, [value, selected?.id])

  const runSearch = useCallback(async (q: string) => {
    setLoading(true)
    if (abortRef.current) abortRef.current.abort()
    const ac = new AbortController()
    abortRef.current = ac
    try {
      const res = await api.listProducts({
        page: 1,
        pageSize: 30,
        search: q.trim() || undefined,
        sortBy: 'updatedAt',
        sortDir: 'desc',
      })
      if (!ac.signal.aborted) setProducts(res.data ?? [])
    } catch {
      if (!ac.signal.aborted) setProducts([])
    } finally {
      if (!ac.signal.aborted) setLoading(false)
    }
  }, [])

  // Debounced search when the popover is open and the query changes.
  useEffect(() => {
    if (!open) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      runSearch(query)
    }, DEBOUNCE_MS)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, open, runSearch])

  const handleSelect = (p: Product) => {
    setSelected(p)
    onChange(p.id)
    setOpen(false)
    setQuery('')
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    setSelected(null)
    onChange('')
  }

  const triggerLabel = useMemo(() => {
    if (selected) return selected.productName
    return placeholder
  }, [selected, placeholder])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected?.primaryImageUrl ? (
              <img
                src={selected.primaryImageUrl}
                alt=""
                className="h-5 w-5 shrink-0 rounded object-cover"
              />
            ) : (
              <Package className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <span className={cn('truncate', !selected && 'text-muted-foreground')}>
              {triggerLabel}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {selected && (
              <X
                className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground"
                onClick={handleClear}
                role="button"
                aria-label="Clear selection"
              />
            )}
            <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[400px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search by name, ND, barcode, item code…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            {loading ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <CommandEmpty>
                {query.trim()
                  ? 'No products found.'
                  : 'Start typing to search products.'}
              </CommandEmpty>
            ) : (
              <CommandGroup heading="Products">
                {products.map((p) => (
                  <ProductOption
                    key={p.id}
                    product={p}
                    selected={p.id === value}
                    onSelect={() => handleSelect(p)}
                  />
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function ProductOption({
  product,
  selected,
  onSelect,
}: {
  product: Product
  selected: boolean
  onSelect: () => void
}) {
  const status = getStockStatus(product.totalWarehouses)
  return (
    <CommandItem
      value={product.id}
      onSelect={onSelect}
      className="gap-2"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
        {product.primaryImageUrl ? (
          <img src={product.primaryImageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{product.productName}</p>
        <p className="truncate text-[11px] text-muted-foreground">
          {product.ndNumber ? `ND ${product.ndNumber}` : '—'}
          {product.itemCode ? ` · ${product.itemCode}` : ''}
        </p>
      </div>
      <Badge
        variant="outline"
        className={cn('text-[9px] font-normal', STOCK_STATUS_COLORS[status])}
      >
        {STOCK_STATUS_LABELS[status]}
      </Badge>
      {selected && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
    </CommandItem>
  )
}

export default ProductSearchPopover
