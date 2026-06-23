'use client'

import { useEffect, useState } from 'react'
import { useForm, useFieldArray, Controller } from 'react-hook-form'
import { Loader2, Save, Star, Package, AlertTriangle, History } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { Product, ProductImage, ProductInput } from '@/lib/types'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Repeater, BulkTagEditor } from '@/components/pim/repeater'
import { ComboboxMulti, ComboboxSingle } from '@/components/pim/combobox'
import { ImageManager } from '@/components/pim/image-manager'
import { ProductHistoryTable } from '@/components/pim/product-history-tab'
import { COLORS, COUNTRIES, MATERIALS } from '@/lib/options'
import { formatPrice } from '@/lib/format'
import type { Department, Category } from '@/lib/types'
import { computeCompletion, STATUS_LABELS, STATUS_COLORS, type ProductStatus } from '@/lib/completion'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface FormValues {
  sr: string
  productName: string
  productOverview: string
  shortDescription: string
  exceedEnglishDescription: string
  exceedArabicDescription: string
  ndNumber: string
  barcode: string
  length: string
  width: string
  height: string
  diameter: string
  volume: string
  madeIn: string
  pcs: string
  price: string
  itemCode: string
  shuwaikhShowroom: string
  shuwaikhBasement: string
  totalWarehouses: string
  lowStockThreshold: string
  isVisible: boolean
  isDiscontinued: boolean
  departmentId: string
  categoryId: string
  brandId: string
  status: 'draft' | 'review' | 'enriched' | 'approved' | 'published' | 'archived'
  // SEO
  slug: string
  metaTitle: string
  metaDescription: string
  keywords: string
  canonicalUrl: string
  ogTitle: string
  ogDescription: string
  ogImage: string
  // Homepage flags
  isFeatured: boolean
  isBestSeller: boolean
  isNewArrival: boolean
  isPromotional: boolean
  isClearance: boolean
  isRecommended: boolean
  features: { feature: string; sortOrder: number }[]
  specifications: { specification: string; sortOrder: number }[]
  applications: { application: string; sortOrder: number }[]
  colors: string[]
  materials: string[]
  additionalInfos: string[]
  images: ProductImage[]
}

const EMPTY: FormValues = {
  sr: '',
  productName: '',
  productOverview: '',
  shortDescription: '',
  exceedEnglishDescription: '',
  exceedArabicDescription: '',
  ndNumber: '',
  barcode: '',
  length: '',
  width: '',
  height: '',
  diameter: '',
  volume: '',
  madeIn: '',
  pcs: '',
  price: '',
  itemCode: '',
  shuwaikhShowroom: '0',
  shuwaikhBasement: '0',
  totalWarehouses: '0',
  lowStockThreshold: '10',
  isVisible: true,
  isDiscontinued: false,
  departmentId: '',
  categoryId: '',
  brandId: '',
  status: 'draft',
  // SEO
  slug: '',
  metaTitle: '',
  metaDescription: '',
  keywords: '',
  canonicalUrl: '',
  ogTitle: '',
  ogDescription: '',
  ogImage: '',
  // Homepage flags
  isFeatured: false,
  isBestSeller: false,
  isNewArrival: false,
  isPromotional: false,
  isClearance: false,
  isRecommended: false,
  features: [],
  specifications: [],
  applications: [],
  colors: [],
  materials: [],
  additionalInfos: [],
  images: [],
}

