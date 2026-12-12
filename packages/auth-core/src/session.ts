/**
 * Minimal session state machine: a pure reducer plus a tiny subscribable
 * holder (no React, no zustand). New in P4.0.1; the shape follows how
 * apps/mobile/src/store/useAuthStore.ts and lib/api.ts move between
 * signed-in and signed-out.
 */
import type { StoredSession, TokenStore } from './tokenStore'

/**
 * signedOut: no session. signedIn: have a session. expired: the server ended
 * it (refresh refused / no refresh token), so the app should ask to sign in
 * again; the stale user is kept so the UI can say who.
 */
export type SessionState =
  | { status: 'signedOut' }
  | { status: 'signedIn'; session: StoredSession }
  | { status: 'expired'; session: StoredSession | null }

export type SessionEvent =
  | { type: 'signIn'; session: StoredSession }
  | { type: 'refreshed'; session: StoredSession }
  | { type: 'sessionOver' }
  | { type: 'signOut' }

export const initialSessionState: SessionState = { status: 'signedOut' }

export function sessionReducer(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case 'signIn':
      return { status: 'signedIn', session: event.session }
    case 'refreshed':
      // A refresh that lands after sign-out or expiry must not revive the session.
      return state.status === 'signedIn' ? { status: 'signedIn', session: event.session } : state
    case 'sessionOver':
      if (state.status !== 'signedIn') return state
      return { status: 'expired', session: state.session }
    case 'signOut':
      return state.status === 'signedOut' ? state : { status: 'signedOut' }
  }
}

export interface SessionOptions {
  store: TokenStore
}

export interface Session {
  getState(): SessionState
  /** Load a stored session (app start). Signed in if one exists, else signed out. */
  restore(): Promise<SessionState>
  signIn(session: StoredSession): Promise<void>
  refreshed(session: StoredSession): Promise<void>
  /** The server ended the session. Clears storage, keeps the user for the UI. */
  sessionOver(): Promise<void>
  signOut(): Promise<void>
  /** Listener is called after every state change; returns an unsubscribe. */
  subscribe(listener: (state: SessionState) => void): () => void
}

export function createSession({ store }: SessionOptions): Session {
  let state: SessionState = initialSessionState
  const listeners = new Set<(state: SessionState) => void>()

  const dispatch = (event: SessionEvent) => {
    const next = sessionReducer(state, event)
    if (next === state) return
    state = next
    for (const listener of [...listeners]) listener(state)
  }

  return {
    getState: () => state,
    async restore() {
      const stored = await store.get()
      if (stored) dispatch({ type: 'signIn', session: stored })
      return state
    },
    async signIn(session) {
      await store.set(session)
      dispatch({ type: 'signIn', session })
    },
    async refreshed(session) {
      // Signed out (or expired) while the refresh ran: don't bring it back.
      if (state.status !== 'signedIn') return
      await store.set(session)
      dispatch({ type: 'refreshed', session })
    },
    async sessionOver() {
      await store.clear()
      dispatch({ type: 'sessionOver' })
    },
    async signOut() {
      await store.clear()
      dispatch({ type: 'signOut' })
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
