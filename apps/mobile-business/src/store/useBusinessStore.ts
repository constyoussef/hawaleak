import * as SecureStore from 'expo-secure-store'
import { create } from 'zustand'
import type { MyBusiness } from '@hawaleak/types'

/** Which business the owner is working in; kept on the device between launches. */
export const CURRENT_BUSINESS_KEY = 'hawaleak_business_current'

interface BusinessState {
  items: MyBusiness[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  /** The stored choice; may name a business that is gone. Read `selectCurrent`. */
  currentId: string | null
  setItems: (items: MyBusiness[]) => void
  setStatus: (status: BusinessState['status']) => void
  /** Pick a business and remember it. */
  select: (id: string) => void
  /** Read the remembered choice from the device (launch). Never throws. */
  hydrate: () => Promise<void>
  /** Forget everything (sign-out or an ended session). */
  clear: () => void
}

export const useBusinessStore = create<BusinessState>((set) => ({
  items: [],
  status: 'idle',
  currentId: null,
  setItems: (items) => set({ items, status: 'ready' }),
  setStatus: (status) => set({ status }),
  select: (id) => {
    set({ currentId: id })
    SecureStore.setItemAsync(CURRENT_BUSINESS_KEY, id).catch(() => undefined)
  },
  hydrate: async () => {
    try {
      const id = await SecureStore.getItemAsync(CURRENT_BUSINESS_KEY)
      if (id) set({ currentId: id })
    } catch {
      // Unreadable storage: start with the first business.
    }
  },
  clear: () => {
    set({ items: [], status: 'idle', currentId: null })
    SecureStore.deleteItemAsync(CURRENT_BUSINESS_KEY).catch(() => undefined)
  },
}))

/** The chosen business, falling back to the first when the stored one is not in the list. */
export function selectCurrent(s: {
  items: MyBusiness[]
  currentId: string | null
}): MyBusiness | null {
  return s.items.find((m) => m.business.id === s.currentId) ?? s.items[0] ?? null
}
