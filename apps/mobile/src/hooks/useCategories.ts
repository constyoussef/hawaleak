import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery } from '@tanstack/react-query'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Category } from '@hawaleak/types'
import { api } from '@/lib/api'
import { BUILTIN_CATEGORIES } from '@/lib/categories'

/** The last good GET /categories, kept across launches (offline, cold start). */
const useCategoryCache = create<{
  categories: Category[] | null
  set: (c: Category[]) => void
}>()(
  persist(
    (set) => ({ categories: null, set: (categories) => set({ categories }) }),
    {
      name: 'hawaleak-categories',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
)

/**
 * Active categories with their active fields. Never empty and never
 * loading: until the first fetch it answers from the last cached response,
 * else from the six built-ins shipped with the app.
 */
export function useCategories(): Category[] {
  const cached = useCategoryCache((s) => s.categories)
  const query = useQuery({
    queryKey: ['categories'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const categories = (await api.get<Category[]>('/categories')).data
      useCategoryCache.getState().set(categories)
      return categories
    },
  })
  return query.data ?? cached ?? BUILTIN_CATEGORIES
}
