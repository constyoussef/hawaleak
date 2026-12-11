import 'reflect-metadata'
import { ExecutionContext, ValidationPipe } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { FAQOUS_AREA, fakeAreaService } from '../area/testing'
import { PermissionGuard } from '../auth/permission.guard'
import { addDays, cairoDay, cairoDayRange, cairoDayStart, dayToDate, isDay } from './cairo-day'
import { UsageEventsDto, UsageSearchDto } from './dto/usage.dto'
import { searchWords } from './search-text'
import { USAGE_EVENTS_LIMIT, USAGE_SEARCH_LIMIT, UsageController } from './usage.controller'
import { UsageSummaryService } from './usage-summary.service'
import { UsageService } from './usage.service'

const INSTALL = '3b0c9f6e-1d2a-4c55-9a77-0b6f2f1d9e11'
const NOW = new Date('2027-03-01T10:00:00Z')

describe('Cairo days (ADR-049: totals are per Cairo day)', () => {
  it('a day starts at Cairo midnight: 22:00Z in winter', () => {
    expect(cairoDay(new Date('2027-01-14T21:59:59Z'))).toBe('2027-01-14')
    expect(cairoDay(new Date('2027-01-14T22:00:00Z'))).toBe('2027-01-15')
    expect(cairoDayStart('2027-01-15').toISOString()).toBe('2027-01-14T22:00:00.000Z')
  })

  it('summer time: the day starts at 21:00Z, and the day summer time starts is 23 hours', () => {
    expect(cairoDayStart('2027-07-10').toISOString()).toBe('2027-07-09T21:00:00.000Z')
    const { start, end } = cairoDayRange('2027-04-30') // clocks go forward at midnight, last Friday of April
    expect(start.toISOString()).toBe('2027-04-29T22:00:00.000Z')
    expect(end.toISOString()).toBe('2027-04-30T21:00:00.000Z')
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(23)
  })

  it('the day summer time ends is 25 hours', () => {
    const { start, end } = cairoDayRange('2027-10-28') // clocks go back at midnight, last Thursday of October
    expect(start.toISOString()).toBe('2027-10-27T21:00:00.000Z')
    expect(end.toISOString()).toBe('2027-10-28T22:00:00.000Z')
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(25)
  })

  it('days tile the time line with no gap or overlap, across both changes', () => {
    for (let d = '2027-04-26'; d < '2027-05-04'; d = addDays(d, 1)) {
      expect(cairoDayRange(d).end.getTime()).toBe(cairoDayRange(addDays(d, 1)).start.getTime())
    }
    for (let d = '2027-10-25'; d < '2027-11-02'; d = addDays(d, 1)) {
      expect(cairoDayRange(d).end.getTime()).toBe(cairoDayRange(addDays(d, 1)).start.getTime())
    }
    // Every instant belongs to exactly the day whose range holds it.
    for (const iso of ['2027-04-29T21:59:59Z', '2027-04-29T22:00:00Z', '2027-10-27T20:59:59Z', '2027-10-27T21:30:00Z', '2027-10-28T21:59:59Z']) {
      const at = new Date(iso)
      const r = cairoDayRange(cairoDay(at))
      expect(at >= r.start && at < r.end).toBe(true)
    }
  })

  it('stores a day as a date-only value', () => {
    expect(dayToDate('2027-03-01').toISOString()).toBe('2027-03-01T00:00:00.000Z')
    expect(isDay('2027-02-30')).toBe(false)
    expect(isDay('2027-02-28')).toBe(true)
    expect(isDay('yesterday')).toBe(false)
  })
})

