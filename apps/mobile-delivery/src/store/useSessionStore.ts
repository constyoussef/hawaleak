import { create } from 'zustand'

/** Why the sign-in screen is showing a notice above the form. */
export type SessionNotice = 'expired' | 'deleted' | null

interface SessionState {
  /** restoring: reading the device storage at launch (the splash stays up). */
  status: 'restoring' | 'signedOut' | 'signedIn'
  notice: SessionNotice
  /** The API answered 426 UPDATE_REQUIRED. */
  updateRequired: boolean
  /** First sign-in: the password must be changed before anything else. */
  mustChangePassword: boolean
}

/** What the screens read. Only lib/auth.ts and lib/api.ts write it. */
export const useSessionStore = create<SessionState>(() => ({
  status: 'restoring',
  notice: null,
  updateRequired: false,
  mustChangePassword: false,
}))
