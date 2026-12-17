import { create } from 'zustand'

/** Why the sign-in screen is showing a notice above the form. */
export type SessionNotice = 'expired' | 'noBusiness' | 'deleted' | null

interface SessionState {
  /** restoring: reading the device storage at launch (the splash stays up). */
  status: 'restoring' | 'signedOut' | 'signedIn'
  notice: SessionNotice
  /** The API answered 426 UPDATE_REQUIRED. */
  updateRequired: boolean
}

/** What the screens read. Only lib/auth.ts writes it. */
export const useSessionStore = create<SessionState>(() => ({
  status: 'restoring',
  notice: null,
  updateRequired: false,
}))