describe('searchWords', () => {
  it('normalizes: lowercase, Arabic letter forms, punctuation to spaces', () => {
    expect(searchWords('  Panadol   Extra!! ')).toBe('panadol extra')
    expect(searchWords('أدوية الصيدلية')).toBe('ادويه الصيدليه')
  })

  it('removes digit runs of 6 or more, Western and Arabic-Indic', () => {
    expect(searchWords('دكتور 01012345678')).toBe('دكتور')
    expect(searchWords('دكتور ٠١٠١٢٣٤٥٦٧٨')).toBe('دكتور')
    expect(searchWords('call 123456 now')).toBe('call now')
    expect(searchWords('panadol 500')).toBe('panadol 500')
    expect(searchWords('panadol 12345')).toBe('panadol 12345')
    expect(searchWords('x ۰۱۰۱۲۳۴۵۶۷۸ y')).toBe('x y') // Persian digits
    expect(searchWords('x ０１０１２３４５６７８ y')).toBe('x y') // full-width digits
  })

  it('also removes a number split by spaces or dashes', () => {
    expect(searchWords('010 1234 5678')).toBe('')
    expect(searchWords('010-1234-5678 صيدلية')).toBe('صيدليه')
    expect(searchWords('+20 10 1234 5678')).toBe('')
  })

  it('caps at 60 characters, without a trailing space', () => {
    const out = searchWords('a'.repeat(30) + ' ' + 'b'.repeat(40))
    expect(out.length).toBeLessThanOrEqual(60)
    expect(out).toBe(out.trim())
    expect(searchWords('x'.repeat(200))).toHaveLength(60)
  })

  it('is empty when nothing is left', () => {
    expect(searchWords('')).toBe('')
    expect(searchWords('   ')).toBe('')
    expect(searchWords('!!! ???')).toBe('')
    expect(searchWords('0101234567')).toBe('')
  })
})

describe('request DTOs (the global ValidationPipe: whitelist + transform)', () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true })
  const run = (type: new () => object, value: unknown) =>
    pipe.transform(value, { type: 'body', metatype: type, data: '' })

  it('strips an installId sent with a search: it never reaches the service', async () => {
    const out = (await run(UsageSearchDto, { query: 'panadol', resultCount: 3, installId: INSTALL })) as Record<string, unknown>
    expect(out).toEqual({ query: 'panadol', resultCount: 3 })
    expect('installId' in out).toBe(false)
  })

  it('takes at most 50 events, and needs a UUID install id', async () => {
    const ok = Array.from({ length: 50 }, () => ({ kind: 'APP_OPEN' }))
    await expect(run(UsageEventsDto, { installId: INSTALL, events: ok })).resolves.toBeDefined()
    await expect(run(UsageEventsDto, { installId: INSTALL, events: [...ok, { kind: 'APP_OPEN' }] })).rejects.toThrow()
    await expect(run(UsageEventsDto, { installId: 'not-a-uuid', events: [] })).rejects.toThrow()
    await expect(run(UsageEventsDto, { events: [] })).rejects.toThrow()
  })

  it('does not reject a batch for one bad item', async () => {
    await expect(
      run(UsageEventsDto, { installId: INSTALL, events: [{ kind: 'NOPE' }, 7, null, { kind: 'CALL' }] }),
    ).resolves.toBeDefined()
  })

  it('refuses a negative or non-integer result count', async () => {
    await expect(run(UsageSearchDto, { query: 'a', resultCount: -1 })).rejects.toThrow()
    await expect(run(UsageSearchDto, { query: 'a', resultCount: 1.5 })).rejects.toThrow()
  })
})

function fakePrisma() {
  return {
    place: { findMany: jest.fn().mockResolvedValue([]) },
    usageEvent: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
    usageSearch: { create: jest.fn().mockResolvedValue({}) },
  }
}
const publishedPlace = (id: string, areaId = FAQOUS_AREA.id) => ({ id, areaId })

