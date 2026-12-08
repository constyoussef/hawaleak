import { activeOverride, cairoInstant, overrideLabel, overrideUntil } from '../ownerStatus'

const H = 3_600_000
const at = (iso: string) => new Date(iso)

describe('cairoInstant', () => {
  it('uses winter time (UTC+2) and summer time (UTC+3)', () => {
    expect(cairoInstant('2026-12-03', 23 * 60 + 59).toISOString()).toBe('2026-12-03T21:59:00.000Z')
    expect(cairoInstant('2026-07-03', 23 * 60 + 59).toISOString()).toBe('2026-07-03T20:59:00.000Z')
  })
})

describe('overrideUntil', () => {
  const now = at('2026-12-03T10:00:00Z') // 12:00 Cairo
  it('adds hours', () => {
    expect(overrideUntil('hour', now)).toBe('2026-12-03T11:00:00.000Z')
    expect(overrideUntil('threeHours', now)).toBe('2026-12-03T13:00:00.000Z')
  })
  it('ends the day at 23:59 Cairo', () => {
    expect(overrideUntil('endOfDay', now)).toBe('2026-12-03T21:59:00.000Z')
  })
  it('uses the Cairo date, not the UTC one, near midnight', () => {
    // 22:30 UTC = 00:30 Cairo on the 4th, so "today" is the 4th.
    const late = at('2026-12-03T22:30:00Z')
    expect(overrideUntil('endOfDay', late)).toBe('2026-12-04T21:59:00.000Z')
  })
  it('rolls to tomorrow when under 30 minutes are left, capped at 24 h', () => {
    const near = at('2026-12-03T21:40:00Z') // 23:40 Cairo
    const until = new Date(overrideUntil('endOfDay', near)).getTime()
    expect(until).toBeGreaterThan(near.getTime() + 23 * H)
    expect(until).toBeLessThan(near.getTime() + 24 * H)
  })
  it('never exceeds 24 h or lands in the past', () => {
    for (const iso of ['2026-12-03T00:00:00Z', '2026-12-03T21:58:00Z', '2026-07-03T20:50:00Z']) {
      for (const p of ['hour', 'threeHours', 'endOfDay'] as const) {
        const n = at(iso)
        const ms = new Date(overrideUntil(p, n)).getTime() - n.getTime()
        expect(ms).toBeGreaterThan(0)
        expect(ms).toBeLessThanOrEqual(24 * H)
      }
    }
  })
})

describe('activeOverride / overrideLabel', () => {
  const now = at('2026-12-03T10:00:00Z')
  it('ignores missing and ended overrides', () => {
    expect(activeOverride({ statusOverride: null, overrideUntil: null }, now)).toBeNull()
    expect(
      activeOverride({ statusOverride: 'CLOSED' as never, overrideUntil: '2026-12-03T09:00:00Z' }, now),
    ).toBeNull()
  })
  it('labels an active override', () => {
    const o = activeOverride({ statusOverride: 'CLOSED' as never, overrideUntil: '2026-12-03T19:00:00Z' }, now)!
    expect(overrideLabel(o, now)).toBe('متسجل: مقفول لحد 9:00 م')
    const tomorrow = activeOverride({ statusOverride: 'OPEN' as never, overrideUntil: '2026-12-04T05:00:00Z' }, now)!
    expect(overrideLabel(tomorrow, now)).toBe('متسجل: فاتح لحد بكرة 7:00 ص')
  })
})
