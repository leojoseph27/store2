'use client'

import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Warehouse as WarehouseIcon, Loader2, Power, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type Warehouse } from '@/lib/api-client'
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

// Warehouse rows can optionally include _count of related inventory/transactions
// for richer list display.  Older API responses may omit these.
type WarehouseWithCounts = Warehouse & {
  _count?: { variantInventory?: number; inventoryTransactions?: number }
}

export function WarehousesView() {
  const [warehouses, setWarehouses] = useState<WarehouseWithCounts[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<WarehouseWithCounts | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<WarehouseWithCounts | null>(null)

  const fetch = async () => {
    setLoading(true)
    try {
      const res = await api.listWarehouses(true)
      setWarehouses(res.data)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load warehouses')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetch()
  }, [])

  const handleToggleActive = async (w: WarehouseWithCounts) => {
    try {
      await api.updateWarehouse(w.id, { isActive: !w.isActive })
      toast.success(w.isActive ? 'Warehouse disabled' : 'Warehouse enabled')
      fetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Update failed')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await api.deleteWarehouse(deleteTarget.id)
      toast.success('Warehouse deleted')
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
                <WarehouseIcon className="h-4 w-4" />
                Warehouses
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Manage physical stock locations. Each warehouse holds per-variant inventory and is
                referenced by stock movements. Fully database-driven — add unlimited warehouses.
              </p>
            </div>
            <Button className="gap-1.5" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" />
              Add warehouse
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-40 w-full" />
              ))}
            </div>
          ) : warehouses.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No warehouses yet. Click “Add warehouse” to create the first one.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {warehouses.map((w) => (
                <div
                  key={w.id}
                  className={cn(
                    'flex flex-col rounded-lg border p-4',
                    !w.isActive && 'bg-muted/30 opacity-70',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold">{w.name}</span>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {w.code}
                        </Badge>
                      </div>
                      {!w.isActive && (
                        <Badge variant="secondary" className="mt-1 text-[10px]">
                          Disabled
                        </Badge>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleToggleActive(w)}
                        title={w.isActive ? 'Disable' : 'Enable'}
                      >
                        <Power className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditing(w)}
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(w)}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {w.address && (
                    <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                      <span className="line-clamp-2">{w.address}</span>
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap gap-4 pt-3 text-xs text-muted-foreground">
                    <span>
                      <span className="font-semibold text-foreground">
                        {formatNumber(w._count?.variantInventory ?? 0)}
                      </span>{' '}
                      inventory
                    </span>
                    <span>
                      <span className="font-semibold text-foreground">
                        {formatNumber(w._count?.inventoryTransactions ?? 0)}
                      </span>{' '}
                      movements
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <WarehouseDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={() => {
          setCreating(false)
          fetch()
        }}
      />
      <WarehouseDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        warehouse={editing}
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
              This will permanently delete the warehouse. If any stock-on-hand is still recorded
              against this warehouse the operation will be blocked — reassign or zero out the
              inventory first. Historical inventory transactions referencing this warehouse will
              have their warehouse field cleared.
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

function WarehouseDialog({
  open,
  onOpenChange,
  warehouse,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  warehouse?: WarehouseWithCounts | null
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [address, setAddress] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setName(warehouse?.name ?? '')
      setCode(warehouse?.code ?? '')
      setAddress(warehouse?.address ?? '')
      setIsActive(warehouse?.isActive ?? true)
    }
  }, [open, warehouse])

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }
    if (!code.trim()) {
      toast.error('Code is required')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        address: address.trim() || null,
        isActive,
      }
      if (warehouse) {
        await api.updateWarehouse(warehouse.id, payload)
        toast.success('Warehouse updated')
      } else {
        await api.createWarehouse(payload)
        toast.success('Warehouse created')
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
          <DialogTitle>{warehouse ? 'Edit warehouse' : 'New warehouse'}</DialogTitle>
          <DialogDescription>
            A warehouse is a physical stock location. Variants keep per-warehouse stock-on-hand,
            and every movement is logged for audit.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Shuwaikh Showroom"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Code</Label>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. SHOWROOM"
              className="font-mono uppercase"
            />
            <p className="text-xs text-muted-foreground">
              Short uppercase identifier used in inventory records and reports.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Address</Label>
            <Textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, area, city, country"
            />
          </div>
          <label className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="text-sm font-medium">Active</p>
              <p className="text-xs text-muted-foreground">
                Disabled warehouses are hidden from new stock movements
              </p>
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