function toFormValues(p: Product): FormValues {
  return {
    sr: p.sr?.toString() ?? '',
    productName: p.productName,
    productOverview: p.productOverview ?? '',
    shortDescription: p.shortDescription ?? '',
    exceedEnglishDescription: p.exceedEnglishDescription ?? '',
    exceedArabicDescription: p.exceedArabicDescription ?? '',
    ndNumber: p.ndNumber ?? '',
    barcode: p.barcode ?? '',
    length: p.length?.toString() ?? '',
    width: p.width?.toString() ?? '',
    height: p.height?.toString() ?? '',
    diameter: p.diameter?.toString() ?? '',
    volume: p.volume?.toString() ?? '',
    madeIn: p.madeIn ?? '',
    pcs: p.pcs?.toString() ?? '',
    price: p.price?.toString() ?? '',
    itemCode: p.itemCode ?? '',
    shuwaikhShowroom: p.shuwaikhShowroom.toString(),
    shuwaikhBasement: p.shuwaikhBasement.toString(),
    totalWarehouses: (p.shuwaikhShowroom + p.shuwaikhBasement).toString(),
    lowStockThreshold: (p.lowStockThreshold ?? 10).toString(),
    isVisible: p.isVisible ?? true,
    isDiscontinued: p.isDiscontinued ?? false,
    departmentId: p.departmentId ?? '',
    categoryId: p.categoryId ?? '',
    brandId: p.brandId ?? '',
    status: (p.status as FormValues['status']) ?? 'draft',
    // SEO
    slug: p.slug ?? '',
    metaTitle: p.metaTitle ?? '',
    metaDescription: p.metaDescription ?? '',
    keywords: p.keywords ?? '',
    canonicalUrl: p.canonicalUrl ?? '',
    ogTitle: p.ogTitle ?? '',
    ogDescription: p.ogDescription ?? '',
    ogImage: p.ogImage ?? '',
    // Homepage flags
    isFeatured: p.isFeatured ?? false,
    isBestSeller: p.isBestSeller ?? false,
    isNewArrival: p.isNewArrival ?? false,
    isPromotional: p.isPromotional ?? false,
    isClearance: p.isClearance ?? false,
    isRecommended: p.isRecommended ?? false,
    features: p.features.map((f) => ({ feature: f.feature, sortOrder: f.sortOrder ?? 0 })),
    specifications: p.specifications.map((s) => ({ specification: s.specification, sortOrder: s.sortOrder ?? 0 })),
    applications: p.applications.map((a) => ({ application: a.application, sortOrder: a.sortOrder ?? 0 })),
    colors: p.colors.map((c) => c.color),
    materials: p.materials.map((m) => m.material),
    additionalInfos: p.additionalInfos.map((a) => a.info),
    images: p.images.map((i) => ({ ...i, isPrimary: i.isPrimary })),
  }
}

function toInput(v: FormValues): ProductInput {
  return {
    sr: v.sr ? Number(v.sr) : null,
    productName: v.productName.trim(),
    productOverview: v.productOverview.trim() || null,
    shortDescription: v.shortDescription.trim() || null,
    exceedEnglishDescription: v.exceedEnglishDescription.trim() || null,
    exceedArabicDescription: v.exceedArabicDescription.trim() || null,
    ndNumber: v.ndNumber.trim() || null,
    barcode: v.barcode.trim() || null,
    length: v.length ? Number(v.length) : null,
    width: v.width ? Number(v.width) : null,
    height: v.height ? Number(v.height) : null,
    diameter: v.diameter ? Number(v.diameter) : null,
    volume: v.volume ? Number(v.volume) : null,
    madeIn: v.madeIn.trim() || null,
    pcs: v.pcs ? Number(v.pcs) : null,
    price: v.price ? Number(v.price) : null,
    itemCode: v.itemCode.trim() || null,
    shuwaikhShowroom: Number(v.shuwaikhShowroom) || 0,
    shuwaikhBasement: Number(v.shuwaikhBasement) || 0,
    totalWarehouses: Number(v.totalWarehouses) || 0,
    lowStockThreshold: Number(v.lowStockThreshold) || 0,
    isVisible: v.isVisible,
    isDiscontinued: v.isDiscontinued,
    departmentId: v.departmentId || null,
    categoryId: v.categoryId || null,
    brandId: v.brandId || null,
    status: v.status,
    // SEO
    slug: v.slug.trim() || null,
    metaTitle: v.metaTitle.trim() || null,
    metaDescription: v.metaDescription.trim() || null,
    keywords: v.keywords.trim() || null,
    canonicalUrl: v.canonicalUrl.trim() || null,
    ogTitle: v.ogTitle.trim() || null,
    ogDescription: v.ogDescription.trim() || null,
    ogImage: v.ogImage.trim() || null,
    // Homepage flags
    isFeatured: v.isFeatured,
    isBestSeller: v.isBestSeller,
    isNewArrival: v.isNewArrival,
    isPromotional: v.isPromotional,
    isClearance: v.isClearance,
    isRecommended: v.isRecommended,
    features: v.features
      .filter((f) => f.feature.trim())
      .map((f, i) => ({ feature: f.feature.trim(), sortOrder: i })),
    specifications: v.specifications
      .filter((s) => s.specification.trim())
      .map((s, i) => ({ specification: s.specification.trim(), sortOrder: i })),
    applications: v.applications
      .filter((a) => a.application.trim())
      .map((a, i) => ({ application: a.application.trim(), sortOrder: i })),
    colors: v.colors.filter(Boolean).map((color) => ({ color })),
    materials: v.materials.filter(Boolean).map((material) => ({ material })),
    additionalInfos: v.additionalInfos.filter(Boolean).map((info) => ({ info })),
    images: v.images.map((img, i) => ({ ...img, sortOrder: i })),
  }
}

