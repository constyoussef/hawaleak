import type { PublicPlace } from '@hawaleak/types'
import { answerKicker, orderForNight, pickAnswer } from '../answer'

const p = (id: string, over: Partial<PublicPlace> = {}) =>
  ({ id, isOpen24Hours: false, openStatus: { openNow: true }, ...over }) as unknown as PublicPlace
const closed = { openNow: false } as PublicPlace['openStatus']

describe('pickAnswer', () => {
  it('first open place; at night a 24-hour one first', () => {
    const items = [p('a'), p('b', { isOpen24Hours: true })]
    expect(pickAnswer(items, false)?.place.id).toBe('a')
    expect(pickAnswer(items, true)?.place.id).toBe('b')
  })
  it('all known closed -> closed; some unknown hours -> unknown', () => {
    expect(pickAnswer([p('a', { openStatus: closed })], false)?.state).toBe('closed')
    expect(pickAnswer([p('a', { openStatus: closed }), p('b', { openStatus: null })], false)?.state).toBe('unknown')
    expect(pickAnswer([], false)).toBeNull()
  })
  it('page 2 never changes the answer: only the first page is used', () => {
    const page1 = [p('a')]
    expect(pickAnswer(page1, true)?.place.id).toBe('a')
    expect(orderForNight([p('x'), p('y', { isOpen24Hours: true })], true).map((x) => x.id)).toEqual(['y', 'x'])
  })
})

describe('answerKicker', () => {
  const open = { state: 'open' as const, is24h: false }
  it('open with location says nearest; 24h at night adds it', () => {
    expect(answerKicker(open, { night: false, usedLocation: true, filtered: false })).toBe('أقرب صيدلية فاتحة')
    expect(answerKicker({ ...open, is24h: true }, { night: true, usedLocation: true, filtered: false })).toBe('أقرب صيدلية فاتحة 24 ساعة')
  })
  it('no location never says nearest', () => {
    expect(answerKicker(open, { night: false, usedLocation: false, filtered: false })).toBe('صيدلية فاتحة دلوقتي')
  })
  it('closed claims "none open" only with known hours and no filter', () => {
    const c = { state: 'closed' as const, is24h: false }
    expect(answerKicker(c, { night: false, usedLocation: true, filtered: false })).toContain('مفيش صيدلية فاتحة')
    expect(answerKicker(c, { night: false, usedLocation: true, filtered: true })).toBe('اتصل واتأكد من المواعيد')
  })
  it('unknown hours is neutral', () => {
    expect(answerKicker({ state: 'unknown', is24h: false }, { night: true, usedLocation: true, filtered: false })).toBe('اتصل واتأكد من المواعيد')
  })
})
