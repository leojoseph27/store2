'use client'

import { Menu, ArrowLeft, Search, Home, Package } from 'lucide-react'
import { useApp } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { ROLE_LABELS } from '@/lib/rbac'
import { Badge } from '@/components/ui/badge'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

const TITLES: Record<string, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Overview of your product catalogue and stock' },
  'catalog-health': { title: 'Catalog Health', subtitle: 'Review queue, data quality, and SEO readiness' },
  ecommerce: { title: 'Ecommerce', subtitle: 'Orders, customers, and invoices' },
  inventory: { title: 'Inventory', subtitle: 'Stock, adjustments, and quick stock update' },
  products: { title: 'Products', subtitle: 'Search, filter and manage your full catalogue' },
  editor: { title: 'Product Editor', subtitle: 'Edit general info, features, media and inventory' },
  import: { title: 'Import', subtitle: 'Import Excel data into the catalogue' },
  settings: { title: 'Settings', subtitle: 'Catalog config, operations, administration, and system' },
}

interface TopbarProps {
  onMenu: () => void
  user: { firstName: string; lastName: string; role: string }
}

export function Topbar({ onMenu, user }: TopbarProps) {
  const view = useApp((s) => s.view)
  const goBack = useApp((s) => s.goBack)
  const setView = useApp((s) => s.setView)
  const setSearchOpen = useApp((s) => s.setSearchOpen)
  const meta = TITLES[view] ?? TITLES.dashboard
  const showBack = view !== 'dashboard'

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur lg:gap-3 lg:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </Button>

      {showBack ? (
        <TooltipProvider delayDuration={400}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back" className="shrink-0">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Back</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        <TooltipProvider delayDuration={400}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={() => setView('dashboard')} aria-label="Dashboard" className="shrink-0">
                <Home className="h-5 w-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Dashboard</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold leading-tight sm:text-lg">{meta.title}</h1>
        <p className="hidden truncate text-xs text-muted-foreground sm:block">{meta.subtitle}</p>
      </div>

      <Button variant="outline" size="sm" className="gap-2" onClick={() => setSearchOpen(true)} aria-label="Open search">
        <Search className="h-4 w-4" />
        <span className="hidden md:inline">Search</span>
        <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium lg:inline">⌘K</kbd>
      </Button>

      <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
        <Package className="h-3 w-3" />
        {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}
      </Badge>
    </header>
  )
}
