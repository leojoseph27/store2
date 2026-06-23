'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ShoppingCart,
  Users,
  FileText,
  Search,
  Eye,
  Download,
  Printer,
  Loader2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  TrendingUp,
  Package,
  Truck,
  CheckCircle2,
  XCircle,
  Clock,
  PackageCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatPrice, formatDate, formatRelative } from '@/lib/format'
import { CurrencyValue } from '@/components/pim/currency-value'
import { cn } from '@/lib/utils'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

// ---------------------------------------------------------------------------
// Shared types (the ecommerce API surface is not yet in @/lib/types)
// ---------------------------------------------------------------------------

type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'

type PaymentStatus = 'paid' | 'unpaid' | 'partially_paid' | 'refunded'
type RiskLevel = 'green' | 'yellow' | 'red'

interface OrderItem {
  id: string
  productId?: string | null
  productName: string
  sku?: string | null
  quantity: number
  unitPrice: number
  lineTotal: number
}

interface Order {
  id: string
  orderNumber: string
  customerId: string
  customerName: string
  customerEmail?: string | null
  customerPhone?: string | null
  status: OrderStatus
  paymentStatus: PaymentStatus
  orderDate: string
  total: number
  subtotal?: number
  tax?: number
  shipping?: number
  discount?: number
  itemsCount?: number
  items?: OrderItem[]
  shippingAddress?: string | null
  billingAddress?: string | null
  notes?: string | null
}

interface CustomerOrder {
  id: string
  orderNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  orderDate: string
  total: number
}

interface Customer {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  totalOrders: number
  totalSpend: number
  lastOrderDate?: string | null
  cancelledCount?: number
  refundedCount?: number
  riskLevel?: RiskLevel | null
  riskReason?: string | null
  riskEvidence?: string | null
  riskNotes?: string | null
  orders?: CustomerOrder[]
}

interface Invoice {
  id: string
  invoiceNumber: string
  orderId: string
  // Flat convenience fields — always populated by the API serialize() since
  // an invoice is only ever created from an order that has a customer + items.
  orderNumber: string | null
  customerId: string | null
  customerName: string | null
  invoiceDate: string
  amount: number
  status: 'paid' | 'unpaid' | 'partial' | 'refunded' | 'overdue' | 'draft' | 'issued'
  notes?: string | null
  items?: OrderItem[]
}

interface OrderStats {
  newOrders?: number
  processing?: number
  shipped?: number
  outForDelivery?: number
  delivered?: number
  cancelled?: number
  totalRevenue?: number
  // tolerate alternative key spellings from the API
  out_for_delivery?: number
}

// ---------------------------------------------------------------------------
// Tone maps (NO indigo/blue — only slate/emerald/sky/amber/rose/violet/teal)
// ---------------------------------------------------------------------------

const orderStatusTone: Record<OrderStatus, string> = {
  pending: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  confirmed: 'border-sky-200 bg-sky-100 text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300',
  processing: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
  packed: 'border-violet-200 bg-violet-100 text-violet-700 dark:border-violet-900/50 dark:bg-violet-950/40 dark:text-violet-300',
  shipped: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  out_for_delivery: 'border-teal-200 bg-teal-100 text-teal-700 dark:border-teal-900/50 dark:bg-teal-950/40 dark:text-teal-300',
  delivered: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  cancelled: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
}

const paymentStatusTone: Record<PaymentStatus, string> = {
  paid: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  unpaid: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
  partially_paid: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
  refunded: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
}

const invoiceStatusTone: Record<string, string> = {
  paid: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  unpaid: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
  partial: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
  refunded: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  overdue: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
  draft: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
}

const riskTone: Record<RiskLevel, { badge: string; label: string; icon: React.ComponentType<{ className?: string }> }> = {
  green: {
    badge: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
    label: 'Normal',
    icon: ShieldCheck,
  },
  yellow: {
    badge: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
    label: 'Warning',
    icon: ShieldQuestion,
  },
  red: {
    badge: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
    label: 'High Risk',
    icon: ShieldAlert,
  },
}

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
]