describe('UsageService.recordEvents', () => {
  it('stores valid events with the place\'s own area, never the client\'s', async () => {
    const p = fakePrisma()
    p.place.findMany.mockResolvedValue([publishedPlace('p1')])
    const svc = new UsageService(p as never, fakeAreaService() as never)
    await svc.recordEvents(INSTALL, [
      { kind: 'CALL', placeId: 'p1', areaId: 'some-other-area' },
      { kind: 'APP_OPEN', areaId: FAQOUS_AREA.id },
    ])
    expect(p.usageEvent.createMany).toHaveBeenCalledWith({
      data: [
        { kind: 'CALL', installId: INSTALL, placeId: 'p1', areaId: FAQOUS_AREA.id },
        { kind: 'APP_OPEN', installId: INSTALL, placeId: null, areaId: FAQOUS_AREA.id },
      ],
    })
  })

  it('a partly bad batch keeps the good events and drops the rest silently', async () => {
    const p = fakePrisma()
    p.place.findMany.mockResolvedValue([publishedPlace('good')])
    const svc = new UsageService(p as never, fakeAreaService() as never)
    await expect(
      svc.recordEvents(INSTALL, [
        { kind: 'NOPE', placeId: 'good' }, // unknown kind
        { kind: 'CALL' }, // needs a place
        { kind: 'WHATSAPP', placeId: 'unknown-or-unpublished' }, // no such published place
        { kind: 'PLACE_VIEW', placeId: 42 }, // not a string
        'junk',
        null,
        { kind: 'PLACE_VIEW', placeId: 'good' },
        { kind: 'DIRECTIONS', placeId: 'good' },
      ]),
    ).resolves.toBeUndefined()
    expect(p.usageEvent.createMany.mock.calls[0][0].data).toEqual([
      { kind: 'PLACE_VIEW', installId: INSTALL, placeId: 'good', areaId: FAQOUS_AREA.id },
      { kind: 'DIRECTIONS', installId: INSTALL, placeId: 'good', areaId: FAQOUS_AREA.id },
    ])
  })

  it('only places a visitor may see count: the lookup uses the public filter, in one query', async () => {
    const p = fakePrisma()
    const svc = new UsageService(p as never, fakeAreaService() as never)
    await svc.recordEvents(INSTALL, [
      { kind: 'CALL', placeId: 'a' },
      { kind: 'CALL', placeId: 'a' },
      { kind: 'CALL', placeId: 'b' },
    ])
    expect(p.place.findMany).toHaveBeenCalledTimes(1)
    const where = p.place.findMany.mock.calls[0][0].where
    expect(where.id).toEqual({ in: ['a', 'b'] })
    expect(where.area).toEqual({ status: 'LIVE' })
    expect(where.branchStatus).toBeDefined()
    expect(p.usageEvent.createMany).not.toHaveBeenCalled() // none published: nothing stored
  })

  it('APP_OPEN ignores a place and an unknown area', async () => {
    const p = fakePrisma()
    const svc = new UsageService(p as never, fakeAreaService() as never)
    await svc.recordEvents(INSTALL, [{ kind: 'APP_OPEN', placeId: 'p1', areaId: 'nope' }, { kind: 'APP_OPEN' }])
    expect(p.place.findMany).not.toHaveBeenCalled()
    expect(p.usageEvent.createMany.mock.calls[0][0].data).toEqual([
      { kind: 'APP_OPEN', installId: INSTALL, placeId: null, areaId: null },
      { kind: 'APP_OPEN', installId: INSTALL, placeId: null, areaId: null },
    ])
  })

  it('never throws and logs no install ID or message when the database fails', async () => {
    const p = fakePrisma()
    p.usageEvent.createMany.mockRejectedValue(Object.assign(new Error(`Invalid installId ${INSTALL}`), { code: 'P2002' }))
    const svc = new UsageService(p as never, fakeAreaService() as never)
    const warn = jest.spyOn((svc as unknown as { log: { warn: (m: string) => void } }).log, 'warn').mockImplementation()
    await expect(svc.recordEvents(INSTALL, [{ kind: 'APP_OPEN' }])).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
    const logged = String(warn.mock.calls[0][0])
    expect(logged).not.toContain(INSTALL)
    expect(logged).toContain('P2002')
  })
})

