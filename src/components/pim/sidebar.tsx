'use client'

import { Boxes, LayoutDashboard, Package, Upload, Plus, FileSpreadsheet, FolderTree, Tags, ClipboardCheck, Award, Warehouse, Truck, ShoppingCart, ClipboardList } from 'lucide-react'
import { useApp, type View } from '@/lib/store'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface NavItem {
  id: View
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'review', label: 'Review Queue', icon: ClipboardCheck },
  { id: 'departments', label: 'Departments', icon: FolderTree },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'brands', label: 'Brands', icon: Award },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'inventory', label: 'Inventory', icon: ClipboardList },
  { id: 'warehouses', label: 'Warehouses', icon: Warehouse },
  { id: 'suppliers', label: 'Suppliers', icon: Truck },
  { id: 'purchase-orders', label: 'Purchase Orders', icon: ShoppingCart },
  { id: 'import', label: 'Import / Export', icon: Upload },
  { id: 'exports', label: 'Export Center', icon: FileSpreadsheet },
]

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const openEditor = useApp((s) => s.openEditor)

  const go = (v: View) => {
    setView(v)
    onClose()
  }

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center gap-2.5 border-b px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Boxes className="h-5 w-5" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold">PIM Studio</span>
            <span className="text-[11px] text-muted-foreground">Master Data</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Workspace
          </p>
          {NAV.map((item) => {
            const Icon = item.icon
            const active = view === item.id
            return (
              <button
                key={item.id}
                onClick={() => go(item.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            )
          })}

          <div className="px-3 pt-5">
            <Button
              onClick={() => {
                openEditor(null)
                onClose()
              }}
              className="w-full justify-start gap-2"
              size="sm"
            >
              <Plus className="h-4 w-4" />
              New Product
            </Button>
          </div>
        </nav>

        <div className="border-t p-4">
          <div className="rounded-lg bg-sidebar-accent/60 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-sidebar-accent-foreground">PostgreSQL-ready schema</p>
            <p className="mt-1 leading-relaxed">
              Normalized into 8 tables. Local image storage today — swappable to Cloudflare R2 / S3.
            </p>
          </div>
        </div>
      </aside>
    </>
  )
}
