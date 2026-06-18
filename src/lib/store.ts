'use client'

import { create } from 'zustand'
import type { ProductListParams } from '@/lib/types'

// The PIM is a single-page app: the only user-visible route is `/`, so we
// drive navigation through a tiny store rather than the URL router.  This
// keeps deep-link concerns out of the way while still letting us "go back"
// from the editor to the list and remember list filters.

export type View =
  | 'dashboard'
  | 'products'
  | 'editor'
  | 'import'
  | 'exports'
  | 'departments'
  | 'categories'
  | 'brands'
  | 'warehouses'
  | 'suppliers'
  | 'purchase-orders'
  | 'inventory'
  | 'review'
  | 'audit'
  | 'users'
  | 'production'

interface AppState {
  view: View
  // When editing an existing product we store its id.  null means "create new".
  editingId: string | null
  // Remembered list query so returning from the editor restores context.
  listQuery: ProductListParams
  // Bump this counter to force a refetch of the list after mutations.
  listVersion: number

  setView: (view: View) => void
  openEditor: (id: string | null) => void
  setListQuery: (patch: Partial<ProductListParams>) => void
  bumpList: () => void
}

export const useApp = create<AppState>((set) => ({
  view: 'dashboard',
  editingId: null,
  listQuery: {
    search: '',
    page: 1,
    pageSize: 20,
    sortBy: 'updatedAt',
    sortDir: 'desc',
    minPrice: undefined,
    maxPrice: undefined,
    inStockOnly: false,
    departmentId: undefined,
    categoryId: undefined,
  },
  listVersion: 0,
  setView: (view) => set({ view }),
  openEditor: (id) => set({ view: 'editor', editingId: id }),
  setListQuery: (patch) =>
    set((s) => ({ listQuery: { ...s.listQuery, ...patch } })),
  bumpList: () => set((s) => ({ listVersion: s.listVersion + 1 })),
}))
