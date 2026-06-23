'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/pim/sidebar'
import { Topbar } from '@/components/pim/topbar'
import { GlobalSearch } from '@/components/pim/global-search'
import { DashboardView } from '@/components/pim/dashboard-view'
import { ProductsView } from '@/components/pim/products-view'
import { ProductEditor } from '@/components/pim/product-editor'
import { ImportView } from '@/components/pim/import-view'
import { CatalogHealthView } from '@/components/pim/catalog-health-view'
import { EcommerceView } from '@/components/pim/ecommerce-view'
import { InventoryView } from '@/components/pim/inventory-view'
import { SettingsView } from '@/components/pim/settings-view'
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
      router.replace('/login')
    }
  }, [user, router])

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      setUser(undefined)
      fetch('/api/auth/me')
        .then((r) => r.json())
        .then((d) => setUser(d.user ?? null))
        .catch(() => setUser(null))
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  if (user === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <Skeleton className="h-8 w-48" />
      </div>
    )
  }
  if (user === null) return null

  return (
    <div className="flex h-screen flex-col bg-muted/30 overflow-hidden">
      <div className="flex flex-1 overflow-hidden">
        <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} user={user} />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar onMenu={() => setMobileOpen(true)} user={user} />
          <main className="relative flex-1 overflow-y-auto px-4 py-5 lg:px-6 lg:py-6">
            {view === 'dashboard' && <DashboardView />}
            {view === 'products' && <ProductsView />}
            {view === 'editor' && <ProductEditor />}
            {view === 'catalog-health' && <CatalogHealthView />}
            {view === 'ecommerce' && <EcommerceView />}
            {view === 'inventory' && <InventoryView />}
            {view === 'import' && <ImportView />}
            {view === 'settings' && <SettingsView user={user} />}
          </main>
        </div>
      </div>
      <footer className="border-t bg-background px-4 py-2 text-center text-xs text-muted-foreground lg:px-6">
        PIM Studio · Master Data Management · Normalized PostgreSQL-ready schema · Local image storage (R2/S3 ready)
      </footer>
      <GlobalSearch />
    </div>
  )
}
