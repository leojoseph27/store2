'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/pim/sidebar'
import { Topbar } from '@/components/pim/topbar'
import { DashboardView } from '@/components/pim/dashboard-view'
import { ProductsView } from '@/components/pim/products-view'
import { ProductEditor } from '@/components/pim/product-editor'
import { ImportView } from '@/components/pim/import-view'
import { ExportCenter } from '@/components/pim/export-center'
import { DepartmentsView } from '@/components/pim/departments-view'
import { CategoriesView } from '@/components/pim/categories-view'
import { BrandsView } from '@/components/pim/brands-view'
import { WarehousesView } from '@/components/pim/warehouses-view'
import { SuppliersView } from '@/components/pim/suppliers-view'
import { PurchaseOrdersView } from '@/components/pim/purchase-orders-view'
import { InventoryView } from '@/components/pim/inventory-view'
import { ReviewQueue } from '@/components/pim/review-queue'
import { AuditLog } from '@/components/pim/audit-log'
import { UsersView } from '@/components/pim/users-view'
import { ProductionDashboard } from '@/components/pim/production-dashboard'
import { useApp } from '@/lib/store'
import { Skeleton } from '@/components/ui/skeleton'

interface AuthUser {
  id: string
  email: string
  firstName: string
  lastName: string
  role: string
  isActive: boolean
}

export default function Home() {
  const view = useApp((s) => s.view)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined)
  const router = useRouter()

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => setUser(d.user ?? null))
      .catch(() => setUser(null))
  }, [])

  useEffect(() => {
    if (user === null) {
      router.push('/login')
    }
  }, [user, router])

  if (user === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <Skeleton className="h-8 w-48" />
      </div>
    )
  }
  if (user === null) return null

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <div className="flex flex-1">
        <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} user={user} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onMenu={() => setMobileOpen(true)} user={user} />
          <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6">
            {view === 'dashboard' && <DashboardView />}
            {view === 'products' && <ProductsView />}
            {view === 'editor' && <ProductEditor />}
            {view === 'import' && <ImportView />}
            {view === 'exports' && <ExportCenter />}
            {view === 'departments' && <DepartmentsView />}
            {view === 'categories' && <CategoriesView />}
            {view === 'brands' && <BrandsView />}
            {view === 'warehouses' && <WarehousesView />}
            {view === 'suppliers' && <SuppliersView />}
            {view === 'purchase-orders' && <PurchaseOrdersView />}
            {view === 'inventory' && <InventoryView />}
            {view === 'review' && <ReviewQueue />}
            {view === 'audit' && <AuditLog />}
            {view === 'users' && <UsersView />}
            {view === 'production' && <ProductionDashboard />}
          </main>
        </div>
      </div>
      <footer className="mt-auto border-t bg-background px-4 py-3 text-center text-xs text-muted-foreground lg:px-6">
        PIM Studio · Master Data Management · Normalized PostgreSQL-ready schema · Local image storage (R2/S3 ready)
      </footer>
    </div>
  )
}
