import { create } from 'zustand'
import type { PlaceType } from '@hawaleak/types'

interface DiscoverState {
  /** Category chip filter for the home feed; undefined = all types. */
  type?: PlaceType
  toggleType: (type: PlaceType) => void
}

export const useDiscoverStore = create<DiscoverState>((set) => ({
  type: undefined,
  // Tapping the selected chip again clears the filter.
  toggleType: (type) => set((s) => ({ type: s.type === type ? undefined : type })),
}))
