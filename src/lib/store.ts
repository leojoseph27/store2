'use client'

import { create } from 'zustand'
import type { ProductListParams } from '@/lib/types'

export type View =
  | 'dashboard'
  | 'products'
  | 'editor'
  | 'catalog-health'
  | 'ecommerce'
  | 'inventory'
  | 'import'
  | 'settings'

export type SettingsSection =
  | 'departments'
  | 'categories'
  | 'exports'
  | 'recycle-bin'
  | 'users'
  | 'audit'
  | 'system-monitor'

interface AppState {
  view: View
  viewHistory: View[]
  editingId: string | null
  listQuery: ProductListParams
  listVersion: number
  settingsSection: SettingsSection | null
  searchOpen: boolean
  pendingReviewStatus: string | null

  setView: (view: View) => void
  goBack: () => void
  openEditor: (id: string | null) => void
  setListQuery: (patch: Partial<ProductListParams>) => void
  bumpList: () => void
  setSettingsSection: (section: SettingsSection | null) => void
  openSettings: (section?: SettingsSection) => void
  setSearchOpen: (open: boolean) => void
  setPendingReviewStatus: (status: string | null) => void
}

export const useApp = create<AppState>((set) => ({
  view: 'dashboard',
  viewHistory: [],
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
    colors: undefined,
    materials: undefined,
    countries: undefined,
    visibility: undefined,
    stockStatus: undefined,
  },
  listVersion: 0,
  settingsSection: null,
  searchOpen: false,
  pendingReviewStatus: null,

  setView: (view) =>
    set((s) => {
      if (s.view === view) return {}
      return { view, viewHistory: [...s.viewHistory, s.view] }
    }),

  goBack: () =>
    set((s) => {
      if (s.viewHistory.length > 0) {
        const history = [...s.viewHistory]
        const prev = history.pop() as View
        return { view: prev, viewHistory: history }
      }
      if (s.view !== 'dashboard') return { view: 'dashboard' as View }
      return {}
    }),

  openEditor: (id) =>
    set((s) => ({
      view: 'editor' as View,
      editingId: id,
      viewHistory: [...s.viewHistory, s.view],
    })),

  setListQuery: (patch) =>
    set((s) => ({ listQuery: { ...s.listQuery, ...patch } })),
  bumpList: () => set((s) => ({ listVersion: s.listVersion + 1 })),

  setSettingsSection: (section) => set({ settingsSection: section }),

  openSettings: (section) =>
    set((s) => {
      if (s.view === 'settings') {
        return { settingsSection: section ?? s.settingsSection }
      }
      return {
        view: 'settings' as View,
        settingsSection: section ?? null,
        viewHistory: [...s.viewHistory, s.view],
      }
    }),

  setSearchOpen: (open) => set({ searchOpen: open }),
  setPendingReviewStatus: (status) => set({ pendingReviewStatus: status }),
}))

if (typeof window !== 'undefined') {
  ;(window as unknown as { __PIM_STORE__: typeof useApp }).__PIM_STORE__ = useApp
}
