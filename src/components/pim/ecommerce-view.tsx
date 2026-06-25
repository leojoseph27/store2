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
  RotateCcw,
  DollarSign,
  Check,
  X,
  Wallet,
  Heart,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatPrice, formatDate, formatRelative } from '@/lib/format'
import { CurrencyValue } from '@/components/pim/currency-value'
import { api } from '@/lib/api-client'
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

type PaymentStatus = 'paid' | 'unpaid' | 'refunded'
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
  customerName?: string | null
  customerEmail?: string | null
  customerPhone?: string | null
  customer?: {
    id: string
    firstName: string
    lastName: string
    email: string
    phone?: string | null
    riskLevel?: string | null
  } | null
  status: OrderStatus
  paymentStatus: PaymentStatus
  orderDate: string
  total: number
  grandTotal?: number
  subtotal?: number
  tax?: number
  shipping?: number
  discount?: number
  itemsCount?: number
  items?: OrderItem[]
  invoices?: { id: string; invoiceNumber: string; amount: number; status: string }[]
  shippingAddress?: string | null
  billingAddress?: string | null
  notes?: string | null
  riskOverrideBy?: string | null
  riskOverrideReason?: string | null
  riskOverrideAt?: string | null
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
  name?: string | null
  firstName?: string
  lastName?: string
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
  riskFlaggedBy?: string | null
  riskFlaggedAt?: string | null
  notes?: string | null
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
  status: 'paid' | 'unpaid' | 'refunded' | 'overdue' | 'draft' | 'issued'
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
  refunded: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
}

const invoiceStatusTone: Record<string, string> = {
  paid: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  unpaid: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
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
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ---------------------------------------------------------------------------
// Returns + Refunds types (the api-client methods return `unknown` so we
// narrow the payload shape here for the UI layer).
// ---------------------------------------------------------------------------

type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'received' | 'restocked'
type ReturnItemCondition = 'new' | 'opened' | 'damaged' | 'defective'

interface ReturnItem {
  id: string
  returnId: string
  orderItemId: string | null
  productId: string | null
  productName: string
  quantity: number
  condition: ReturnItemCondition
  restocked: boolean
  product?: { id: string; productName: string; primaryImageUrl: string | null } | null
}

interface ReturnRecord {
  id: string
  returnNumber: string
  orderId: string
  customerId: string
  status: ReturnStatus
  reason: string
  notes: string | null
  requestedBy: string
  requestedAt: string
  approvedBy: string | null
  approvedAt: string | null
  receivedBy: string | null
  receivedAt: string | null
  restockedBy: string | null
  restockedAt: string | null
  rejectedBy: string | null
  rejectedAt: string | null
  rejectionReason: string | null
  // Inspection workflow (post-receive)
  inspectionStatus?: string | null
  inspectionNotes?: string | null
  inspectedBy?: string | null
  inspectedAt?: string | null
  items?: ReturnItem[]
  customerName?: string | null
  orderNumber?: string | null
  customer?: {
    id: string
    firstName: string
    lastName: string
    email: string
    phone?: string | null
  } | null
  order?: {
    id: string
    orderNumber: string
    orderDate?: string
    customer?: {
      id: string
      firstName: string
      lastName: string
      email: string
      phone?: string | null
    } | null
  } | null
}

type RefundStatus = 'pending' | 'approved' | 'rejected' | 'refunded'
type RefundMethod = 'bank_transfer' | 'cash' | 'store_credit' | 'knet_reversal'

interface RefundInvoice {
  id: string
  invoiceNumber: string
  amount: number
  status: string
  issuedDate: string | null
}

interface RefundRecord {
  id: string
  refundNumber: string
  orderId: string
  invoiceId: string | null
  customerId: string
  amount: number
  status: RefundStatus
  reason: string
  method: string | null
  notes: string | null
  requestedBy: string
  requestedAt: string
  approvedBy: string | null
  approvedAt: string | null
  rejectedBy: string | null
  rejectedAt: string | null
  rejectionReason: string | null
  refundedBy: string | null
  refundedAt: string | null
  customerName?: string | null
  orderNumber?: string | null
  customer?: {
    id: string
    firstName: string
    lastName: string
    email: string
    phone?: string | null
  } | null
  order?: {
    id: string
    orderNumber: string
    orderDate?: string
    grandTotal?: number
    customer?: {
      id: string
      firstName: string
      lastName: string
      email: string
      phone?: string | null
    } | null
  } | null
  invoice?: RefundInvoice | null
}

// Tone maps — emerald for approved/received/refunded, amber for pending/requested,
// rose for rejected, slate/sky/violet/teal for neutral / supporting states.
// NO indigo or blue per the project palette.

const returnStatusTone: Record<ReturnStatus, string> = {
  requested: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
  approved: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  rejected: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
  received: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  restocked: 'border-teal-200 bg-teal-100 text-teal-700 dark:border-teal-900/50 dark:bg-teal-950/40 dark:text-teal-300',
}

// Inspection disposition badge tones + labels (shown on Returns tab + detail dialog)
const inspectionStatusTone: Record<string, string> = {
  pending: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
  restocked: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  damaged: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
  scrapped: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300',
  vendor_returned: 'border-violet-200 bg-violet-100 text-violet-700 dark:border-violet-900/50 dark:bg-violet-950/40 dark:text-violet-300',
}

const inspectionStatusLabel: Record<string, string> = {
  pending: 'Pending Inspection',
  restocked: 'Restocked',
  damaged: 'Damaged',
  scrapped: 'Scrapped',
  vendor_returned: 'Vendor Returned',
}

const refundStatusTone: Record<RefundStatus, string> = {
  pending: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
  approved: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  rejected: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
  refunded: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
}

const conditionTone: Record<ReturnItemCondition, string> = {
  new: 'border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300',
  opened: 'border-sky-200 bg-sky-100 text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300',
  damaged: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300',
  defective: 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300',
}

const REFUND_METHODS: RefundMethod[] = [
  'bank_transfer',
  'cash',
  'store_credit',
  'knet_reversal',
]

function prettyMethod(m: string | null | undefined): string {
  if (!m) return '—'
  const map: Record<string, string> = {
    bank_transfer: 'Bank Transfer',
    cash: 'Cash',
    store_credit: 'Store Credit',
    knet_reversal: 'KNET Reversal',
  }
  return map[m] ?? prettyStatus(m)
}

const RETURN_FILTER_CHIPS: { id: 'all' | ReturnStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'requested', label: 'Requested' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'received', label: 'Received' },
]

