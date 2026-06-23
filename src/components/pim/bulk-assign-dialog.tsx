'use client'

import { useEffect, useState } from 'react'
import { FolderInput, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { DeptCategorySelect } from './dept-category-select'

export type BulkAssignMode = 'move' | 'department' | 'category'

export interface BulkAssignDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  ids: string[]
  mode: BulkAssignMode
  onDone?: () => void
}

export function BulkAssignDialog({
  open,
  onOpenChange,
  ids,
  mode,
  onDone,
}: BulkAssignDialogProps) {
  const [departmentId, setDepartmentId] = useState<string | null>(null)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Reset state whenever the dialog re-opens or mode changes.
  useEffect(() => {
    if (open) {
      setDepartmentId(null)
      setCategoryId(null)
      setSaving(false)
    }
  }, [open, mode])

  const count = ids.length

  const validate = (): string | null => {
    if (count === 0) return 'No products selected.'
    if (mode === 'move') {
      if (!departmentId && !categoryId) {
        return 'Please select a department or category to move to.'
      }
    }
    if (mode === 'department' && !departmentId) {
      return 'Please select a department.'
    }
    if (mode === 'category' && !categoryId) {
      return 'Please select a category.'
    }
    return null
  }

  const handleAssign = async () => {
    const err = validate()
    if (err) {
      toast.error(err)
      return
    }

    setSaving(true)
    try {
      if (mode === 'move') {
        const res = await api.bulkMove(ids, departmentId ?? '', categoryId ?? '')
        toast.success(`Moved ${res.moved} product${res.moved === 1 ? '' : 's'}`)
      } else if (mode === 'department') {
        const res = await api.bulkAssignDepartment(ids, departmentId!)
        toast.success(`Updated ${res.updated} product${res.updated === 1 ? '' : 's'}`)
      } else if (mode === 'category') {
        const res = await api.bulkAssignCategory(ids, categoryId!)
        toast.success(`Updated ${res.updated} product${res.updated === 1 ? '' : 's'}`)
      }
      onOpenChange(false)
      onDone?.()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Bulk update failed')
    } finally {
      setSaving(false)
    }
  }

  const title =
    mode === 'move'
      ? 'Move products'
      : mode === 'department'
        ? 'Assign department'
        : 'Assign category'

  const description =
    mode === 'move'
      ? `Move ${count} product${count === 1 ? '' : 's'} to a new department and/or category.`
      : mode === 'department'
        ? `Assign ${count} product${count === 1 ? '' : 's'} to a department.`
        : `Assign ${count} product${count === 1 ? '' : 's'} to a category.`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderInput className="h-4 w-4 text-muted-foreground" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {(mode === 'move' || mode === 'department') && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Department</label>
              <DeptCategorySelect
                mode="assign"
                only="department"
                departmentId={departmentId}
                categoryId={null}
                onDepartmentChange={setDepartmentId}
                onCategoryChange={() => {}}
                deptWidth="w-full"
                catWidth="hidden"
              />
            </div>
          )}

          {(mode === 'move' || mode === 'category') && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Category</label>
              <DeptCategorySelect
                mode={mode === 'move' ? 'assign' : 'assign-category'}
                departmentId={departmentId}
                categoryId={categoryId}
                onDepartmentChange={setDepartmentId}
                onCategoryChange={setCategoryId}
                deptWidth={mode === 'move' ? 'hidden' : 'w-full'}
                catWidth="w-full"
                categoryDisabled={false}
              />
            </div>
          )}

          {mode === 'category' && (
            <p className="text-xs text-muted-foreground">
              Tip: optionally pick a department first to filter the category list.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleAssign} disabled={saving || count === 0}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {mode === 'move' ? 'Move' : 'Assign'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
