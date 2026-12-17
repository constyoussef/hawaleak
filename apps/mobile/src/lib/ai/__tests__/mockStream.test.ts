import { aiKey } from '@/i18n/ai'
import {
  createMockStreamClient,
  normalise,
  selectScenario,
} from '../mockStream'
import { initialWorkspaceState, reduceWorkspace } from '../reduceWorkspace'
import type {
  AiStreamEvent,
  OpenStreamParams,
  PlaceCardItem,
  StreamEnd,
  UserPart,
} from '../types'

const NONE = { mode: 'none' } as const
const GPS = {
  mode: 'gps',
  lat: 1,
  lng: 1,
  accuracyM: 30,
  capturedAt: '',
} as const

const params = (
  text: string,
  location: OpenStreamParams['location'] = GPS,
): OpenStreamParams => ({
  conversationId: 'c',
  text,
  idempotencyKey: 'k',
  location,
  locale: 'ar',
})

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

/** Runs a whole scripted run and returns every event and the end. */
function play(text: string, location: OpenStreamParams['location'] = GPS) {
  const client = createMockStreamClient()
  const events: AiStreamEvent[] = []
  let end: StreamEnd | null = null
  client.open(params(text, location), {
    onEvent: (e) => events.push(e),
    onEnd: (e) => (end = e),
  })
  jest.advanceTimersByTime(60_000)
  return { events, end: end as StreamEnd | null }
}

const upserts = (events: AiStreamEvent[]): UserPart[] =>
  events.flatMap((e) =>
    e.type === 'workspace.updated' && e.payload.op === 'upsert_part'
      ? [e.payload.part]
      : [],
  )

const cardsOf = (events: AiStreamEvent[]): PlaceCardItem[] =>
  upserts(events).flatMap((p) =>
    p.type === 'place_cards' ? p.payload.items : [],
  )

describe('selectScenario', () => {
  it.each([
    ['وين ألاقي ورق وقلم', 'paper'],
    ['I need paper', 'paper'],
    ['wara2 w alam', 'paper'],
    ['عايز دواء للصداع', 'medicine'],
    ['بنادول', 'medicine'],
    ['panadol please', 'medicine'],
    ['لابتوب', 'nothing'],
    ['laptop', 'nothing'],
    ['أي حاجة', 'other'],
    ['open sesame', 'other'],
  ])('%s -> %s', (text, scenario) => {
    expect(selectScenario(text, NONE)).toBe(scenario)
  })

  it('"مكان" asks for the location while it is off, and continues into paper once it is on', () => {
    expect(selectScenario('أي مكان قريب مني', NONE)).toBe('location')
    expect(selectScenario('أي مكان قريب مني', GPS)).toBe('paper')
    expect(selectScenario('استخدم موقعي', GPS)).toBe('paper')
  })

  it('normalises alef, ya, ta marbuta and diacritics', () => {
    expect(normalise('أَدْوِيَة')).toBe('ادويه')
  })
})

