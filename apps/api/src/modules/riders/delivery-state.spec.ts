import { DeliveryRequestStatus as S } from '@prisma/client'
import { canMoveRequest, isLiveRequest, offerTtlMs, REQUEST_TRANSITIONS } from './delivery-state'

describe('request state machine (delivery-plan 9.1)', () => {
  const ALL = Object.values(S)
  const valid: [S, S][] = [
    [S.PENDING, S.OFFERING],
    [S.PENDING, S.ACTIVE],
    [S.PENDING, S.UNFULFILLED],
    [S.PENDING, S.CANCELLED],
    [S.OFFERING, S.PENDING],
    [S.OFFERING, S.ACTIVE],
    [S.OFFERING, S.UNFULFILLED],
    [S.OFFERING, S.CANCELLED],
    [S.ACTIVE, S.PENDING],
    [S.ACTIVE, S.COMPLETED],
    [S.ACTIVE, S.FAILED_RETURNED],
    [S.ACTIVE, S.CANCELLED],
  ]

  it.each(valid)('%s to %s is an arrow', (from, to) => {
    expect(canMoveRequest(from, to)).toBe(true)
  })

  it('every other pair is refused', () => {
    for (const from of ALL)
      for (const to of ALL) {
        const expected = valid.some(([f, t]) => f === from && t === to)
        expect([from, to, canMoveRequest(from, to)]).toEqual([from, to, expected])
      }
  })

  it.each([S.COMPLETED, S.CANCELLED, S.UNFULFILLED, S.FAILED_RETURNED])('%s is terminal', (s) => {
    expect(REQUEST_TRANSITIONS[s]).toEqual([])
    expect(isLiveRequest(s)).toBe(false)
  })

  it('PENDING, OFFERING and ACTIVE are live', () => {
    expect([S.PENDING, S.OFFERING, S.ACTIVE].every(isLiveRequest)).toBe(true)
  })
})

describe('offerTtlMs', () => {
  it('defaults to 45 seconds', () => expect(offerTtlMs({})).toBe(45_000))
  it('reads DELIVERY_OFFER_TTL_SECONDS, clamped to 10..600', () => {
    expect(offerTtlMs({ DELIVERY_OFFER_TTL_SECONDS: '90' })).toBe(90_000)
    expect(offerTtlMs({ DELIVERY_OFFER_TTL_SECONDS: '1' })).toBe(10_000)
    expect(offerTtlMs({ DELIVERY_OFFER_TTL_SECONDS: '99999' })).toBe(600_000)
    expect(offerTtlMs({ DELIVERY_OFFER_TTL_SECONDS: 'abc' })).toBe(45_000)
  })
})
