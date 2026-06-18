import { Prisma } from '@prisma/client'

// The full product graph used by the list, detail and editor endpoints.
// Keeping it in one place guarantees the frontend always receives the same
// shape regardless of which route produced it.
export const productFullInclude = {
  department: { select: { id: true, name: true, slug: true } },
  category: { select: { id: true, name: true, slug: true } },
  features: { orderBy: { sortOrder: 'asc' as const } },
  specifications: { orderBy: { sortOrder: 'asc' as const } },
  applications: { orderBy: { sortOrder: 'asc' as const } },
  colors: true,
  materials: true,
  additionalInfos: true,
  images: { orderBy: { sortOrder: 'asc' as const } },
} satisfies Prisma.ProductInclude

export type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof productFullInclude
}>

// Fields the user is allowed to sort the list by.  Anything else falls back
// to createdAt.
export const SORTABLE_FIELDS = [
  'productName',
  'ndNumber',
  'barcode',
  'price',
  'totalWarehouses',
  'updatedAt',
  'createdAt',
  'sr',
  'itemCode',
] as const

export type SortableField = (typeof SORTABLE_FIELDS)[number]

export function resolveSortBy(field: string | undefined): SortableField {
  return (SORTABLE_FIELDS as readonly string[]).includes(field ?? '')
    ? (field as SortableField)
    : 'updatedAt'
}