describe('UsageService.recordSearch', () => {
  it('stores the words, the count, the area and the Cairo date, and nothing that links to a phone', async () => {
    const p = fakePrisma()
    const svc = new UsageService(p as never, fakeAreaService() as never)
    // 23:30 UTC on 28 Feb is already 1 March in Cairo.
    await svc.recordSearch({ query: ' Panadol  ٠١٠١٢٣٤٥٦٧٨ ', resultCount: 0, areaId: FAQOUS_AREA.id }, new Date('2027-02-28T23:30:00Z'))
    const { data } = p.usageSearch.create.mock.calls[0][0]
    expect(Object.keys(data).sort()).toEqual(['areaId', 'day', 'id', 'resultCount', 'words'])
    expect(data).toMatchObject({ words: 'panadol', resultCount: 0, areaId: FAQOUS_AREA.id })
    expect(data.day.toISOString()).toBe('2027-03-01T00:00:00.000Z')
    expect(data.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) // uuid v4
  })

  it('does not take an install id even if one is passed in the object', async () => {
    const p = fakePrisma()
    const svc = new UsageService(p as never, fakeAreaService() as never)
    await svc.recordSearch({ query: 'x ray', resultCount: 2, installId: INSTALL } as never)
    const json = JSON.stringify(p.usageSearch.create.mock.calls[0][0])
    expect(json).not.toContain(INSTALL)
    expect(json).not.toContain('installId')
  })

  it('drops an empty search, and a number-only one', async () => {
    const p = fakePrisma()
    const svc = new UsageService(p as never, fakeAreaService() as never)
    await svc.recordSearch({ query: '   ', resultCount: 0 })
    await svc.recordSearch({ query: '01012345678', resultCount: 0 })
    expect(p.usageSearch.create).not.toHaveBeenCalled()
  })

  it('an unknown area is stored as no area', async () => {
    const p = fakePrisma()
    const svc = new UsageService(p as never, fakeAreaService() as never)
    await svc.recordSearch({ query: 'dentist', resultCount: 1, areaId: 'nope' })
    expect(p.usageSearch.create.mock.calls[0][0].data.areaId).toBeNull()
  })

  it('never throws, and logs nothing of the search', async () => {
    const p = fakePrisma()
    p.usageSearch.create.mockRejectedValue(new Error('failed on words "panadol"'))
    const svc = new UsageService(p as never, fakeAreaService() as never)
    const warn = jest.spyOn((svc as unknown as { log: { warn: (m: string) => void } }).log, 'warn').mockImplementation()
    await expect(svc.recordSearch({ query: 'panadol', resultCount: 1 })).resolves.toBeUndefined()
    expect(String(warn.mock.calls[0][0])).not.toContain('panadol')
  })
})

