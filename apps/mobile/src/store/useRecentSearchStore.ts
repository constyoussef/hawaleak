import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export const RECENT_SEARCH_LIMIT = 8

/** What the user typed, trimmed with single spaces: shown as is. */
export const cleanRecent = (q: string) => q.trim().replace(/\s+/g, ' ')

/** Dedupe key: "Panadol  " and "panadol" are one search. */
export const normalizeRecent = (q: string) => cleanRecent(q).toLowerCase()

interface RecentSearchState {
  /** Most recent first, at most RECENT_SEARCH_LIMIT. */
  recent: string[]
  add: (query: string) => void
  remove: (query: string) => void
  clear: () => void
}

/** The last settled searches, kept on this device only (never sent anywhere). */
export const useRecentSearchStore = create<RecentSearchState>()(
  persist(
    (set) => ({
      recent: [],
      add: (query) => {
        const q = cleanRecent(query)
        if (!q) return
        const key = normalizeRecent(q)
        set((s) => ({
          recent: [q, ...s.recent.filter((r) => normalizeRecent(r) !== key)].slice(
            0,
            RECENT_SEARCH_LIMIT,
          ),
        }))
      },
      remove: (query) => {
        const key = normalizeRecent(query)
        set((s) => ({ recent: s.recent.filter((r) => normalizeRecent(r) !== key) }))
      },
      clear: () => set({ recent: [] }),
    }),
    { name: 'hawaleak-recent-searches', storage: createJSONStorage(() => AsyncStorage) },
  ),
)