describe('mock stream', () => {
  it('emits a gapless run: run.started first, one terminal event last', () => {
    const { events, end } = play('ورق وقلم')
    expect(events[0]?.type).toBe('run.started')
    expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1))
    expect(events[events.length - 1]?.type).toBe('run.completed')
    expect(end?.kind).toBe('terminal')
  })

  it('paper: widened notice, three cards (high, medium, low), unknown availability, straight-line distance', () => {
    const { events } = play('ورق وقلم')
    const parts = upserts(events)
    const notice = parts.find((p) => p.type === 'notice')
    expect(notice?.type === 'notice' && notice.payload).toMatchObject({
      noticeKey: 'radiusWidened',
      params: { radiusKm: 3 },
    })
    const cards = cardsOf(events)
    expect(cards.map((c) => c.confidence)).toEqual(['high', 'medium', 'low'])
    expect(cards.map((c) => c.openNow)).toEqual([true, true, false])
    expect(cards.every((c) => c.distanceKind === 'straight_line')).toBe(true)
    expect(parts.some((p) => p.type === 'action_proposal')).toBe(true)
  })

  it('no place card ever has an availability other than unknown, in any scenario', () => {
    for (const text of ['ورق', 'بنادول', 'laptop', 'مكان', 'xyz']) {
      for (const card of cardsOf(
        play(text, text === 'مكان' ? NONE : GPS).events,
      )) {
        expect(card.availability).toBe('unknown')
        expect(card.availabilityCheckedAt).toBeNull()
      }
    }
  })

  it('medicine: medicineUnknown notice, pharmacies with open ones first', () => {
    const { events } = play('بنادول')
    const notice = upserts(events).find((p) => p.type === 'notice')
    expect(notice?.type === 'notice' && notice.payload.noticeKey).toBe(
      'medicineUnknown',
    )
    const cards = cardsOf(events)
    expect(cards.length).toBeGreaterThanOrEqual(2)
    expect(cards.every((c) => c.categorySlug === 'pharmacy')).toBe(true)
    const open = cards.map((c) => c.openNow)
    expect(open).toEqual([...open].sort((a, b) => Number(b) - Number(a)))
  })

  it('no scenario text claims stock or availability', () => {
    for (const text of ['ورق', 'بنادول', 'laptop', 'مكان', 'xyz']) {
      const reply = upserts(play(text, NONE).events).find(
        (p) => p.type === 'text',
      )
      if (reply?.type === 'text')
        expect(reply.payload.text).not.toMatch(/متوفر|in stock/)
    }
  })

  it('nothing found: nothingFound notice and no cards', () => {
    const { events } = play('لابتوب')
    const notice = upserts(events).find((p) => p.type === 'notice')
    expect(notice?.type === 'notice' && notice.payload.noticeKey).toBe(
      'nothingFound',
    )
    expect(cardsOf(events)).toEqual([])
  })

  it('location off: a location clarification with the two options and no cards', () => {
    const { events } = play('أي مكان', NONE)
    const q = upserts(events).find((p) => p.type === 'clarification')
    expect(q?.type === 'clarification' && q.payload.askFor).toBe('location')
    expect(
      q?.type === 'clarification' && q.payload.options.map((o) => o.id),
    ).toEqual(['use_location', 'choose_area'])
    expect(cardsOf(events)).toEqual([])
  })

  it('anything else: asks what they need with four suggestions', () => {
    const { events } = play('hello', NONE)
    const q = upserts(events).find((p) => p.type === 'clarification')
    expect(q?.type === 'clarification' && q.payload.options).toHaveLength(4)
  })

  it('every status key it emits resolves to words', () => {
    const keys = play('ورق').events.flatMap((e) =>
      e.type === 'agent.thinking' ? [e.payload.statusKey] : [],
    )
    expect(keys.length).toBeGreaterThan(2)
    for (const key of keys) expect(aiKey(key)).not.toBe(key.split('.').pop())
  })

  it('delivers text as deltas first, and the reducer ends with the full text', () => {
    const { events } = play('ورق')
    expect(events.some((e) => e.type === 'message.delta')).toBe(true)
    const state = events.reduce(reduceWorkspace, initialWorkspaceState)
    expect(state.status).toBe('completed')
    expect(state.textBuffers).toEqual({})
    expect(state.layout).toBe('map')
  })

  it('cancel ends with run.failed state cancelled and keeps parts already sent', () => {
    const client = createMockStreamClient()
    const events: AiStreamEvent[] = []
    let end: StreamEnd | null = null
    client.open(params('ورق'), {
      onEvent: (e) => events.push(e),
      onEnd: (e) => (end = e),
    })
    jest.advanceTimersByTime(3000)
    const runId = events[0]?.runId ?? ''
    client.cancel(runId)
    jest.advanceTimersByTime(60_000)
    const last = events[events.length - 1]
    expect(last?.type).toBe('run.failed')
    expect(last?.type === 'run.failed' && last.payload).toMatchObject({
      state: 'cancelled',
      reason: 'cancelled',
      errorKey: 'ai.error.cancelled',
    })
    expect(
      events.filter(
        (e) => e.type === 'run.failed' || e.type === 'run.completed',
      ),
    ).toHaveLength(1)
    expect((end as StreamEnd | null)?.kind).toBe('terminal')
    expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1))
  })

  it('follow-up "open now" filters the previous answer and re-ranks', () => {
    const client = createMockStreamClient()
    const events: AiStreamEvent[] = []
    const open = (text: string) =>
      client.open(params(text), {
        onEvent: (e) => events.push(e),
        onEnd: () => {},
      })
    open('ورق')
    jest.advanceTimersByTime(60_000)
    const first = cardsOf(events)
    events.length = 0
    open('مين فاتح دلوقتي بس')
    jest.advanceTimersByTime(60_000)
    const second = cardsOf(events)
    expect(first.length).toBe(3)
    expect(second.length).toBe(2)
    expect(
      second.every((c) => c.openNow === true && c.availability === 'unknown'),
    ).toBe(true)
    expect(
      events.some(
        (e) =>
          e.type === 'agent.thinking' &&
          e.payload.labelKey === 'ai.trace.filterOpen',
      ),
    ).toBe(true)
  })

  it('follow-up "closest" keeps the nearest card only', () => {
    const client = createMockStreamClient()
    const events: AiStreamEvent[] = []
    const open = (text: string) =>
      client.open(params(text), {
        onEvent: (e) => events.push(e),
        onEnd: () => {},
      })
    open('بنادول')
    jest.advanceTimersByTime(60_000)
    events.length = 0
    open('الأقرب لي')
    jest.advanceTimersByTime(60_000)
    const cards = cardsOf(events)
    expect(cards).toHaveLength(1)
    // Pharmacies only: the medicine note comes with them.
    expect(
      upserts(events).some(
        (p) => p.type === 'notice' && p.payload.noticeKey === 'medicineUnknown',
      ),
    ).toBe(true)
  })

  it('runs for about 4 to 7 seconds and shows a growing trace with a radius that widens', () => {
    const { events } = play('ورق وقلم')
    const first = Date.parse(events[0]?.at ?? '')
    const last = Date.parse(events[events.length - 1]?.at ?? '')
    expect(last - first).toBeGreaterThanOrEqual(4000)
    expect(last - first).toBeLessThanOrEqual(7500)
    const state = events.reduce(reduceWorkspace, initialWorkspaceState)
    expect(state.trace.length).toBeGreaterThanOrEqual(5)
    expect(state.searchRadiusKm).toBe(3)
  })
})
