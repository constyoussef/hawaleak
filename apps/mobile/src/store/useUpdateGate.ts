import { create } from 'zustand'

interface UpdateGateState {
  /** Set when the API answered 426 UPDATE_REQUIRED; cleared only by a reload. */
  required: boolean
  setRequired: () => void
}

/** Not persisted: a reload (OTA or store update) re-checks against the API. */
export const useUpdateGate = create<UpdateGateState>()((set) => ({
  required: false,
  setRequired: () => set({ required: true }),
}))
