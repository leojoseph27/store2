'use client'

import { Menu, ArrowLeft, Package } from 'lucide-react'
import { useApp } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ROLE_LABELS } from '@/lib/rbac'
import { Badge } from '@/components/ui/badge'

const TITLES: Record<string, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Overview of your product catalogue and stock' },
  review: { title: 'Review Queue', subtitle: 'Identify incomplete products and enrich before publishing' },
  departments: { title: 'Departments', subtitle: 'Manage departments and their inventory segregation' },
  categories: { title: 'Categories', subtitle: 'Manage categories within departments' },
  brands: { title: 'Brands', subtitle: 'Manage product brands with logos and country of origin' },
  warehouses: { title: 'Warehouses', subtitle: 'Manage warehouse locations for inventory tracking' },
  suppliers: { title: 'Suppliers', subtitle: 'Manage suppliers and view purchase history' },
  'purchase-orders': { title: 'Purchase Orders', subtitle: 'Create POs, receive stock, and track deliveries' },
  inventory: { title: 'Inventory Control', subtitle: 'Stock valuation, transfers, adjustments, and audit ledger' },
  products: { title: 'Products', subtitle: 'Search, filter and manage your full catalogue' },
  editor: { title: 'Product Editor', subtitle: 'Edit general info, features, media and inventory' },
  import: { title: 'Import & Export', subtitle: 'Bring Excel data in or export it back out' },
  exports: { title: 'Export Center', subtitle: 'Generate standalone Excel catalogs with embedded images' },
  audit: { title: 'Audit Log', subtitle: 'Complete activity trail of every action in the system' },
  users: { title: 'Users & Roles', subtitle: 'Manage user accounts and role-based access control' },
  production: { title: 'Production Dashboard', subtitle: 'System health, storage, and operational metrics' },
}

interface TopbarProps {
  onMenu: () => void
  user: { firstName: string; lastName: string; role: string }
}

export function Topbar({ onMenu, user }: TopbarProps) {
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const setListQuery = useApp((s) => s.setListQuery)
  const meta = TITLES[view] ?? TITLES.dashboard

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur lg:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </Button>

      {view === 'editor' ? (
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setView('products')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Products
        </Button>
      ) : null}

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold leading-tight sm:text-lg">{meta.title}</h1>
        <p className="hidden truncate text-xs text-muted-foreground sm:block">{meta.subtitle}</p>
      </div>

      <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
        {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}
      </Badge>

      <form
        className="hidden md:block"
        onSubmit={(e) => {
          e.preventDefault()
          setView('products')
        }}
      >
        <div className="relative">
          <Package className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search products…"
            className="w-56 pl-9 lg:w-72"
            onChange={(e) => setListQuery({ search: e.target.value, page: 1 })}
          />
        </div>
      </form>
    </header>
  )
}
