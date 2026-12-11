import { create } from 'zustand'

/**
 * Which layout shows. There is no real sign-in in P4.0: `signedIn` only flips
 * through the dev-only links, so production builds stay on the disabled
 * sign-in screen.
 */
interface DevSession {
  signedIn: boolean
  setSignedIn: (signedIn: boolean) => void
}

export const useDevSession = create<DevSession>((set) => ({
  signedIn: false,
  setSignedIn: (signedIn) => set({ signedIn }),
}))
