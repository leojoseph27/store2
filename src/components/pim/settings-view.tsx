'use client'

// Settings View — container with grouped sections + a Settings Home.
//
// Layout: sticky left nav on desktop (collapsible on mobile) + main content.
// When `settingsSection` is null we render the Settings Home (user info,
// system status, config summary, quick links).  When a section is selected we
// render the matching sub-component.
//
// The 7 sections are grouped into Catalog / Operations / Administration and
// are permission-filtered so users only see what they can access.

import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import {
  Settings as SettingsIcon,
  FolderTree,
  Tags,
  FileSpreadsheet,
  Trash2,
  Users,
  Shield,
  Activity,
  ChevronRight,
  Menu,
  X,
  Server,
  Database,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  type LucideProps,
} from 'lucide-react'
import { useApp } from '@/lib/store'
import { can, ROLE_LABELS, type Permission } from '@/lib/rbac'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

// Existing components — static imports are safe because the files exist.
import { DepartmentsView } from '@/components/pim/departments-view'
import { CategoriesView } from '@/components/pim/categories-view'
import { ExportCenter } from '@/components/pim/export-center'
import { UsersView } from '@/components/pim/users-view'
import { AuditLog } from '@/components/pim/audit-log'

// RecycleBinView and SystemMonitorView are created in batch 2.  We lazy-load
// them so this file compiles even before those files land; the dynamic loader
// shows a friendly placeholder until the real component resolves.
const RecycleBinView = dynamic(
  () =>
    import('@/components/pim/recycle-bin-view')
      .then((m) => m.RecycleBinView)
      .catch(
        () =>
          function RecycleBinPlaceholder() {
            return <ComingSoon title="Recycle Bin" />
          },
      ),
  {
    ssr: false,
    loading: () => <SectionSkeleton label="Recycle Bin" />,
  },
)

const SystemMonitorView = dynamic(
  () =>
    import('@/components/pim/system-monitor-view')
      .then((m) => m.SystemMonitorView)
      .catch(
        () =>
          function SystemMonitorPlaceholder() {
            return <ComingSoon title="System Monitor" />
          },
      ),
  {
    ssr: false,
    loading: () => <SectionSkeleton label="System Monitor" />,
  },
)

type SectionId =
  | 'departments'
  | 'categories'
  | 'exports'
  | 'recycle-bin'
  | 'users'
  | 'audit'
  | 'system-monitor'

interface SectionDef {
  id: SectionId
  label: string
  description: string
  icon: ComponentType<LucideProps>
  permission: Permission
  tone: string
}

interface GroupDef {
  id: string
  label: string
  sections: SectionDef[]
}

