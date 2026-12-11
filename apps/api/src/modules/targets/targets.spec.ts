import 'reflect-metadata'
import { ExecutionContext, NotFoundException } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { Reflector } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import { FAQOUS_AREA, fakeAreaService } from '../area/testing'
import { PermissionGuard } from '../auth/permission.guard'
import { TargetsController } from './targets.controller'
import { TargetsService, cairoWeek } from './targets.service'

const NOW = new Date('2027-03-01T10:00:00Z')

function fakePrisma(over: Record<string, unknown> = {}) {
  return {
    place: {
      groupBy: jest.fn().mockImplementation(async ({ by }: { by: string[] }) =>
        by[0] === 'collectedById'
          ? [
              { collectedById: 'u1', _count: { _all: 4 } },
              { collectedById: 'u2', _count: { _all: 9 } },
              { collectedById: null, _count: { _all: 2 } },
            ]
          : [
              { type: 'PHARMACY', _count: { _all: 40 } },
              { type: 'CLINIC', _count: { _all: 30 } },
              { type: 'RESTAURANT', _count: { _all: 29 } },
              { type: null, _count: { _all: 1 } },
            ],
      ),
      count: jest.fn(),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'u1', email: 'mona.ali@hawaleak.test' },
        { id: 'u2', email: 'omar@hawaleak.test' },
      ]),
    },
    doctor: { count: jest.fn().mockResolvedValue(55) },
    placeChange: {
      count: jest.fn().mockResolvedValue(12),
      groupBy: jest.fn().mockResolvedValue([{ placeId: 'a' }, { placeId: 'b' }, { placeId: 'c' }]),
    },
    usageEvent: {
      groupBy: jest.fn().mockResolvedValue([
        { kind: 'CALL', _count: { _all: 30 } },
        { kind: 'WHATSAPP', _count: { _all: 10 } },
        { kind: 'DIRECTIONS', _count: { _all: 10 } },
      ]),
    },
    usageSearch: { count: jest.fn().mockResolvedValue(200) },
    $queryRaw: jest.fn().mockImplementation(async (strings: TemplateStringsArray) =>
      strings.join('?').includes('"Place"')
        ? [
            { day: '2027-02-16', n: 3 }, // before this week
            { day: '2027-02-26', n: 5 }, // Friday: last week
            { day: '2027-02-27', n: 6 }, // Saturday: this week starts
            { day: '2027-03-01', n: 7 },
          ]
        : [{ n: 61 }],
    ),
    ...over,
  }
}

