import 'reflect-metadata'
import { Logger } from '@nestjs/common'
import { SCHEDULE_CRON_OPTIONS } from '@nestjs/schedule/dist/schedule.constants'
import { addDays, cairoDayRange, dayToDate } from '../usage/cairo-day'
import { dailyKey } from '../usage/usage-rollup'
import { JobRunner } from './job-runner'
import { USAGE_RETENTION_DAYS, UsageRetentionJob } from './usage-retention.job'
import { UsageRollupJob } from './usage-rollup.job'

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }))

beforeAll(() => Logger.overrideLogger(false))

const NOW = new Date('2027-03-01T10:00:00Z') // 1 March, Cairo
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'

interface Ev { id: string; kind: string; installId: string; placeId: string | null; areaId: string | null; createdAt: Date }
interface Se { id: string; words: string; resultCount: number; areaId: string | null; day: Date }

/** A small in-memory stand-in for just the usage tables, enough to run the jobs for real. */
function memory() {
  const db = {
    events: [] as Ev[],
    searches: [] as Se[],
    daily: new Map<string, Record<string, any>>(),
    searchDaily: new Map<string, Record<string, any>>(),
    rolled: new Map<string, Date>(),
    n: 0,
  }
  const inDay = (d: Date, w?: { gte?: Date; lt?: Date; lte?: Date } | Date) => {
    if (w instanceof Date) return d.getTime() === w.getTime()
    return (!w?.gte || d >= w.gte) && (!w?.lt || d < w.lt) && (!w?.lte || d <= w.lte)
  }
  const p: Record<string, any> = {
    usageRollup: {
      findFirst: async () => {
        const days = [...db.rolled.keys()].sort()
        return days.length ? { day: dayToDate(days[days.length - 1]) } : null
      },
      upsert: async ({ create }: any) => void db.rolled.set(create.day.toISOString().slice(0, 10), new Date()),
    },
    usageEvent: {
      findFirst: async () => [...db.events].sort((a, b) => +a.createdAt - +b.createdAt)[0] ?? null,
      findMany: async ({ where, take }: any) =>
        db.events.filter((e) => inDay(e.createdAt, where.createdAt)).sort((a, b) => +a.createdAt - +b.createdAt).slice(0, take).map((e) => ({ id: e.id })),
      deleteMany: async ({ where }: any) => {
        const before = db.events.length
        const ids = new Set<string>(where.id.in) // a Set keeps this linear, not events x ids
        db.events = db.events.filter((e) => !ids.has(e.id))
        return { count: before - db.events.length }
      },
    },
    usageSearch: {
      findFirst: async () => [...db.searches].sort((a, b) => +a.day - +b.day)[0] ?? null,
      findMany: async ({ where, take }: any) => db.searches.filter((s) => inDay(s.day, where.day)).slice(0, take).map((s) => ({ id: s.id })),
      deleteMany: async ({ where }: any) => {
        const before = db.searches.length
        const ids = new Set<string>(where.id.in)
        db.searches = db.searches.filter((s) => !ids.has(s.id))
        return { count: before - db.searches.length }
      },
      groupBy: async ({ where }: any) => {
        const rows = db.searches.filter((s) => inDay(s.day, where.day) && (where.resultCount === undefined || s.resultCount === where.resultCount))
        const byArea = new Map<string | null, number>()
        for (const r of rows) byArea.set(r.areaId, (byArea.get(r.areaId) ?? 0) + 1)
        return [...byArea].map(([areaId, n]) => ({ areaId, _count: { _all: n } }))
      },
    },
    usageDaily: {
      deleteMany: async ({ where }: any) => {
        for (const [k, v] of db.daily) if (v.day.getTime() === where.day.getTime()) db.daily.delete(k)
      },
      createMany: async ({ data }: any) => {
        for (const r of data) {
          if (db.daily.has(r.id)) throw new Error('duplicate key')
          db.daily.set(r.id, r)
        }
      },
    },
    usageSearchDaily: {
      deleteMany: async ({ where }: any) => {
        for (const [k, v] of db.searchDaily) if (v.day.getTime() === where.day.getTime()) db.searchDaily.delete(k)
      },
      createMany: async ({ data }: any) => {
        for (const r of data) {
          if (db.searchDaily.has(r.id)) throw new Error('duplicate key')
          db.searchDaily.set(r.id, r)
        }
      },
    },
    // The one raw query the rollup makes: totals of raw events in [start, end).
    $queryRaw: async (_s: TemplateStringsArray, start: Date, end: Date) => {
      const groups = new Map<string, { areaId: string | null; kind: string; placeId: string | null; count: number; installs: Set<string> }>()
      for (const e of db.events.filter((e) => e.createdAt >= start && e.createdAt < end)) {
        const k = `${e.areaId}|${e.kind}|${e.placeId}`
        const g = groups.get(k) ?? { areaId: e.areaId, kind: e.kind, placeId: e.placeId, count: 0, installs: new Set() }
        g.count++
        g.installs.add(e.installId)
        groups.set(k, g)
      }
      return [...groups.values()].map((g) => ({ areaId: g.areaId, kind: g.kind, placeId: g.placeId, count: g.count, uniques: g.installs.size }))
    },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(p),
  }
  const ev = (iso: string, o: Partial<Ev> = {}) =>
    db.events.push({ id: `e${++db.n}`, kind: 'CALL', installId: A, placeId: 'p1', areaId: 'faqous', createdAt: new Date(iso), ...o })
  const se = (day: string, o: Partial<Se> = {}) =>
    db.searches.push({ id: `s${++db.n}`, words: 'panadol', resultCount: 1, areaId: 'faqous', day: dayToDate(day), ...o })
  return { db, p, ev, se }
}

