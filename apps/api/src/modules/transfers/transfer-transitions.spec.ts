import { TransferStatus } from '@prisma/client'
import {
  COOLING_OFF_HOURS_DEFAULT,
  OPEN_TRANSFER_STATUSES,
  TRANSFER_ACTIONS,
  type TransferAction,
  canDoTransfer,
  canMoveTransfer,
  coolingOffMs,
  fromOf,
} from './transfer-transitions'

const S = TransferStatus
const ALL = Object.values(S)

/** The whole machine, written out: every allowed `from -> to`; anything else is refused. */
const ALLOWED_PAIRS: [TransferStatus, TransferStatus][] = [
  [S.REQUESTED, S.ACCEPTED],
  [S.REQUESTED, S.DISPUTED],
  [S.REQUESTED, S.CANCELLED],
  [S.ACCEPTED, S.COMPLETED],
  [S.ACCEPTED, S.DISPUTED],
  [S.ACCEPTED, S.CANCELLED],
  [S.DISPUTED, S.COMPLETED],
  [S.DISPUTED, S.CANCELLED],
]

describe('transfer transitions (P2.9)', () => {
  it.each(ALL.flatMap((from) => ALL.map((to) => [from, to] as const)))('%s -> %s', (from, to) => {
    const allowed = ALLOWED_PAIRS.some(([f, t]) => f === from && t === to)
    expect(canMoveTransfer(from, to)).toBe(allowed)
  })

  it('COMPLETED and CANCELLED are final', () => {
    for (const to of ALL) {
      expect(canMoveTransfer(S.COMPLETED, to)).toBe(false)
      expect(canMoveTransfer(S.CANCELLED, to)).toBe(false)
    }
  })

  it('REQUESTED can not skip the recipient and complete', () => {
    expect(canMoveTransfer(S.REQUESTED, S.COMPLETED)).toBe(false)
    expect(canDoTransfer(S.REQUESTED, 'complete')).toBe(false)
  })

  it('every action moves along an allowed pair, and the pairs are exactly the table', () => {
    const derived = new Set<string>()
    for (const [name, a] of Object.entries(TRANSFER_ACTIONS)) {
      for (const from of a.from) {
        expect(canMoveTransfer(from, a.to)).toBe(true)
        derived.add(`${from}>${a.to}`)
      }
      expect(fromOf(name as TransferAction)).toEqual([...a.from])
    }
    expect([...derived].sort()).toEqual(ALLOWED_PAIRS.map(([f, t]) => `${f}>${t}`).sort())
  })

  const WHO: Record<TransferAction, TransferStatus[]> = {
    accept: [S.REQUESTED],
    object: [S.REQUESTED, S.ACCEPTED],
    cancel: [S.REQUESTED],
    expire: [S.REQUESTED],
    complete: [S.ACCEPTED, S.DISPUTED],
    platformCancel: [S.REQUESTED, S.ACCEPTED, S.DISPUTED],
  }
  it.each(Object.keys(WHO) as TransferAction[])('action %s starts only from its statuses', (action) => {
    for (const status of ALL) expect(canDoTransfer(status, action)).toBe(WHO[action].includes(status))
  })

  it('an Owner can only cancel before the recipient accepts; the platform can until the end', () => {
    expect(canDoTransfer(S.ACCEPTED, 'cancel')).toBe(false)
    expect(canDoTransfer(S.DISPUTED, 'cancel')).toBe(false)
    expect(canDoTransfer(S.ACCEPTED, 'platformCancel')).toBe(true)
  })

  it('open statuses are the ones the one-open-transfer index covers', () => {
    expect([...OPEN_TRANSFER_STATUSES].sort()).toEqual(['ACCEPTED', 'DISPUTED', 'REQUESTED'])
  })

  describe('cooling-off', () => {
    it('is 72 hours by default', () => {
      expect(COOLING_OFF_HOURS_DEFAULT).toBe(72)
      expect(coolingOffMs({})).toBe(72 * 3_600_000)
    })
    it('TRANSFER_COOLING_OFF_HOURS overrides it (fractions and 0 allowed)', () => {
      expect(coolingOffMs({ TRANSFER_COOLING_OFF_HOURS: '1' } as never)).toBe(3_600_000)
      expect(coolingOffMs({ TRANSFER_COOLING_OFF_HOURS: '0.01' } as never)).toBe(36_000)
      expect(coolingOffMs({ TRANSFER_COOLING_OFF_HOURS: '0' } as never)).toBe(0)
    })
    it('a bad value falls back to 72 hours', () => {
      for (const v of ['', 'abc', '-5', 'NaN']) expect(coolingOffMs({ TRANSFER_COOLING_OFF_HOURS: v } as never)).toBe(72 * 3_600_000)
    })
  })
})
