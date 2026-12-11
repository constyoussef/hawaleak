/**
 * Tests for the session reducer and createSession (new in P4.0.1).
 */
import { UserRole } from '@hawaleak/types'
import {
  createSession,
  initialSessionState,
  sessionReducer,
  type SessionState,
  type StoredSession,
  type TokenStore,
} from '../index'

const session = (n: number): StoredSession => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  user: { id: 'u1', role: UserRole.PLACE_OWNER, email: null, phone: '+201000000000' },
})

function memoryStore(initial: StoredSession | null = null) {
  let value = initial
  const store: TokenStore = {
    get: jest.fn(async () => value),
    set: jest.fn(async (s) => {
      value = s
    }),
    clear: jest.fn(async () => {
      value = null
    }),
  }
  return store
}

describe('sessionReducer', () => {
  const signedIn: SessionState = { status: 'signedIn', session: session(1) }
  const expired: SessionState = { status: 'expired', session: session(1) }

  it('starts signed out', () => {
    expect(initialSessionState).toEqual({ status: 'signedOut' })
  })

  it.each([initialSessionState, signedIn, expired])('signIn always signs in (%j)', (from) => {
    expect(sessionReducer(from, { type: 'signIn', session: session(2) })).toEqual({
      status: 'signedIn',
      session: session(2),
    })
  })

  it('refreshed replaces the session while signed in', () => {
    expect(sessionReducer(signedIn, { type: 'refreshed', session: session(2) })).toEqual({
      status: 'signedIn',
      session: session(2),
    })
  })

  it('refreshed is ignored when signed out or expired', () => {
    expect(sessionReducer(initialSessionState, { type: 'refreshed', session: session(2) })).toBe(initialSessionState)
    expect(sessionReducer(expired, { type: 'refreshed', session: session(2) })).toBe(expired)
  })

  it('sessionOver expires a signed-in session and keeps the user', () => {
    expect(sessionReducer(signedIn, { type: 'sessionOver' })).toEqual(expired)
  })

  it('sessionOver is a no-op when signed out or already expired', () => {
    expect(sessionReducer(initialSessionState, { type: 'sessionOver' })).toBe(initialSessionState)
    expect(sessionReducer(expired, { type: 'sessionOver' })).toBe(expired)
  })

  it.each([signedIn, expired, initialSessionState])('signOut always signs out (%j)', (from) => {
    expect(sessionReducer(from, { type: 'signOut' })).toEqual({ status: 'signedOut' })
  })
})

describe('createSession', () => {
  it('restore signs in from the store, or stays signed out', async () => {
    const a = createSession({ store: memoryStore(session(1)) })
    await expect(a.restore()).resolves.toEqual({ status: 'signedIn', session: session(1) })
    const b = createSession({ store: memoryStore() })
    await expect(b.restore()).resolves.toEqual({ status: 'signedOut' })
  })

  it('signIn persists and notifies subscribers', async () => {
    const store = memoryStore()
    const s = createSession({ store })
    const listener = jest.fn()
    s.subscribe(listener)
    await s.signIn(session(1))
    expect(store.set).toHaveBeenCalledWith(session(1))
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith({ status: 'signedIn', session: session(1) })
  })

  it('refreshed persists the new pair while signed in', async () => {
    const store = memoryStore()
    const s = createSession({ store })
    await s.signIn(session(1))
    await s.refreshed(session(2))
    expect(store.set).toHaveBeenLastCalledWith(session(2))
    expect(s.getState()).toEqual({ status: 'signedIn', session: session(2) })
  })

  it('refreshed after sign-out does not revive or persist the session', async () => {
    const store = memoryStore()
    const s = createSession({ store })
    await s.signIn(session(1))
    await s.signOut()
    await s.refreshed(session(2))
    expect(s.getState()).toEqual({ status: 'signedOut' })
    expect(store.set).toHaveBeenCalledTimes(1)
  })

  it('sessionOver clears storage and expires', async () => {
    const store = memoryStore()
    const s = createSession({ store })
    await s.signIn(session(1))
    await s.sessionOver()
    expect(store.clear).toHaveBeenCalled()
    expect(s.getState()).toEqual({ status: 'expired', session: session(1) })
  })

  it('signOut clears storage', async () => {
    const store = memoryStore()
    const s = createSession({ store })
    await s.signIn(session(1))
    await s.signOut()
    expect(store.clear).toHaveBeenCalled()
    expect(s.getState()).toEqual({ status: 'signedOut' })
  })

  it('does not notify on no-op transitions, and unsubscribe works', async () => {
    const s = createSession({ store: memoryStore() })
    const listener = jest.fn()
    const off = s.subscribe(listener)
    await s.sessionOver()
    await s.signOut()
    expect(listener).not.toHaveBeenCalled()
    off()
    await s.signIn(session(1))
    expect(listener).not.toHaveBeenCalled()
  })
})
