'use client'

import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  ShoppingCart,
  Package,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  Eye,
  PackageCheck,
  Calendar,
  X,
  ChevronRight,
  StickyNote,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type {
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
  Warehouse,
  Product,
} from '@/lib/types'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { cn } from '@/lib/utils'
import { formatPrice, formatDate } from '@/lib/format'

// ----- Status metadata -----------------------------------------------------

type POStatus = 'draft' | 'sent' | 'partially-received' | 'received' | 'cancelled'

const STATUS_LABELS: Record<POStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  'partially-received': 'Partially Received',
  received: 'Received',
  cancelled: 'Cancelled',
}

// Badge colours per spec: draft=slate, sent=sky, partially-received=amber,
// received=emerald, cancelled=rose.
const STATUS_BADGE_CLASSES: Record<POStatus, string> = {
  draft: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
  sent: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300',
  'partially-received':
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300',
  received:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  cancelled:
    'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300',
}

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  ...(Object.keys(STATUS_LABELS) as POStatus[]).map((s) => ({
    value: s,
    label: STATUS_LABELS[s],
  })),
]

function asPOStatus(s: string): POStatus {
  return (STATUS_LABELS as Record<string, string>)[s] ? (s as POStatus) : 'draft'
}

// ----- Main view -----------------------------------------------------------

export function PurchaseOrdersView() {
  const [pos, setPOs] = useState<PurchaseOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [createOpen, setCreateOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const fetchPOs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.listPurchaseOrders(statusFilter === 'all' ? undefined : statusFilter)
      setPOs(res.data)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load purchase orders')
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    fetchPOs()
  }, [fetchPOs])

  const stats = useMemo(() => {
    const by: Record<POStatus, number> = {
      draft: 0,
      sent: 0,
      'partially-received': 0,
      received: 0,
      cancelled: 0,
    }
    for (const po of pos) by[asPOStatus(po.status)]++
    return {
      total: pos.length,
      open: pos
        .filter((p) => p.status === 'sent' || p.status === 'partially-received')
        .reduce((sum, p) => sum + p.grandTotal, 0),
      pending: pos.filter((p) => p.status === 'sent' || p.status === 'partially-received').length,
      received: by.received,
      draft: by.draft,
    }
  }, [pos])

  const handleDelete = async () => {
    if (!deleteId) return
    try {
      await api.deletePurchaseOrder(deleteId)
      toast.success('Purchase order deleted')
      setDeleteId(null)
      if (detailId === deleteId) setDetailId(null)
      fetchPOs()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to delete')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Purchase Orders</h2>
          <p className="text-sm text-muted-foreground">
            Create, send, and receive supplier purchase orders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={fetchPOs} aria-label="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button className="gap-1.5" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New PO
          </Button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total POs" value={stats.total} loading={loading} icon={ShoppingCart} tone="slate" />
        <StatCard
          label="Open value"
          value={formatPrice(stats.open)}
          loading={loading}
          icon={Package}
          tone="sky"
        />
        <StatCard label="Awaiting receipt" value={stats.pending} loading={loading} icon={PackageCheck} tone="amber" />
        <StatCard label="Fully received" value={stats.received} loading={loading} icon={PackageCheck} tone="emerald" />
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : pos.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <ShoppingCart className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium">No purchase orders yet</p>
              <p className="text-xs text-muted-foreground">
                Click <span className="font-medium">New PO</span> to create your first order.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>PO Number</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Order Date</TableHead>
                    <TableHead>Expected</TableHead>
                    <TableHead className="text-right">Grand Total</TableHead>
                    <TableHead className="text-center">Items</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pos.map((po) => (
                    <PORow
                      key={po.id}
                      po={po}
                      onView={() => setDetailId(po.id)}
                      onDelete={() => setDeleteId(po.id)}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create dialog */}
      <CreatePODialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          setCreateOpen(false)
          fetchPOs()
        }}
      />

      {/* Detail dialog */}
      <PODetailDialog
        id={detailId}
        onOpenChange={(o) => !o && setDetailId(null)}
        onChanged={fetchPOs}
        onDelete={(id) => {
          setDetailId(null)
          setDeleteId(id)
        }}
      />

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this purchase order?</AlertDialogTitle>
            <AlertDialogDescription>
              The PO and all its line items will be permanently removed. This action
              cannot be undone. POs that have already received stock cannot be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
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

// ----- Sub-components ------------------------------------------------------

function StatCard({
  label,
  value,
  loading,
  icon: Icon,
  tone,
}: {
  label: string
  value: number | string
  loading: boolean
  icon: React.ComponentType<{ className?: string }>
  tone: 'slate' | 'sky' | 'amber' | 'emerald'
}) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-md', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          {loading ? (
            <Skeleton className="h-6 w-16" />
          ) : (
            <p className="truncate text-xl font-semibold tabular-nums leading-tight">{value}</p>
          )}
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function PORow({
  po,
  onView,
  onDelete,
}: {
  po: PurchaseOrder
  onView: () => void
  onDelete: () => void
}) {
  const status = asPOStatus(po.status)
  const itemsCount = po._count?.items ?? po.items?.length ?? 0
  return (
    <TableRow
      className="cursor-pointer hover:bg-muted/40"
      onClick={onView}
    >
      <TableCell className="font-mono text-xs font-medium">{po.poNumber}</TableCell>
      <TableCell className="font-medium">{po.supplierName ?? '—'}</TableCell>
      <TableCell>
        <Badge variant="outline" className={cn('font-normal', STATUS_BADGE_CLASSES[status])}>
          {STATUS_LABELS[status]}
        </Badge>
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">{formatDate(po.orderDate)}</TableCell>
      <TableCell className="text-xs text-muted-foreground">{formatDate(po.expectedDeliveryDate)}</TableCell>
      <TableCell className="text-right font-medium tabular-nums">{formatPrice(po.grandTotal)}</TableCell>
      <TableCell className="text-center tabular-nums">{itemsCount}</TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onView} aria-label="View">
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
            onClick={onDelete}
            aria-label="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
}

