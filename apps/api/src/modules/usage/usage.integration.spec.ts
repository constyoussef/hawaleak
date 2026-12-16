import { randomUUID } from 'node:crypto'
import type { ConfigService } from '@nestjs/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { AreaStatus, BranchStatus, PrismaClient, UsageKind } from '@prisma/client'
import { Pool } from 'pg'
import type { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { UsageRetentionJob } from '../jobs/usage-retention.job'
import { UsageRollupJob } from '../jobs/usage-rollup.job'
import type { JobRunner } from '../jobs/job-runner'
import { addDays, dateToDay, dayToDate } from './cairo-day'
import { lockUsageTables } from './usage-db-lock'
import { rollUpDay } from './usage-rollup'
import { UsageSummaryService } from './usage-summary.service'
import { UsageService } from './usage.service'

/**
 * Usage analytics against a REAL Postgres (ADR-049). The unit specs mock
 * Prisma, so they cannot prove the raw SQL, the `timestamp` vs `date`
 * handling, the Cairo-midnight maths, `groupBy` with `having`, or the
 * `ON DELETE SET NULL` behaviour. This file does.
 *
 * It runs only when `TEST_DATABASE_URL` is set (CI sets it; see
 * docs/ai/testing-policy.md), and then it WIPES the usage tables, so it
 * refuses any database that is not a local throwaway one: host `localhost`
 * or `127.0.0.1`, a database name containing `test`, and never the URL in
 * `DATABASE_URL`. It never reads `.env`. Without the variable the suite is
 * skipped and opens no connection.
 */

const TEST_URL = process.env.TEST_DATABASE_URL
const REQUIRED = process.env.REQUIRE_INTEGRATION_DB === '1'

/** Throws unless `raw` is a throwaway local database. Returns the URL to use. */
function assertSafeTestDatabaseUrl(raw: string | undefined, shared: string | undefined = process.env.DATABASE_URL): string {
  if (!raw) throw new Error('TEST_DATABASE_URL is not set')
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('TEST_DATABASE_URL is not a URL')
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') throw new Error('TEST_DATABASE_URL must be a postgres URL')
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('refusing to run: TEST_DATABASE_URL must point at localhost or 127.0.0.1')
  }
  // `?host=` (or hostaddr/service) would make the driver connect somewhere else.
  for (const key of ['host', 'hostaddr', 'service']) {
    if (url.searchParams.has(key)) throw new Error(`refusing to run: TEST_DATABASE_URL has a "${key}" parameter`)
  }
  if (!/test/i.test(decodeURIComponent(url.pathname.slice(1)))) {
    throw new Error('refusing to run: the test database name must contain "test"')
  }
  if (shared && shared.trim() === raw.trim()) throw new Error('refusing to run: TEST_DATABASE_URL equals DATABASE_URL')
  return raw
}

describe('integration test database guard (no database needed)', () => {
  it.each([
    ['unset', undefined],
    ['not a URL', 'not a url'],
    ['a remote host', 'postgresql://u:p@db.example.com:5432/hawaleak_test'],
    ['a host that only starts with localhost', 'postgresql://u:p@localhost.example.com/hawaleak_test'],
    ['a host that only starts with 127.0.0.1', 'postgresql://u:p@127.0.0.1.nip.io/hawaleak_test'],
    ['two hosts', 'postgresql://u:p@localhost,db.example.com/hawaleak_test'],
    ['a ?host= override', 'postgresql://u:p@localhost/hawaleak_test?host=db.example.com'],
    ['a database name without "test"', 'postgresql://u:p@localhost:5432/hawaleak'],
    ['not postgres', 'mysql://u:p@localhost/hawaleak_test'],
  ])('refuses %s', (_name, raw) => {
    expect(() => assertSafeTestDatabaseUrl(raw as string | undefined, undefined)).toThrow()
  })

  it('refuses the URL in DATABASE_URL even when it looks local', () => {
    const u = 'postgresql://u:p@localhost:5432/hawaleak_test'
    expect(() => assertSafeTestDatabaseUrl(u, u)).toThrow('DATABASE_URL')
  })

  it.each(['postgresql://u:p@localhost:5432/hawaleak_test', 'postgres://u:p@127.0.0.1/test_db?sslmode=disable'])('accepts %s', (u) => {
    expect(assertSafeTestDatabaseUrl(u, 'postgresql://x:y@prod.example.com/hawaleak')).toBe(u)
  })

  it('CI cannot silently skip the database suite', () => {
    // REQUIRE_INTEGRATION_DB=1 (set by CI) with no TEST_DATABASE_URL is a failure, not a skip.
    if (REQUIRED) expect(TEST_URL).toBeTruthy()
  })
})

// ---------------------------------------------------------------------------

type SessionTz = 'UTC' | 'Africa/Cairo'

interface Ctx {
  tz: SessionTz
  prisma: PrismaClient
  usage: UsageService
  summary: UsageSummaryService
  rollup: UsageRollupJob
  retention: UsageRetentionJob
  end(): Promise<void>
}