describe('UsageController', () => {
  const user = (role: UserRole) => ({ user: { sub: 'u1', role } })
  function setup() {
    const usage = { recordEvents: jest.fn().mockResolvedValue(undefined), recordSearch: jest.fn().mockResolvedValue(undefined) }
    const summary = { summary: jest.fn() }
    return { usage, summary, ctrl: new UsageController(usage as never, summary as never) }
  }
  const events = { installId: INSTALL, events: [{ kind: 'APP_OPEN' }] }
  const search = { query: 'panadol', resultCount: 1 }

  it('answers with nothing (204) and stores for an anonymous phone and a plain signed-in user', async () => {
    const { usage, ctrl } = setup()
    expect(await ctrl.events(events as never, {})).toBeUndefined()
    expect(await ctrl.events(events as never, user(UserRole.USER))).toBeUndefined()
    expect(await ctrl.searches(search as never, {})).toBeUndefined()
    expect(usage.recordEvents).toHaveBeenCalledTimes(2)
    expect(usage.recordSearch).toHaveBeenCalledTimes(1)
    expect(Reflect.getMetadata('__httpCode__', UsageController.prototype.events)).toBe(204)
    expect(Reflect.getMetadata('__httpCode__', UsageController.prototype.searches)).toBe(204)
  })

  it.each([UserRole.ADMIN, UserRole.DATA_ENTRY, UserRole.PLACE_OWNER])('stores nothing for %s, and still answers 204', async (role) => {
    const { usage, ctrl } = setup()
    expect(await ctrl.events(events as never, user(role))).toBeUndefined()
    expect(await ctrl.searches(search as never, user(role))).toBeUndefined()
    expect(usage.recordEvents).not.toHaveBeenCalled()
    expect(usage.recordSearch).not.toHaveBeenCalled()
  })

  it('passes a search on with only query, count and area', async () => {
    const { usage, ctrl } = setup()
    await ctrl.searches({ ...search, areaId: 'a', installId: INSTALL } as never, {})
    expect(usage.recordSearch).toHaveBeenCalledWith({ query: 'panadol', resultCount: 1, areaId: 'a' })
  })

  it('is throttled per IP at 120/min (loose for many phones behind one carrier IP), throttler first', () => {
    for (const [handler, limit] of [
      [UsageController.prototype.events, USAGE_EVENTS_LIMIT],
      [UsageController.prototype.searches, USAGE_SEARCH_LIMIT],
    ] as const) {
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(limit.default.limit)
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(limit.default.ttl)
      expect(limit.default.limit).toBe(120)
      const guards = (Reflect.getMetadata(GUARDS_METADATA, handler) as { name: string }[]).map((g) => g.name)
      expect(guards).toEqual(['ThrottlerGuard', 'OptionalJwtAuthGuard'])
    }
  })

  it('the summary needs the usage.view permission, from the admin app, ADMIN only', () => {
    const handler = UsageController.prototype.getSummary
    const guard = new PermissionGuard(new Reflector())
    const ctx = (u?: object) =>
      ({
        getHandler: () => handler,
        getClass: () => UsageController,
        switchToHttp: () => ({ getRequest: () => ({ user: u }) }),
      }) as unknown as ExecutionContext
    expect(guard.canActivate(ctx(undefined))).toBe(false)
    expect(guard.canActivate(ctx({ role: UserRole.USER, aud: 'app' }))).toBe(false)
    expect(guard.canActivate(ctx({ role: UserRole.PLACE_OWNER, aud: 'app' }))).toBe(false)
    expect(guard.canActivate(ctx({ role: UserRole.DATA_ENTRY, aud: 'admin' }))).toBe(false)
    expect(() => guard.canActivate(ctx({ role: UserRole.ADMIN, aud: 'app' }))).toThrow()
    expect(guard.canActivate(ctx({ role: UserRole.ADMIN, aud: 'admin' }))).toBe(true)
  })
})