// ----- Create dialog ------------------------------------------------------

interface CreateItemRow {
  key: string
  productId: string
  variantId: string
  quantity: string
  unitCost: string
}

function CreatePODialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onCreated: () => void
}) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loadingMeta, setLoadingMeta] = useState(false)
  const [saving, setSaving] = useState(false)

  const [supplierId, setSupplierId] = useState('')
  const [expectedDate, setExpectedDate] = useState('')
  const [notes, setNotes] = useState('')
  const [tax, setTax] = useState('')
  const [shipping, setShipping] = useState('')
  const [discount, setDiscount] = useState('')
  const [items, setItems] = useState<CreateItemRow[]>([])

  // Load suppliers + products when the dialog opens.
  useEffect(() => {
    if (!open) return
    setLoadingMeta(true)
    Promise.all([
      api.listSuppliers().catch(() => ({ data: [] as Supplier[] })),
      api.listProducts({ pageSize: 200 }).catch(() => ({ data: [] as Product[], total: 0, page: 1, pageSize: 200 })),
    ])
      .then(([s, p]) => {
        setSuppliers(s.data)
        setProducts(p.data)
      })
      .finally(() => setLoadingMeta(false))
  }, [open])

  // Reset the form when the dialog closes.
  useEffect(() => {
    if (open) return
    setSupplierId('')
    setExpectedDate('')
    setNotes('')
    setTax('')
    setShipping('')
    setDiscount('')
    setItems([])
  }, [open])

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        key: Math.random().toString(36).slice(2),
        productId: '',
        variantId: '',
        quantity: '1',
        unitCost: '0',
      },
    ])
  }

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key))
  }

  const updateItem = (key: string, patch: Partial<CreateItemRow>) => {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)))
  }

  // Compute totals.
  const subtotal = items.reduce((sum, i) => {
    const qty = Number(i.quantity) || 0
    const cost = Number(i.unitCost) || 0
    return sum + qty * cost
  }, 0)
  const taxNum = Number(tax) || 0
  const shippingNum = Number(shipping) || 0
  const discountNum = Number(discount) || 0
  const grandTotal = subtotal + taxNum + shippingNum - discountNum

  const handleSave = async () => {
    if (!supplierId) {
      toast.error('Select a supplier')
      return
    }
    if (items.length === 0) {
      toast.error('Add at least one line item')
      return
    }
    for (const [i, item] of items.entries()) {
      if (!item.productId) {
        toast.error(`Line ${i + 1}: select a product`)
        return
      }
      const qty = Number(item.quantity)
      if (!Number.isFinite(qty) || qty <= 0) {
        toast.error(`Line ${i + 1}: quantity must be positive`)
        return
      }
      const cost = Number(item.unitCost)
      if (!Number.isFinite(cost) || cost < 0) {
        toast.error(`Line ${i + 1}: unit cost must be non-negative`)
        return
      }
    }

    setSaving(true)
    try {
      await api.createPurchaseOrder({
        supplierId,
        expectedDeliveryDate: expectedDate || null,
        notes: notes.trim() || null,
        tax: taxNum,
        shipping: shippingNum,
        discount: discountNum,
        items: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId || null,
          quantity: Number(i.quantity),
          unitCost: Number(i.unitCost),
        })),
      })
      toast.success('Purchase order created')
      onCreated()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to create PO')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            New Purchase Order
          </DialogTitle>
          <DialogDescription>
            Choose a supplier, add line items, and the totals will compute automatically.
          </DialogDescription>
        </DialogHeader>

        {loadingMeta ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            {/* Supplier + dates */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Supplier</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select supplier…" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {suppliers.length === 0 && (
                  <p className="text-xs text-amber-600">
                    No suppliers found — add one first via the Suppliers page.
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Expected delivery date</Label>
                <Input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                />
              </div>
            </div>

            {/* Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Line items</Label>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={addItem}>
                  <Plus className="h-3.5 w-3.5" />
                  Add item
                </Button>
              </div>

              {items.length === 0 ? (
                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No items yet. Click <span className="font-medium">Add item</span> to start.
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <CreateItemRowCard
                      key={item.key}
                      index={idx}
                      item={item}
                      products={products}
                      onChange={(patch) => updateItem(item.key, patch)}
                      onRemove={() => removeItem(item.key)}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Charges + totals */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tax</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={tax}
                  onChange={(e) => setTax(e.target.value)}
                  placeholder="0.000"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Shipping</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={shipping}
                  onChange={(e) => setShipping(e.target.value)}
                  placeholder="0.000"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Discount</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  placeholder="0.000"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes for the supplier or the team…"
              />
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium tabular-nums">{formatPrice(subtotal)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-muted-foreground">+ Tax · Shipping · − Discount</span>
                <span className="tabular-nums">
                  {formatPrice(taxNum + shippingNum - discountNum)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t pt-2">
                <span className="font-semibold">Grand Total</span>
                <span className="text-base font-bold tabular-nums">{formatPrice(grandTotal)}</span>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || loadingMeta} className="gap-1.5">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
            {saving ? 'Creating…' : 'Create PO'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CreateItemRowCard({
  index,
  item,
  products,
  onChange,
  onRemove,
}: {
  index: number
  item: CreateItemRow
  products: Product[]
  onChange: (patch: Partial<CreateItemRow>) => void
  onRemove: () => void
}) {
  const selectedProduct = products.find((p) => p.id === item.productId)
  const variants = selectedProduct?.variants ?? []

  // Reset variant when the product changes.
  useEffect(() => {
    if (item.productId && selectedProduct) {
      if (item.variantId && !variants.some((v) => v.id === item.variantId)) {
        onChange({ variantId: '' })
      }
    }
     
  }, [item.productId])

  const lineTotal =
    (Number(item.quantity) || 0) * (Number(item.unitCost) || 0)

  return (
    <div className="rounded-md border p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">Item {index + 1}</span>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          onClick={onRemove}
          aria-label="Remove item"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-12">
        <div className="space-y-1 sm:col-span-5">
          <Label className="text-[11px]">Product</Label>
          <Select
            value={item.productId}
            onValueChange={(v) => onChange({ productId: v, variantId: '' })}
          >
            <SelectTrigger className="h-9">
              <SelectValue placeholder="Select product…" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {products.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.productName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 sm:col-span-3">
          <Label className="text-[11px]">Variant (optional)</Label>
          <Select
            value={item.variantId || '__none__'}
            onValueChange={(v) => onChange({ variantId: v === '__none__' ? '' : v })}
            disabled={!item.productId || variants.length === 0}
          >
            <SelectTrigger className="h-9">
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">— none —</SelectItem>
              {variants.map((v) => (
                <SelectItem key={v.id} value={v.id!}>
                  {v.name}
                  {v.sku ? ` · ${v.sku}` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px]">Qty</Label>
          <Input
            type="number"
            min="1"
            step="1"
            className="h-9"
            value={item.quantity}
            onChange={(e) => onChange({ quantity: e.target.value })}
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-[11px]">Unit Cost</Label>
          <Input
            type="number"
            min="0"
            step="0.001"
            className="h-9"
            value={item.unitCost}
            onChange={(e) => onChange({ unitCost: e.target.value })}
          />
        </div>
      </div>
      <div className="mt-2 text-right text-xs text-muted-foreground">
        Line total: <span className="font-medium tabular-nums text-foreground">{formatPrice(lineTotal)}</span>
      </div>
    </div>
  )
}

// ----- Detail dialog ------------------------------------------------------

function PODetailDialog({
  id,
  onOpenChange,
  onChanged,
  onDelete,
}: {
  id: string | null
  onOpenChange: (o: boolean) => void
  onChanged: () => void
  onDelete: (id: string) => void
}) {
  const [po, setPO] = useState<PurchaseOrder | null>(null)
  const [loading, setLoading] = useState(false)
  const [receiveOpen, setReceiveOpen] = useState(false)

  const fetchPO = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const detail = await api.getPurchaseOrder(id)
      setPO(detail)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load PO')
      setPO(null)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (id) fetchPO()
    else setPO(null)
  }, [id, fetchPO])

  const status = po ? asPOStatus(po.status) : 'draft'

  return (
    <Dialog open={!!id} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2 pr-8">
            <span className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              {po?.poNumber ?? 'Purchase Order'}
            </span>
            {po && (
              <Badge variant="outline" className={cn('font-normal', STATUS_BADGE_CLASSES[status])}>
                {STATUS_LABELS[status]}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {po
              ? `${po.supplierName ?? 'Unknown supplier'} · ordered ${formatDate(po.orderDate)}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : !po ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Not found.</div>
        ) : (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            {/* Meta row */}
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <MetaTile label="Order date" value={formatDate(po.orderDate)} icon={Calendar} />
              <MetaTile label="Expected" value={formatDate(po.expectedDeliveryDate)} icon={Calendar} />
              <MetaTile label="Received" value={formatDate(po.receivedDate)} icon={PackageCheck} />
              <MetaTile label="Created by" value={po.createdBy} icon={ShoppingCart} />
            </div>

            {/* Status changer */}
            <StatusChanger
              po={po}
              onChanged={() => {
                fetchPO()
                onChanged()
              }}
            />

            {/* Items table */}
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Ordered</TableHead>
                    <TableHead className="text-right">Received</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead className="text-right">Unit Cost</TableHead>
                    <TableHead className="text-right">Line Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(po.items ?? []).map((it) => (
                    <POItemRow key={it.id} item={it} />
                  ))}
                  {(!po.items || po.items.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                        No items.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Totals + notes */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border bg-muted/30 p-3 text-sm">
                <TotalsRow label="Subtotal" value={formatPrice(po.subtotal)} />
                <TotalsRow label="Tax" value={formatPrice(po.tax)} />
                <TotalsRow label="Shipping" value={formatPrice(po.shipping)} />
                <TotalsRow label="Discount" value={`− ${formatPrice(po.discount)}`} />
                <div className="mt-2 flex items-center justify-between border-t pt-2">
                  <span className="font-semibold">Grand Total</span>
                  <span className="text-base font-bold tabular-nums">{formatPrice(po.grandTotal)}</span>
                </div>
              </div>
              <div className="rounded-md border p-3 text-sm">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <StickyNote className="h-3.5 w-3.5" />
                  Notes
                </div>
                <p className="whitespace-pre-wrap text-sm">
                  {po.notes?.trim() || <span className="text-muted-foreground">No notes.</span>}
                </p>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            className="gap-1.5 text-destructive hover:text-destructive"
            onClick={() => po && onDelete(po.id)}
            disabled={!po || po.status === 'received' || po.status === 'partially-received'}
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
          <div className="flex-1" />
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {po && po.status !== 'cancelled' && po.status !== 'received' && (
            <Button
              className="gap-1.5"
              onClick={() => setReceiveOpen(true)}
              disabled={(po.items ?? []).length === 0}
            >
              <PackageCheck className="h-4 w-4" />
              Receive Stock
            </Button>
          )}
        </DialogFooter>
      </DialogContent>

      {/* Receive dialog */}
      {po && (
        <ReceiveDialog
          open={receiveOpen}
          onOpenChange={setReceiveOpen}
          po={po}
          onReceived={() => {
            setReceiveOpen(false)
            fetchPO()
            onChanged()
          }}
        />
      )}
    </Dialog>
  )
}

function MetaTile({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: string
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <div className="rounded-md border bg-muted/30 p-2.5">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <p className="mt-0.5 text-xs font-medium">{value}</p>
    </div>
  )
}

function TotalsRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

function POItemRow({ item }: { item: PurchaseOrderItem }) {
  const remaining = Math.max(0, item.quantity - item.receivedQty)
  const fullyReceived = item.receivedQty >= item.quantity
  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{item.productName ?? item.productId}</div>
        {item.variantId && (
          <div className="text-[11px] text-muted-foreground">Variant: {item.variantId}</div>
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
      <TableCell className="text-right tabular-nums">
        <span
          className={cn(
            fullyReceived ? 'text-emerald-600' : item.receivedQty > 0 ? 'text-amber-600' : '',
          )}
        >
          {item.receivedQty}
        </span>
      </TableCell>
      <TableCell className="text-right tabular-nums text-muted-foreground">{remaining}</TableCell>
      <TableCell className="text-right tabular-nums">{formatPrice(item.unitCost)}</TableCell>
      <TableCell className="text-right tabular-nums font-medium">
        {formatPrice(item.quantity * item.unitCost)}
      </TableCell>
    </TableRow>
  )
}

function StatusChanger({
  po,
  onChanged,
}: {
  po: PurchaseOrder
  onChanged: () => void
}) {
  const [status, setStatus] = useState(po.status)
  const [saving, setSaving] = useState(false)
  const current = asPOStatus(po.status)

  useEffect(() => {
    setStatus(po.status)
  }, [po.status])

  const apply = async () => {
    if (status === po.status) return
    setSaving(true)
    try {
      await api.updatePurchaseOrder(po.id, { status })
      toast.success(`Status updated to ${STATUS_LABELS[asPOStatus(status)]}`)
      onChanged()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to update status')
      setStatus(po.status)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3 p-3">
        <div className="flex-1 space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STATUS_LABELS) as POStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          size="sm"
          onClick={apply}
          disabled={saving || status === current}
          className="gap-1.5"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ChevronRight className="h-3.5 w-3.5" />}
          Apply
        </Button>
      </CardContent>
    </Card>
  )
}

// ----- Receive dialog ----------------------------------------------------

function ReceiveDialog({
  open,
  onOpenChange,
  po,
  onReceived,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  po: PurchaseOrder
  onReceived: () => void
}) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [warehouseId, setWarehouseId] = useState('')
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    api
      .listWarehouses()
      .then((res) => setWarehouses(res.data))
      .catch(() => setWarehouses([]))
  }, [open])

  // Reset quantities when opening.
  useEffect(() => {
    if (!open) {
      setWarehouseId('')
      setQtyMap({})
    }
  }, [open])

  const items = (po.items ?? []).filter((it) => it.receivedQty < it.quantity)

  // Default each item's receive qty to its remaining count for speed.
  useEffect(() => {
    if (!open) return
    const next: Record<string, string> = {}
    for (const it of items) {
      next[it.id!] = String(Math.max(0, it.quantity - it.receivedQty))
    }
    setQtyMap(next)
     
  }, [open, po.id])

  const totalReceiving = items.reduce((sum, it) => {
    const v = Number(qtyMap[it.id!]) || 0
    return sum + v
  }, 0)

  const handleReceive = async () => {
    if (!warehouseId) {
      toast.error('Select a warehouse')
      return
    }
    const payload: { itemId: string; receiveQty: number }[] = []
    for (const it of items) {
      const q = Number(qtyMap[it.id!]) || 0
      if (q <= 0) continue
      const remaining = it.quantity - it.receivedQty
      if (q > remaining) {
        toast.error(`Cannot receive ${q} for "${it.productName ?? it.productId}" — only ${remaining} remaining`)
        return
      }
      payload.push({ itemId: it.id!, receiveQty: q })
    }
    if (payload.length === 0) {
      toast.error('Enter at least one positive quantity')
      return
    }

    setSaving(true)
    try {
      await api.receivePurchaseOrder(po.id, warehouseId, payload)
      toast.success(`Received ${payload.reduce((s, p) => s + p.receiveQty, 0)} unit(s) into stock`)
      onReceived()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to receive stock')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5" />
            Receive Stock — {po.poNumber}
          </DialogTitle>
          <DialogDescription>
            Enter the quantities received for each line item. Stock will be added to the
            chosen warehouse and an immutable ledger row will be recorded for each item.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Receive into warehouse</Label>
            <Select value={warehouseId} onValueChange={setWarehouseId}>
              <SelectTrigger>
                <SelectValue placeholder="Select warehouse…" />
              </SelectTrigger>
              <SelectContent>
                {warehouses.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name} <span className="text-xs text-muted-foreground">({w.code})</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {warehouses.length === 0 && (
              <p className="text-xs text-amber-600">
                No warehouses found — add one first via the Warehouses page.
              </p>
            )}
          </div>

          {items.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              All items are fully received.
            </div>
          ) : (
            <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
              {items.map((it) => {
                const remaining = it.quantity - it.receivedQty
                const v = Number(qtyMap[it.id!]) || 0
                const over = v > remaining
                return (
                  <div
                    key={it.id}
                    className="flex items-center gap-3 rounded-md border p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={it.productName ?? it.productId}>
                        {it.productName ?? it.productId}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Ordered {it.quantity} · received {it.receivedQty} ·{' '}
                        <span className="font-medium">{remaining} remaining</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min="0"
                        max={remaining}
                        step="1"
                        value={qtyMap[it.id!] ?? ''}
                        onChange={(e) =>
                          setQtyMap((m) => ({ ...m, [it.id!]: e.target.value }))
                        }
                        className={cn(
                          'h-9 w-24 tabular-nums',
                          over && 'border-destructive focus-visible:ring-destructive',
                        )}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total units to receive</span>
              <span className="font-bold tabular-nums">{totalReceiving}</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={handleReceive}
            disabled={saving || items.length === 0}
            className="gap-1.5"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackageCheck className="h-4 w-4" />}
            {saving ? 'Receiving…' : 'Receive stock'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
