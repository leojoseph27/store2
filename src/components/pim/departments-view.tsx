'use client'

import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, FolderTree, Loader2, Power, ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type Department } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

export function DepartmentsView() {
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Department | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null)
  const setView = useApp((s) => s.setView)
  const setListQuery = useApp((s) => s.setListQuery)

  const fetch = async () => {
    setLoading(true)
    try {
      const res = await api.listDepartments(true)
      setDepartments(res.data)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load departments')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetch()
  }, [])

  const handleToggleActive = async (dept: Department) => {
    try {
      await api.updateDepartment(dept.id, { isActive: !dept.isActive })
      toast.success(dept.isActive ? 'Department disabled' : 'Department enabled')
      fetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Update failed')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await api.deleteDepartment(deleteTarget.id)
      toast.success('Department deleted')
      setDeleteTarget(null)
      fetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Delete failed')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <FolderTree className="h-4 w-4" />
                Departments
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Organize products by department → category. Fully database-driven — add unlimited departments without code changes.
              </p>
            </div>
            <Button className="gap-1.5" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" />
              Add department
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : departments.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No departments yet. Click “Add department” to create the first one.
            </p>
          ) : (
            <div className="space-y-3">
              {departments.map((dept) => (
                <div
                  key={dept.id}
                  className={cn(
                    'flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between',
                    !dept.isActive && 'bg-muted/30 opacity-70',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{dept.name}</span>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {dept.slug}
                      </Badge>
                      {!dept.isActive && (
                        <Badge variant="secondary" className="text-[10px]">
                          Disabled
                        </Badge>
                      )}
                    </div>
                    {dept.description && (
                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{dept.description}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                      <span>
                        <span className="font-semibold text-foreground">
                          {formatNumber(dept._count?.categories ?? 0)}
                        </span>{' '}
                        categories
                      </span>
                      <span>
                        <span className="font-semibold text-foreground">
                          {formatNumber(dept._count?.products ?? 0)}
                        </span>{' '}
                        products
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        setListQuery({ departmentId: dept.id, categoryId: undefined, page: 1 })
                        setView('products')
                      }}
                    >
                      View products
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => handleToggleActive(dept)}
                      title={dept.isActive ? 'Disable' : 'Enable'}
                    >
                      <Power className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setEditing(dept)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(dept)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <DepartmentDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={() => {
          setCreating(false)
          fetch()
        }}
      />
      <DepartmentDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        department={editing}
        onSaved={() => {
          setEditing(null)
          fetch()
        }}
      />
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the department and all its categories. Products
              will be unassigned (department/category set to none) but not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function DepartmentDialog({
  open,
  onOpenChange,
  department,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  department?: Department | null
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setName(department?.name ?? '')
      setDescription(department?.description ?? '')
      setIsActive(department?.isActive ?? true)
    }
  }, [open, department])

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }
    setSaving(true)
    try {
      if (department) {
        await api.updateDepartment(department.id, { name, description, isActive })
        toast.success('Department updated')
      } else {
        await api.createDepartment({ name, description, isActive })
        toast.success('Department created')
      }
      onSaved()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{department ? 'Edit department' : 'New department'}</DialogTitle>
          <DialogDescription>
            A department groups related categories. Example: Houseware, Supermarket Equipment.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Electronics" />
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description of this department"
            />
          </div>
          <label className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="text-sm font-medium">Active</p>
              <p className="text-xs text-muted-foreground">Disabled departments are hidden from product creation</p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving} className="gap-1.5">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