describe('UsageSummaryService', () => {
  function fake(over: Record<string, unknown> = {}) {
    const p: Record<string, any> = {
      usageRollup: { findFirst: jest.fn().mockResolvedValue({ day: dayToDate('2027-02-28') }) },
      usageDaily: {
        groupBy: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      usageSearchDaily: { groupBy: jest.fn().mockResolvedValue([]) },
      usageEvent: { findFirst: jest.fn().mockResolvedValue({ createdAt: new Date('2027-01-01T10:00:00Z') }) },
      usageSearch: { groupBy: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null) },
      place: { findMany: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn().mockResolvedValue([]),
      ...over,
    }
    return { p, svc: new UsageSummaryService(p as never) }
  }
  /** Answers the raw SQL by what it asks for: distinct installs, or per-day rows. */
  const raw = (installs: number, rows: unknown[] = [], daily: unknown[] = []) => async (strings: TemplateStringsArray) =>
    {
    const sql = String(strings.join('?'))
    if (!sql.includes('COUNT(DISTINCT')) return rows
    return sql.includes('GROUP BY') ? daily : [{ n: installs }]
  }
  /** Search groups: by day, or by words. */
  const searchGroups = (byWords: unknown[]) => async (a: { by: string[] }) => (a.by.includes('words') ? byWords : [])

  it('validates and caps the range', async () => {
    const { svc } = fake()
    await expect(svc.summary({ from: 'x' }, NOW)).rejects.toThrow('days')
    await expect(svc.summary({ from: '2027-02-30', to: '2027-03-01' }, NOW)).rejects.toThrow('days')
    await expect(svc.summary({ from: '2027-03-02', to: '2027-03-01' }, NOW)).rejects.toThrow('after')
    await expect(svc.summary({ from: '2027-01-01', to: '2027-03-02' }, NOW)).rejects.toThrow('future')
    await expect(svc.summary({ from: '2025-01-01', to: '2027-03-01' }, NOW)).rejects.toThrow('at most 366')
    await expect(svc.summary({ from: '2026-03-02', to: '2027-03-01' }, NOW)).resolves.toBeDefined() // exactly 365 days
  })

  it('defaults to the last 30 Cairo days, one entry per day with every kind', async () => {
    const { svc } = fake()
    const out = await svc.summary({}, NOW)
    expect(out.to).toBe('2027-03-01')
    expect(out.from).toBe('2027-01-31')
    expect(out.days).toHaveLength(30)
    expect(Object.keys(out.days[0].counts).sort()).toEqual(['APP_OPEN', 'CALL', 'DIRECTIONS', 'PLACE_VIEW', 'WHATSAPP'])
  })

  it('adds finished days from the totals and the days since from the raw rows', async () => {
    const { p, svc } = fake()
    p.usageDaily.groupBy.mockImplementation(async (a: { by: string[] }) =>
      a.by.includes('day') ? [{ day: dayToDate('2027-02-28'), kind: 'CALL', _sum: { count: 4 } }] : [{ placeId: 'p1', kind: 'CALL', _sum: { count: 4 } }],
    )
    p.usageSearchDaily.groupBy.mockResolvedValue([{ day: dayToDate('2027-02-28'), _sum: { searches: 9, zeroResults: 2 } }])
    p.$queryRaw.mockImplementation(raw(7, [{ day: dayToDate('2027-03-01'), kind: 'CALL', placeId: 'p1', count: 3 }]))
    p.place.findMany.mockResolvedValue([{ id: 'p1', name: 'Pharmacy', nameAr: 'صيدلية' }])
    const out = await svc.summary({ from: '2027-02-27', to: '2027-03-01' }, NOW)
    const byDay = Object.fromEntries(out.days.map((d) => [d.day, d]))
    expect(byDay['2027-02-28'].counts.CALL).toBe(4)
    expect(byDay['2027-02-28']).toMatchObject({ searches: 9, zeroResultSearches: 2 })
    expect(byDay['2027-03-01'].counts.CALL).toBe(3)
    expect(out.topPlaces.CALL).toEqual([{ placeId: 'p1', name: 'Pharmacy', nameAr: 'صيدلية', count: 7 }])
    expect(out.uniqueInstalls).toMatchObject({ count: 7, from: '2027-02-27', to: '2027-03-01', partial: false })
  })

  it('adds PLACE_VIEW to the top places', async () => {
    const { p, svc } = fake()
    p.usageDaily.groupBy.mockImplementation(async (a: { by: string[] }) =>
      a.by.includes('day') ? [] : [{ placeId: 'p1', kind: 'PLACE_VIEW', _sum: { count: 8 } }],
    )
    p.place.findMany.mockResolvedValue([{ id: 'p1', name: 'Pharmacy', nameAr: null }])
    const out = await svc.summary({ from: '2027-02-27', to: '2027-03-01' }, NOW)
    expect(out.topPlaces.PLACE_VIEW).toEqual([{ placeId: 'p1', name: 'Pharmacy', nameAr: null, count: 8 }])
    expect(out.topPlaces.CALL).toEqual([])
    const kinds = p.usageDaily.groupBy.mock.calls.find((c: any[]) => c[0].by.includes('placeId'))[0].where.kind.in
    expect(kinds).toContain('PLACE_VIEW')
  })

  it('counts distinct phones per day, and leaves days older than raw retention null', async () => {
    const { p, svc } = fake()
    p.usageEvent.findFirst.mockResolvedValue({ createdAt: new Date('2027-02-28T10:00:00Z') })
    p.$queryRaw.mockImplementation(raw(4, [], [{ day: dayToDate('2027-03-01'), n: 4 }, { day: '2027-02-28', n: 2 }]))
    const out = await svc.summary({ from: '2027-02-26', to: '2027-03-01' }, NOW)
    const byDay = Object.fromEntries(out.days.map((d) => [d.day, d.uniqueInstalls]))
    expect(byDay).toEqual({ '2027-02-26': null, '2027-02-27': null, '2027-02-28': 2, '2027-03-01': 4 })
  })

  it('shows zero phones for a day inside raw retention with no events', async () => {
    const { p, svc } = fake()
    p.$queryRaw.mockImplementation(raw(0))
    const out = await svc.summary({ from: '2027-02-27', to: '2027-03-01' }, NOW)
    expect(out.days.map((d) => d.uniqueInstalls)).toEqual([0, 0, 0])
  })

  it('says so when unique installs cover only part of the range', async () => {
    const { p, svc } = fake()
    p.usageDaily.count.mockResolvedValue(12) // totals exist before the first raw event
    p.usageEvent.findFirst.mockResolvedValue({ createdAt: new Date('2027-02-10T10:00:00Z') })
    p.$queryRaw.mockImplementation(raw(5))
    const out = await svc.summary({ from: '2027-01-01', to: '2027-03-01' }, NOW)
    expect(out.uniqueInstalls).toMatchObject({ count: 5, from: '2027-02-10', to: '2027-03-01', partial: true })
    expect(out.uniqueInstalls.note).toContain('2027-02-10')
  })

  it('has no unique count (and says it is partial) when the raw events are gone', async () => {
    const { p, svc } = fake()
    p.usageEvent.findFirst.mockResolvedValue({ createdAt: new Date('2027-02-20T10:00:00Z') })
    p.usageDaily.count.mockResolvedValue(30)
    const out = await svc.summary({ from: '2027-01-01', to: '2027-02-10' }, NOW)
    expect(out.uniqueInstalls).toMatchObject({ count: null, from: null, to: null, partial: true })
  })

  it('only lists search terms used at least 3 times, even if the database returned fewer', async () => {
    const { p, svc } = fake()
    p.usageSearch.groupBy.mockImplementation(
      searchGroups([
        { words: 'panadol', _count: { words: 5 } },
        { words: 'rare medicine', _count: { words: 2 } },
        { words: 'one person', _count: { words: 1 } },
        { words: 'cough', _count: { words: 3 } },
      ]),
    )
    const out = await svc.summary({}, NOW)
    expect(out.minTermCount).toBe(3)
    expect(out.topSearches).toEqual([{ words: 'panadol', count: 5 }, { words: 'cough', count: 3 }])
    // The query itself asks the database for groups of 3 or more.
    const call = p.usageSearch.groupBy.mock.calls.find((c: any[]) => c[0].by.includes('words'))[0]
    expect(call.having).toEqual({ words: { _count: { gte: 3 } } })
    // Zero-result list: the same rule, on searches with no result.
    expect(p.usageSearch.groupBy.mock.calls.some((c: any[]) => c[0].by.includes('words') && c[0].where.resultCount === 0 && c[0].having)).toBe(true)
  })

  it('never puts an install id in the answer', async () => {
    const { p, svc } = fake()
    p.$queryRaw.mockImplementation(raw(1))
    expect(JSON.stringify(await svc.summary({}, NOW)).toLowerCase()).not.toContain('installid')
  })
})