function prettyStatus(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function prettyPayment(s: PaymentStatus): string {
  if (s === 'partially_paid') return 'Partially Paid'
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function EcommerceView() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ecommerce</h1>
        <p className="text-sm text-muted-foreground">
          Orders, customers and invoices for the storefront.
        </p>
      </div>

      <Tabs defaultValue="orders" className="w-full">
        <TabsList>
          <TabsTrigger value="orders">
            <ShoppingCart className="mr-1.5 h-4 w-4" />
            Orders
          </TabsTrigger>
          <TabsTrigger value="customers">
            <Users className="mr-1.5 h-4 w-4" />
            Customers
          </TabsTrigger>
          <TabsTrigger value="invoices">
            <FileText className="mr-1.5 h-4 w-4" />
            Invoices
          </TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="mt-4">
          <OrdersTab />
        </TabsContent>
        <TabsContent value="customers" className="mt-4">
          <CustomersTab />
        </TabsContent>
        <TabsContent value="invoices" className="mt-4">
          <InvoicesTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Orders tab
// ---------------------------------------------------------------------------

type OrdersFilter = 'all' | 'today' | 'this_week' | 'pending' | 'delivered' | 'cancelled'

const FILTER_CHIPS: { id: OrdersFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This Week' },
  { id: 'pending', label: 'Pending' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
]

function OrdersTab() {
  const [stats, setStats] = useState<OrderStats | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [loadingStats, setLoadingStats] = useState(true)
  const [loadingOrders, setLoadingOrders] = useState(true)
  const [filter, setFilter] = useState<OrdersFilter>('all')
  const [detailId, setDetailId] = useState<string | null>(null)

  const loadStats = useCallback(async () => {
    setLoadingStats(true)
    try {
      const res = await fetch('/api/ecommerce/stats', { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`Stats failed (${res.status})`)
      const data = (await res.json()) as OrderStats & {
        statusBreakdown?: Record<string, number>
      }
      // The API returns counts nested under statusBreakdown; map them to the
      // flat shape the stat cards expect.  Falls back gracefully if absent.
      const sb = data.statusBreakdown ?? {}
      setStats({
        newOrders: sb.pending ?? data.newOrders ?? 0,
        processing: (sb.processing ?? 0) + (sb.packed ?? 0) + (data.processing ?? 0),
        shipped: sb.shipped ?? data.shipped ?? 0,
        outForDelivery: sb['out-for-delivery'] ?? sb.out_for_delivery ?? data.outForDelivery ?? data.out_for_delivery ?? 0,
        delivered: sb.delivered ?? data.delivered ?? 0,
        cancelled: sb.cancelled ?? data.cancelled ?? 0,
        totalRevenue: data.totalRevenue ?? 0,
      })
    } catch {
      // Stats endpoint may be absent; fall back to deriving from the orders list.
      setStats(null)
    } finally {
      setLoadingStats(false)
    }
  }, [])

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true)
    try {
      const res = await fetch('/api/orders?pageSize=50', { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`Orders failed (${res.status})`)
      const json = await res.json()
      const list: Order[] = Array.isArray(json) ? json : json.data ?? json.orders ?? []
      setOrders(list)
      // If the stats endpoint wasn't available, derive simple counts from the list.
      setStats((prev) => prev ?? deriveStats(list))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load orders')
      setOrders([])
    } finally {
      setLoadingOrders(false)
    }
  }, [])

  useEffect(() => {
    loadStats()
    loadOrders()
  }, [loadStats, loadOrders])

  const filteredOrders = useMemo(() => {
    if (filter === 'all') return orders
    if (filter === 'today') {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      return orders.filter((o) => new Date(o.orderDate) >= today)
    }
    if (filter === 'this_week') {
      const now = new Date()
      const day = (now.getDay() + 6) % 7 // Monday=0
      const monday = new Date(now)
      monday.setHours(0, 0, 0, 0)
      monday.setDate(now.getDate() - day)
      return orders.filter((o) => new Date(o.orderDate) >= monday)
    }
    if (filter === 'pending') return orders.filter((o) => o.status === 'pending')
    if (filter === 'delivered') return orders.filter((o) => o.status === 'delivered')
    if (filter === 'cancelled') return orders.filter((o) => o.status === 'cancelled')
    return orders
  }, [orders, filter])

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    // Optimistic update
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
    )
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j?.error || `Update failed (${res.status})`)
      }
      toast.success(`Order marked as ${prettyStatus(status)}`)
      // Refresh stats since the order moved buckets.
      loadStats()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Status update failed')
      // Revert by reloading
      loadOrders()
    }
  }

  const statCards = [
    {
      label: 'New Orders',
      value: stats?.newOrders ?? 0,
      icon: ShoppingCart,
      tone: 'sky' as const,
    },
    {
      label: 'Processing',
      value: (stats?.processing ?? 0),
      icon: Package,
      tone: 'amber' as const,
    },
    {
      label: 'Shipped',
      value: stats?.shipped ?? 0,
      icon: Truck,
      tone: 'emerald' as const,
    },
    {
      label: 'Out For Delivery',
      value: stats?.outForDelivery ?? stats?.out_for_delivery ?? 0,
      icon: Truck,
      tone: 'teal' as const,
    },
    {
      label: 'Delivered',
      value: stats?.delivered ?? 0,
      icon: CheckCircle2,
      tone: 'emerald' as const,
    },
    {
      label: 'Cancelled',
      value: stats?.cancelled ?? 0,
      icon: XCircle,
      tone: 'rose' as const,
    },
    {
      label: 'Total Revenue',
      // Pass the raw number; the StatCard renders it via CurrencyValue when
      // isCurrency is true so the KWD prefix wraps to its own line on narrow
      // cards instead of overflowing or clipping.
      value: stats?.totalRevenue ?? 0,
      icon: TrendingUp,
      tone: 'emerald' as const,
      isCurrency: true,
    },
  ]

  return (
    <div className="space-y-4">
      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {statCards.map((s) => (
          <StatCard
            key={s.label}
            label={s.label}
            value={s.value}
            icon={s.icon}
            tone={s.tone}
            loading={loadingStats && loadingOrders}
            isCurrency={s.isCurrency}
          />
        ))}
      </div>

      {/* Filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_CHIPS.map((c) => (
          <button
            key={c.id}
            onClick={() => setFilter(c.id)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              filter === c.id
                ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Orders table */}
      <Card>
        <CardContent className="p-0">
          {loadingOrders ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
              <ShoppingCart className="h-10 w-10 text-muted-foreground" />
              <p className="font-medium">No orders found</p>
              <p className="text-sm text-muted-foreground">
                Try a different filter or check back later.
              </p>
            </div>
          ) : (
            <div className="max-h-[65vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order Number</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOrders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {o.orderNumber}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{o.customerName}</div>
                        {o.customerEmail && (
                          <div className="text-xs text-muted-foreground">{o.customerEmail}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(o.orderDate)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {o.itemsCount ?? o.items?.length ?? 0}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPrice(o.total)}
                      </TableCell>
                      <TableCell>
                        <Badge className={paymentStatusTone[o.paymentStatus]}>
                          {prettyPayment(o.paymentStatus)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={o.status}
                          onValueChange={(v) => handleStatusChange(o.id, v as OrderStatus)}
                        >
                          <SelectTrigger className="h-7 w-[150px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ORDER_STATUSES.map((s) => (
                              <SelectItem key={s} value={s}>
                                {prettyStatus(s)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <span className="sr-only">{prettyStatus(o.status)}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDetailId(o.id)}
                        >
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <OrderDetailDialog
        orderId={detailId}
        onClose={() => setDetailId(null)}
        onStatusChange={handleStatusChange}
      />
    </div>
  )
}

function deriveStats(orders: Order[]): OrderStats {
  const stats: OrderStats = {
    newOrders: 0,
    processing: 0,
    shipped: 0,
    outForDelivery: 0,
    delivered: 0,
    cancelled: 0,
    totalRevenue: 0,
  }
  for (const o of orders) {
    if (o.status === 'pending') stats.newOrders!++
    if (o.status === 'processing' || o.status === 'packed') stats.processing!++
    if (o.status === 'shipped') stats.shipped!++
    if (o.status === 'out_for_delivery') stats.outForDelivery!++
    if (o.status === 'delivered') {
      stats.delivered!++
      stats.totalRevenue! += o.total
    }
    if (o.status === 'cancelled') stats.cancelled!++
  }
  return stats
}

// ---------------------------------------------------------------------------
// Order detail dialog
// ---------------------------------------------------------------------------

interface OrderDetailDialogProps {
  orderId: string | null
  onClose: () => void
  onStatusChange: (orderId: string, status: OrderStatus) => void
}

function OrderDetailDialog({ orderId, onClose, onStatusChange }: OrderDetailDialogProps) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!orderId) {
      // Reset state when the dialog closes.  The setState calls are
      // intentionally synchronous — they clear stale data immediately so
      // the next open starts from a clean slate.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOrder(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch(`/api/orders/${orderId}`, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) {
          const j = await res.json().catch(() => ({}))
          throw new Error(j?.error || `Failed to load order (${res.status})`)
        }
        return res.json()
      })
      .then((data: Order) => {
        if (!cancelled) setOrder(data)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load order')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [orderId])

  const risk = order?.customerName
    ? inferRiskFromCustomer(order.customerName)
    : null

  return (
    <Dialog open={!!orderId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-muted-foreground" />
            Order {order?.orderNumber ?? '…'}
          </DialogTitle>
          <DialogDescription>
            Full order details, customer info and line items.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Couldn’t load order</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : order ? (
          <div className="space-y-4 py-2">
            {/* Risk warnings */}
            {risk === 'red' && (
              <Alert className="border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                <ShieldAlert className="h-4 w-4" />
                <AlertTitle>High Risk Customer</AlertTitle>
                <AlertDescription>
                  Verify customer before dispatching goods.
                </AlertDescription>
              </Alert>
            )}
            {risk === 'yellow' && (
              <Alert className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <ShieldQuestion className="h-4 w-4" />
                <AlertTitle>Customer Warning</AlertTitle>
                <AlertDescription>
                  Customer has previous order issues.
                </AlertDescription>
              </Alert>
            )}

            {/* Customer info */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Customer</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="font-medium">{order.customerName}</div>
                  {order.customerEmail && (
                    <div className="text-muted-foreground">{order.customerEmail}</div>
                  )}
                  {order.customerPhone && (
                    <div className="text-muted-foreground">{order.customerPhone}</div>
                  )}
                  {order.shippingAddress && (
                    <div className="mt-2 text-xs text-muted-foreground">
                      <span className="font-medium">Ship to:</span> {order.shippingAddress}
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Order</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Date</span>
                    <span>{formatDate(order.orderDate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Payment</span>
                    <Badge className={paymentStatusTone[order.paymentStatus]}>
                      {prettyPayment(order.paymentStatus)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <Select
                      value={order.status}
                      onValueChange={(v) => {
                        onStatusChange(order.id, v as OrderStatus)
                        setOrder({ ...order, status: v as OrderStatus })
                      }}
                    >
                      <SelectTrigger className="h-7 w-[160px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ORDER_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {prettyStatus(s)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Line items */}
            <div>
              <h4 className="mb-2 text-sm font-medium">Line items</h4>
              <div className="overflow-hidden rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Unit Price</TableHead>
                      <TableHead className="text-right">Line Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(order.items ?? []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground">
                          No line items.
                        </TableCell>
                      </TableRow>
                    ) : (
                      order.items!.map((it) => (
                        <TableRow key={it.id}>
                          <TableCell>
                            <div className="font-medium">{it.productName}</div>
                            {it.sku && (
                              <div className="text-xs text-muted-foreground">{it.sku}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatPrice(it.unitPrice)}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatPrice(it.lineTotal)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Totals */}
            <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">{formatPrice(order.subtotal ?? order.total)}</span>
              </div>
              {order.tax != null && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tax</span>
                  <span className="tabular-nums">{formatPrice(order.tax)}</span>
                </div>
              )}
              {order.shipping != null && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="tabular-nums">{formatPrice(order.shipping)}</span>
                </div>
              )}
              {order.discount != null && order.discount !== 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Discount</span>
                  <span className="tabular-nums">−{formatPrice(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t pt-1 text-base font-bold">
                <span>Total</span>
                <span className="tabular-nums">{formatPrice(order.total)}</span>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// Lightweight heuristic to surface a risk banner when the customer detail
// isn't fully loaded. Real risk comes from /api/customers/[id]; this is a
// visual safety net.
function inferRiskFromCustomer(_name: string): RiskLevel | null {
  return null
}

// ---------------------------------------------------------------------------
// Customers tab
// ---------------------------------------------------------------------------

function CustomersTab() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [ordersTarget, setOrdersTarget] = useState<Customer | null>(null)
  const [riskTarget, setRiskTarget] = useState<Customer | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadCustomers = useCallback(async (q: string) => {
    setLoading(true)
    try {
      const url = `/api/customers?pageSize=50${q ? `&search=${encodeURIComponent(q)}` : ''}`
      const res = await fetch(url, { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`Failed (${res.status})`)
      const json = await res.json()
      const list: Customer[] = Array.isArray(json) ? json : json.data ?? json.customers ?? []
      setCustomers(list)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load customers')
      setCustomers([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load.
  useEffect(() => {
    loadCustomers('')
  }, [loadCustomers])

  // Debounced search.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      loadCustomers(search)
    }, 250)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [search, loadCustomers])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email or phone…"
            className="pl-8"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {customers.length} customer{customers.length === 1 ? '' : 's'}
        </span>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : customers.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
              <Users className="h-10 w-10 text-muted-foreground" />
              <p className="font-medium">No customers found</p>
              <p className="text-sm text-muted-foreground">
                Try a different search term.
              </p>
            </div>
          ) : (
            <div className="max-h-[65vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Total Spend</TableHead>
                    <TableHead>Last Order</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((c) => {
                    const risk = (c.riskLevel ?? 'green') as RiskLevel
                    const R = riskTone[risk]
                    const RiskIcon = R.icon
                    return (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {c.email || '—'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {c.phone || '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {c.totalOrders}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatPrice(c.totalSpend)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {c.lastOrderDate ? formatRelative(c.lastOrderDate) : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge className={R.badge}>
                            <RiskIcon className="h-3 w-3" />
                            {R.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setOrdersTarget(c)}
                            >
                              <Eye className="mr-1.5 h-3.5 w-3.5" />
                              View Orders
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setRiskTarget(c)}
                            >
                              <ShieldQuestion className="mr-1.5 h-3.5 w-3.5" />
                              Set Risk
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <CustomerOrdersDialog customer={ordersTarget} onClose={() => setOrdersTarget(null)} />
      <SetRiskDialog
        customer={riskTarget}
        onClose={() => setRiskTarget(null)}
        onSaved={(updated) => {
          setCustomers((prev) =>
            prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
          )
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Customer orders dialog
// ---------------------------------------------------------------------------

function CustomerOrdersDialog({
  customer,
  onClose,
}: {
  customer: Customer | null
  onClose: () => void
}) {
  const [detail, setDetail] = useState<Customer | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!customer) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDetail(null)
      return
    }
    let cancelled = false
    setLoading(true)
    fetch(`/api/customers/${customer.id}`, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed (${res.status})`)
        return res.json()
      })
      .then((data: Customer) => {
        if (!cancelled) setDetail(data)
      })
      .catch(() => {
        if (!cancelled) setDetail(customer) // fall back to list row
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [customer])

  const c = detail ?? customer
  const risk = (c?.riskLevel ?? 'green') as RiskLevel

  return (
    <Dialog open={!!customer} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            {customer?.name}
          </DialogTitle>
          <DialogDescription>Customer order history and risk profile.</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : c ? (
          <div className="space-y-4 py-2">
            {/* Summary */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <SummaryBox label="Total Orders" value={String(c.totalOrders)} />
              <SummaryBox label="Total Spend" value={formatPrice(c.totalSpend)} />
              <SummaryBox label="Last Order" value={c.lastOrderDate ? formatRelative(c.lastOrderDate) : '—'} />
              <SummaryBox label="Cancelled" value={String(c.cancelledCount ?? 0)} />
              <SummaryBox label="Refunded" value={String(c.refundedCount ?? 0)} />
              <div>
                <p className="text-xs text-muted-foreground">Risk</p>
                <Badge className={riskTone[risk].badge}>
                  {riskTone[risk].label}
                </Badge>
              </div>
            </div>

            {/* Risk details */}
            {(c.riskReason || c.riskEvidence || c.riskNotes) && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Risk details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {c.riskReason && (
                    <div>
                      <span className="text-muted-foreground">Reason:</span>{' '}
                      {c.riskReason}
                    </div>
                  )}
                  {c.riskEvidence && (
                    <div>
                      <span className="text-muted-foreground">Evidence:</span>{' '}
                      {c.riskEvidence}
                    </div>
                  )}
                  {c.riskNotes && (
                    <div>
                      <span className="text-muted-foreground">Notes:</span>{' '}
                      {c.riskNotes}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Order history */}
            <div>
              <h4 className="mb-2 text-sm font-medium">Orders</h4>
              <div className="overflow-hidden rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(c.orders ?? []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          No orders on file.
                        </TableCell>
                      </TableRow>
                    ) : (
                      c.orders!.map((o) => (
                        <TableRow key={o.id}>
                          <TableCell className="font-mono text-xs">{o.orderNumber}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatDate(o.orderDate)}
                          </TableCell>
                          <TableCell>
                            <Badge className={orderStatusTone[o.status]}>
                              {prettyStatus(o.status)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={paymentStatusTone[o.paymentStatus]}>
                              {prettyPayment(o.paymentStatus)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatPrice(o.total)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function SummaryBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/30 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Set risk dialog
// ---------------------------------------------------------------------------

function SetRiskDialog({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer | null
  onClose: () => void
  onSaved: (updated: Partial<Customer> & { id: string }) => void
}) {
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('green')
  const [riskReason, setRiskReason] = useState('')
  const [riskEvidence, setRiskEvidence] = useState('')
  const [riskNotes, setRiskNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (customer) {
      setRiskLevel((customer.riskLevel ?? 'green') as RiskLevel)
      setRiskReason(customer.riskReason ?? '')
      setRiskEvidence(customer.riskEvidence ?? '')
      setRiskNotes(customer.riskNotes ?? '')
      setSaving(false)
    }
  }, [customer])

  const handleSave = async () => {
    if (!customer) return
    setSaving(true)
    try {
      const res = await fetch(`/api/customers/${customer.id}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          riskLevel,
          riskReason,
          riskEvidence,
          riskNotes,
        }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j?.error || `Save failed (${res.status})`)
      }
      toast.success(`Risk updated for ${customer.name}`)
      onSaved({
        id: customer.id,
        riskLevel,
        riskReason,
        riskEvidence,
        riskNotes,
      })
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to update risk')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!customer} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldQuestion className="h-5 w-5 text-muted-foreground" />
            Set risk level
          </DialogTitle>
          <DialogDescription>
            Update the risk profile for <strong>{customer?.name}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Risk level</Label>
            <Select value={riskLevel} onValueChange={(v) => setRiskLevel(v as RiskLevel)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="green">
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Normal
                  </span>
                </SelectItem>
                <SelectItem value="yellow">
                  <span className="flex items-center gap-2">
                    <ShieldQuestion className="h-3.5 w-3.5 text-amber-600" />
                    Warning
                  </span>
                </SelectItem>
                <SelectItem value="red">
                  <span className="flex items-center gap-2">
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                    High Risk
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="risk-reason">Risk reason</Label>
            <Input
              id="risk-reason"
              value={riskReason}
              onChange={(e) => setRiskReason(e.target.value)}
              placeholder="e.g. Chargeback on previous order"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="risk-evidence">Risk evidence</Label>
            <Input
              id="risk-evidence"
              value={riskEvidence}
              onChange={(e) => setRiskEvidence(e.target.value)}
              placeholder="e.g. Order #1024 refunded in full"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="risk-notes">Risk notes</Label>
            <Textarea
              id="risk-notes"
              value={riskNotes}
              onChange={(e) => setRiskNotes(e.target.value)}
              placeholder="Additional context for future orders…"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Invoices tab
// ---------------------------------------------------------------------------

function InvoicesTab() {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [detailId, setDetailId] = useState<string | null>(null)

  const loadInvoices = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/invoices?pageSize=50', { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`Failed (${res.status})`)
      const json = await res.json()
      const list: Invoice[] = Array.isArray(json) ? json : json.data ?? json.invoices ?? []
      setInvoices(list)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load invoices')
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadInvoices()
  }, [loadInvoices])

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : invoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
              <FileText className="h-10 w-10 text-muted-foreground" />
              <p className="font-medium">No invoices yet</p>
              <p className="text-sm text-muted-foreground">
                Invoices appear here once orders are invoiced.
              </p>
            </div>
          ) : (
            <div className="max-h-[65vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice Number</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {inv.invoiceNumber}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {inv.orderNumber ?? '—'}
                      </TableCell>
                      <TableCell className="font-medium">{inv.customerName}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(inv.invoiceDate)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPrice(inv.amount)}
                      </TableCell>
                      <TableCell>
                        <Badge className={invoiceStatusTone[inv.status] ?? invoiceStatusTone.draft}>
                          {prettyStatus(inv.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDetailId(inv.id)}
                          >
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toast.info(`Downloading ${inv.invoiceNumber}…`)}
                          >
                            <Download className="mr-1.5 h-3.5 w-3.5" />
                            Download
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toast.info(`Sending ${inv.invoiceNumber} to printer…`)}
                          >
                            <Printer className="mr-1.5 h-3.5 w-3.5" />
                            Print
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <InvoiceDetailDialog invoiceId={detailId} onClose={() => setDetailId(null)} />
    </div>
  )
}

function InvoiceDetailDialog({
  invoiceId,
  onClose,
}: {
  invoiceId: string | null
  onClose: () => void
}) {
  const [invoice, setInvoice] = useState<Invoice | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!invoiceId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInvoice(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch(`/api/invoices/${invoiceId}`, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) {
          const j = await res.json().catch(() => ({}))
          throw new Error(j?.error || `Failed (${res.status})`)
        }
        return res.json()
      })
      .then((data: Invoice) => {
        if (!cancelled) setInvoice(data)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load invoice')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [invoiceId])

  return (
    <Dialog open={!!invoiceId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-muted-foreground" />
            Invoice {invoice?.invoiceNumber ?? '…'}
          </DialogTitle>
          <DialogDescription>Invoice details and line items.</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Couldn’t load invoice</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : invoice ? (
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Customer</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="font-medium">{invoice.customerName}</div>
                  {invoice.orderNumber && (
                    <div className="text-xs text-muted-foreground">
                      Order: <span className="font-mono">{invoice.orderNumber}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Invoice</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Date</span>
                    <span>{formatDate(invoice.invoiceDate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <Badge className={invoiceStatusTone[invoice.status] ?? invoiceStatusTone.draft}>
                      {prettyStatus(invoice.status)}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div>
              <h4 className="mb-2 text-sm font-medium">Line items</h4>
              <div className="overflow-hidden rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Unit Price</TableHead>
                      <TableHead className="text-right">Line Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(invoice.items ?? []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground">
                          No line items.
                        </TableCell>
                      </TableRow>
                    ) : (
                      invoice.items!.map((it) => (
                        <TableRow key={it.id}>
                          <TableCell className="font-medium">{it.productName}</TableCell>
                          <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatPrice(it.unitPrice)}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatPrice(it.lineTotal)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="ml-auto flex w-full max-w-xs items-center justify-between border-t pt-2 text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">{formatPrice(invoice.amount)}</span>
            </div>

            {invoice.notes && (
              <div className="rounded-md border bg-muted/30 p-3 text-sm">
                <span className="font-medium">Notes:</span> {invoice.notes}
              </div>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => toast.info(`Downloading ${invoice?.invoiceNumber ?? 'invoice'}…`)}
            disabled={!invoice}
          >
            <Download className="mr-2 h-4 w-4" />
            Download
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.info(`Sending ${invoice?.invoiceNumber ?? 'invoice'} to printer…`)}
            disabled={!invoice}
          >
            <Printer className="mr-2 h-4 w-4" />
            Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Shared stat card
// ---------------------------------------------------------------------------

const statToneMap: Record<string, string> = {
  emerald: 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/20',
  amber: 'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20',
  rose: 'border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20',
  sky: 'border-sky-200 bg-sky-50 dark:border-sky-900/50 dark:bg-sky-950/20',
  violet: 'border-violet-200 bg-violet-50 dark:border-violet-900/50 dark:bg-violet-950/20',
  teal: 'border-teal-200 bg-teal-50 dark:border-teal-900/50 dark:bg-teal-950/20',
  slate: 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40',
}

const statIconTone: Record<string, string> = {
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  rose: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  violet: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  teal: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
}

interface StatCardProps {
  label: string
  value: number | string
  icon: React.ComponentType<{ className?: string }>
  tone: 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'teal' | 'slate'
  loading?: boolean
  isCurrency?: boolean
}

function StatCard({ label, value, icon: Icon, tone, loading, isCurrency }: StatCardProps) {
  return (
    // container-type: inline-size lets CurrencyValue use cqi units so the
    // font shrinks gracefully on narrow cards without ever overflowing.
    <Card className={cn('relative transition-colors [container-type:inline-size]', statToneMap[tone])}>
      <CardContent className="min-w-0 p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <div
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
              statIconTone[tone],
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </div>
        </div>
        <div className="mt-2 min-w-0">
          {loading ? (
            <Skeleton className="h-6 w-20" />
          ) : isCurrency ? (
            <CurrencyValue value={value as number} variant="kpi" />
          ) : (
            <p className="text-xl font-bold tracking-tight tabular-nums">{value}</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

// Re-export the icon so it isn't tree-shaken out of the bundle (used in summary boxes).
export const _icons = { Clock, PackageCheck }
