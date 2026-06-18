'use client'

import { useEffect, useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Power,
  Package,
  ImageIcon,
  Upload,
  Globe,
  MapPin,
  ExternalLink,
  Award,
  ChevronRight,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type Brand } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { COUNTRIES } from '@/lib/options'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

export function BrandsView() {
  const [brands, setBrands] = useState<Brand[]>([])
  const [loading, setLoading] = useState(true)
  const [showInactive, setShowInactive] = useState(true)
  const [editing, setEditing] = useState<Brand | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null)
  const setView = useApp((s) => s.setView)
  const setListQuery = useApp((s) => s.setListQuery)

  const fetch = async () => {
    setLoading(true)
    try {
      const res = await api.listBrands(showInactive)
      setBrands(res.data)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load brands')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetch()
     
  }, [showInactive])

  const handleToggleActive = async (brand: Brand) => {
    try {
      await api.updateBrand(brand.id, { isActive: !brand.isActive })
      toast.success(brand.isActive ? 'Brand disabled' : 'Brand enabled')
      fetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Update failed')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await api.deleteBrand(deleteTarget.id)
      toast.success('Brand deleted')
      setDeleteTarget(null)
      fetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Delete failed')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Award className="h-4 w-4" />
                Brands
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Manage the brands you carry. Each brand can have a logo, country of origin, and a link to its website.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={showInactive ? 'all' : 'active'}
                onValueChange={(v) => setShowInactive(v === 'all')}
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All brands</SelectItem>
                  <SelectItem value="active">Active only</SelectItem>
                </SelectContent>
              </Select>
              <Button className="gap-1.5" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" />
                Add brand
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-44 w-full" />
              ))}
            </div>
          ) : brands.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No brands yet. Click “Add brand” to create the first one.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {brands.map((brand) => (
                <div
                  key={brand.id}
                  className={cn(
                    'flex flex-col rounded-lg border p-4',
                    !brand.isActive && 'bg-muted/30 opacity-70',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                      {brand.logoUrl ? (
                        <img
                          src={brand.logoUrl}
                          alt={brand.name}
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        <ImageIcon className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{brand.name}</p>
                      <Badge variant="outline" className="mt-1 font-mono text-[10px]">
                        {brand.slug}
                      </Badge>
                      {!brand.isActive && (
                        <Badge variant="secondary" className="ml-1 text-[10px]">
                          Disabled
                        </Badge>
                      )}
                    </div>
                  </div>

                  {brand.description && (
                    <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                      {brand.description}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {brand.country && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {brand.country}
                      </span>
                    )}
                    {brand.website && (
                      <a
                        href={brand.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 hover:text-foreground hover:underline"
                      >
                        <Globe className="h-3 w-3" />
                        Website
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Package className="h-3 w-3" />
                      {formatNumber(brand._count?.products ?? 0)} products
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-1 border-t pt-3">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1 text-xs"
                      onClick={() => {
                        setListQuery({ brandId: brand.id, page: 1 })
                        setView('products')
                      }}
                    >
                      View products
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                    <div className="flex-1" />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => handleToggleActive(brand)}
                      title={brand.isActive ? 'Disable' : 'Enable'}
                    >
                      <Power className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setEditing(brand)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(brand)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <BrandDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={() => {
          setCreating(false)
          fetch()
        }}
      />
      <BrandDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        brand={editing}
        onSaved={() => {
          setEditing(null)
          fetch()
        }}
      />
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the brand. Products assigned to it will be
              unassigned (brand set to none) but not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function BrandDialog({
  open,
  onOpenChange,
  brand,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  brand?: Brand | null
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [country, setCountry] = useState<string>('')
  const [website, setWebsite] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (open) {
      setName(brand?.name ?? '')
      setDescription(brand?.description ?? '')
      setLogoUrl(brand?.logoUrl ?? null)
      setCountry(brand?.country ?? '')
      setWebsite(brand?.website ?? '')
      setIsActive(brand?.isActive ?? true)
    }
  }, [open, brand])

  const handleUpload = async (file: File) => {
    setUploading(true)
    try {
      const res = await api.uploadImages([file])
      setLogoUrl(res[0].imageUrl)
      toast.success('Logo uploaded')
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name,
        description: description.trim() ? description : null,
        logoUrl,
        country: country || null,
        website: website.trim() || null,
        isActive,
      }
      if (brand) {
        await api.updateBrand(brand.id, payload)
        toast.success('Brand updated')
      } else {
        await api.createBrand(payload)
        toast.success('Brand created')
      }
      onSaved()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{brand ? 'Edit brand' : 'New brand'}</DialogTitle>
          <DialogDescription>
            Track a manufacturer or supplier brand so products can be grouped under it.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tefal" />
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short brand description"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Logo</Label>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                {logoUrl ? (
                  <img src={logoUrl} alt="" className="h-full w-full object-contain p-1" />
                ) : (
                  <ImageIcon className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted/40">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {uploading ? 'Uploading…' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleUpload(f)
                  }}
                />
              </label>
              {logoUrl && (
                <Button variant="ghost" size="sm" onClick={() => setLogoUrl(null)}>
                  Remove
                </Button>
              )}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Country</Label>
              <Select value={country} onValueChange={setCountry}>
                <SelectTrigger>
                  <SelectValue placeholder="Select country…" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {COUNTRIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Website</Label>
              <Input
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://example.com"
              />
            </div>
          </div>
          <label className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="text-sm font-medium">Active</p>
              <p className="text-xs text-muted-foreground">
                Disabled brands are hidden from product creation
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving} className="gap-1.5">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