describe('TargetsService', () => {
  it('counts places per type with zeros filled, and the rest as other', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    expect(r.places).toEqual({
      total: 100,
      byType: { PHARMACY: 40, CLINIC: 30, RESTAURANT: 29, CAFE: 0, BARBERSHOP: 0, GYM: 0 },
      other: 1,
    })
    expect(r.doctors).toBe(55)
    expect(r.areaId).toBe(FAQOUS_AREA.id)
  })

  it('leaves demo places out of every place query, and scopes to the area', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    const scope = { areaId: FAQOUS_AREA.id, source: { not: 'DEMO' } }
    expect(p.place.groupBy.mock.calls[0][0].where).toEqual(scope)
    for (const [arg] of p.place.count.mock.calls) expect(arg.where).toMatchObject(scope)
    expect(p.doctor.count.mock.calls[0][0].where.source).toEqual({ not: 'DEMO' })
    expect(p.placeChange.count.mock.calls[0][0].where.place).toEqual({ is: scope })
  })

  it('verified = verifiedAt set + weekly hours + non-empty phone; claimed = active OWNER membership', async () => {
    const p = fakePrisma()
    p.place.count.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => (where.verifiedAt ? 97 : 31))
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    const [verified, claimed] = p.place.count.mock.calls.map((c) => c[0].where)
    expect(verified).toMatchObject({ verifiedAt: { not: null }, hours: { some: {} } })
    expect(verified.AND).toEqual([{ phone: { not: null } }, { phone: { not: '' } }])
    expect(claimed.business).toEqual({
      is: { memberships: { some: { role: 'OWNER', status: 'ACTIVE' } } },
    })
    expect(r.verifiedHoursAndPhone).toEqual({ count: 97, total: 100, percent: 97, targetPercent: 95, met: true })
    expect(r.claimed).toEqual({ count: 31, total: 100, percent: 31, targetPercent: 30, met: true })
  })

  it('marks a share as not met under its target, and has no percent without places', async () => {
    const p = fakePrisma()
    p.place.count.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => (where.verifiedAt ? 94 : 29))
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    expect(r.verifiedHoursAndPhone.met).toBe(false)
    expect(r.claimed.met).toBe(false)

    const empty = fakePrisma({
      place: { groupBy: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    })
    const e = await new TargetsService(empty as never, fakeAreaService() as never).report(undefined, NOW)
    expect(e.verifiedHoursAndPhone).toMatchObject({ percent: null, met: false })
    expect(e.claimed).toMatchObject({ percent: null, met: false })
  })

  it('owner updates: OWNER-source changes in the last 30 days, and distinct places', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    expect(r.ownerUpdates).toEqual({ changes: 12, places: 3 })
    const where = p.placeChange.count.mock.calls[0][0].where
    expect(where.source).toBe('OWNER')
    expect(where.createdAt.gte.toISOString()).toBe('2027-01-30T10:00:00.000Z')
    expect(p.placeChange.groupBy.mock.calls[0][0].by).toEqual(['placeId'])
  })

  it('beta usage: installs, searches, actions and the ratio per 100 searches', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    expect(r.beta).toEqual({
      installs: 61,
      targetInstallsMin: 50,
      targetInstallsMax: 100,
      installsMet: true,
      searches: 200,
      actions: { CALL: 30, WHATSAPP: 10, DIRECTIONS: 10, total: 50 },
      actionsPer100Searches: 25,
    })
    expect(p.usageSearch.count.mock.calls[0][0].where.day.gte.toISOString()).toBe('2027-01-31T00:00:00.000Z')
    expect(p.usageEvent.groupBy.mock.calls[0][0].where.kind).toEqual({ in: ['CALL', 'WHATSAPP', 'DIRECTIONS'] })
  })

  it('no searches: the ratio is null, not a divide by zero; below 50 installs is not met', async () => {
    const p = fakePrisma({ usageSearch: { count: jest.fn().mockResolvedValue(0) }, $queryRaw: jest.fn().mockResolvedValue([{ n: 49 }]) })
    p.place.count.mockResolvedValue(0)
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    expect(r.beta.actionsPer100Searches).toBeNull()
    expect(r.beta.installsMet).toBe(false)
  })

  it('collection: weeks start on Saturday in Cairo time', () => {
    expect(cairoWeek('2027-03-01')).toEqual({ from: '2027-02-27', to: '2027-03-05' }) // Monday
    expect(cairoWeek('2027-02-27')).toEqual({ from: '2027-02-27', to: '2027-03-05' }) // Saturday
    expect(cairoWeek('2027-03-05')).toEqual({ from: '2027-02-27', to: '2027-03-05' }) // Friday
    expect(cairoWeek('2027-03-06')).toEqual({ from: '2027-03-06', to: '2027-03-12' }) // next Saturday
    expect(cairoWeek('2027-02-28')).toEqual({ from: '2027-02-27', to: '2027-03-05' }) // Sunday
  })

  it('collection: the week follows the Cairo date, not the UTC date', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    const svc = new TargetsService(p as never, fakeAreaService() as never)
    // Friday 2027-03-05 22:30 UTC is already Saturday 2027-03-06 00:30 in Cairo (UTC+2).
    const r = await svc.report(undefined, new Date('2027-03-05T22:30:00Z'))
    expect(r.collection.week).toEqual({ from: '2027-03-06', to: '2027-03-12' })
    // Cairo Saturday 00:00 is Friday 22:00 UTC.
    const where = p.place.groupBy.mock.calls.find((c) => c[0].by[0] === 'collectedById')![0].where
    expect(where.createdAt.gte.toISOString()).toBe('2027-03-05T22:00:00.000Z')
    expect(where.createdAt.lt.toISOString()).toBe('2027-03-12T22:00:00.000Z')
  })

  it('collection: 14 days oldest first, empty days are 0, this week sums from Saturday', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    const c = r.collection
    expect(c.week).toEqual({ from: '2027-02-27', to: '2027-03-05' })
    expect(c.byDay).toHaveLength(14)
    expect(c.byDay[0]).toEqual({ day: '2027-02-16', count: 3 })
    expect(c.byDay[13]).toEqual({ day: '2027-03-01', count: 7 })
    expect(c.byDay.find((d) => d.day === '2027-02-20')).toEqual({ day: '2027-02-20', count: 0 })
    expect(c.addedThisWeek).toBe(13)
  })

  it('collection: no places gives 14 zero days and no people', async () => {
    const p = fakePrisma({ $queryRaw: jest.fn().mockResolvedValue([]) })
    p.place.count.mockResolvedValue(0)
    p.place.groupBy.mockResolvedValue([])
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    expect(r.collection.byDay.every((d) => d.count === 0)).toBe(true)
    expect(r.collection.addedThisWeek).toBe(0)
    expect(r.collection.byPerson).toEqual([])
    expect(p.user.findMany).not.toHaveBeenCalled()
  })

  it('collection: demo places are excluded from the day query, the person query and verified', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    const sql = (p.$queryRaw.mock.calls.map((c) => (c[0] as string[]).join('?')).find((q) => q.includes('"Place"')))!
    expect(sql).toContain(`"source" <> 'DEMO'`)
    const people = p.place.groupBy.mock.calls.find((c) => c[0].by[0] === 'collectedById')![0]
    expect(people.where).toMatchObject({ areaId: FAQOUS_AREA.id, source: { not: 'DEMO' } })
    const verified = p.place.count.mock.calls.map((c) => c[0].where).find((w) => w.verifiedAt?.gte)
    expect(verified).toMatchObject({ areaId: FAQOUS_AREA.id, source: { not: 'DEMO' } })
  })

  it('collection: people by display name (email local part), most first, no emails or phones', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(8)
    const r = await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    expect(r.collection.byPerson).toEqual([
      { name: 'omar', count: 9 },
      { name: 'mona.ali', count: 4 },
      { name: null, count: 2 },
    ])
    expect(r.collection.verifiedThisWeek).toBe(8)
    expect(JSON.stringify(r.collection)).not.toMatch(/@|hawaleak\.test/)
    expect(p.user.findMany.mock.calls[0][0].select).toEqual({ id: true, email: true })
  })

  it('uses the area asked for, and 404s on an unknown one or when there is no default', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    const areas = fakeAreaService()
    const svc = new TargetsService(p as never, areas as never)
    await expect(svc.report('nope', NOW)).rejects.toBeInstanceOf(NotFoundException)
    await svc.report(FAQOUS_AREA.id, NOW)
    expect(areas.defaultArea).not.toHaveBeenCalled()
    const none = new TargetsService(p as never, fakeAreaService([]) as never)
    await expect(none.report(undefined, NOW)).rejects.toBeInstanceOf(NotFoundException)
  })

  it('runs a fixed number of queries whatever the data size (no N+1)', async () => {
    const p = fakePrisma()
    p.place.count.mockResolvedValue(0)
    await new TargetsService(p as never, fakeAreaService() as never).report(undefined, NOW)
    const calls =
      p.place.groupBy.mock.calls.length + p.place.count.mock.calls.length + p.doctor.count.mock.calls.length +
      p.placeChange.count.mock.calls.length + p.placeChange.groupBy.mock.calls.length +
      p.usageEvent.groupBy.mock.calls.length + p.usageSearch.count.mock.calls.length + p.$queryRaw.mock.calls.length +
      p.user.findMany.mock.calls.length
    expect(calls).toBe(13)
  })
})

