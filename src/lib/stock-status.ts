export type StockStatus = 'in-stock' | 'low-stock' | 'out-of-stock' | 'hidden'

export function getStockStatus(product: {
  totalWarehouses: number
  lowStockThreshold: number
  isVisible: boolean
}): StockStatus {
  if (!product.isVisible) return 'hidden'
  if (product.totalWarehouses <= 0) return 'out-of-stock'
  if (product.totalWarehouses <= product.lowStockThreshold) return 'low-stock'
  return 'in-stock'
}

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  'in-stock': 'In Stock',
  'low-stock': 'Low Stock',
  'out-of-stock': 'Out of Stock',
  hidden: 'Hidden',
}

export const STOCK_STATUS_COLORS: Record<StockStatus, string> = {
  'in-stock': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'low-stock': 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  'out-of-stock': 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  hidden: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
}
