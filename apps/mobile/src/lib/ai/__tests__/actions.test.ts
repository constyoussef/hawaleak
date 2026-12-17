import { Linking } from 'react-native'
import { api } from '@/lib/api'
import { queuedUsage, resetUsageForTests } from '@/lib/usage'
import { useSavedStore } from '@/store/useSavedStore'
import { runClientAction, validProposals } from '../actions'
import type { ActionProposalItem } from '../types'
import { card, proposal } from './cards'

const p = (action: string, placeId: string) => proposal(action, placeId) as ActionProposalItem

describe('validProposals (the one gate)', () => {
  const cards = [card('a'), card('b', { phone: null })]

  it('keeps proposals for cards of the same message, in order', () => {
    expect(validProposals(cards, [p('directions', 'b'), p('open_place', 'a')])).toEqual([
      p('directions', 'b'),
      p('open_place', 'a'),
    ])
  })

  it('drops a crafted proposal for a place that is nowhere', () => {
    expect(validProposals(cards, [p('call', 'ghost'), p('directions', 'ghost')])).toEqual([])
  })

  it('drops a proposal for a place that is only in an OLDER message', () => {
    const older = [card('old')]
    const latest = [card('new')]
    // The caller passes the cards of the message that carries the proposal.
    expect(validProposals(latest, [p('call', 'old'), p('call', 'new')])).toEqual([p('call', 'new')])
    expect(validProposals(older, [p('call', 'new')])).toEqual([])
  })

  it('drops unknown actions, duplicates, and call/whatsapp on a card with no number', () => {
    expect(
      validProposals(cards, [
        p('delete_everything', 'a'),
        p('call', 'a'),
        p('call', 'a'),
        p('call', 'b'),
        p('whatsapp', 'b'),
      ]),
    ).toEqual([p('call', 'a')])
  })
})

describe('runClientAction', () => {
  const open = jest.spyOn(Linking, 'openURL')
  const ctx = { push: jest.fn(), notify: jest.fn(), savedNote: 'note' }
  const post = jest.spyOn(api, 'post')
  const fetchSpy = jest.fn()
  beforeEach(() => {
    jest.clearAllMocks()
    open.mockResolvedValue(true as never)
    ;(globalThis as { fetch?: unknown }).fetch = fetchSpy
    resetUsageForTests()
    useSavedStore.setState({ liked: {}, saved: {} })
  })
  const place = card('a', { whatsapp: '01111111111' })

  it('open_place pushes the place route', () => {
    runClientAction(p('open_place', 'a'), place, ctx)
    expect(ctx.push).toHaveBeenCalledWith('/place/a')
  })

  it('call opens tel: and records the CALL event', async () => {
    runClientAction(p('call', 'a'), place, ctx)
    await Promise.resolve()
    expect(open).toHaveBeenCalledWith('tel:01000000000')
    await new Promise((r) => setImmediate(r))
    expect(queuedUsage()).toEqual([{ kind: 'CALL', placeId: 'a' }])
  })

  it('whatsapp opens wa.me and records the WHATSAPP event', async () => {
    runClientAction(p('whatsapp', 'a'), place, ctx)
    await new Promise((r) => setImmediate(r))
    expect(open).toHaveBeenCalledWith('https://wa.me/201111111111')
    expect(queuedUsage()).toEqual([{ kind: 'WHATSAPP', placeId: 'a' }])
  })

  it('directions opens a maps link and records the DIRECTIONS event', async () => {
    runClientAction(p('directions', 'a'), place, ctx)
    await new Promise((r) => setImmediate(r))
    expect(open).toHaveBeenCalledTimes(1)
    expect(String(open.mock.calls[0]?.[0])).toContain('30.7')
    expect(queuedUsage()).toEqual([{ kind: 'DIRECTIONS', placeId: 'a' }])
  })

  it('save toggles the device-local store, notes the first save only, and never touches the network', () => {
    runClientAction(p('save_place', 'a'), place, ctx)
    expect(useSavedStore.getState().saved).toEqual({ a: true })
    expect(ctx.notify).toHaveBeenCalledTimes(1)
    expect(ctx.notify).toHaveBeenCalledWith('note')
    runClientAction(p('save_place', 'b'), card('b'), ctx)
    expect(ctx.notify).toHaveBeenCalledTimes(1)
    runClientAction(p('save_place', 'a'), place, ctx)
    expect(useSavedStore.getState().saved).toEqual({ b: true })
    expect(post).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(queuedUsage()).toEqual([])
  })

  it('does nothing when the proposal names a different place than the card, or a call with no number', () => {
    runClientAction(p('call', 'zzz'), place, ctx)
    runClientAction(p('call', 'b'), card('b', { phone: null }), ctx)
    expect(open).not.toHaveBeenCalled()
    expect(queuedUsage()).toEqual([])
  })
})
