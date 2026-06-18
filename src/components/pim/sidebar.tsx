'use client'

import {
  Boxes, LayoutDashboard, Package, Upload, Plus, FileSpreadsheet,
  FolderTree, Tags, ClipboardCheck, Award, Warehouse, Truck,
  ShoppingCart, ClipboardList, Shield, Users, Activity, LogOut,
} from 'lucide-react'
import { useApp, type View } from '@/lib/store'
import { can, ROLE_LABELS, type Permission } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

interface NavItem {
  id: View
  label: string
  icon: React.ComponentType<{ className?: string }>
  permission?: Permission
}

const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'review', label: 'Review Queue', icon: ClipboardCheck, permission: 'products.view' },
  { id: 'departments', label: 'Departments', icon: FolderTree, permission: 'catalog.view' },
  { id: 'categories', label: 'Categories', icon: Tags, permission: 'catalog.view' },
  { id: 'brands', label: 'Brands', icon: Award, permission: 'catalog.view' },
  { id: 'products', label: 'Products', icon: Package, permission: 'products.view' },
  { id: 'inventory', label: 'Inventory', icon: ClipboardList, permission: 'inventory.view' },
  { id: 'warehouses', label: 'Warehouses', icon: Warehouse, permission: 'warehouses.view' },
  { id: 'suppliers', label: 'Suppliers', icon: Truck, permission: 'suppliers.view' },
  { id: 'purchase-orders', label: 'Purchase Orders', icon: ShoppingCart, permission: 'purchase_orders.view' },
  { id: 'import', label: 'Import / Export', icon: Upload, permission: 'imports.run' },
  { id: 'exports', label: 'Export Center', icon: FileSpreadsheet, permission: 'exports.create' },
]

const ADMIN_NAV: NavItem[] = [
  { id: 'production', label: 'Production', icon: Activity, permission: 'analytics.view' },
  { id: 'audit', label: 'Audit Log', icon: Shield, permission: 'audit.view' },
  { id: 'users', label: 'Users & Roles', icon: Users, permission: 'users.manage' },
]

interface SidebarProps {
  mobileOpen: boolean
  onClose: () => void
  user: { id: string; firstName: string; lastName: string; email: string; role: string }
}

export function Sidebar({ mobileOpen, onClose, user }: SidebarProps) {
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const openEditor = useApp((s) => s.openEditor)
  const router = useRouter()

  const go = (v: View) => {
    setView(v)
    onClose()
  }

  const handleLogout = async () => {
    await fetch('/api/auth/login', { method: 'DELETE' })
    toast.success('Signed out')
    router.push('/login')
    router.refresh()
  }

  const visibleNav = NAV.filter((item) => !item.permission || can(user.role, item.permission))
  const visibleAdmin = ADMIN_NAV.filter((item) => !item.permission || can(user.role, item.permission))

  return (
    <>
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

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Workspace
          </p>
          {visibleNav.map((item) => {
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

          {visibleAdmin.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Administration
              </p>
              {visibleAdmin.map((item) => {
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
            </>
          )}

          {can(user.role, 'products.create') && (
            <div className="px-3 pt-4">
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
          )}
        </nav>

        {/* User panel */}
        <div className="border-t p-3">
          <div className="flex items-center gap-2.5 rounded-md bg-sidebar-accent/40 p-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {user.firstName[0]}{user.lastName[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{user.firstName} {user.lastName}</p>
              <p className="truncate text-[10px] text-muted-foreground">{ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
              onClick={handleLogout}
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </aside>
    </>
  )
}