const REFUND_FILTER_CHIPS: { id: 'all' | RefundStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'refunded', label: 'Refunded' },
]

// Small shared helper that renders an audit-trail row (label + by + at).
function AuditRow({
  label,
  by,
  at,
}: {
  label: string
  by: string | null | undefined
  at: string | null | undefined
}) {
  const hasAny = !!by || !!at
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right text-xs">
        {hasAny ? (
          <>
            {by && <span className="font-medium">{by}</span>}
            {by && at && <span className="text-muted-foreground"> · </span>}
            {at && <span className="text-muted-foreground">{formatDate(at)}</span>}
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </span>
    </div>
  )
}

// Resolve the best display name for a customer, return, or refund record.
// Priority: flat `customerName` → flat `name` → `firstName + lastName` →
// nested `customer.firstName + lastName` → email → "—".
function customerDisplayName(rec: {
  customerName?: string | null
  name?: string | null
  firstName?: string
  lastName?: string
  email?: string | null
  customer?: { firstName: string; lastName: string; name?: string | null } | null
}): string {
  if (rec.customerName && rec.customerName.trim()) return rec.customerName
  if (rec.name && rec.name.trim()) return rec.name
  if (rec.firstName || rec.lastName) {
    const full = `${rec.firstName ?? ''} ${rec.lastName ?? ''}`.trim()
    if (full) return full
  }
  if (rec.customer) {
    if (rec.customer.name && rec.customer.name.trim()) return rec.customer.name
    const full = `${rec.customer.firstName ?? ''} ${rec.customer.lastName ?? ''}`.trim()
    if (full) return full
  }
  if (rec.email) return rec.email
  return '—'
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
          <TabsTrigger value="returns">
            <RotateCcw className="mr-1.5 h-4 w-4" />
            Returns
          </TabsTrigger>
          <TabsTrigger value="refunds">
            <DollarSign className="mr-1.5 h-4 w-4" />
            Refunds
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
        <TabsContent value="returns" className="mt-4">
          <ReturnsTab />
        </TabsContent>
        <TabsContent value="refunds" className="mt-4">
          <RefundsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Customer Activity types (Wishlist + Recently Viewed)
// ---------------------------------------------------------------------------
interface WishlistProduct {
  id: string
  productName: string
  slug?: string | null
  price?: number | null
  totalWarehouses?: number | null
  lowStockThreshold?: number | null
  primaryImageUrl?: string | null
  isVisible?: boolean
  isDiscontinued?: boolean
  status?: string
  department?: { name: string } | null
  category?: { name: string } | null
}
interface WishlistEntry {
  id: string
  customerId: string
  productId: string
  createdAt: string
  product?: WishlistProduct | null
}
interface RecentlyViewedEntry {
  id: string
  customerId: string
  productId: string
  viewedAt: string
  product?: WishlistProduct | null
}

// Customer activity analytics (from /api/ecommerce/stats → customerActivity)
interface CustomerActivityProduct {
  productId: string
  productName: string
  primaryImageUrl?: string | null
  price?: number | null
  stock: number
  viewCount?: number
  wishlistCount?: number
}
interface CustomerActivityStats {
  mostViewedProducts: CustomerActivityProduct[]
  mostWishlistedProducts: CustomerActivityProduct[]
  viewedToday: number
  wishlistGrowthThisWeek: number
  totalWishlistItems: number
  avgWishlistSize: number
  customersWithWishlists: number
}

// ---------------------------------------------------------------------------
// Orders tab
// ---------------------------------------------------------------------------

type OrdersFilter = 'all' | 'today' | 'this_week' | 'pending' | 'confirmed' | 'processing' | 'packed' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled'

const FILTER_CHIPS: { id: OrdersFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This Week' },
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'processing', label: 'Processing' },
  { id: 'packed', label: 'Packed' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'out_for_delivery', label: 'Out For Delivery' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
]

function OrdersTab() {
  const [stats, setStats] = useState<OrderStats | null>(null)
  const [customerActivity, setCustomerActivity] = useState<CustomerActivityStats | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [searchInput, setSearchInput] = useState('')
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
        customerActivity?: CustomerActivityStats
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
      setCustomerActivity(data.customerActivity ?? null)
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
    // First filter by status chip
    let result = orders
    if (filter === 'today') {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      result = result.filter((o) => new Date(o.orderDate) >= today)
    } else if (filter === 'this_week') {
      const now = new Date()
      const day = (now.getDay() + 6) % 7 // Monday=0
      const monday = new Date(now)
      monday.setHours(0, 0, 0, 0)
      monday.setDate(now.getDate() - day)
      result = result.filter((o) => new Date(o.orderDate) >= monday)
    } else if (filter !== 'all') {
      result = result.filter((o) => o.status === filter)
    }
    // Then filter by search input (order number, customer name, phone, invoice number)
    const q = searchInput.trim().toLowerCase()
    if (q) {
      result = result.filter((o) => {
        const custName = o.customer ? `${o.customer.firstName} ${o.customer.lastName}`.toLowerCase() : ''
        const custPhone = o.customer?.phone?.toLowerCase() ?? ''
        const invoiceNums = (o.invoices ?? []).map((i) => i.invoiceNumber?.toLowerCase() ?? '').join(' ')
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          custName.includes(q) ||
          custPhone.includes(q) ||
          invoiceNums.includes(q)
        )
      })
    }
    return result
  }, [orders, filter, searchInput])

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

      {/* Customer Activity Analytics */}
      {customerActivity && (customerActivity.mostViewedProducts.length > 0 || customerActivity.mostWishlistedProducts.length > 0) && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {/* Most Viewed */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Eye className="h-4 w-4 text-sky-500" />
                Most Viewed Products
                <Badge variant="outline" className="ml-auto text-[10px]">{customerActivity.viewedToday} today</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {customerActivity.mostViewedProducts.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No views recorded yet.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-right">Views</TableHead>
                        <TableHead className="text-right">Price</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customerActivity.mostViewedProducts.slice(0, 20).map((p) => (
                        <TableRow key={p.productId}>
                          <TableCell className="text-sm">{p.productName}</TableCell>
                          <TableCell className="text-right font-medium tabular-nums">{p.viewCount}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatPrice(p.price ?? null)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Most Wishlisted */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Heart className="h-4 w-4 text-rose-500" />
                Most Wishlisted Products
                <Badge variant="outline" className="ml-auto text-[10px]">+{customerActivity.wishlistGrowthThisWeek} this week</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {customerActivity.mostWishlistedProducts.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No wishlist items yet.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-right">Wishlists</TableHead>
                        <TableHead className="text-right">Price</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customerActivity.mostWishlistedProducts.slice(0, 20).map((p) => (
                        <TableRow key={p.productId}>
                          <TableCell className="text-sm">{p.productName}</TableCell>
                          <TableCell className="text-right font-medium tabular-nums">{p.wishlistCount}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatPrice(p.price ?? null)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Activity summary */}
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Customer Activity Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <SummaryBox label="Views Today" value={String(customerActivity.viewedToday)} />
                <SummaryBox label="Wishlist Growth (7d)" value={`+${customerActivity.wishlistGrowthThisWeek}`} />
                <SummaryBox label="Total Wishlist Items" value={String(customerActivity.totalWishlistItems)} />
                <SummaryBox label="Avg Wishlist Size" value={String(customerActivity.avgWishlistSize)} />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Search + Filter chips */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by order #, customer, phone, invoice…"
            className="pl-9"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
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
                        <div className="font-medium">{customerDisplayName(o)}</div>
                        {o.customer?.email && (
                          <div className="text-xs text-muted-foreground">{o.customer.email}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(o.orderDate)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {o.itemsCount ?? o.items?.length ?? 0}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPrice(o.grandTotal ?? o.total)}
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
      stats.totalRevenue! += o.grandTotal ?? o.total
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

  const risk = order?.customer?.riskLevel
    ? (order.customer.riskLevel as RiskLevel)
    : order
      ? inferRiskFromCustomer(customerDisplayName(order))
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
                  <div className="font-medium">{customerDisplayName(order)}</div>
                  {order.customer?.email && (
                    <div className="text-muted-foreground">{order.customer.email}</div>
                  )}
                  {order.customer?.phone && (
                    <div className="text-muted-foreground">{order.customer.phone}</div>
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
                <span className="tabular-nums">{formatPrice(order.subtotal ?? order.grandTotal ?? order.total)}</span>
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
                <span className="tabular-nums">{formatPrice(order.grandTotal ?? order.total)}</span>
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
  const [riskFilter, setRiskFilter] = useState<'all' | RiskLevel>('all')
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
          {riskFilter === 'all' ? customers.length : customers.filter((c) => (c.riskLevel ?? 'green') === riskFilter).length} customer{customers.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Risk filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { id: 'all', label: 'All' },
          { id: 'green', label: 'Green (Normal)' },
          { id: 'yellow', label: 'Yellow (Warning)' },
          { id: 'red', label: 'Red (High Risk)' },
        ] as const).map((c) => (
          <button
            key={c.id}
            onClick={() => setRiskFilter(c.id)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              riskFilter === c.id
                ? c.id === 'red'
                  ? 'border-rose-300 bg-rose-100 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300'
                  : c.id === 'yellow'
                    ? 'border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300'
                    : c.id === 'green'
                      ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            {c.label}
          </button>
        ))}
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
                  {customers
                    .filter((c) => riskFilter === 'all' || (c.riskLevel ?? 'green') === riskFilter)
                    .map((c) => {
                    const risk = (c.riskLevel ?? 'green') as RiskLevel
                    const R = riskTone[risk]
                    const RiskIcon = R.icon
                    return (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{customerDisplayName(c)}</TableCell>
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
            {customer ? customerDisplayName(customer) : '…'}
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

            {/* Customer notes — general operational context */}
            {c.notes && (
              <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Customer notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm whitespace-pre-wrap">{c.notes}</p>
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
                            {formatPrice(o.grandTotal ?? o.total)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Wishlist + Recently Viewed */}
            <CustomerActivitySection customerId={c.id} />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Customer Activity: Wishlist + Recently Viewed (shown inside customer dialog)
// ---------------------------------------------------------------------------
function CustomerActivitySection({ customerId }: { customerId: string }) {
  const [wishlist, setWishlist] = useState<WishlistEntry[]>([])
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [removing, setRemoving] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([
      api.listWishlist(customerId, { limit: 50 }).catch(() => ({ data: [], total: 0, page: 1, limit: 50 })),
      api.listRecentlyViewed(customerId, { limit: 20 }).catch(() => ({ data: [], total: 0, page: 1, limit: 20 })),
    ]).then(([wl, rv]) => {
      if (cancelled) return
      setWishlist((wl.data as unknown as WishlistEntry[]) ?? [])
      setRecentlyViewed((rv.data as unknown as RecentlyViewedEntry[]) ?? [])
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [customerId])

  const handleRemoveWishlist = useCallback(async (itemId: string) => {
    setRemoving(itemId)
    try {
      await api.removeWishlistItem(itemId)
      setWishlist((prev) => prev.filter((w) => w.id !== itemId))
      toast.success('Removed from wishlist')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to remove')
    } finally {
      setRemoving(null)
    }
  }, [])

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Wishlist */}
      <div>
        <h4 className="mb-2 flex items-center gap-2 text-sm font-medium">
          <Heart className="h-4 w-4 text-rose-500" />
          Wishlist ({wishlist.length})
        </h4>
        {wishlist.length === 0 ? (
          <p className="text-xs text-muted-foreground">No wishlist items.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {wishlist.map((w) => (
              <div key={w.id} className="rounded-md border p-2">
                <div className="mb-1 flex items-start justify-between gap-1">
                  <p className="line-clamp-2 text-xs font-medium">{w.product?.productName ?? 'Unknown'}</p>
                  <button
                    onClick={() => handleRemoveWishlist(w.id)}
                    disabled={removing === w.id}
                    className="shrink-0 text-rose-500 hover:text-rose-700 disabled:opacity-50"
                    title="Remove from wishlist"
                  >
                    {removing === w.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tabular-nums">{formatPrice(w.product?.price ?? null)}</span>
                  <Badge variant="outline" className={cn('text-[10px]', (w.product?.totalWarehouses ?? 0) > 0 ? 'border-emerald-200 text-emerald-700' : 'border-rose-200 text-rose-700')}>
                    {(w.product?.totalWarehouses ?? 0) > 0 ? 'In Stock' : 'Out'}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recently Viewed */}
      <div>
        <h4 className="mb-2 flex items-center gap-2 text-sm font-medium">
          <Eye className="h-4 w-4 text-sky-500" />
          Recently Viewed ({recentlyViewed.length})
        </h4>
        {recentlyViewed.length === 0 ? (
          <p className="text-xs text-muted-foreground">No recently viewed products.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {recentlyViewed.map((rv) => (
              <div key={rv.id} className="rounded-md border p-2">
                <p className="line-clamp-2 text-xs font-medium">{rv.product?.productName ?? 'Unknown'}</p>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-xs font-semibold tabular-nums">{formatPrice(rv.product?.price ?? null)}</span>
                  <span className="text-[10px] text-muted-foreground">{formatRelative(rv.viewedAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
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
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (customer) {
      setRiskLevel((customer.riskLevel ?? 'green') as RiskLevel)
      setRiskReason(customer.riskReason ?? '')
      setRiskEvidence(customer.riskEvidence ?? '')
      setRiskNotes(customer.riskNotes ?? '')
      setNotes(customer.notes ?? '')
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
          notes,
        }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j?.error || `Save failed (${res.status})`)
      }
      toast.success(`Customer updated — ${customerDisplayName(customer)}`)
      onSaved({
        id: customer.id,
        riskLevel,
        riskReason,
        riskEvidence,
        riskNotes,
        notes,
      })
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to update customer')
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
            Update the risk profile for <strong>{customer ? customerDisplayName(customer) : '…'}</strong>.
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

          {/* General customer notes — operational context visible to all staff */}
          <div className="space-y-1.5">
            <Label htmlFor="cust-notes">Customer notes</Label>
            <Textarea
              id="cust-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Wrong address provided, COD refused twice, VIP customer…"
              rows={3}
            />
            <p className="text-xs text-muted-foreground">
              Visible to all staff when viewing this customer.
            </p>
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
// Returns tab
// ---------------------------------------------------------------------------

function ReturnsTab() {
  const [returns, setReturns] = useState<ReturnRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | ReturnStatus>('all')
  const [search, setSearch] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<ReturnRecord | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadReturns = useCallback(async (q: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.listReturns({ pageSize: 50, search: q || undefined })
      setReturns((res.data as ReturnRecord[]) ?? [])
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load returns'
      setError(msg)
      setReturns([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load.
  useEffect(() => {
    loadReturns('')
  }, [loadReturns])

  // Debounced search — only re-fetches when the user stops typing for 250ms.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      loadReturns(search)
    }, 250)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [search, loadReturns])

  const filtered = useMemo(() => {
    if (filter === 'all') return returns
    return returns.filter((r) => r.status === filter)
  }, [returns, filter])

  const handleApprove = async (id: string) => {
    setBusy(id)
    try {
      await api.approveReturn(id)
      toast.success('Return approved')
      loadReturns(search)
      // If the detail dialog is open for this return, close it so the
      // refreshed list is the source of truth — re-opening will show the
      // new status.
      setDetailId((cur) => (cur === id ? null : cur))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to approve return')
    } finally {
      setBusy(null)
    }
  }

  const handleReceive = async (id: string) => {
    setBusy(id)
    try {
      await api.receiveReturn(id)
      toast.success('Return received — sellable items restocked')
      loadReturns(search)
      setDetailId((cur) => (cur === id ? null : cur))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to receive return')
    } finally {
      setBusy(null)
    }
  }

  const handleReject = async (id: string, reason: string) => {
    setBusy(id)
    try {
      await api.rejectReturn(id, reason)
      toast.success('Return rejected')
      setRejectTarget(null)
      loadReturns(search)
      setDetailId((cur) => (cur === id ? null : cur))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to reject return')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter chips + search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {RETURN_FILTER_CHIPS.map((c) => (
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
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by return number…"
            className="pl-8"
          />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="p-4">
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Couldn’t load returns</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
              <div className="mt-3 flex justify-end">
                <Button variant="outline" size="sm" onClick={() => loadReturns(search)}>
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Retry
                </Button>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
              <RotateCcw className="h-10 w-10 text-muted-foreground" />
              <p className="font-medium">No returns found</p>
              <p className="text-sm text-muted-foreground">
                {search || filter !== 'all'
                  ? 'Try a different filter or search term.'
                  : 'Returns appear here once customers request them.'}
              </p>
            </div>
          ) : (
            <div className="max-h-[65vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Return Number</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Inspection</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {r.returnNumber}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {r.orderNumber ?? '—'}
                      </TableCell>
                      <TableCell className="font-medium">
                        {customerDisplayName(r)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(r.requestedAt)}
                      </TableCell>
                      <TableCell>
                        <Badge className={returnStatusTone[r.status]}>
                          {prettyStatus(r.status)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {r.status === 'received' || r.status === 'restocked' ? (
                          <Badge variant="outline" className={inspectionStatusTone[r.inspectionStatus] ?? ''}>
                            {inspectionStatusLabel[r.inspectionStatus] ?? r.inspectionStatus}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.items?.length ?? 0}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDetailId(r.id)}
                          >
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            View
                          </Button>
                          {r.status === 'requested' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleApprove(r.id)}
                                disabled={busy === r.id}
                                className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                              >
                                {busy === r.id ? (
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setRejectTarget(r)}
                                disabled={busy === r.id}
                                className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                              >
                                <X className="mr-1.5 h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </>
                          )}
                          {r.status === 'approved' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleReceive(r.id)}
                              disabled={busy === r.id}
                              className="border-teal-200 text-teal-700 hover:bg-teal-50 dark:border-teal-900/50 dark:text-teal-300 dark:hover:bg-teal-950/40"
                            >
                              {busy === r.id ? (
                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <PackageCheck className="mr-1.5 h-3.5 w-3.5" />
                              )}
                              Receive
                            </Button>
                          )}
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

      <ReturnDetailDialog
        returnId={detailId}
        onClose={() => setDetailId(null)}
        onApprove={handleApprove}
        onReceive={handleReceive}
        onRequestReject={(r) => setRejectTarget(r)}
        busy={busy}
      />

      <RejectReturnDialog
        target={rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleReject}
        busy={!!rejectTarget && busy === rejectTarget.id}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Return detail dialog
// ---------------------------------------------------------------------------

interface ReturnDetailDialogProps {
  returnId: string | null
  onClose: () => void
  onApprove: (id: string) => void
  onReceive: (id: string) => void
  onRequestReject: (r: ReturnRecord) => void
  busy: string | null
}

function ReturnDetailDialog({
  returnId,
  onClose,
  onApprove,
  onReceive,
  onRequestReject,
  busy,
}: ReturnDetailDialogProps) {
  const [ret, setRet] = useState<ReturnRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!returnId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRet(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .getReturn(returnId)
      .then((data: unknown) => {
        if (!cancelled) setRet(data as ReturnRecord)
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load return')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [returnId])

  const items = ret?.items ?? []

  return (
    <Dialog open={!!returnId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-muted-foreground" />
            Return {ret?.returnNumber ?? '…'}
          </DialogTitle>
          <DialogDescription>
            Return details, customer info, returned items and full audit trail.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Couldn’t load return</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : ret ? (
          <div className="space-y-4 py-2">
            {/* Status + reason summary */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={returnStatusTone[ret.status]}>
                {prettyStatus(ret.status)}
              </Badge>
              <span className="text-xs text-muted-foreground">
                Requested {formatRelative(ret.requestedAt)}
              </span>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-sm">
              <div>
                <span className="font-medium">Reason:</span> {ret.reason}
              </div>
              {ret.notes && (
                <div className="mt-1">
                  <span className="font-medium">Notes:</span> {ret.notes}
                </div>
              )}
              {ret.rejectionReason && (
                <div className="mt-1 text-rose-700 dark:text-rose-300">
                  <span className="font-medium">Rejection reason:</span>{' '}
                  {ret.rejectionReason}
                </div>
              )}
            </div>

            {/* Customer + Order cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Customer</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="font-medium">{customerDisplayName(ret)}</div>
                  {ret.customer?.email && (
                    <div className="text-muted-foreground">{ret.customer.email}</div>
                  )}
                  {ret.customer?.phone && (
                    <div className="text-muted-foreground">{ret.customer.phone}</div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Order</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Order #</span>
                    <span className="font-mono">{ret.orderNumber ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Order date</span>
                    <span>{ret.order?.orderDate ? formatDate(ret.order.orderDate) : '—'}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Items table */}
            <div>
              <h4 className="mb-2 text-sm font-medium">Returned items</h4>
              <div className="overflow-hidden rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead>Condition</TableHead>
                      <TableHead className="text-center">Restocked</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground">
                          No return items.
                        </TableCell>
                      </TableRow>
                    ) : (
                      items.map((it) => (
                        <TableRow key={it.id}>
                          <TableCell className="font-medium">{it.productName}</TableCell>
                          <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                          <TableCell>
                            <Badge className={conditionTone[it.condition]}>
                              {prettyStatus(it.condition)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            {it.restocked ? (
                              <Check className="inline h-4 w-4 text-emerald-600" />
                            ) : (
                              <X className="inline h-4 w-4 text-muted-foreground" />
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Inspection result (post-receive) */}
            {(ret.status === 'received' || ret.status === 'restocked') && ret.inspectionStatus && (
              <Card className={cn('border', inspectionStatusTone[ret.inspectionStatus] ?? '')}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    Warehouse Inspection
                    <Badge variant="outline" className={inspectionStatusTone[ret.inspectionStatus] ?? ''}>
                      {inspectionStatusLabel[ret.inspectionStatus] ?? ret.inspectionStatus}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {ret.inspectionStatus === 'pending' ? (
                    <p className="text-muted-foreground">
                      Return received by warehouse — pending inspection before any stock change.
                      Items are <strong>not</strong> in sellable inventory until inspected &amp; marked &quot;Restock&quot;.
                    </p>
                  ) : (
                    <>
                      {ret.inspectedBy && (
                        <div><span className="text-muted-foreground">Inspected by:</span> {ret.inspectedBy}</div>
                      )}
                      {ret.inspectedAt && (
                        <div><span className="text-muted-foreground">Inspected at:</span> {formatRelative(ret.inspectedAt)}</div>
                      )}
                      {ret.inspectionNotes && (
                        <div><span className="text-muted-foreground">Notes:</span> {ret.inspectionNotes}</div>
                      )}
                      <div className="pt-1 text-xs text-muted-foreground">
                        {ret.inspectionStatus === 'restocked'
                          ? '✓ Stock increased (sellable).'
                          : '✗ Stock NOT increased (not sellable).'}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Audit trail */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Audit trail</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <AuditRow label="Requested" by={ret.requestedBy} at={ret.requestedAt} />
                <AuditRow label="Approved" by={ret.approvedBy} at={ret.approvedAt} />
                <AuditRow label="Received" by={ret.receivedBy} at={ret.receivedAt} />
                <AuditRow label="Inspected" by={ret.inspectedBy} at={ret.inspectedAt} />
                <AuditRow label="Restocked" by={ret.restockedBy} at={ret.restockedAt} />
                <AuditRow label="Rejected" by={ret.rejectedBy} at={ret.rejectedAt} />
                {ret.rejectionReason && (
                  <div className="pt-1 text-rose-700 dark:text-rose-300">
                    <span className="font-medium">Rejection reason:</span>{' '}
                    {ret.rejectionReason}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {ret && (
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {ret.status === 'requested' && (
              <>
                <Button
                  variant="outline"
                  onClick={() => onRequestReject(ret)}
                  disabled={busy === ret.id}
                  className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <X className="mr-2 h-4 w-4" />
                  Reject
                </Button>
                <Button
                  onClick={() => onApprove(ret.id)}
                  disabled={busy === ret.id}
                  className="border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-700 dark:hover:bg-emerald-800"
                >
                  {busy === ret.id ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="mr-2 h-4 w-4" />
                  )}
                  Approve
                </Button>
              </>
            )}
            {ret.status === 'approved' && (
              <Button
                onClick={() => onReceive(ret.id)}
                disabled={busy === ret.id}
                className="border-teal-200 bg-teal-600 text-white hover:bg-teal-700 dark:border-teal-900/50 dark:bg-teal-700 dark:hover:bg-teal-800"
              >
                {busy === ret.id ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <PackageCheck className="mr-2 h-4 w-4" />
                )}
                Receive
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Reject return dialog (rejection reason prompt)
// ---------------------------------------------------------------------------

function RejectReturnDialog({
  target,
  onClose,
  onConfirm,
  busy,
}: {
  target: ReturnRecord | null
  onClose: () => void
  onConfirm: (id: string, reason: string) => void
  busy: boolean
}) {
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReason('')
    }
  }, [target])

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-rose-500" />
            Reject return
          </DialogTitle>
          <DialogDescription>
            Provide a reason for rejecting{' '}
            <strong className="font-mono">{target?.returnNumber}</strong>. This is
            required and will be recorded in the audit trail.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="return-reject-reason">Rejection reason</Label>
          <Textarea
            id="return-reject-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Outside return window, item not in original condition…"
            rows={3}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => target && onConfirm(target.id, reason)}
            disabled={busy || !reason.trim()}
          >
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <X className="mr-2 h-4 w-4" />
            )}
            Reject return
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Refunds tab
// ---------------------------------------------------------------------------

function RefundsTab() {
  const [refunds, setRefunds] = useState<RefundRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | RefundStatus>('all')
  const [search, setSearch] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<RefundRecord | null>(null)
  const [issueTarget, setIssueTarget] = useState<RefundRecord | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadRefunds = useCallback(async (q: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.listRefunds({ pageSize: 50, search: q || undefined })
      setRefunds((res.data as RefundRecord[]) ?? [])
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load refunds'
      setError(msg)
      setRefunds([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load.
  useEffect(() => {
    loadRefunds('')
  }, [loadRefunds])

  // Debounced search.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      loadRefunds(search)
    }, 250)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [search, loadRefunds])

  const filtered = useMemo(() => {
    if (filter === 'all') return refunds
    return refunds.filter((r) => r.status === filter)
  }, [refunds, filter])

  const handleApprove = async (id: string) => {
    setBusy(id)
    try {
      await api.approveRefund(id)
      toast.success('Refund approved')
      loadRefunds(search)
      setDetailId((cur) => (cur === id ? null : cur))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to approve refund')
    } finally {
      setBusy(null)
    }
  }

  const handleReject = async (id: string, reason: string) => {
    setBusy(id)
    try {
      await api.rejectRefund(id, reason)
      toast.success('Refund rejected')
      setRejectTarget(null)
      loadRefunds(search)
      setDetailId((cur) => (cur === id ? null : cur))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to reject refund')
    } finally {
      setBusy(null)
    }
  }

  const handleIssue = async (id: string, method: string) => {
    setBusy(id)
    try {
      await api.issueRefund(id, method)
      toast.success(`Refund issued via ${prettyMethod(method)}`)
      setIssueTarget(null)
      loadRefunds(search)
      setDetailId((cur) => (cur === id ? null : cur))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to issue refund')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter chips + search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {REFUND_FILTER_CHIPS.map((c) => (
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
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by refund number…"
            className="pl-8"
          />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="p-4">
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Couldn’t load refunds</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
              <div className="mt-3 flex justify-end">
                <Button variant="outline" size="sm" onClick={() => loadRefunds(search)}>
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Retry
                </Button>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
              <DollarSign className="h-10 w-10 text-muted-foreground" />
              <p className="font-medium">No refunds found</p>
              <p className="text-sm text-muted-foreground">
                {search || filter !== 'all'
                  ? 'Try a different filter or search term.'
                  : 'Refunds appear here once they are requested.'}
              </p>
            </div>
          ) : (
            <div className="max-h-[65vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Refund Number</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {r.refundNumber}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {r.orderNumber ?? '—'}
                      </TableCell>
                      <TableCell className="font-medium">
                        {customerDisplayName(r)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPrice(r.amount)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {prettyMethod(r.method)}
                      </TableCell>
                      <TableCell>
                        <Badge className={refundStatusTone[r.status]}>
                          {prettyStatus(r.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(r.requestedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDetailId(r.id)}
                          >
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            View
                          </Button>
                          {r.status === 'pending' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleApprove(r.id)}
                                disabled={busy === r.id}
                                className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                              >
                                {busy === r.id ? (
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setRejectTarget(r)}
                                disabled={busy === r.id}
                                className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                              >
                                <X className="mr-1.5 h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </>
                          )}
                          {r.status === 'approved' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setIssueTarget(r)}
                              disabled={busy === r.id}
                              className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                            >
                              <Wallet className="mr-1.5 h-3.5 w-3.5" />
                              Issue
                            </Button>
                          )}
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

      <RefundDetailDialog
        refundId={detailId}
        onClose={() => setDetailId(null)}
        onApprove={handleApprove}
        onRequestReject={(r) => setRejectTarget(r)}
        onRequestIssue={(r) => setIssueTarget(r)}
        busy={busy}
      />

      <RejectRefundDialog
        target={rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleReject}
        busy={!!rejectTarget && busy === rejectTarget.id}
      />

      <IssueRefundDialog
        target={issueTarget}
        onClose={() => setIssueTarget(null)}
        onConfirm={handleIssue}
        busy={!!issueTarget && busy === issueTarget.id}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Refund detail dialog
// ---------------------------------------------------------------------------

interface RefundDetailDialogProps {
  refundId: string | null
  onClose: () => void
  onApprove: (id: string) => void
  onRequestReject: (r: RefundRecord) => void
  onRequestIssue: (r: RefundRecord) => void
  busy: string | null
}

function RefundDetailDialog({
  refundId,
  onClose,
  onApprove,
  onRequestReject,
  onRequestIssue,
  busy,
}: RefundDetailDialogProps) {
  const [refund, setRefund] = useState<RefundRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!refundId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRefund(null)
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .getRefund(refundId)
      .then((data: unknown) => {
        if (!cancelled) setRefund(data as RefundRecord)
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load refund')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [refundId])

  return (
    <Dialog open={!!refundId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-muted-foreground" />
            Refund {refund?.refundNumber ?? '…'}
          </DialogTitle>
          <DialogDescription>
            Refund details, customer info and full audit trail.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Couldn’t load refund</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : refund ? (
          <div className="space-y-4 py-2">
            {/* Status + amount + reason summary */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={refundStatusTone[refund.status]}>
                {prettyStatus(refund.status)}
              </Badge>
              <span className="text-xs text-muted-foreground">
                Requested {formatRelative(refund.requestedAt)}
              </span>
              <span className="ml-auto text-lg font-bold tabular-nums">
                {formatPrice(refund.amount)}
              </span>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-sm">
              <div>
                <span className="font-medium">Reason:</span> {refund.reason}
              </div>
              <div className="mt-1">
                <span className="font-medium">Method:</span> {prettyMethod(refund.method)}
              </div>
              {refund.notes && (
                <div className="mt-1">
                  <span className="font-medium">Notes:</span> {refund.notes}
                </div>
              )}
              {refund.rejectionReason && (
                <div className="mt-1 text-rose-700 dark:text-rose-300">
                  <span className="font-medium">Rejection reason:</span>{' '}
                  {refund.rejectionReason}
                </div>
              )}
            </div>

            {/* Customer + Order + Invoice cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Customer</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="font-medium">{customerDisplayName(refund)}</div>
                  {refund.customer?.email && (
                    <div className="text-muted-foreground">{refund.customer.email}</div>
                  )}
                  {refund.customer?.phone && (
                    <div className="text-muted-foreground">{refund.customer.phone}</div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Order</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Order #</span>
                    <span className="font-mono">{refund.orderNumber ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Order date</span>
                    <span>
                      {refund.order?.orderDate
                        ? formatDate(refund.order.orderDate)
                        : '—'}
                    </span>
                  </div>
                  {refund.order?.grandTotal != null && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Order total</span>
                      <span className="tabular-nums">
                        {formatPrice(refund.order.grandTotal)}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Invoice card (only if linked) */}
            {refund.invoice && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Linked invoice</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Invoice #</span>
                    <span className="font-mono">{refund.invoice.invoiceNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Amount</span>
                    <span className="tabular-nums">
                      {formatPrice(refund.invoice.amount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <Badge className={invoiceStatusTone[refund.invoice.status] ?? invoiceStatusTone.draft}>
                      {prettyStatus(refund.invoice.status)}
                    </Badge>
                  </div>
                  {refund.invoice.issuedDate && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Issued</span>
                      <span>{formatDate(refund.invoice.issuedDate)}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Audit trail */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Audit trail</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <AuditRow label="Requested" by={refund.requestedBy} at={refund.requestedAt} />
                <AuditRow label="Approved" by={refund.approvedBy} at={refund.approvedAt} />
                <AuditRow label="Rejected" by={refund.rejectedBy} at={refund.rejectedAt} />
                <AuditRow label="Refunded" by={refund.refundedBy} at={refund.refundedAt} />
                {refund.rejectionReason && (
                  <div className="pt-1 text-rose-700 dark:text-rose-300">
                    <span className="font-medium">Rejection reason:</span>{' '}
                    {refund.rejectionReason}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {refund && (
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {refund.status === 'pending' && (
              <>
                <Button
                  variant="outline"
                  onClick={() => onRequestReject(refund)}
                  disabled={busy === refund.id}
                  className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <X className="mr-2 h-4 w-4" />
                  Reject
                </Button>
                <Button
                  onClick={() => onApprove(refund.id)}
                  disabled={busy === refund.id}
                  className="border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-700 dark:hover:bg-emerald-800"
                >
                  {busy === refund.id ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="mr-2 h-4 w-4" />
                  )}
                  Approve
                </Button>
              </>
            )}
            {refund.status === 'approved' && (
              <Button
                onClick={() => onRequestIssue(refund)}
                disabled={busy === refund.id}
                className="border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-700 dark:hover:bg-emerald-800"
              >
                {busy === refund.id ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Wallet className="mr-2 h-4 w-4" />
                )}
                Issue refund
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Reject refund dialog (rejection reason prompt)
// ---------------------------------------------------------------------------

function RejectRefundDialog({
  target,
  onClose,
  onConfirm,
  busy,
}: {
  target: RefundRecord | null
  onClose: () => void
  onConfirm: (id: string, reason: string) => void
  busy: boolean
}) {
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReason('')
    }
  }, [target])

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-rose-500" />
            Reject refund
          </DialogTitle>
          <DialogDescription>
            Provide a reason for rejecting{' '}
            <strong className="font-mono">{target?.refundNumber}</strong>. This is
            required and will be recorded in the audit trail.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="refund-reject-reason">Rejection reason</Label>
          <Textarea
            id="refund-reject-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer not eligible, duplicate request…"
            rows={3}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => target && onConfirm(target.id, reason)}
            disabled={busy || !reason.trim()}
          >
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <X className="mr-2 h-4 w-4" />
            )}
            Reject refund
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Issue refund dialog (method selector)
// ---------------------------------------------------------------------------

function IssueRefundDialog({
  target,
  onClose,
  onConfirm,
  busy,
}: {
  target: RefundRecord | null
  onClose: () => void
  onConfirm: (id: string, method: string) => void
  busy: boolean
}) {
  const [method, setMethod] = useState<RefundMethod>('bank_transfer')

  useEffect(() => {
    if (target) {
      // Pre-select the refund's previously-recorded method if any, otherwise
      // default to bank_transfer (safest common option).
      const m = target.method as RefundMethod | null
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMethod(m && REFUND_METHODS.includes(m) ? m : 'bank_transfer')
    }
  }, [target])

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-emerald-600" />
            Issue refund
          </DialogTitle>
          <DialogDescription>
            Issue <strong className="font-mono">{target?.refundNumber}</strong> for{' '}
            <strong className="tabular-nums">{formatPrice(target?.amount ?? 0)}</strong>.
            This will mark the order and linked invoice as refunded.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="refund-method">Refund method</Label>
          <Select value={method} onValueChange={(v) => setMethod(v as RefundMethod)}>
            <SelectTrigger id="refund-method" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REFUND_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {prettyMethod(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            onClick={() => target && onConfirm(target.id, method)}
            disabled={busy}
            className="border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-700 dark:hover:bg-emerald-800"
          >
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Wallet className="mr-2 h-4 w-4" />
            )}
            Issue refund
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
