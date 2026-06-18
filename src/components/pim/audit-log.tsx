'use client'

import { useEffect, useState } from 'react'
import { Shield, Loader2, Search } from 'lucide-react'
import { api, ApiError, type InventoryTransaction } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatRelative } from '@/lib/format'

interface ActivityLogEntry {
  id: string
  userId: string | null
  userEmail: string | null
  action: string
  entity: string | null
  entityId: string | null
  oldValue: string | null
  newValue: string | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

const ACTION_COLORS: Record<string, string> = {
  'user.login': 'border-sky-200 bg-sky-50 text-sky-700',
  'user.logout': 'border-slate-200 bg-slate-50 text-slate-600',
  'user.created': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'user.updated': 'border-amber-200 bg-amber-50 text-amber-700',
  'user.deleted': 'border-rose-200 bg-rose-50 text-rose-700',
  'product.created': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'product.updated': 'border-amber-200 bg-amber-50 text-amber-700',
  'product.deleted': 'border-rose-200 bg-rose-50 text-rose-700',
  'inventory.adjusted': 'border-violet-200 bg-violet-50 text-violet-700',
  'inventory.transferred': 'border-violet-200 bg-violet-50 text-violet-700',
}

export function AuditLog() {
  const [entries, setEntries] = useState<ActivityLogEntry[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [actionFilter, setActionFilter] = useState('all')
  const [search, setSearch] = useState('')

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '50',
    })
    if (actionFilter !== 'all') params.set('action', actionFilter)
    fetch(`/api/activity-log?${params}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return
        setEntries(d.data ?? [])
        setTotal(d.total ?? 0)
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [page, actionFilter])

  const filtered = search
    ? entries.filter(
        (e) =>
          e.action.toLowerCase().includes(search.toLowerCase()) ||
          (e.userEmail ?? '').toLowerCase().includes(search.toLowerCase()) ||
          (e.entity ?? '').toLowerCase().includes(search.toLowerCase()),
      )
    : entries

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="h-4 w-4" />
                Activity Log
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Complete audit trail — {total} total events
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search…"
                  className="w-48 pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={actionFilter} onValueChange={(v) => { setActionFilter(v); setPage(1) }}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All actions</SelectItem>
                  <SelectItem value="user.">User events</SelectItem>
                  <SelectItem value="product.">Product events</SelectItem>
                  <SelectItem value="inventory.">Inventory events</SelectItem>
                  <SelectItem value="import.">Import events</SelectItem>
                  <SelectItem value="export.">Export events</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div className="max-h-[600px] overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0">
                  <TableRow className="bg-muted/60">
                    <TableHead className="w-40">When</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                    <TableHead>IP</TableHead>
                    <TableHead>Changes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatRelative(e.createdAt)}
                      </TableCell>
                      <TableCell className="text-xs">{e.userEmail ?? 'system'}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-normal ${ACTION_COLORS[e.action] ?? 'border-slate-200 bg-slate-50 text-slate-600'}`}
                        >
                          {e.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {e.entity ? `${e.entity}${e.entityId ? `: ${e.entityId.slice(-6)}` : ''}` : '—'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{e.ipAddress ?? '—'}</TableCell>
                      <TableCell className="max-w-xs">
                        {e.oldValue || e.newValue ? (
                          <details className="text-xs">
                            <summary className="cursor-pointer text-muted-foreground">view</summary>
                            {e.oldValue && (
                              <pre className="mt-1 max-h-24 overflow-auto rounded bg-rose-50 p-1.5 text-[10px] text-rose-700">
                                {e.oldValue}
                              </pre>
                            )}
                            {e.newValue && (
                              <pre className="mt-1 max-h-24 overflow-auto rounded bg-emerald-50 p-1.5 text-[10px] text-emerald-700">
                                {e.newValue}
                              </pre>
                            )}
                          </details>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                        No activity log entries.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {total > 50 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-sm tabular-nums">
            {page} / {Math.ceil(total / 50)}
          </span>
          <Button variant="outline" size="sm" disabled={page * 50 >= total} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  )
}
