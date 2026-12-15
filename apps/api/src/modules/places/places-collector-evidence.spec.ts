import { Logger } from '@nestjs/common'
import type { AreaService } from '../area/area.service'
import { fakeAreaService } from '../area/testing'
import { fakeChangesService } from '../changes/testing'
import type { ChangesService } from '../changes/changes.service'
import type { LocationService } from '../location/location.service'
import type { PrismaService } from '../../prisma.service'
import type { PlaceCategoryService } from './place-category.service'
import { PlacesService } from './places.service'

/**
 * BL2b on PlacesService.create with the database faked: the duplicate
 * gate (capable vs older clients), what evidence a collector's create
 * submits, and that a failing evidence write never blocks the save. The
 * real SQL is in places-collector-evidence.integration.spec.ts.
 */
const staff = { sub: 'staff-1', role: 'DATA_ENTRY' as const, email: 's@x.com' }
const body = { name: 'Pharmacy', lat: 30.7, lng: 31.8, phone: '01012345678', coverImage: 'https://img/c.jpg' }
const fix = { lat: 30.7001, lng: 31.8, accuracyM: 9.6, at: new Date() }
const dup = {
  id: 'other',
  name: 'Pharmacy',
  nameAr: null,
  lat: 30.7,
  lng: 31.8,
  distanceM: 12,
  businessStatus: null,
  reason: 'name' as const,
}

