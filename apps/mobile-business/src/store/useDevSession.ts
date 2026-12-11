import { create } from 'zustand'

interface DevSessionState {
  signedIn: boolean
  setSignedIn: (signedIn: boolean) => void
}

/**
 * Placeholder session (P4.0): there is no real sign-in yet. Only the
 * __DEV__-only links flip it, so production always shows the sign-in screen.
 */
export const useDevSession = create<DevSessionState>((set) => ({
  signedIn: false,
  setSignedIn: (signedIn) => set({ signedIn }),
}))