const GROUPS: GroupDef[] = [
  {
    id: 'catalog',
    label: 'Catalog',
    sections: [
      {
        id: 'departments',
        label: 'Departments',
        description: 'Manage top-level departments and their inventory segregation',
        icon: FolderTree,
        permission: 'catalog.view',
        tone: 'text-rose-600',
      },
      {
        id: 'categories',
        label: 'Categories',
        description: 'Manage categories within departments',
        icon: Tags,
        permission: 'catalog.view',
        tone: 'text-amber-600',
      },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    sections: [
      {
        id: 'exports',
        label: 'Export Center',
        description: 'Generate standalone Excel catalogs with embedded images',
        icon: FileSpreadsheet,
        permission: 'exports.create',
        tone: 'text-emerald-600',
      },
      {
        id: 'recycle-bin',
        label: 'Recycle Bin',
        description: 'Restore or permanently delete archived products',
        icon: Trash2,
        permission: 'products.delete',
        tone: 'text-slate-600',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    sections: [
      {
        id: 'users',
        label: 'Users & Roles',
        description: 'Manage user accounts and role-based access control',
        icon: Users,
        permission: 'users.manage',
        tone: 'text-violet-600',
      },
      {
        id: 'audit',
        label: 'Audit Log',
        description: 'Complete activity trail of every action in the system',
        icon: Shield,
        permission: 'audit.view',
        tone: 'text-teal-600',
      },
      {
        id: 'system-monitor',
        label: 'System Monitor',
        description: 'System health, storage, and operational metrics',
        icon: Activity,
        permission: 'analytics.view',
        tone: 'text-sky-600',
      },
    ],
  },
]

interface SettingsViewProps {
  user: {
    role: string
    firstName: string
    lastName: string
    email: string
  }
}

export function SettingsView({ user }: SettingsViewProps) {
  // Defensive store access — the parallel store update exposes these.
  const store = useApp() as unknown as {
    settingsSection?: SectionId | null
    setSettingsSection?: (s: SectionId | null) => void
    setView?: (v: string) => void
  }
  const section = store.settingsSection ?? null
  const setSection = (s: SectionId | null) => store.setSettingsSection?.(s)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  // Permission-filtered groups.
  const visibleGroups = GROUPS.map((g) => ({
    ...g,
    sections: g.sections.filter((s) => can(user.role, s.permission)),
  })).filter((g) => g.sections.length > 0)

  // All visible sections (flattened) for quick links.
  const allSections = visibleGroups.flatMap((g) => g.sections)

  const activeSection = section ? allSections.find((s) => s.id === section) : null

  const handleSelect = (id: SectionId) => {
    setSection(id)
    setMobileNavOpen(false)
  }

  const handleBack = () => setSection(null)

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        {/* Left nav (desktop sticky, mobile collapsible) */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          {/* Mobile toggle */}
          <Button
            variant="outline"
            className="mb-3 w-full justify-between lg:hidden"
            onClick={() => setMobileNavOpen((o) => !o)}
          >
            <span className="flex items-center gap-2">
              <Menu className="h-4 w-4" />
              {activeSection ? activeSection.label : 'Settings Menu'}
            </span>
            <ChevronRight className={cn('h-4 w-4 transition-transform', mobileNavOpen && 'rotate-90')} />
          </Button>

          <div className={cn('space-y-4', mobileNavOpen ? 'block' : 'hidden lg:block')}>
            {/* Home button */}
            <button
              type="button"
              onClick={handleBack}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                section === null
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <SettingsIcon className="h-4 w-4 shrink-0" />
              Settings Home
            </button>

            {visibleGroups.map((g) => (
              <div key={g.id} className="space-y-1">
                <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {g.label}
                </p>
                {g.sections.map((s) => {
                  const Icon = s.icon
                  const isActive = section === s.id
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelect(s.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                    >
                      <Icon className={cn('h-4 w-4 shrink-0', !isActive && s.tone)} />
                      {s.label}
                    </button>
                  )
                })}
              </div>
            ))}

            {allSections.length === 0 && (
              <p className="px-3 py-4 text-xs text-muted-foreground">
                You don&apos;t have permission to view any settings sections.
              </p>
            )}
          </div>
        </aside>

        {/* Main content */}
        <div className="min-w-0">
          {section === null || !activeSection ? (
            <SettingsHome user={user} sections={allSections} onSelect={handleSelect} />
          ) : (
            <div className="space-y-4">
              {/* Section header with back button */}
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={handleBack}>
                  <ChevronRight className="h-4 w-4 rotate-180" />
                  Back
                </Button>
                <div className="flex items-center gap-2">
                  <activeSection.icon className={cn('h-5 w-5', activeSection.tone)} />
                  <h2 className="text-lg font-semibold">{activeSection.label}</h2>
                </div>
              </div>
              <SectionRenderer section={section} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SectionRenderer({ section }: { section: SectionId }) {
  switch (section) {
    case 'departments':
      return <DepartmentsView />
    case 'categories':
      return <CategoriesView />
    case 'exports':
      return <ExportCenter />
    case 'recycle-bin':
      return <RecycleBinView />
    case 'users':
      return <UsersView />
    case 'audit':
      return <AuditLog />
    case 'system-monitor':
      return <SystemMonitorView />
    default:
      return <ComingSoon title="Unknown Section" />
  }
}

// ---------- Settings Home ----------

interface SettingsHomeProps {
  user: SettingsViewProps['user']
  sections: SectionDef[]
  onSelect: (id: SectionId) => void
}

function SettingsHome({ user, sections, onSelect }: SettingsHomeProps) {
  return (
    <div className="space-y-5">
      {/* User Info card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-violet-600" />
            Your Account
          </CardTitle>
          <CardDescription>Signed-in user details and role.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground">
              {user.firstName?.[0]}
              {user.lastName?.[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold">
                {user.firstName} {user.lastName}
              </p>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              <Badge variant="outline" className="mt-1 border-violet-200 bg-violet-50 text-violet-700">
                {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <SystemStatusCard />
        <ConfigSummaryCard />
      </div>

      {/* Quick Links grid */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <SettingsIcon className="h-4 w-4 text-slate-600" />
            Quick Links
          </CardTitle>
          <CardDescription>Jump straight to any settings section.</CardDescription>
        </CardHeader>
        <CardContent>
          {sections.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No settings sections available for your role.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sections.map((s) => {
                const Icon = s.icon
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelect(s.id)}
                    className="group flex items-start gap-3 rounded-lg border bg-card p-3 text-left transition-all hover:border-primary/40 hover:shadow-sm"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted">
                      <Icon className={cn('h-4 w-4', s.tone)} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{s.label}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                        {s.description}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </button>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function SystemStatusCard() {
  const [health, setHealth] = useState<{
    status: string
    database?: { status: string; latencyMs: number; stats?: { users: number; products: number } }
    storage?: { status: string; uploads?: { files: number; sizeBytes: number }; exports?: { files: number; sizeBytes: number } }
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (active) setHealth(d)
      })
      .catch(() => {
        if (active) setError('Health check failed')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const ok = health?.status === 'ok'
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Server className="h-4 w-4 text-emerald-600" />
          System Status
        </CardTitle>
        <CardDescription>Database and storage health.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        ) : (
          <>
            <StatusRow
              icon={ok ? CheckCircle2 : AlertCircle}
              label="Overall"
              value={ok ? 'Healthy' : 'Degraded'}
              tone={ok ? 'text-emerald-600' : 'text-amber-600'}
            />
            <StatusRow
              icon={Database}
              label="Database"
              value={
                health?.database
                  ? `${health.database.status} · ${health.database.latencyMs}ms`
                  : '—'
              }
              tone="text-sky-600"
            />
            <StatusRow
              icon={HardDrive}
              label="Storage"
              value={health?.storage?.status ?? '—'}
              tone="text-violet-600"
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}

function ConfigSummaryCard() {
  const [counts, setCounts] = useState<{
    products?: number
    departments?: number
    categories?: number
    users?: number
    exports?: number
  }>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.allSettled([
      fetch('/api/products/stats').then((r) => r.json()),
      fetch('/api/departments').then((r) => r.json()),
      fetch('/api/categories').then((r) => r.json()),
      fetch('/api/users').then((r) => r.json()),
      fetch('/api/exports').then((r) => r.json()),
    ]).then((results) => {
      if (!active) return
      const [stats, depts, cats, users, exports] = results
      setCounts({
        products: stats.status === 'fulfilled' ? stats.value?.totalProducts : undefined,
        departments: depts.status === 'fulfilled' ? depts.value?.data?.length : undefined,
        categories: cats.status === 'fulfilled' ? cats.value?.data?.length : undefined,
        users: users.status === 'fulfilled' ? users.value?.data?.length : undefined,
        exports: exports.status === 'fulfilled' ? exports.value?.data?.length : undefined,
      })
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Database className="h-4 w-4 text-sky-600" />
          Config Summary
        </CardTitle>
        <CardDescription>Current catalogue and account counts.</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <CountTile label="Products" value={counts.products} tone="text-emerald-600" />
            <CountTile label="Departments" value={counts.departments} tone="text-rose-600" />
            <CountTile label="Categories" value={counts.categories} tone="text-amber-600" />
            <CountTile label="Users" value={counts.users} tone="text-violet-600" />
            <CountTile label="Export Jobs" value={counts.exports} tone="text-teal-600" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function StatusRow({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: ComponentType<LucideProps>
  label: string
  value: string
  tone: string
}) {
  return (
    <div className="flex items-center justify-between rounded-md border bg-card px-3 py-2">
      <div className="flex items-center gap-2">
        <Icon className={cn('h-4 w-4', tone)} />
        <span className="text-sm font-medium">{label}</span>
      </div>
      <span className="text-sm tabular-nums">{value}</span>
    </div>
  )
}

function CountTile({
  label,
  value,
  tone,
}: {
  label: string
  value: number | undefined
  tone: string
}) {
  return (
    <div className="rounded-md border bg-card p-3">
      <p className={cn('text-2xl font-bold tabular-nums', tone)}>
        {value ?? '—'}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function SectionSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Loading {label}…</p>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}

function ComingSoon({ title }: { title: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin" />
        </div>
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            This section is being prepared and will be available shortly.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

export default SettingsView
