import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface SavedState {
  liked: Record<string, true>
  saved: Record<string, true>
  setLiked: (id: string, on: boolean) => void
  setSaved: (id: string, on: boolean) => void
}

const toggle = (map: Record<string, true>, id: string, on: boolean) => {
  const next = { ...map }
  if (on) next[id] = true
  else delete next[id]
  return next
}

/**
 * Places liked/saved on this device. Device-local until mobile auth exists;
 * the API only keeps the aggregate counts.
 */
export const useSavedStore = create<SavedState>()(
  persist(
    (set) => ({
      liked: {},
      saved: {},
      setLiked: (id, on) => set((s) => ({ liked: toggle(s.liked, id, on) })),
      setSaved: (id, on) => set((s) => ({ saved: toggle(s.saved, id, on) })),
    }),
    { name: 'hawaleak-saved', storage: createJSONStorage(() => AsyncStorage) },
  ),
)