describe('TargetsController', () => {
  const handler = TargetsController.prototype.get
  const guard = new PermissionGuard(new Reflector())
  const ctx = (u?: object) =>
    ({
      getHandler: () => handler,
      getClass: () => TargetsController,
      switchToHttp: () => ({ getRequest: () => ({ user: u }) }),
    }) as unknown as ExecutionContext

  it('is behind JwtAuthGuard then PermissionGuard', () => {
    const guards = (Reflect.getMetadata(GUARDS_METADATA, handler) as { name: string }[]).map((g) => g.name)
    expect(guards).toEqual(['JwtAuthGuard', 'PermissionGuard'])
  })

  it('refuses staff, owners, users and anonymous; admits ADMIN from the admin app only', () => {
    expect(guard.canActivate(ctx(undefined))).toBe(false)
    expect(guard.canActivate(ctx({ role: UserRole.USER, aud: 'app' }))).toBe(false)
    expect(guard.canActivate(ctx({ role: UserRole.PLACE_OWNER, aud: 'app' }))).toBe(false)
    expect(guard.canActivate(ctx({ role: UserRole.DATA_ENTRY, aud: 'admin' }))).toBe(false)
    expect(() => guard.canActivate(ctx({ role: UserRole.ADMIN, aud: 'app' }))).toThrow()
    expect(guard.canActivate(ctx({ role: UserRole.ADMIN, aud: 'admin' }))).toBe(true)
  })

  it('passes the optional areaId to the service', async () => {
    const targets = { report: jest.fn().mockResolvedValue({}) }
    const ctrl = new TargetsController(targets as never)
    await ctrl.get({ areaId: 'x' })
    await ctrl.get({})
    expect(targets.report.mock.calls).toEqual([['x'], [undefined]])
  })
})
