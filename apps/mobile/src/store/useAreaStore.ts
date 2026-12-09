import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AreaStart } from '@/lib/areas'

interface AreaState {
  /** The area being browsed (slug). Persisted. */
  slug: string | null
  /** This launch's decision; null until made. Not persisted: every launch re-checks GPS. */
  start: AreaStart | null
  /** The launch decision; an `area` decision also selects that area. */
  setStart: (start: AreaStart) => void
  /** The user picked an area (switcher or the not-in-your-area screen). */
  choose: (slug: string) => void
}

/** The selected area (M1.3). Lists send it as `?area=<slug>`. */
export const useAreaStore = create<AreaState>()(
  persist(
    (set) => ({
      slug: null,
      start: null,
      setStart: (start) =>
        set(start.kind === 'area' ? { start, slug: start.slug } : { start }),
      choose: (slug) => set({ slug, start: { kind: 'area', slug } }),
    }),
    {
      name: 'hawaleak-area',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ slug: s.slug }),
    },
  ),
)

/** Resolves once the saved selection has been read from storage. */
export function areaStoreHydrated(): Promise<void> {
  if (useAreaStore.persist.hasHydrated()) return Promise.resolve()
  return new Promise((resolve) => {
    const off = useAreaStore.persist.onFinishHydration(() => {
      off()
      resolve()
    })
  })
}