describe('usage-rollup job', () => {
  it('rolls yesterday up into daily totals, with distinct installs', async () => {
    const m = memory()
    m.ev('2027-02-28T08:00:00Z', { installId: A })
    m.ev('2027-02-28T09:00:00Z', { installId: A })
    m.ev('2027-02-28T09:30:00Z', { installId: B })
    m.ev('2027-02-28T10:00:00Z', { installId: B, kind: 'APP_OPEN', placeId: null })
    m.se('2027-02-28', { resultCount: 0 })
    m.se('2027-02-28')
    const rolled = await new UsageRollupJob({} as never, m.p as never).work(NOW)
    expect(rolled).toBe(1)
    expect(m.db.daily.get(dailyKey('2027-02-28', 'faqous', 'CALL' as never, 'p1'))).toMatchObject({ count: 3, uniqueInstalls: 2 })
    expect(m.db.daily.get(dailyKey('2027-02-28', 'faqous', 'APP_OPEN' as never, null))).toMatchObject({ count: 1, uniqueInstalls: 1, placeId: null })
    expect(m.db.searchDaily.get('2027-02-28|faqous')).toMatchObject({ searches: 2, zeroResults: 1 })
    expect([...m.db.rolled.keys()]).toEqual(['2027-02-28'])
  })

  it('stores no install id and no search words in the totals', async () => {
    const m = memory()
    m.ev('2027-02-28T08:00:00Z')
    m.se('2027-02-28', { words: 'secret words' })
    await new UsageRollupJob({} as never, m.p as never).work(NOW)
    const json = JSON.stringify([...m.db.daily.values(), ...m.db.searchDaily.values()])
    expect(json).not.toContain(A)
    expect(json).not.toContain('installId')
    expect(json).not.toContain('secret words')
  })

  it('does not roll today up, and puts a late-evening UTC event on the right Cairo day', async () => {
    const m = memory()
    m.ev('2027-02-28T22:30:00Z') // 00:30 on 1 March in Cairo: today
    m.ev('2027-02-28T21:30:00Z') // 23:30 on 28 February: yesterday
    await new UsageRollupJob({} as never, m.p as never).work(NOW)
    expect(m.db.daily.get(dailyKey('2027-02-28', 'faqous', 'CALL' as never, 'p1'))).toMatchObject({ count: 1 })
    expect([...m.db.rolled.keys()]).toEqual(['2027-02-28'])
  })

  it('is idempotent: running again changes nothing', async () => {
    const m = memory()
    m.ev('2027-02-28T08:00:00Z')
    m.se('2027-02-28')
    const job = new UsageRollupJob({} as never, m.p as never)
    await job.work(NOW)
    const snapshot = JSON.stringify([[...m.db.daily], [...m.db.searchDaily], [...m.db.rolled.keys()]])
    expect(await job.work(NOW)).toBe(0)
    expect(JSON.stringify([[...m.db.daily], [...m.db.searchDaily], [...m.db.rolled.keys()]])).toBe(snapshot)
  })

  it('replaces a day, never adds to it, if the same day is rolled twice (two instances)', async () => {
    const m = memory()
    m.ev('2027-02-28T08:00:00Z')
    const { rollUpDay } = await import('../usage/usage-rollup')
    await rollUpDay(m.p as never, '2027-02-28')
    await rollUpDay(m.p as never, '2027-02-28')
    expect(m.db.daily.get(dailyKey('2027-02-28', 'faqous', 'CALL' as never, 'p1'))).toMatchObject({ count: 1 })
    expect(m.db.daily.size).toBe(1)
  })

  it('catches up every missed day, in order, empty days included', async () => {
    const m = memory()
    m.ev('2027-02-24T08:00:00Z')
    m.ev('2027-02-27T08:00:00Z')
    m.se('2027-02-25')
    const job = new UsageRollupJob({} as never, m.p as never)
    expect(await job.work(NOW)).toBe(5) // 24, 25, 26, 27, 28
    expect([...m.db.rolled.keys()].sort()).toEqual(['2027-02-24', '2027-02-25', '2027-02-26', '2027-02-27', '2027-02-28'])
    expect(m.db.daily.size).toBe(2)
    expect(m.db.searchDaily.size).toBe(1)
    // A day later it only does the new day.
    m.ev('2027-03-01T08:00:00Z')
    expect(await job.work(new Date('2027-03-02T10:00:00Z'))).toBe(1)
  })

  it('continues from the last finished day after a gap', async () => {
    const m = memory()
    m.db.rolled.set('2027-02-20', new Date())
    m.ev('2027-02-22T08:00:00Z')
    expect(await new UsageRollupJob({} as never, m.p as never).work(NOW)).toBe(8) // 21..28
    expect(m.db.daily.get(dailyKey('2027-02-22', 'faqous', 'CALL' as never, 'p1'))).toBeDefined()
  })

  it('does nothing with no data at all', async () => {
    expect(await new UsageRollupJob({} as never, memory().p as never).work(NOW)).toBe(0)
  })

  it('rolls the 23-hour and 25-hour days whole', async () => {
    const m = memory()
    // 30 April 2027 (summer time starts at midnight): 22:00Z on the 29th to 21:00Z on the 30th.
    m.ev('2027-04-29T22:00:00Z')
    m.ev('2027-04-30T20:59:59Z')
    m.ev('2027-04-30T21:00:00Z') // 1 May
    // 28 October 2027 (summer time ends): 21:00Z on the 27th to 22:00Z on the 28th.
    m.ev('2027-10-27T21:00:00Z')
    m.ev('2027-10-28T21:59:59Z')
    m.ev('2027-10-28T22:00:00Z') // 29 October
    const job = new UsageRollupJob({} as never, m.p as never)
    await job.work(new Date('2027-11-05T10:00:00Z')) // catches up at most 100 days a run
    await job.work(new Date('2027-11-05T10:00:00Z'))
    const count = (day: string) => m.db.daily.get(dailyKey(day, 'faqous', 'CALL' as never, 'p1'))?.count
    expect(count('2027-04-30')).toBe(2)
    expect(count('2027-05-01')).toBe(1)
    expect(count('2027-10-28')).toBe(2)
    expect(count('2027-10-29')).toBe(1)
  })

  it('is scheduled in Cairo time, before retention', () => {
    const rollup = Reflect.getMetadata(SCHEDULE_CRON_OPTIONS, UsageRollupJob.prototype.tick)
    const retention = Reflect.getMetadata(SCHEDULE_CRON_OPTIONS, UsageRetentionJob.prototype.tick)
    expect(rollup).toMatchObject({ timeZone: 'Africa/Cairo', name: 'usage-rollup' })
    expect(retention).toMatchObject({ timeZone: 'Africa/Cairo', name: 'usage-retention' })
    const hour = (c: { cronTime: string }) => Number(c.cronTime.split(' ')[1]) * 60 + Number(c.cronTime.split(' ')[0])
    expect(hour(rollup)).toBeLessThan(hour(retention))
  })

  it('honours JOBS=off', async () => {
    process.env.JOBS = 'off'
    try {
      const m = memory()
      m.ev('2027-02-28T08:00:00Z')
      const prisma = { ...m.p, $queryRaw: jest.fn(), jobRun: { create: jest.fn(), update: jest.fn() } }
      const job = new UsageRollupJob(new JobRunner(prisma as never), m.p as never)
      await job.tick()
      expect(m.db.rolled.size).toBe(0)
      expect(prisma.jobRun.create).not.toHaveBeenCalled()
    } finally {
      delete process.env.JOBS
    }
  })
})