/** The real services on a PrismaClient with the same pg adapter as PrismaService, in a given Postgres session time zone. */
function makeCtx(connectionString: string, tz: SessionTz): Ctx {
  const pool = new Pool({ connectionString, max: 4, options: `-c TimeZone=${tz}` })
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
  const db = prisma as unknown as PrismaService
  const areas = new AreaService({ get: () => undefined } as unknown as ConfigService, db)
  const runner = null as unknown as JobRunner // work() does not use it; only tick() does
  return {
    tz,
    prisma,
    usage: new UsageService(db, areas),
    summary: new UsageSummaryService(db),
    rollup: new UsageRollupJob(runner, db),
    retention: new UsageRetentionJob(runner, db),
    end: () => prisma.$disconnect(),
  }
}

const I1 = '11111111-1111-4111-8111-111111111111'
const I2 = '22222222-2222-4222-8222-222222222222'
const I3 = '33333333-3333-4333-8333-333333333333'
const I4 = '44444444-4444-4444-8444-444444444444'

interface Ev {
  at: string
  kind: UsageKind
  install: string
  placeId?: string | null
  areaId?: string | null
}
const eventRow = (e: Ev) => ({
  kind: e.kind,
  installId: e.install,
  placeId: e.placeId ?? null,
  areaId: e.areaId ?? null,
  createdAt: new Date(e.at),
})

const suite = TEST_URL || REQUIRED ? describe : describe.skip