export function ProductEditor() {
  const editingId = useApp((s) => s.editingId)
  const setView = useApp((s) => s.setView)
  const bumpList = useApp((s) => s.bumpList)

  const [loading, setLoading] = useState(!!editingId)
  const [saving, setSaving] = useState(false)
  const [departments, setDepartments] = useState<Department[]>([])
  const [allCategories, setAllCategories] = useState<Category[]>([])
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([])
  // Active editor tab.  "details" holds the existing form; "history" lazily
  // loads the stock-movement ledger for the product being edited.
  const [tab, setTab] = useState<'details' | 'history'>('details')

  const { register, handleSubmit, control, reset, watch, setValue, formState: { errors } } = useForm<FormValues>({
    defaultValues: EMPTY,
  })

  const featuresArray = useFieldArray({ control, name: 'features' })
  const specsArray = useFieldArray({ control, name: 'specifications' })
  const appsArray = useFieldArray({ control, name: 'applications' })

  // Load departments + categories + brands once for the pickers.
  useEffect(() => {
    Promise.all([api.listDepartments(), api.listCategories(undefined, true), api.listBrands(true)])
      .then(([d, c, b]) => {
        setDepartments(d.data)
        setAllCategories(c.data)
        setBrands(b.data.map((x) => ({ id: x.id, name: x.name })))
      })
      .catch(() => {
        /* non-fatal */
      })
  }, [])

  const watchedDept = watch('departmentId')
  // Categories available for the selected department (dynamic filtering).
  const availableCategories = watchedDept
    ? allCategories.filter((c) => c.departmentId === watchedDept && c.isActive)
    : []

  useEffect(() => {
    if (!editingId) {
      reset(EMPTY)
      setLoading(false)
      return
    }
    setLoading(true)
    api
      .getProduct(editingId)
      .then((p) => reset(toFormValues(p)))
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Failed to load product'))
      .finally(() => setLoading(false))
  }, [editingId, reset])

  // Whenever the user opens a different product (or starts a new one), drop
  // them back on the Details tab.  The History tab is also disabled when
  // editingId is null (new products have no ledger yet).
  useEffect(() => {
    setTab('details')
  }, [editingId])

  const onSubmit = async (v: FormValues) => {
    if (!v.productName.trim()) {
      toast.error('Product Name is required')
      return
    }
    if (!v.departmentId) {
      toast.error('Department is required')
      return
    }
    if (!v.categoryId) {
      toast.error('Category is required')
      return
    }
    setSaving(true)
    try {
      const input = toInput(v)
      if (editingId) {
        await api.updateProduct(editingId, input)
        toast.success('Product updated')
      } else {
        await api.createProduct(input)
        toast.success('Product created')
      }
      bumpList()
      setView('products')
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const primaryImage = watch('images').find((i) => i.isPrimary) ?? watch('images')[0]
  const price = watch('price')
  const stock = watch('totalWarehouses')
  const threshold = watch('lowStockThreshold')
  const isVisible = watch('isVisible')

  // Per-product stock status: uses THIS product's lowStockThreshold, never a
  // global hardcoded value.
  //   stock = 0           → Out of Stock
  //   stock <= threshold  → Low Stock
  //   stock > threshold   → In Stock
  const stockNum = Number(stock) || 0
  const thresholdNum = Number(threshold) || 0
  const stockStatus: 'out' | 'low' | 'in' =
    stockNum === 0 ? 'out' : stockNum <= thresholdNum ? 'low' : 'in'
  const stockStatusLabel =
    stockStatus === 'out' ? 'Out of Stock' : stockStatus === 'low' ? 'Low Stock' : 'In Stock'
  const stockStatusTone =
    stockStatus === 'out'
      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50'
      : stockStatus === 'low'
        ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50'

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto w-full max-w-5xl">
      <Tabs value={tab} onValueChange={(v) => setTab(v as 'details' | 'history')}>
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="history" disabled={!editingId} className="gap-1.5">
            <History className="h-3.5 w-3.5" />
            History
          </TabsTrigger>
        </TabsList>
        <TabsContent value="details" className="mt-4 space-y-4">
      {/* Header summary */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
            {primaryImage ? (
               
              <img src={primaryImage.thumbUrl ?? primaryImage.imageUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <Package className="h-7 w-7 text-muted-foreground" />
            )}
          </div>
          <div className="flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {editingId ? 'Editing product' : 'New product'}
            </p>
            <Input
              {...register('productName', { required: true })}
              placeholder="Type product name…"
              className="h-10 border-b border-transparent px-0 text-lg font-semibold shadow-none transition-colors focus-visible:border-primary focus-visible:ring-0 hover:border-muted-foreground/30 rounded-none"
              aria-label="Product Name"
              autoComplete="off"
            />
            {errors.productName && <p className="text-xs text-destructive">Product name is required</p>}
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span>Price: <span className="font-medium text-foreground">{formatPrice(price ? Number(price) : null)}</span></span>
              <span>·</span>
              <span>Stock: <span className="font-medium text-foreground">{stock || 0}</span></span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setView('products')} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="gap-1.5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving…' : 'Save product'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* General information */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">General Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Department" hint="Mandatory" required>
                  <Controller
                    control={control}
                    name="departmentId"
                    render={({ field }) => (
                      <Select
                        value={field.value || ''}
                        onValueChange={(v) => {
                          field.onChange(v)
                          // Reset category when department changes so we never
                          // keep a category from a different department.
                          setValue('categoryId', '')
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select department…" />
                        </SelectTrigger>
                        <SelectContent>
                          {departments.map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                              {d.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <Field
                  label="Category"
                  hint={watchedDept ? 'Filtered by department' : 'Select department first'}
                  required
                >
                  <Controller
                    control={control}
                    name="categoryId"
                    render={({ field }) => (
                      <Select
                        value={field.value || ''}
                        onValueChange={field.onChange}
                        disabled={!watchedDept}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={watchedDept ? 'Select category…' : '—'} />
                        </SelectTrigger>
                        <SelectContent>
                          {availableCategories.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
              </div>

              {/* Status + completion indicator */}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Status" hint="Review workflow">
                  <Controller
                    control={control}
                    name="status"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="review">Review</SelectItem>
                          <SelectItem value="enriched">Enriched</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                          <SelectItem value="published">Published</SelectItem>
                          <SelectItem value="archived">Archived</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <CompletionIndicator watch={watch} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="SR (Serial)" error={errors.sr?.message}>
                  <Input type="number" {...register('sr')} placeholder="e.g. 101" />
                </Field>
                <Field label="ND Number" hint="May repeat">
                  <Input {...register('ndNumber')} placeholder="ND-1001" />
                </Field>
                <Field label="Barcode" hint="Must be unique">
                  <Input {...register('barcode')} placeholder="6281000100012" />
                </Field>
                <Field label="Item Code" hint="Must be unique">
                  <Input {...register('itemCode')} placeholder="ITM-KNIFE-8" />
                </Field>
              </div>

              <Field label="Brand" hint="Optional">
                <Controller
                  control={control}
                  name="brandId"
                  render={({ field }) => (
                    <Select value={field.value || '__none__'} onValueChange={(v) => field.onChange(v === '__none__' ? '' : v)}>
                      <SelectTrigger>
                        <SelectValue placeholder="No brand" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">— No brand —</SelectItem>
                        {brands.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>

              <Field label="Short Description">
                <Input {...register('shortDescription')} placeholder="One line summary" />
              </Field>

              <Field label="Product Overview">
                <Textarea rows={3} {...register('productOverview')} placeholder="Marketing overview" />
              </Field>

              <Field label="Exceed English Description">
                <Textarea rows={4} {...register('exceedEnglishDescription')} />
              </Field>

              <Field label="Exceed Arabic Description" rtl>
                <Textarea rows={4} {...register('exceedArabicDescription')} dir="rtl" />
              </Field>
            </CardContent>
          </Card>

          {/* Dimensions & origin */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dimensions & Origin</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Length" unit="cm">
                  <Input type="number" step="0.1" {...register('length')} />
                </Field>
                <Field label="Width" unit="cm">
                  <Input type="number" step="0.1" {...register('width')} />
                </Field>
                <Field label="Height" unit="cm">
                  <Input type="number" step="0.1" {...register('height')} />
                </Field>
                <Field label="Diameter" unit="cm">
                  <Input type="number" step="0.1" {...register('diameter')} />
                </Field>
                <Field label="Volume" unit="L (litre)">
                  <Input type="number" step="0.01" {...register('volume')} />
                </Field>
                <Field label="PCS">
                  <Input type="number" {...register('pcs')} />
                </Field>
              </div>
              <Field label="Country of Origin" hint="Dropdown — type to add a custom country">
                <Controller
                  control={control}
                  name="madeIn"
                  render={({ field }) => (
                    <ComboboxSingle
                      options={COUNTRIES}
                      extraValues={[field.value]}
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      placeholder="Select country…"
                    />
                  )}
                />
              </Field>
              <Field label="Price" unit="KWD" hint="Kuwaiti Dinar (3 decimals = fils)">
                <Input type="number" step="0.001" {...register('price')} placeholder="e.g. 24.500" />
              </Field>
            </CardContent>
          </Card>

          {/* SEO Management */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">SEO & URL</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="URL Slug" hint="For SEO-friendly URLs">
                  <Input {...register('slug')} placeholder="glass-tumbler-350ml" />
                </Field>
                <Field label="Canonical URL">
                  <Input {...register('canonicalUrl')} placeholder="https://…" />
                </Field>
              </div>
              <Field label="Meta Title">
                <Input {...register('metaTitle')} placeholder="SEO title (60 chars max)" />
              </Field>
              <Field label="Meta Description">
                <Textarea rows={2} {...register('metaDescription')} placeholder="SEO description (160 chars max)" />
              </Field>
              <Field label="Keywords" hint="Comma separated">
                <Input {...register('keywords')} placeholder="knife, kitchen, stainless steel" />
              </Field>
              <Separator />
              <p className="text-xs font-medium text-muted-foreground">Open Graph (social sharing)</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="OG Title">
                  <Input {...register('ogTitle')} placeholder="Defaults to Meta Title" />
                </Field>
                <Field label="OG Image URL">
                  <Input {...register('ogImage')} placeholder="/uploads/…" />
                </Field>
              </div>
              <Field label="OG Description">
                <Textarea rows={2} {...register('ogDescription')} placeholder="Defaults to Meta Description" />
              </Field>
            </CardContent>
          </Card>

          {/* Homepage merchandising flags */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Homepage & Merchandising Flags</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {([
                  ['isFeatured', 'Featured Product'],
                  ['isBestSeller', 'Best Seller'],
                  ['isNewArrival', 'New Arrival'],
                  ['isPromotional', 'Promotional'],
                  ['isClearance', 'Clearance'],
                  ['isRecommended', 'Recommended'],
                ] as const).map(([key, label]) => (
                  <Controller
                    key={key}
                    control={control}
                    name={key}
                    render={({ field }) => (
                      <label className="flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm">
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                        {label}
                      </label>
                    )}
                  />
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Features / Specs / Applications (sortable repeaters) */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Features, Specs & Applications</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <Repeater
                label="Key Features"
                description="Drag the handle to reorder. Add as many as needed."
                placeholder="e.g. Rust Resistant"
                items={featuresArray.fields as unknown as { feature: string; sortOrder: number }[]}
                onChange={(items) => {
                  featuresArray.replace(items as never[])
                }}
                getValue={(i) => i.feature}
                setValue={(i, v) => ({ ...i, feature: v })}
                makeEmpty={() => ({ feature: '', sortOrder: featuresArray.fields.length })}
              />
              <Separator />
              <Repeater
                label="Specifications"
                placeholder="e.g. Blade length: 8 inch"
                items={specsArray.fields as unknown as { specification: string; sortOrder: number }[]}
                onChange={(items) => specsArray.replace(items as never[])}
                getValue={(i) => i.specification}
                setValue={(i, v) => ({ ...i, specification: v })}
                makeEmpty={() => ({ specification: '', sortOrder: specsArray.fields.length })}
              />
              <Separator />
              <Repeater
                label="Applications"
                placeholder="e.g. Commercial kitchens"
                items={appsArray.fields as unknown as { application: string; sortOrder: number }[]}
                onChange={(items) => appsArray.replace(items as never[])}
                getValue={(i) => i.application}
                setValue={(i, v) => ({ ...i, application: v })}
                makeEmpty={() => ({ application: '', sortOrder: appsArray.fields.length })}
              />
            </CardContent>
          </Card>

          {/* Colors / Materials / Additional Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Colors, Materials & Additional Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <Controller
                control={control}
                name="colors"
                render={({ field }) => (
                  <Field label="Colors" hint="Dropdown — type to add a custom color">
                    <ComboboxMulti
                      options={COLORS}
                      extraValues={field.value}
                      values={field.value}
                      onChange={field.onChange}
                      placeholder="color"
                    />
                  </Field>
                )}
              />
              <Separator />
              <Controller
                control={control}
                name="materials"
                render={({ field }) => (
                  <Field label="Materials" hint="Dropdown — type to add a custom material">
                    <ComboboxMulti
                      options={MATERIALS}
                      extraValues={field.value}
                      values={field.value}
                      onChange={field.onChange}
                      placeholder="material"
                    />
                  </Field>
                )}
              />
              <Separator />
              <Controller
                control={control}
                name="additionalInfos"
                render={({ field }) => (
                  <BulkTagEditor
                    label="Additional Info"
                    placeholder="Includes 10 year warranty"
                    values={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </CardContent>
          </Card>

          {/* Media */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Media</CardTitle>
            </CardHeader>
            <CardContent>
              <Controller
                control={control}
                name="images"
                render={({ field }) => (
                  <ImageManager images={field.value} onChange={field.onChange} />
                )}
              />
            </CardContent>
          </Card>
        </div>

        {/* Sidebar: inventory + visibility + primary preview */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Inventory &amp; Visibility</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field label="Shuwaikh Showroom">
                <Input type="number" {...register('shuwaikhShowroom', {
                  onChange: (e) => {
                    const sr = Number(e.target.value) || 0
                    const bs = Number(watch('shuwaikhBasement')) || 0
                    setValue('totalWarehouses', String(sr + bs))
                  }
                })} />
              </Field>
              <Field label="Shuwaikh Basement (السرداب)">
                <Input type="number" {...register('shuwaikhBasement', {
                  onChange: (e) => {
                    const bs = Number(e.target.value) || 0
                    const sr = Number(watch('shuwaikhShowroom')) || 0
                    setValue('totalWarehouses', String(sr + bs))
                  }
                })} />
              </Field>
              <Field label="Total Stock">
                <Input
                  type="number"
                  {...register('totalWarehouses')}
                  readOnly
                  className="bg-muted/50 cursor-not-allowed"
                />
              </Field>

              {/* Per-product low-stock warning threshold.  Drives the stock
                  status badge + warning banner below.  NOT a global constant. */}
              <Field
                label="Low Stock Warning Threshold"
                hint="When total stock drops to/below this number, the product is flagged Low Stock."
              >
                <Input
                  type="number"
                  min={0}
                  {...register('lowStockThreshold', { valueAsNumber: false })}
                />
              </Field>

              {/* Live stock-status badge derived from total stock vs THIS
                  product's threshold. */}
              <div className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2">
                <span className="text-xs font-medium text-muted-foreground">Stock status</span>
                <span className={cn('rounded-md border px-2 py-0.5 text-xs font-semibold', stockStatusTone)}>
                  {stockStatusLabel}
                </span>
              </div>

              {/* Warning banner — only shown when stock is at/below the
                  threshold (i.e. status is Low or Out).  Never shown for
                  healthy stock. */}
              {(stockStatus === 'low' || stockStatus === 'out') && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      {stockStatus === 'out'
                        ? 'Product is out of stock.'
                        : 'Stock below warning threshold.'}
                    </p>
                    <p className="mt-0.5 opacity-90">
                      {stockStatus === 'out'
                        ? `Total stock is 0. Restock or hide this product from the storefront.`
                        : `Total stock (${stockNum}) is at or below the threshold (${thresholdNum}). Restock soon.`}
                    </p>
                  </div>
                </div>
              )}

              {/* Visibility toggle — controls whether the product appears on
                  the public storefront.  Hidden products remain in the PIM
                  for internal use. */}
              <Controller
                control={control}
                name="isVisible"
                render={({ field }) => (
                  <label className="flex cursor-pointer items-center justify-between rounded-md border p-3 text-sm">
                    <div>
                      <span className="font-medium">Visible on storefront</span>
                      <p className="text-xs text-muted-foreground">
                        {field.value
                          ? 'Product is visible to customers.'
                          : 'Product is hidden from the storefront.'}
                      </p>
                    </div>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </label>
                )}
              />

              {/* Discontinued toggle — removes the product from the website
                  AND marks it as discontinued internally.  Staff can still
                  find it via the Products list for reference. */}
              <Controller
                control={control}
                name="isDiscontinued"
                render={({ field }) => (
                  <label className={cn(
                    'flex cursor-pointer items-center justify-between rounded-md border p-3 text-sm',
                    field.value && 'border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20',
                  )}>
                    <div>
                      <span className="font-medium">Discontinued</span>
                      <p className="text-xs text-muted-foreground">
                        {field.value
                          ? 'Product is discontinued — invisible on website, kept for reference.'
                          : 'Product is active in the catalogue.'}
                      </p>
                    </div>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </label>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-base">
                <Star className="h-4 w-4 text-amber-500" />
                Primary image
              </CardTitle>
            </CardHeader>
            <CardContent>
              {primaryImage ? (
                <div className="overflow-hidden rounded-lg border">
                  { }
                  <img src={primaryImage.imageUrl} alt="" className="aspect-square w-full object-cover" />
                </div>
              ) : (
                <div className="flex aspect-square items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
                  No image selected
                </div>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Drag images in the Media section, then click the star to set the primary.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sticky save bar (mobile-friendly) */}
      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur lg:mx-0 lg:rounded-lg lg:border">
        <p className="text-xs text-muted-foreground">
          {editingId ? 'Changes are saved to the master database.' : 'New product will be added to the catalogue.'}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setView('products')} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving} className="gap-1.5">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? 'Saving…' : 'Save product'}
          </Button>
        </div>
      </div>
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          {tab === 'history' && editingId ? (
            <ProductHistoryTable productId={editingId} />
          ) : null}
        </TabsContent>
      </Tabs>
    </form>
  )
}

/** Live completion score + missing-field chips shown in the editor. */
function CompletionIndicator({
  watch,
}: {
  watch: ReturnType<typeof useForm<FormValues>>['watch']
}) {
  const v = watch()
  const product = {
    productName: v.productName,
    primaryImageUrl: v.images?.find((i) => i.isPrimary)?.imageUrl ?? v.images?.[0]?.imageUrl ?? null,
    departmentId: v.departmentId || null,
    categoryId: v.categoryId || null,
    productOverview: v.productOverview || null,
    shortDescription: v.shortDescription || null,
    features: v.features ?? [],
    specifications: v.specifications ?? [],
    applications: v.applications ?? [],
    exceedArabicDescription: v.exceedArabicDescription || null,
    price: v.price ? Number(v.price) : null,
    totalWarehouses: Number(v.totalWarehouses) || 0,
    shuwaikhShowroom: Number(v.shuwaikhShowroom) || 0,
    shuwaikhBasement: Number(v.shuwaikhBasement) || 0,
    images: v.images ?? [],
    status: v.status,
  } as never
  const completion = computeCompletion(product)
  const scoreColor =
    completion.score >= 80
      ? 'text-emerald-600'
      : completion.score >= 50
        ? 'text-amber-600'
        : 'text-rose-600'
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label>Completion</Label>
        <span className="text-[11px] text-muted-foreground">missing: {completion.missingCount}</span>
      </div>
      <div className="rounded-md border p-3">
        <div className="flex items-center gap-2">
          <span className={`text-2xl font-bold tabular-nums ${scoreColor}`}>{completion.score}%</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full ${completion.score >= 80 ? 'bg-emerald-500' : completion.score >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
              style={{ width: `${completion.score}%` }}
            />
          </div>
        </div>
        {completion.missingFields.length > 0 && (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Missing: {completion.missingFields.map((f) => f.label).join(', ')}
          </p>
        )}
        {completion.missingCount === 0 && (
          <p className="mt-2 text-[11px] text-emerald-600">All fields complete — ready to approve.</p>
        )}
      </div>
    </div>
  )
}

function Field({
  label,
  hint,
  error,
  children,
  rtl,
  unit,
  required,
}: {
  label: string
  hint?: string
  error?: string
  children: React.ReactNode
  rtl?: boolean
  unit?: string
  required?: boolean
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className={rtl ? 'text-right' : ''}>
          {label}
          {required && <span className="ml-0.5 text-destructive">*</span>}
          {unit && <span className="ml-1 text-[11px] font-normal text-muted-foreground">({unit})</span>}
        </Label>
        {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
      </div>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