describe('usage-retention job', () => {
  const old = (days: number) => addDays('2027-03-01', -days) + 'T08:00:00Z'

  it('deletes raw events and searches older than 90 days once rolled up, keeps the rest and the totals', async () => {
    const m = memory()
    m.ev(old(120))
    m.ev(old(91))
    m.ev(old(90)) // exactly 90 days back: kept
    m.ev(old(5))
    m.se(addDays('2027-03-01', -120))
    m.se(addDays('2027-03-01', -91))
    m.se(addDays('2027-03-01', -90))
    await new UsageRollupJob({} as never, m.p as never).work(NOW)
    const totals = m.db.daily.size
    expect(totals).toBeGreaterThan(0)
    const deleted = await new UsageRetentionJob({} as never, m.p as never).work(NOW)
    expect(deleted).toBe(4)
    expect(m.db.events.map((e) => e.createdAt.toISOString())).toEqual([`${old(90).slice(0, 10)}T08:00:00.000Z`, `${old(5).slice(0, 10)}T08:00:00.000Z`])
    expect(m.db.searches).toHaveLength(1)
    expect(m.db.daily.size).toBe(totals) // permanent totals are never deleted
  })

  it('keeps whole Cairo days: the cutoff is a Cairo midnight, not now minus 90 times 24 hours', async () => {
    const m = memory()
    const firstKept = addDays('2027-03-01', -USAGE_RETENTION_DAYS)
    const { start } = cairoDayRange(firstKept)
    m.ev(new Date(+start - 1).toISOString()) // last millisecond of the day before: goes
    m.ev(start.toISOString()) // first instant of the first kept day: stays
    await new UsageRollupJob({} as never, m.p as never).work(NOW)
    await new UsageRetentionJob({} as never, m.p as never).work(NOW)
    expect(m.db.events).toHaveLength(1)
    expect(m.db.events[0].createdAt.toISOString()).toBe(start.toISOString())
  })

  it('never deletes anything before a rollup has finished', async () => {
    const m = memory()
    m.ev(old(200))
    m.se(addDays('2027-03-01', -200))
    expect(await new UsageRetentionJob({} as never, m.p as never).work(NOW)).toBe(0)
    expect(m.db.events).toHaveLength(1)
    expect(m.db.searches).toHaveLength(1)
  })

  it('never outruns the rollup: a day without a marker keeps its raw rows, however old', async () => {
    const m = memory()
    m.ev(old(200)) // 2026-08-14
    m.ev(old(150))
    m.se(addDays('2027-03-01', -150))
    // The rollup got as far as 160 days ago, then stopped (a failure, or JOBS=off).
    for (let d = addDays('2027-03-01', -200); d <= addDays('2027-03-01', -160); d = addDays(d, 1)) m.db.rolled.set(d, new Date())
    const deleted = await new UsageRetentionJob({} as never, m.p as never).work(NOW)
    expect(deleted).toBe(1) // only the 200-day-old event
    expect(m.db.events.map((e) => e.id)).toEqual(['e2'])
    expect(m.db.searches).toHaveLength(1) // day 150 is not rolled up: kept
  })

  it('deletes in batches and is idempotent', async () => {
    const m = memory()
    for (let i = 0; i < 12_001; i++) m.db.events.push({ id: `x${i}`, kind: 'CALL', installId: A, placeId: null, areaId: null, createdAt: new Date(old(100)) })
    m.db.rolled.set(addDays('2027-03-01', -1), new Date())
    const findMany = jest.spyOn(m.p.usageEvent, 'findMany')
    const job = new UsageRetentionJob({} as never, m.p as never)
    expect(await job.work(NOW)).toBe(12_001)
    expect(findMany.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(findMany.mock.calls.every((c: any[]) => c[0].take === 5000)).toBe(true)
    expect(await job.work(NOW)).toBe(0)
  })
})
