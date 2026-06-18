'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Truck,
  Loader2,
  Power,
  Search,
  User,
  Phone,
  Mail,
  Globe,
  MapPin,
  ExternalLink,
  ClipboardList,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type Supplier } from '@/lib/api-client'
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
import { ComboboxSingle } from '@/components/pim/combobox'
import { COUNTRIES } from '@/lib/options'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

export function SuppliersView() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null)
  const [search, setSearch] = useState('')

  const fetch = async () => {
    setLoading(true)
    try {
      const res = await api.listSuppliers(true)
      setSuppliers(res.data)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load suppliers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetch()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return suppliers
    return suppliers.filter((s) => {
      return (
        s.name.toLowerCase().includes(q) ||
        (s.contactPerson ?? '').toLowerCase().includes(q) ||
        (s.email ?? '').toLowerCase().includes(q) ||
        (s.phone ?? '').toLowerCase().includes(q) ||
        (s.country ?? '').toLowerCase().includes(q)
      )
    })
  }, [suppliers, search])

  const handleToggleActive = async (s: Supplier) => {
    try {
      await api.updateSupplier(s.id, { isActive: !s.isActive })
      toast.success(s.isActive ? 'Supplier disabled' : 'Supplier enabled')
      fetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Update failed')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await api.deleteSupplier(deleteTarget.id)
      const cascaded = (res as { success: boolean; cascaded?: { purchaseOrders?: number } }).cascaded
      const poCount = cascaded?.purchaseOrders ?? 0
      toast.success(
        poCount > 0
          ? `Supplier deleted (cascade removed ${poCount} purchase order${poCount === 1 ? '' : 's'})`
          : 'Supplier deleted',
      )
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-4 w-4" />
                Suppliers
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Manage vendor records. Each supplier can be linked to purchase orders and carries
                its own contact, address and country information.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search suppliers…"
                  className="h-9 w-full pl-8 sm:w-[220px]"
                />
              </div>
              <Button className="gap-1.5" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" />
                Add supplier
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-44 w-full" />
              ))}
            </div>
          ) : suppliers.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No suppliers yet. Click “Add supplier” to create the first one.
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No suppliers match “{search}”. Try a different search.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((s) => (
                <div
                  key={s.id}
                  className={cn(
                    'flex flex-col rounded-lg border p-4',
                    !s.isActive && 'bg-muted/30 opacity-70',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{s.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {s.country && (
                          <Badge variant="outline" className="text-[10px]">
                            <MapPin className="mr-1 h-2.5 w-2.5" />
                            {s.country}
                          </Badge>
                        )}
                        {!s.isActive && (
                          <Badge variant="secondary" className="text-[10px]">
                            Disabled
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleToggleActive(s)}
                        title={s.isActive ? 'Disable' : 'Enable'}
                      >
                        <Power className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditing(s)}
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(s)}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-col gap-1.5 text-xs text-muted-foreground">
                    {s.contactPerson && (
                      <span className="flex items-center gap-1.5">
                        <User className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.contactPerson}</span>
                      </span>
                    )}
                    {s.phone && (
                      <span className="flex items-center gap-1.5">
                        <Phone className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.phone}</span>
                      </span>
                    )}
                    {s.email && (
                      <a
                        href={`mailto:${s.email}`}
                        className="flex items-center gap-1.5 hover:text-foreground hover:underline"
                      >
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.email}</span>
                      </a>
                    )}
                    {s.website && (
                      <a
                        href={s.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 hover:text-foreground hover:underline"
                      >
                        <Globe className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.website.replace(/^https?:\/\//, '')}</span>
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      </a>
                    )}
                  </div>

                  <div className="mt-auto flex items-center gap-3 border-t pt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <ClipboardList className="h-3 w-3" />
                      <span className="font-semibold text-foreground">
                        {formatNumber(s._count?.purchaseOrders ?? 0)}
                      </span>{' '}
                      PO{s._count?.purchaseOrders === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <SupplierDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={() => {
          setCreating(false)
          fetch()
        }}
      />
      <SupplierDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        supplier={editing}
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
              This will permanently delete the supplier
              {deleteTarget && (deleteTarget._count?.purchaseOrders ?? 0) > 0 ? (
                <>
                  {' '}
                  and cascade-delete{' '}
                  <strong>
                    {deleteTarget._count?.purchaseOrders} purchase order
                    {deleteTarget._count?.purchaseOrders === 1 ? '' : 's'}
                  </strong>{' '}
                  (and their line items) linked to it.
                </>
              ) : (
                <>.</>
              )}{' '}
              This action cannot be undone.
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

function SupplierDialog({
  open,
  onOpenChange,
  supplier,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  supplier?: Supplier | null
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [address, setAddress] = useState('')
  const [country, setCountry] = useState('')
  const [notes, setNotes] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setName(supplier?.name ?? '')
      setContactPerson(supplier?.contactPerson ?? '')
      setPhone(supplier?.phone ?? '')
      setEmail(supplier?.email ?? '')
      setWebsite(supplier?.website ?? '')
      setAddress(supplier?.address ?? '')
      setCountry(supplier?.country ?? '')
      setNotes(supplier?.notes ?? '')
      setIsActive(supplier?.isActive ?? true)
    }
  }, [open, supplier])

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: name.trim(),
        contactPerson: contactPerson.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        website: website.trim() || null,
        address: address.trim() || null,
        country: country || null,
        notes: notes.trim() || null,
        isActive,
      }
      if (supplier) {
        await api.updateSupplier(supplier.id, payload)
        toast.success('Supplier updated')
      } else {
        await api.createSupplier(payload)
        toast.success('Supplier created')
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{supplier ? 'Edit supplier' : 'New supplier'}</DialogTitle>
          <DialogDescription>
            A supplier is an external vendor you purchase stock from. Suppliers can be linked to
            purchase orders for full procurement tracking.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[70vh] space-y-4 overflow-y-auto py-2 pr-1">
          <div className="space-y-1.5">
            <Label>
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Al Jazeera Trading Co."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Contact person</Label>
              <Input
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="e.g. Ahmed Hassan"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+965 2222 3333"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="info@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Website</Label>
              <Input
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="example.com"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Country</Label>
            <ComboboxSingle
              options={COUNTRIES}
              value={country}
              onChange={setCountry}
              placeholder="Select country…"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Address</Label>
            <Textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, area, city, postal code"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Payment terms, lead time, internal notes…"
            />
          </div>
          <label className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="text-sm font-medium">Active</p>
              <p className="text-xs text-muted-foreground">
                Disabled suppliers are hidden from new purchase orders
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