describe('PlacesService.create collector evidence and duplicates (BL2b)', () => {
  const prisma = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
    business: { create: jest.fn() },
    place: { create: jest.fn() },
  }
  const location = { submitEvidence: jest.fn() }
  let service: PlacesService

  beforeEach(() => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma))
    prisma.business.create.mockResolvedValue({ id: 'biz' })
    prisma.place.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'new',
      ...data,
      hours: [],
      hoursExceptions: [],
    }))
    prisma.$queryRaw.mockResolvedValue([])
    location.submitEvidence.mockResolvedValue({})
    service = new PlacesService(
      prisma as unknown as PrismaService,
      fakeAreaService() as unknown as AreaService,
      {
        forWrite: jest.fn(async () => ({ id: 'cat', active: true })),
        data: jest.fn(() => ({})),
      } as unknown as PlaceCategoryService,
      fakeChangesService() as unknown as ChangesService,
      location as unknown as LocationService,
    )
  })

  const withCandidate = () =>
    prisma.$queryRaw.mockResolvedValue([
      { id: 'other', name: 'Pharmacy', nameAr: null, lat: 30.7, lng: 31.8, distanceM: 12, businessStatus: null, phoneMatch: false },
    ])

  it('a capable client with a candidate gets 409 POSSIBLE_DUPLICATE and nothing is saved; no phone in it', async () => {
    withCandidate()
    const err = await service
      .create({ ...body, fieldCollected: true }, staff, { duplicateAware: true })
      .then(
        () => null,
        (e: unknown) => e as { getStatus(): number; getResponse(): Record<string, unknown> },
      )
    expect(err?.getStatus()).toBe(409)
    const res = err?.getResponse() ?? {}
    expect(res).toMatchObject({ code: 'POSSIBLE_DUPLICATE', candidates: [dup] })
    expect(JSON.stringify(res)).not.toMatch(/phone|01012345678/i)
    expect(prisma.business.create).not.toHaveBeenCalled()
    expect(prisma.place.create).not.toHaveBeenCalled()
    expect(location.submitEvidence).not.toHaveBeenCalled()
  })

  it('confirmNotDuplicate bypasses the 409 and the evidence records the candidates and the confirmation', async () => {
    withCandidate()
    await service.create({ ...body, fieldCollected: true, gpsFix: fix, confirmNotDuplicate: true }, staff, {
      duplicateAware: true,
    })
    expect(prisma.place.create).toHaveBeenCalled()
    const gps = location.submitEvidence.mock.calls[0][0]
    expect(gps.checks).toMatchObject({
      duplicateCandidates: [{ id: 'other', distanceM: 12, reason: 'name' }],
      confirmedNotDuplicate: true,
    })
  })

  it('an older client (no capability) saves despite candidates; they are only recorded in the checks', async () => {
    withCandidate()
    await service.create({ ...body, fieldCollected: true, accuracyM: 8 }, staff)
    expect(prisma.place.create).toHaveBeenCalled()
    expect(location.submitEvidence.mock.calls[0][0].checks.duplicateCandidates).toHaveLength(1)
  })

  it('an older client that sends gpsFix anyway has it ignored: evidence is the saved pin', async () => {
    await service.create({ ...body, fieldCollected: true, accuracyM: 8, gpsFix: fix }, staff)
    expect(location.submitEvidence.mock.calls[0][0]).toMatchObject({
      kind: 'FIELD_GPS_AT_DOOR',
      lat: 30.7,
      lng: 31.8,
      accuracyM: 8,
      capturedAt: null,
      checks: { hasGpsFix: false, gpsWithin50m: null },
    })
  })

  it('a capable client sends the raw fix: evidence carries the fix, the stored point stays the pin', async () => {
    await service.create({ ...body, fieldCollected: true, gpsFix: fix }, staff, { duplicateAware: true })
    expect(prisma.place.create.mock.calls[0][0].data).toMatchObject({ lat: 30.7, lng: 31.8 })
    expect(location.submitEvidence.mock.calls[0]).toEqual([
      expect.objectContaining({
        target: { type: 'PLACE', id: 'new' },
        kind: 'FIELD_GPS_AT_DOOR',
        source: 'COLLECTOR',
        lat: 30.7001,
        lng: 31.8,
        accuracyM: 10,
        capturedAt: fix.at,
        checks: expect.objectContaining({ hasGpsFix: true, gpsWithin50m: true, accuracyOk: true, hasPhone: true }),
      }),
      { sub: 'staff-1', role: 'DATA_ENTRY' },
    ])
    expect(location.submitEvidence.mock.calls[1][0]).toMatchObject({
      kind: 'STOREFRONT_PHOTO',
      source: 'COLLECTOR',
      photoUrl: 'https://img/c.jpg',
    })
  })

  it('a hand-placed pin (no fix, no accuracy) records no GPS claim, only the photo', async () => {
    await service.create({ ...body, fieldCollected: true }, staff)
    expect(location.submitEvidence.mock.calls.map((c) => c[0].kind)).toEqual(['STOREFRONT_PHOTO'])
  })

  it('an admin entry (not fieldCollected) submits no evidence and runs no duplicate query without the capability', async () => {
    await service.create(body, staff)
    expect(location.submitEvidence).not.toHaveBeenCalled()
    expect(prisma.$queryRaw).not.toHaveBeenCalled()
  })

  it('a failing evidence write never blocks the save', async () => {
    location.submitEvidence.mockRejectedValue(new Error('boom'))
    await expect(
      service.create({ ...body, fieldCollected: true, gpsFix: fix }, staff, { duplicateAware: true }),
    ).resolves.toMatchObject({ id: 'new' })
  })

  it('S18: for an older client a failing duplicate lookup is logged and never blocks saving', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('relation does not exist 01012345678'))
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    await expect(service.create({ ...body, fieldCollected: true, accuracyM: 8 }, staff)).resolves.toMatchObject({
      id: 'new',
    })
    expect(location.submitEvidence.mock.calls[0][0].checks.duplicateCandidates).toEqual([])
    expect(warn.mock.calls.join(' ')).not.toMatch(/01012345678|Pharmacy/)
    warn.mockRestore()
  })

  it('S19: a capable client takes the advisory locks, then checks, then inserts, all in one transaction', async () => {
    const order: string[] = []
    const tx = {
      $executeRaw: jest.fn(async () => void order.push('lock')),
      $queryRaw: jest.fn(async () => (order.push('check'), [])),
      business: { create: jest.fn(async () => (order.push('insert'), { id: 'biz' })) },
      place: {
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'new', ...data, hours: [], hoursExceptions: [] })),
      },
    }
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) => cb(tx))
    await service.create({ ...body, fieldCollected: true }, staff, { duplicateAware: true })
    expect(prisma.$queryRaw).not.toHaveBeenCalled() // the check ran on tx, not outside it
    expect(order[0]).toBe('lock')
    expect(order.indexOf('check')).toBeGreaterThan(order.lastIndexOf('lock'))
    expect(order.indexOf('insert')).toBeGreaterThan(order.indexOf('check'))
  })

  it('S19: different staff adding the same place use the same lock keys; unrelated places share none', async () => {
    const keysOf = async (b: typeof body, sub: string) => {
      const tx = {
        $executeRaw: jest.fn(async () => undefined),
        $queryRaw: jest.fn(async () => []),
        business: { create: jest.fn(async () => ({ id: 'biz' })) },
        place: { create: jest.fn(async ({ data }: { data: object }) => ({ id: 'new', ...data, hours: [], hoursExceptions: [] })) },
      }
      prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) => cb(tx))
      await service.create({ ...b, fieldCollected: true }, { ...staff, sub }, { duplicateAware: true })
      return tx.$executeRaw.mock.calls.map((c) => (c as unknown[]).slice(1).join(','))
    }
    const a = await keysOf(body, 'staff-1')
    const b = await keysOf({ ...body, lat: body.lat + 0.0002 }, 'staff-2')
    const far = await keysOf({ ...body, lat: 31.5, lng: 29.9, phone: '01199998888' }, 'staff-3')
    expect(a.length).toBeGreaterThan(0)
    expect(a.some((k) => b.includes(k))).toBe(true)
    expect(a.some((k) => far.includes(k))).toBe(false)
  })

  it('S20: a failed GPS record does not drop the photo record', async () => {
    location.submitEvidence.mockRejectedValueOnce(new Error('boom'))
    await service.create({ ...body, fieldCollected: true, gpsFix: fix }, staff, { duplicateAware: true })
    expect(location.submitEvidence.mock.calls.map((c) => c[0].kind)).toEqual(['FIELD_GPS_AT_DOOR', 'STOREFRONT_PHOTO'])
  })

  it('S20: an old fix is saved and recorded as not fresh', async () => {
    const old = { ...fix, at: new Date('2020-01-01T00:00:00Z') }
    await service.create({ ...body, fieldCollected: true, gpsFix: old }, staff, { duplicateAware: true })
    expect(location.submitEvidence.mock.calls[0][0].checks).toMatchObject({ hasGpsFix: true, fixFresh: false })
  })
})