suite('usage analytics on a real Postgres', () => {
  jest.setTimeout(60_000)

  const suffix = randomUUID().slice(0, 8)
  const ctxs = {} as Record<'utc' | 'cairo', Ctx>
  let unlockUsage: (() => Promise<void>) | undefined
  let p: PrismaClient // the UTC session client, for fixtures and direct reads
  let AREA_A: string
  let AREA_B: string
  let AREA_COLLECTING: string
  let CATEGORY: string
  let BUSINESS: string
  let P1: string
  let P2: string
  let PB: string
  let P_DRAFT: string
  const extraPlaces: string[] = []

  const makePlace = async (areaId: string, name: string, extra: { branchStatus?: BranchStatus; businessId?: string } = {}) => {
    const row = await p.place.create({
      data: { name: `${name} ${suffix}`, categoryId: CATEGORY, areaId, lat: 30, lng: 31, ...extra },
      select: { id: true },
    })
    return row.id
  }

  const wipeUsage = async () => {
    await p.usageEvent.deleteMany()
    await p.usageSearch.deleteMany()
    await p.usageDaily.deleteMany()
    await p.usageSearchDaily.deleteMany()
    await p.usageRollup.deleteMany()
  }

  /** Rolls each day of [from, to] up, one transaction per day, like the job. */
  const rollDays = async (c: Ctx, from: string, to: string) => {
    for (let d = from; d <= to; d = addDays(d, 1)) await c.prisma.$transaction((tx) => rollUpDay(tx, d))
  }

  const dailyRows = async () =>
    (await p.usageDaily.findMany()).map((r) => `${dateToDay(r.day)}|${r.areaId}|${r.kind}|${r.placeId}|${r.count}|${r.uniqueInstalls}`).sort()
  const searchDailyRows = async () =>
    (await p.usageSearchDaily.findMany()).map((r) => `${dateToDay(r.day)}|${r.areaId}|${r.searches}|${r.zeroResults}`).sort()
  const markerDays = async () => (await p.usageRollup.findMany({ orderBy: { day: 'asc' } })).map((r) => dateToDay(r.day))

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    // Whole-table totals: no other spec may write usage rows meanwhile.
    unlockUsage = await lockUsageTables(url)
    ctxs.utc = makeCtx(url, 'UTC')
    ctxs.cairo = makeCtx(url, 'Africa/Cairo')
    p = ctxs.utc.prisma

    const area = (n: string, status: AreaStatus) =>
      p.area.create({
        data: { slug: `it-${n}-${suffix}`, slugAr: `it-${n}-ar-${suffix}`, nameAr: `منطقة ${n}`, nameEn: `Area ${n}`, lat: 30, lng: 31, radiusKm: 5, status },
        select: { id: true },
      })
    AREA_A = (await area('a', AreaStatus.LIVE)).id
    AREA_B = (await area('b', AreaStatus.LIVE)).id
    AREA_COLLECTING = (await area('c', AreaStatus.COLLECTING)).id
    CATEGORY = (
      await p.category.create({
        data: { slug: `it-cat-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    ).id
    BUSINESS = (await p.business.create({ data: { name: `IT business ${suffix}`, primaryCategoryId: CATEGORY }, select: { id: true } })).id
    P1 = await makePlace(AREA_A, 'P1', { businessId: BUSINESS })
    P2 = await makePlace(AREA_A, 'P2')
    PB = await makePlace(AREA_B, 'PB')
    P_DRAFT = await makePlace(AREA_A, 'Draft', { branchStatus: BranchStatus.DRAFT })
  })

  beforeEach(async () => {
    await wipeUsage()
  })

  afterAll(async () => {
    if (!p) return // the guard refused: nothing was created
    try {
      await wipeUsage()
      // Only ever by id, and only ids that exist: an undefined id in a Prisma filter means "no filter".
      const ids = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x)
      await p.place.deleteMany({ where: { id: { in: ids([P1, P2, PB, P_DRAFT, ...extraPlaces]) } } })
      if (BUSINESS) await p.business.deleteMany({ where: { id: BUSINESS } })
      if (CATEGORY) await p.category.deleteMany({ where: { id: CATEGORY } })
      await p.area.deleteMany({ where: { id: { in: ids([AREA_A, AREA_B, AREA_COLLECTING]) } } })
    } finally {
      await Promise.all(Object.values(ctxs).map((c) => c.end()))
      await unlockUsage?.()
    }
  })

  it('the two clients really run in different Postgres session time zones', async () => {
    for (const [name, tz] of [['utc', 'UTC'], ['cairo', 'Africa/Cairo']] as const) {
      const rows = await ctxs[name].prisma.$queryRaw<{ tz: string }[]>`SELECT current_setting('TimeZone') AS "tz"`
      expect(rows[0].tz).toBe(tz)
    }
  })

  describe.each(['utc', 'cairo'] as const)('with the Postgres session TimeZone of the %s client', (which) => {
    const c = () => ctxs[which]

    describe('storing', () => {
      it('stores valid events, drops the rest, and stamps server time in UTC whatever the session time zone', async () => {
        const before = Date.now()
        await c().usage.recordEvents(I1, [
          { kind: 'APP_OPEN', areaId: AREA_A },
          { kind: 'APP_OPEN', areaId: AREA_COLLECTING }, // not LIVE: area dropped, event kept
          { kind: 'PLACE_VIEW', placeId: P1, areaId: AREA_B }, // the place's own area wins
          { kind: 'CALL', placeId: P1 },
          { kind: 'CALL', placeId: P_DRAFT }, // unpublished place: dropped
          { kind: 'CALL', placeId: 'no-such-place' }, // unknown place: dropped
          { kind: 'WHATSAPP' }, // needs a place: dropped
          { kind: 'NOT_A_KIND', placeId: P1 }, // dropped
          'junk',
          null,
        ])
        const rows = await p.usageEvent.findMany()
        expect(rows.map((r) => `${r.kind}|${r.placeId}|${r.areaId}`).sort()).toEqual(
          [`APP_OPEN|null|${AREA_A}`, 'APP_OPEN|null|null', `PLACE_VIEW|${P1}|${AREA_A}`, `CALL|${P1}|${AREA_A}`].sort(),
        )
        expect(rows.every((r) => r.installId === I1)).toBe(true)
        // createdAt is the instant of the write (a session-local timestamp would be off by 2-3 hours).
        for (const r of rows) {
          expect(r.createdAt.getTime()).toBeGreaterThanOrEqual(before - 5_000)
          expect(r.createdAt.getTime()).toBeLessThanOrEqual(Date.now() + 5_000)
        }
      })

      it('stores a search as words, count, area and a Cairo date, with no install and no time column', async () => {
        // 23:30 UTC on 28 Feb is already 1 March in Cairo.
        await c().usage.recordSearch({ query: ' Panadol  ٠١٠١٢٣٤٥٦٧٨ ', resultCount: 0, areaId: AREA_A }, new Date('2027-02-28T23:30:00Z'))
        await c().usage.recordSearch({ query: 'insulin', resultCount: 2, areaId: AREA_COLLECTING }, new Date('2027-07-01T10:00:00Z'))
        await c().usage.recordSearch({ query: '   ', resultCount: 1 }) // empty after cleaning: not stored
        const rows = await p.usageSearch.findMany({ orderBy: { words: 'asc' } })
        expect(rows.map((r) => [r.words, r.resultCount, r.areaId, dateToDay(r.day)])).toEqual([
          ['insulin', 2, null, '2027-07-01'],
          ['panadol', 0, AREA_A, '2027-03-01'],
        ])
        expect(rows[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab]/)

        const cols = await p.$queryRaw<{ column_name: string; data_type: string }[]>`
          SELECT column_name, data_type FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'UsageSearch'`
        expect(cols.map((x) => x.column_name).sort()).toEqual(['areaId', 'day', 'id', 'resultCount', 'words'])
        expect(cols.find((x) => x.column_name === 'day')?.data_type).toBe('date')
        expect(cols.some((x) => /timestamp|time|install/i.test(x.data_type + x.column_name))).toBe(false)
      })
    })

    describe('Cairo midnight', () => {
      // [instant, the Cairo day it belongs to]. Winter is UTC+2, summer UTC+3; summer
      // time starts at midnight on the last Friday of April (that day is 23 hours long)
      // and ends at midnight on the last Thursday of October (25 hours).
      const CASES: { name: string; from: string; to: string; at: [string, string][] }[] = [
        {
          name: 'winter (UTC+2)',
          from: '2027-01-14',
          to: '2027-01-16',
          at: [
            ['2027-01-14T21:59:59.999Z', '2027-01-14'],
            ['2027-01-14T22:00:00.000Z', '2027-01-15'],
            ['2027-01-15T21:59:59.999Z', '2027-01-15'],
            ['2027-01-15T22:00:00.000Z', '2027-01-16'],
          ],
        },
        {
          name: 'summer (UTC+3)',
          from: '2027-07-09',
          to: '2027-07-11',
          at: [
            ['2027-07-09T20:59:59.999Z', '2027-07-09'],
            ['2027-07-09T21:00:00.000Z', '2027-07-10'],
            ['2027-07-10T20:59:59.999Z', '2027-07-10'],
            ['2027-07-10T21:00:00.000Z', '2027-07-11'],
          ],
        },
        {
          name: 'the day summer time starts',
          from: '2027-04-29',
          to: '2027-05-01',
          at: [
            ['2027-04-29T21:59:59.999Z', '2027-04-29'],
            ['2027-04-29T22:00:00.000Z', '2027-04-30'],
            ['2027-04-30T20:59:59.999Z', '2027-04-30'],
            ['2027-04-30T21:00:00.000Z', '2027-05-01'],
          ],
        },
        {
          name: 'the day summer time ends',
          from: '2027-10-27',
          to: '2027-10-29',
          at: [
            ['2027-10-27T20:59:59.999Z', '2027-10-27'],
            ['2027-10-27T21:00:00.000Z', '2027-10-28'],
            ['2027-10-28T21:30:00.000Z', '2027-10-28'], // the repeated 23:30
            ['2027-10-28T21:59:59.999Z', '2027-10-28'],
            ['2027-10-28T22:00:00.000Z', '2027-10-29'],
          ],
        },
      ]

      it.each(CASES)('$name: the rollup and the summary agree on the day of every event', async ({ from, to, at }) => {
        await p.usageEvent.createMany({ data: at.map(([iso]) => eventRow({ at: iso, kind: UsageKind.APP_OPEN, install: I1, areaId: AREA_A })) })
        const expected: Record<string, number> = {}
        for (let d = from; d <= to; d = addDays(d, 1)) expected[d] = at.filter(([, day]) => day === d).length
        const now = new Date(`${addDays(to, 1)}T12:00:00Z`)

        // 1. The summary's raw AT TIME ZONE query (nothing rolled up yet).
        const raw = await c().summary.summary({ from, to }, now)
        expect(Object.fromEntries(raw.days.map((d) => [d.day, d.counts.APP_OPEN]))).toEqual(expected)

        // 2. The rollup's range query.
        await rollDays(c(), from, to)
        const rolled = await p.usageDaily.findMany()
        const perDay: Record<string, number> = Object.fromEntries(Object.keys(expected).map((d) => [d, 0]))
        for (const r of rolled) perDay[dateToDay(r.day)] += r.count
        expect(perDay).toEqual(expected)

        // 3. The summary reading those totals.
        const fromTotals = await c().summary.summary({ from, to }, now)
        expect(Object.fromEntries(fromTotals.days.map((d) => [d.day, d.counts.APP_OPEN]))).toEqual(expected)
      })
    })

    describe('summary: finished days from totals plus today from raw', () => {
      const NOW = new Date('2027-01-16T12:00:00Z') // Cairo 14:00 on 2027-01-16
      const FROM = '2027-01-12'
      const TO = '2027-01-16'
      // `day` is the Cairo day, written by hand.
      type TEv = Ev & { day: string }
      const EVENTS = (): TEv[] => [
        { day: '2027-01-12', at: '2027-01-12T09:00:00Z', kind: UsageKind.APP_OPEN, install: I1, areaId: AREA_A },
        { day: '2027-01-12', at: '2027-01-12T09:05:00Z', kind: UsageKind.APP_OPEN, install: I2, areaId: AREA_A },
        { day: '2027-01-12', at: '2027-01-12T09:06:00Z', kind: UsageKind.APP_OPEN, install: I3 },
        { day: '2027-01-12', at: '2027-01-12T10:00:00Z', kind: UsageKind.PLACE_VIEW, install: I1, placeId: P1, areaId: AREA_A },
        { day: '2027-01-12', at: '2027-01-12T10:01:00Z', kind: UsageKind.CALL, install: I1, placeId: P1, areaId: AREA_A },
        { day: '2027-01-12', at: '2027-01-12T10:02:00Z', kind: UsageKind.CALL, install: I2, placeId: P1, areaId: AREA_A },
        { day: '2027-01-12', at: '2027-01-12T10:03:00Z', kind: UsageKind.WHATSAPP, install: I2, placeId: P2, areaId: AREA_A },
        { day: '2027-01-13', at: '2027-01-13T09:00:00Z', kind: UsageKind.CALL, install: I3, placeId: P1, areaId: AREA_A },
        { day: '2027-01-13', at: '2027-01-13T09:01:00Z', kind: UsageKind.DIRECTIONS, install: I4, placeId: PB, areaId: AREA_B },
        { day: '2027-01-13', at: '2027-01-13T09:02:00Z', kind: UsageKind.APP_OPEN, install: I1, areaId: AREA_A },
        { day: '2027-01-13', at: '2027-01-13T09:03:00Z', kind: UsageKind.CALL, install: I1, placeId: P2, areaId: AREA_A },
        // 01-14: nothing at all (an empty finished day)
        { day: '2027-01-15', at: '2027-01-15T09:00:00Z', kind: UsageKind.CALL, install: I2, placeId: P2, areaId: AREA_A },
        { day: '2027-01-15', at: '2027-01-15T09:01:00Z', kind: UsageKind.CALL, install: I3, placeId: P2, areaId: AREA_A },
        { day: '2027-01-15', at: '2027-01-15T09:02:00Z', kind: UsageKind.APP_OPEN, install: I4, areaId: AREA_B },
        { day: '2027-01-15', at: '2027-01-15T21:59:59Z', kind: UsageKind.PLACE_VIEW, install: I4, placeId: PB, areaId: AREA_B }, // 23:59:59 Cairo
        { day: '2027-01-16', at: '2027-01-15T22:00:01Z', kind: UsageKind.CALL, install: I1, placeId: P1, areaId: AREA_A }, // 00:00:01 Cairo
        { day: '2027-01-16', at: '2027-01-16T08:00:00Z', kind: UsageKind.WHATSAPP, install: I1, placeId: P1, areaId: AREA_A },
        { day: '2027-01-16', at: '2027-01-16T08:01:00Z', kind: UsageKind.APP_OPEN, install: I2 },
      ]
      type TSearch = { day: string; words: string; resultCount: number; areaId: string | null }
      const SEARCHES = (): TSearch[] => [
        { day: '2027-01-12', words: 'panadol', resultCount: 5, areaId: AREA_A },
        { day: '2027-01-12', words: 'panadol', resultCount: 0, areaId: AREA_A },
        { day: '2027-01-12', words: 'panadol', resultCount: 3, areaId: null },
        { day: '2027-01-12', words: 'aspirin', resultCount: 0, areaId: AREA_A },
        { day: '2027-01-12', words: 'insulin', resultCount: 0, areaId: AREA_A },
        { day: '2027-01-13', words: 'insulin', resultCount: 0, areaId: AREA_A },
        { day: '2027-01-13', words: 'insulin', resultCount: 0, areaId: AREA_B },
        { day: '2027-01-13', words: 'aspirin', resultCount: 2, areaId: AREA_A },
        { day: '2027-01-15', words: 'panadol', resultCount: 1, areaId: AREA_A },
        { day: '2027-01-15', words: 'insulin', resultCount: 0, areaId: null },
        { day: '2027-01-16', words: 'xyz', resultCount: 0, areaId: AREA_A },
      ]

      const seed = async () => {
        await p.usageEvent.createMany({ data: EVENTS().map(eventRow) })
        await p.usageSearch.createMany({
          data: SEARCHES().map((s) => ({ words: s.words, resultCount: s.resultCount, areaId: s.areaId, day: dayToDate(s.day) })),
        })
      }

      const days = () => {
        const out: string[] = []
        for (let d = FROM; d <= TO; d = addDays(d, 1)) out.push(d)
        return out
      }
      const truthDays = (area: string | null, events: TEv[]) =>
        days().map((day) => {
          const mine = events.filter((e) => e.day === day && (!area || e.areaId === area))
          const searches = SEARCHES().filter((s) => s.day === day && (!area || s.areaId === area))
          const counts = Object.fromEntries(Object.values(UsageKind).map((k) => [k, mine.filter((e) => e.kind === k).length]))
          return {
            day,
            counts,
            searches: searches.length,
            zeroResultSearches: searches.filter((s) => s.resultCount === 0).length,
            // Every raw row still exists, so each day has a known phone count (0 when empty).
            uniqueInstalls: new Set(mine.map((e) => e.install)).size,
          }
        })
      const truthPlaces = (area: string | null, events: TEv[]) => {
        const out: Record<string, Record<string, number>> = { PLACE_VIEW: {}, CALL: {}, WHATSAPP: {}, DIRECTIONS: {} }
        for (const e of events.filter((x) => !area || x.areaId === area)) {
          if (e.placeId && out[e.kind]) out[e.kind][e.placeId] = (out[e.kind][e.placeId] ?? 0) + 1
        }
        return out
      }
      const truthTerms = (area: string | null, zeroOnly: boolean) => {
        const n = new Map<string, number>()
        for (const s of SEARCHES()) {
          if ((area && s.areaId !== area) || (zeroOnly && s.resultCount !== 0)) continue
          n.set(s.words, (n.get(s.words) ?? 0) + 1)
        }
        return [...n].filter(([, count]) => count >= 3).map(([words, count]) => ({ words, count })).sort((a, b) => b.count - a.count || a.words.localeCompare(b.words))
      }
      const placesOf = (r: { topPlaces: Record<string, { placeId: string; count: number }[]> }) =>
        Object.fromEntries(Object.entries(r.topPlaces).map(([k, v]) => [k, Object.fromEntries(v.map((x) => [x.placeId, x.count]))]))

      it.each([['every area', null], ['one area', 'A']])('%s: equals the true counts, with 01-12..01-14 from totals and 01-15..01-16 from raw rows', async (_n, only) => {
        const area = only === 'A' ? AREA_A : null
        await seed()
        await rollDays(c(), FROM, '2027-01-14') // 01-15 was missed, 01-16 is today

        const out = await c().summary.summary({ from: FROM, to: TO, ...(area ? { areaId: area } : {}) }, NOW)
        expect(out.days).toEqual(truthDays(area, EVENTS()))
        expect(placesOf(out)).toEqual(truthPlaces(area, EVENTS()))
        expect(out.topPlaces.CALL.every((x) => x.name.endsWith(suffix))).toBe(true)

        // Distinct installs come from the raw rows, which all still exist.
        const installs = new Set(EVENTS().filter((e) => !area || e.areaId === area).map((e) => e.install))
        expect(out.uniqueInstalls).toMatchObject({ count: installs.size, from: FROM, to: TO, partial: false })

        // Terms: only those searched 3+ times; having + orderBy groupBy on the real engine.
        expect(out.topSearches).toEqual(truthTerms(area, false))
        expect(out.topZeroResultSearches).toEqual(truthTerms(area, true))
        expect(out.topSearches.every((t) => t.count >= 3)).toBe(true)
        expect(out.searchWordsFrom).toBe(FROM)

        // The totals really are what is read for finished days: with their raw rows gone, nothing changes.
        await p.usageEvent.deleteMany({ where: { createdAt: { lt: new Date('2027-01-14T22:00:00Z') } } })
        const after = await c().summary.summary({ from: FROM, to: TO, ...(area ? { areaId: area } : {}) }, NOW)
        // Counts are unchanged; phones per day become unknown (null) before the first raw row left.
        const withoutPhones = (ds: typeof out.days) => ds.map(({ uniqueInstalls: _u, ...rest }) => rest)
        expect(withoutPhones(after.days)).toEqual(withoutPhones(out.days))
        expect(after.days.map((d) => d.uniqueInstalls)).toEqual(
          out.days.map((d) => (d.day < '2027-01-15' ? null : d.uniqueInstalls)),
        )
        expect(placesOf(after)).toEqual(placesOf(out))
        const later = EVENTS().filter((e) => e.day >= '2027-01-15' && (!area || e.areaId === area))
        expect(after.uniqueInstalls).toMatchObject({ count: new Set(later.map((e) => e.install)).size, from: '2027-01-15', partial: true })
      })

      it('orders terms by count then alphabetically, and hides a term searched fewer than 3 times', async () => {
        const rows: [string, number][] = [['zeta', 3], ['alpha', 3], ['mid', 4], ['rare', 2], ['once', 1]]
        for (const [words, n] of rows) {
          for (let i = 0; i < n; i++) await p.usageSearch.create({ data: { words, resultCount: i % 2, areaId: null, day: dayToDate('2027-01-16') } })
        }
        const out = await c().summary.summary({ from: '2027-01-16', to: '2027-01-16' }, NOW)
        expect(out.topSearches).toEqual([
          { words: 'mid', count: 4 },
          { words: 'alpha', count: 3 },
          { words: 'zeta', count: 3 },
        ])
        expect(JSON.stringify(out)).not.toMatch(/rare|once/)
      })

      it('never returns an install id', async () => {
        await seed()
        const out = await c().summary.summary({ from: FROM, to: TO }, NOW)
        const json = JSON.stringify(out)
        for (const i of [I1, I2, I3, I4]) expect(json).not.toContain(i)
      })
    })
  })

  describe('rollup', () => {
    const DAY = '2027-01-15'
    const seedDay = async () => {
      await p.usageEvent.createMany({
        data: [
          { at: '2027-01-15T08:00:00Z', kind: UsageKind.PLACE_VIEW, install: I1, placeId: P1, areaId: AREA_A },
          { at: '2027-01-15T08:01:00Z', kind: UsageKind.PLACE_VIEW, install: I1, placeId: P1, areaId: AREA_A },
          { at: '2027-01-15T08:02:00Z', kind: UsageKind.PLACE_VIEW, install: I2, placeId: P1, areaId: AREA_A },
          { at: '2027-01-15T08:03:00Z', kind: UsageKind.PLACE_VIEW, install: I2, placeId: P2, areaId: AREA_A },
          { at: '2027-01-15T08:04:00Z', kind: UsageKind.CALL, install: I1, placeId: P1, areaId: AREA_A },
          { at: '2027-01-15T08:05:00Z', kind: UsageKind.APP_OPEN, install: I3 },
          { at: '2027-01-15T08:06:00Z', kind: UsageKind.APP_OPEN, install: I3 },
          { at: '2027-01-15T08:07:00Z', kind: UsageKind.APP_OPEN, install: I4, areaId: AREA_A },
        ].map((e) => eventRow(e)),
      })
      await p.usageSearch.createMany({
        data: [
          { words: 'a', resultCount: 0, areaId: AREA_A },
          { words: 'b', resultCount: 4, areaId: AREA_A },
          { words: 'c', resultCount: 0, areaId: AREA_A },
          { words: 'd', resultCount: 0, areaId: null },
        ].map((s) => ({ ...s, day: dayToDate(DAY) })),
      })
    }

    it('writes totals and distinct installs per area, kind and place, with NULL area and place kept apart', async () => {
      await seedDay()
      const rows = await ctxs.utc.prisma.$transaction((tx) => rollUpDay(tx, DAY))
      expect(rows).toBe(5 + 2) // 5 event rows + 2 search rows
      expect(await dailyRows()).toEqual(
        [
          `${DAY}|${AREA_A}|PLACE_VIEW|${P1}|3|2`,
          `${DAY}|${AREA_A}|PLACE_VIEW|${P2}|1|1`,
          `${DAY}|${AREA_A}|CALL|${P1}|1|1`,
          `${DAY}|null|APP_OPEN|null|2|1`,
          `${DAY}|${AREA_A}|APP_OPEN|null|1|1`,
        ].sort(),
      )
      expect(await searchDailyRows()).toEqual([`${DAY}|${AREA_A}|3|2`, `${DAY}|null|1|1`].sort())
      expect(await markerDays()).toEqual([DAY])
    })

    it('running it twice (or the job twice) gives identical rows', async () => {
      await seedDay()
      await rollDays(ctxs.utc, DAY, DAY)
      const first = [await dailyRows(), await searchDailyRows()]
      await rollDays(ctxs.utc, DAY, DAY)
      await rollDays(ctxs.cairo, DAY, DAY)
      expect([await dailyRows(), await searchDailyRows()]).toEqual(first)
      expect(await p.usageRollup.count()).toBe(1)

      const now = new Date('2027-01-16T10:00:00Z')
      expect(await ctxs.utc.rollup.work(now)).toBe(0) // yesterday is DAY: already done
      expect([await dailyRows(), await searchDailyRows()]).toEqual(first)
    })

    it('a re-run replaces the day, so a late event is counted once and nothing is doubled', async () => {
      await seedDay()
      await rollDays(ctxs.utc, DAY, DAY)
      await p.usageEvent.create({ data: eventRow({ at: '2027-01-15T20:00:00Z', kind: UsageKind.CALL, install: I2, placeId: P1, areaId: AREA_A }) })
      await rollDays(ctxs.utc, DAY, DAY)
      expect(await dailyRows()).toContain(`${DAY}|${AREA_A}|CALL|${P1}|2|2`)
      expect(await dailyRows()).toHaveLength(5) // the same keys as before
    })

    it('catches up over missed days and gives an empty day a marker', async () => {
      await p.usageEvent.createMany({
        data: [
          eventRow({ at: '2027-01-10T09:00:00Z', kind: UsageKind.APP_OPEN, install: I1, areaId: AREA_A }),
          eventRow({ at: '2027-01-12T09:00:00Z', kind: UsageKind.APP_OPEN, install: I2, areaId: AREA_A }),
          eventRow({ at: '2027-01-15T09:00:00Z', kind: UsageKind.APP_OPEN, install: I3, areaId: AREA_A }), // today for the first run
        ],
      })
      const job = ctxs.utc.rollup
      expect(await job.work(new Date('2027-01-15T10:00:00Z'))).toBe(5) // 01-10 .. 01-14
      expect(await markerDays()).toEqual(['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14'])
      expect((await dailyRows()).map((r) => r.split('|')[0])).toEqual(['2027-01-10', '2027-01-12'])
      expect(await job.work(new Date('2027-01-15T10:00:00Z'))).toBe(0)

      // The API was down for three days; the next run does all of them.
      expect(await job.work(new Date('2027-01-19T10:00:00Z'))).toBe(4) // 01-15 .. 01-18
      expect((await markerDays()).slice(-4)).toEqual(['2027-01-15', '2027-01-16', '2027-01-17', '2027-01-18'])
      expect((await dailyRows()).some((r) => r.startsWith('2027-01-15|'))).toBe(true)
      expect(await job.work(new Date('2027-01-19T10:00:00Z'))).toBe(0)
    })

    it('an empty day still gets a marker, and a day with only searches gets search totals', async () => {
      expect(await ctxs.utc.prisma.$transaction((tx) => rollUpDay(tx, '2027-02-02'))).toBe(0)
      expect(await markerDays()).toEqual(['2027-02-02'])
      await p.usageSearch.create({ data: { words: 'x', resultCount: 0, areaId: AREA_A, day: dayToDate('2027-02-03') } })
      expect(await ctxs.utc.prisma.$transaction((tx) => rollUpDay(tx, '2027-02-03'))).toBe(1)
      expect(await searchDailyRows()).toEqual([`2027-02-03|${AREA_A}|1|1`])
      expect(await dailyRows()).toEqual([])
    })
  })

  describe('retention', () => {
    const NOW = new Date('2027-06-30T10:00:00Z') // Cairo day 2027-06-30: the 90-day cutoff is the start of 2027-04-01
    const seed = async () => {
      await p.usageEvent.createMany({
        data: [
          ['2027-03-10T09:00:00Z', 'm10'],
          ['2027-03-20T09:00:00Z', 'm20'],
          ['2027-03-31T21:59:59.999Z', 'm31'], // 23:59:59.999 Cairo on 03-31: older than 90 days
          ['2027-03-31T22:00:00.000Z', 'a01'], // 00:00 Cairo on 04-01: kept
          ['2027-04-15T09:00:00Z', 'a15'],
          ['2027-06-01T09:00:00Z', 'j01'],
        ].map(([at]) => eventRow({ at, kind: UsageKind.APP_OPEN, install: I1, areaId: AREA_A })),
      })
      await p.usageSearch.createMany({
        data: ['2027-03-10', '2027-03-20', '2027-03-31', '2027-04-01', '2027-04-15'].map((day) => ({
          words: 'q',
          resultCount: 1,
          areaId: AREA_A,
          day: dayToDate(day),
        })),
      })
    }
    const eventDays = async () => (await p.usageEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.createdAt.toISOString())
    const searchDays = async () => (await p.usageSearch.findMany({ orderBy: { day: 'asc' } })).map((s) => dateToDay(s.day))

    it('deletes nothing while no day has been rolled up', async () => {
      await seed()
      expect(await ctxs.utc.retention.work(NOW)).toBe(0)
      expect(await p.usageEvent.count()).toBe(6)
      expect(await p.usageSearch.count()).toBe(5)
    })

    it('deletes only days that are both older than 90 days and rolled up, and leaves the totals', async () => {
      await seed()
      await rollDays(ctxs.utc, '2027-03-10', '2027-03-15') // 03-20 and later are not rolled up yet
      expect(await ctxs.utc.retention.work(NOW)).toBe(2) // the 03-10 event and the 03-10 search
      expect(await eventDays()).toHaveLength(5)
      expect(await searchDays()).toEqual(['2027-03-20', '2027-03-31', '2027-04-01', '2027-04-15'])
      expect((await dailyRows()).length).toBeGreaterThan(0) // totals untouched

      await rollDays(ctxs.cairo, '2027-03-16', '2027-04-10') // now everything up to 04-10 is rolled up
      const totals = [await dailyRows(), await searchDailyRows()]
      expect(await ctxs.cairo.retention.work(NOW)).toBe(4) // events 03-20 and 03-31, searches 03-20 and 03-31
      expect(await eventDays()).toEqual(['2027-03-31T22:00:00.000Z', '2027-04-15T09:00:00.000Z', '2027-06-01T09:00:00.000Z'])
      expect(await searchDays()).toEqual(['2027-04-01', '2027-04-15'])
      expect(await dailyRows()).toEqual(expect.arrayContaining(totals[0]))
      expect(await searchDailyRows()).toEqual(expect.arrayContaining(totals[1]))

      // Nothing left to delete; and a rolled-up day that is younger than 90 days is never deleted.
      expect(await ctxs.utc.retention.work(NOW)).toBe(0)
      await rollDays(ctxs.utc, '2027-04-11', '2027-06-29')
      expect(await ctxs.utc.retention.work(NOW)).toBe(0)
      expect(await p.usageEvent.count()).toBe(3)
    })
  })

  describe('deleting a place', () => {
    it('keeps events and totals with a NULL place, and the rollup can be re-run afterwards', async () => {
      const day = '2027-01-15'
      const px = await makePlace(AREA_A, 'ToDelete')
      extraPlaces.push(px)
      await p.usageEvent.createMany({
        data: [
          { at: '2027-01-15T08:00:00Z', kind: UsageKind.CALL, install: I1, placeId: px, areaId: AREA_A },
          { at: '2027-01-15T08:01:00Z', kind: UsageKind.CALL, install: I2, placeId: px, areaId: AREA_A },
          { at: '2027-01-15T08:02:00Z', kind: UsageKind.PLACE_VIEW, install: I1, placeId: px, areaId: AREA_A },
          { at: '2027-01-15T08:03:00Z', kind: UsageKind.CALL, install: I1, placeId: P1, areaId: AREA_A },
        ].map(eventRow),
      })
      await rollDays(ctxs.utc, day, day)
      expect(await p.usageDaily.count({ where: { placeId: px } })).toBe(2)

      await p.place.delete({ where: { id: px } }) // must not be blocked, and must not cascade

      expect(await p.usageEvent.count()).toBe(4)
      expect(await p.usageEvent.count({ where: { placeId: null, kind: UsageKind.CALL } })).toBe(2)
      const orphaned = await p.usageDaily.findMany({ where: { placeId: null } })
      expect(orphaned.map((r) => `${r.kind}|${r.count}`).sort()).toEqual(['CALL|2', 'PLACE_VIEW|1'])

      // Re-running replaces the day: same counts, now keyed by "no place", nothing doubled or broken.
      await expect(rollDays(ctxs.utc, day, day)).resolves.toBeUndefined()
      expect(await dailyRows()).toEqual(
        [
          `${day}|${AREA_A}|CALL|null|2|2`,
          `${day}|${AREA_A}|PLACE_VIEW|null|1|1`,
          `${day}|${AREA_A}|CALL|${P1}|1|1`,
        ].sort(),
      )
      expect(await ctxs.utc.rollup.work(new Date('2027-01-16T10:00:00Z'))).toBe(0)

      // The summary still counts them, and does not list a place that no longer exists.
      const out = await ctxs.utc.summary.summary({ from: day, to: day }, new Date('2027-01-16T10:00:00Z'))
      expect(out.days[0].counts.CALL).toBe(3)
      expect(out.days[0].counts.PLACE_VIEW).toBe(1)
      expect(out.topPlaces.CALL.map((x) => [x.placeId, x.count])).toEqual([[P1, 1]])
    })
  })
})
