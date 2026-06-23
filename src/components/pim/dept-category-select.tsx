'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { api, ApiError } from '@/lib/api-client'
import type { Category, Department } from '@/lib/types'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type DeptCategoryMode = 'filter' | 'assign' | 'assign-category'

export interface DeptCategorySelectProps {
  mode: DeptCategoryMode
  departmentId?: string | null
  categoryId?: string | null
  onDepartmentChange?: (id: string | null) => void
  onCategoryChange?: (id: string | null) => void
  deptWidth?: string
  catWidth?: string
  categoryDisabled?: boolean
  className?: string
  /** When set to "department" or "category", only render that single select. */
  only?: 'department' | 'category'
}

const ALL = '__all__'
const NONE = '__none__'

export function DeptCategorySelect({
  mode,
  departmentId,
  categoryId,
  onDepartmentChange,
  onCategoryChange,
  deptWidth = 'w-full',
  catWidth = 'w-full',
  categoryDisabled,
  className,
  only,
}: DeptCategorySelectProps) {
  const [departments, setDepartments] = useState<Department[]>([])
  const [allCategories, setAllCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.listDepartments(), api.listCategories(undefined, true)])
      .then(([d, c]) => {
        if (cancelled) return
        setDepartments(d.data ?? [])
        setAllCategories(c.data ?? [])
      })
      .catch((e) => {
        if (cancelled) return
        console.error('DeptCategorySelect load failed', e instanceof ApiError ? e.message : e)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Categories filtered by the selected department (when a department is chosen).
  const categories = useMemo(() => {
    if (!departmentId) return allCategories
    return allCategories.filter((c) => c.departmentId === departmentId)
  }, [allCategories, departmentId])

  const handleDeptChange = (val: string) => {
    if (mode === 'filter') {
      if (val === ALL) {
        onDepartmentChange?.(null)
      } else {
        onDepartmentChange?.(val)
      }
      // Reset category when department changes so we never show stale pairings.
      onCategoryChange?.(null)
    } else if (mode === 'assign') {
      if (val === NONE) {
        onDepartmentChange?.(null)
      } else {
        onDepartmentChange?.(val)
      }
      onCategoryChange?.(null)
    } else {
      // assign-category: dept is an optional filter
      if (val === NONE) {
        onDepartmentChange?.(null)
      } else {
        onDepartmentChange?.(val)
      }
      onCategoryChange?.(null)
    }
  }

  const handleCatChange = (val: string) => {
    if (mode === 'filter') {
      onCategoryChange?.(val === ALL ? null : val)
    } else {
      onCategoryChange?.(val === NONE ? null : val)
    }
  }

  // Determine currently selected display value for the controlled Select.
  const deptValue = departmentId ?? (mode === 'filter' ? ALL : NONE)
  const catValue = categoryId ?? (mode === 'filter' ? ALL : NONE)

  const isCatDisabled = categoryDisabled || loading

  const showDept = only !== 'category'
  const showCat = only !== 'department'

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {showDept && (
        <Select value={deptValue} onValueChange={handleDeptChange} disabled={loading}>
          <SelectTrigger className={cn(deptWidth, 'min-w-[160px]', deptWidth === 'hidden' && 'hidden')}>
            {loading ? (
              <span className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Loading…
              </span>
            ) : (
              <SelectValue placeholder={mode === 'filter' ? 'All departments' : 'Select department'} />
            )}
          </SelectTrigger>
          <SelectContent>
            {mode === 'filter' && <SelectItem value={ALL}>All departments</SelectItem>}
            {mode !== 'filter' && <SelectItem value={NONE}>— No department —</SelectItem>}
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {showCat && (
        <Select
          value={catValue}
          onValueChange={handleCatChange}
          disabled={isCatDisabled}
        >
          <SelectTrigger className={cn(catWidth, 'min-w-[160px]', catWidth === 'hidden' && 'hidden')}>
            <SelectValue
              placeholder={mode === 'filter' ? 'All categories' : 'Select category'}
            />
          </SelectTrigger>
          <SelectContent>
            {mode === 'filter' && <SelectItem value={ALL}>All categories</SelectItem>}
            {mode !== 'filter' && <SelectItem value={NONE}>— No category —</SelectItem>}
            {categories.length === 0 && (
              <SelectItem value={mode === 'filter' ? ALL : NONE} disabled>
                No categories available
              </SelectItem>
            )}
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  )
}
