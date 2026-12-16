import 'reflect-metadata'
import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { Test } from '@nestjs/testing'
import { PrismaService } from '../../prisma.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { PermissionGuard } from '../auth/permission.guard'
import { readExifGps } from '../claims/claim-evidence'
import { EvidenceService } from '../claims/evidence.service'
import { OnlineClaimsGuard } from '../claims/online-claims.guard'
import { DraftsController } from './drafts.controller'
import { DUPLICATE_RADIUS_M, findDuplicates, phoneKey } from '../places/duplicates'
import { DraftsService, OPEN_DRAFTS_PER_USER } from './drafts.service'
import { joinBusiness, lockBusiness } from './memberships'

jest.mock('./memberships', () => ({
  ...jest.requireActual('./memberships'),
  joinBusiness: jest.fn(),
  lockBusiness: jest.fn(),
}))
jest.mock('../claims/claim-evidence', () => ({
  ...jest.requireActual('../claims/claim-evidence'),
  readExifGps: jest.fn(),
}))

const NOW = new Date('2026-12-10T12:00:00Z')
const USER = 'user-1'
const KEY = `evidence/${USER}/abc-123.jpg`
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000)
// 0.001 degrees of latitude is about 111 m.
const AT = { lat: 30, lng: 31 }
const NEAR = { lat: 30.001, lng: 31 } // ~111 m
const FAR = { lat: 30.003, lng: 31 } // ~334 m

const cand = (over: Record<string, unknown> = {}) => ({
  id: 'pl1',
  name: 'Pizza King',
  nameAr: null,
  lat: NEAR.lat,
  lng: NEAR.lng,
  businessStatus: 'ACTIVE',
  distanceM: 111,
  phoneMatch: false,
  ...over,
})

describe('phoneKey', () => {
  it('reduces every way of typing a number to its national part', () => {
    for (const v of ['01012345678', '+201012345678', '00201012345678', '201012345678', '0101 234-5678', '٠١٠١٢٣٤٥٦٧٨'])
      expect(phoneKey(v)).toBe('1012345678')
  })
  it('keeps landlines and drops junk', () => {
    expect(phoneKey('0882345678')).toBe('882345678')
    expect(phoneKey('123')).toBeNull()
    expect(phoneKey('')).toBeNull()
    expect(phoneKey(undefined)).toBeNull()
  })
})

describe('findDuplicates', () => {
  const db = { $queryRaw: jest.fn() }
  beforeEach(() => jest.resetAllMocks())

  it('matches a similar name within 150 m, returns no phone and the business status', async () => {
    db.$queryRaw.mockResolvedValue([cand({ phone: '0100', name: 'Pizza Kingg' })])
    const res = await findDuplicates(db, { ...AT, name: 'Pizza King' })
    expect(res).toEqual([
      {
        id: 'pl1',
        name: 'Pizza Kingg',
        nameAr: null,
        lat: NEAR.lat,
        lng: NEAR.lng,
        distanceM: expect.any(Number),
        businessStatus: 'ACTIVE',
        reason: 'name',
      },
    ])
    expect(res[0].distanceM).toBeLessThanOrEqual(DUPLICATE_RADIUS_M)
    expect(res[0]).not.toHaveProperty('phone')
    expect(res[0]).not.toHaveProperty('phoneMatch')
  })

  it('compares the Arabic names too, and ignores a different name', async () => {
    db.$queryRaw.mockResolvedValue([
      cand({ id: 'a', name: 'Al Shifa', nameAr: 'صيدليه الشفا' }),
      cand({ id: 'b', name: 'Grill House' }),
    ])
    const res = await findDuplicates(db, { ...AT, name: 'Shifa Pharmacy', nameAr: 'صيدلية الشفاء' })
    expect(res.map((m) => m.id)).toEqual(['a'])
  })

  it('ignores a same-named place outside 150 m', async () => {
    db.$queryRaw.mockResolvedValue([cand({ lat: FAR.lat, lng: FAR.lng, distanceM: 334 })])
    await expect(findDuplicates(db, { ...AT, name: 'Pizza King' })).resolves.toEqual([])
  })

  it('matches on the phone anywhere, whatever the name or distance, as reason phone', async () => {
    db.$queryRaw.mockResolvedValue([cand({ name: 'Other', lat: 31, lng: 32, distanceM: 150000, phoneMatch: true, businessStatus: null })])
    const res = await findDuplicates(db, { ...AT, name: 'Pizza King', phone: '0101 234 5678' })
    expect(res).toHaveLength(1)
    expect(res[0]).toMatchObject({ reason: 'phone', businessStatus: null })
    expect(res[0].distanceM).toBeGreaterThan(DUPLICATE_RADIUS_M)
  })

  it('sorts nearest first', async () => {
    db.$queryRaw.mockResolvedValue([cand({ id: 'far', lat: 30.0013, distanceM: 145 }), cand({ id: 'near', lat: 30.0005, distanceM: 55 })])
    const res = await findDuplicates(db, { ...AT, name: 'Pizza King' })
    expect(res.map((m) => m.id)).toEqual(['near', 'far'])
  })
})

describe('DraftsService', () => {
  const prisma = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
    businessMembership: { count: jest.fn(), findUnique: jest.fn() },
    category: { findUnique: jest.fn() },
    area: { findMany: jest.fn() },
    business: { create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    place: { create: jest.fn(), findFirst: jest.fn() },
    user: { findUnique: jest.fn(), update: jest.fn() },
    claimRequest: { findFirst: jest.fn(), count: jest.fn(), create: jest.fn() },
    auditEvent: { create: jest.fn() },
  }
  const storage = { readHead: jest.fn() }
  let service: DraftsService

  const create = (over: Record<string, unknown> = {}) =>
    ({
      name: 'Pizza King',
      nameAr: 'بيتزا كينج',
      primaryCategoryId: 'cat1',
      ...AT,
      phone: '01012345678',
      notDuplicateOf: [],
      ...over,
    }) as never
  const auditActions = () => prisma.auditEvent.create.mock.calls.map((c) => c[0].data.action)

  beforeEach(async () => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma))
    prisma.$queryRaw.mockResolvedValue([])
    prisma.businessMembership.count.mockResolvedValue(0)
    prisma.category.findUnique.mockResolvedValue({ id: 'cat1', active: true, legacyType: 'RESTAURANT' })
    prisma.area.findMany.mockResolvedValue([{ id: 'a1', lat: 30, lng: 31, radiusKm: 5 }])
    prisma.business.create.mockResolvedValue({ id: 'b1' })
    prisma.place.create.mockResolvedValue({ id: 'pl1' })
    prisma.user.findUnique.mockResolvedValue({ role: 'PLACE_OWNER' })
    const mod = await Test.createTestingModule({
      providers: [
        DraftsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EvidenceService, useValue: storage },
      ],
    }).compile()
    service = mod.get(DraftsService)
  })

  it('exports the documented limits', () => {
    expect([OPEN_DRAFTS_PER_USER, DUPLICATE_RADIUS_M]).toEqual([2, 150])
  })

  describe('duplicates', () => {
    it('wraps the matches in items', async () => {
      prisma.$queryRaw.mockResolvedValue([cand()])
      const res = await service.duplicates({ ...AT, name: 'Pizza King' })
      expect(res.items).toHaveLength(1)
    })
  })

  describe('create', () => {
    it('makes a DRAFT business, a DRAFT OWNER-source branch in the containing area and an Owner membership', async () => {
      const res = await service.create(USER, create({ notDuplicateOf: ['x', 'x'] }))
      expect(res.data).toMatchObject({
        businessId: 'b1',
        placeId: 'pl1',
        status: 'DRAFT',
        verification: 'UNVERIFIED',
        branchStatus: 'DRAFT',
      })
      expect(prisma.business.create.mock.calls[0][0].data).toMatchObject({
        name: 'Pizza King',
        nameAr: 'بيتزا كينج',
        primaryCategoryId: 'cat1',
        status: 'DRAFT',
        verification: 'UNVERIFIED',
      })
      expect(prisma.place.create.mock.calls[0][0].data).toMatchObject({
        businessId: 'b1',
        areaId: 'a1',
        categoryId: 'cat1',
        type: 'RESTAURANT',
        phone: '01012345678',
        lat: 30,
        lng: 31,
        branchStatus: 'DRAFT',
        source: 'OWNER',
      })
      expect(joinBusiness).toHaveBeenCalledWith(
        prisma,
        expect.objectContaining({ businessId: 'b1', userId: USER, role: 'OWNER', source: 'OWNER_DRAFT', placeIds: [] }),
      )
    })

    it('takes the per-user advisory lock before counting drafts', async () => {
      await service.create(USER, create())
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1)
      const [strings, ...values] = prisma.$executeRaw.mock.calls[0]
      expect(strings.join('?')).toContain('pg_advisory_xact_lock(hashtext(')
      expect(values).toEqual([`drafts:user:${USER}`])
      expect(prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.businessMembership.count.mock.invocationCallOrder[0],
      )
    })

    it('writes business.draft_created with the dismissed ids (deduplicated)', async () => {
      prisma.$queryRaw.mockResolvedValue([cand({ id: 'm1' })])
      await service.create(USER, create({ notDuplicateOf: ['m1', 'm1', 'zzz'] }))
      expect(auditActions()).toEqual(['business.draft_created'])
      expect(prisma.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        actorId: USER,
        actorDomain: 'business',
        entityType: 'Business',
        entityId: 'b1',
        after: { status: 'DRAFT', placeId: 'pl1', areaId: 'a1', notDuplicateOf: ['m1', 'zzz'] },
      })
    })

    it('409s with the matches when the list is missing or leaves one out, and creates nothing', async () => {
      prisma.$queryRaw.mockResolvedValue([cand({ id: 'm1' }), cand({ id: 'm2' })])
      for (const notDuplicateOf of [undefined, [], ['m1']]) {
        const err = await service.create(USER, create({ notDuplicateOf })).catch((e) => e)
        expect(err).toBeInstanceOf(ConflictException)
        expect(err.getResponse().matches.map((m: { id: string }) => m.id)).toEqual(['m1', 'm2'])
      }
      expect(prisma.business.create).not.toHaveBeenCalled()
      expect(prisma.place.create).not.toHaveBeenCalled()
    })

    it('goes ahead when every match was dismissed', async () => {
      prisma.$queryRaw.mockResolvedValue([cand({ id: 'm1' }), cand({ id: 'm2' })])
      await expect(service.create(USER, create({ notDuplicateOf: ['m1', 'm2'] }))).resolves.toBeDefined()
    })

    it('409s on the third draft (limit 2) and not on the second', async () => {
      prisma.businessMembership.count.mockResolvedValue(1)
      await expect(service.create(USER, create())).resolves.toBeDefined()
      prisma.businessMembership.count.mockResolvedValue(2)
      await expect(service.create(USER, create())).rejects.toThrow('maximum number of drafts')
      expect(prisma.businessMembership.count.mock.calls[1][0].where).toMatchObject({
        userId: USER,
        role: 'OWNER',
        status: 'ACTIVE',
        business: { status: 'DRAFT' },
      })
    })

    it('422s outside every LIVE or COLLECTING area', async () => {
      prisma.area.findMany.mockResolvedValue([{ id: 'a1', lat: 25, lng: 25, radiusKm: 5 }])
      await expect(service.create(USER, create())).rejects.toBeInstanceOf(UnprocessableEntityException)
      expect(prisma.area.findMany.mock.calls[0][0].where).toEqual({ status: { in: ['LIVE', 'COLLECTING'] } })
      expect(prisma.business.create).not.toHaveBeenCalled()
    })

    it('400s on an unknown or inactive category and on an unusable phone', async () => {
      prisma.category.findUnique.mockResolvedValue(null)
      await expect(service.create(USER, create())).rejects.toBeInstanceOf(BadRequestException)
      prisma.category.findUnique.mockResolvedValue({ id: 'cat1', active: false, legacyType: null })
      await expect(service.create(USER, create())).rejects.toBeInstanceOf(BadRequestException)
      await expect(service.create(USER, create({ phone: 'abc' }))).rejects.toBeInstanceOf(BadRequestException)
    })

    it('promotes a USER to PLACE_OWNER and audits it; leaves an owner alone', async () => {
      prisma.user.findUnique.mockResolvedValue({ role: 'USER' })
      await service.create(USER, create())
      expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: USER }, data: { role: 'PLACE_OWNER' } })
      expect(auditActions()).toEqual(['user.role_changed', 'business.draft_created'])

      prisma.user.update.mockClear()
      prisma.user.findUnique.mockResolvedValue({ role: 'PLACE_OWNER' })
      await service.create(USER, create())
      expect(prisma.user.update).not.toHaveBeenCalled()
    })
  })

  describe('submit', () => {
    const EVIDENCE = {
      photoKey: KEY,
      photoLat: 30,
      photoLng: 31,
      photoAccuracyM: 12,
      photoTakenAt: hoursAgo(1),
      note: 'my shop',
    }
    const ev = (over: Record<string, unknown> = {}) => ({ ...EVIDENCE, ...over }) as never

    beforeEach(() => {
      prisma.businessMembership.findUnique.mockResolvedValue({ role: 'OWNER', status: 'ACTIVE' })
      prisma.business.findUnique.mockResolvedValue({ status: 'DRAFT', verification: 'UNVERIFIED' })
      prisma.place.findFirst.mockResolvedValue({ id: 'pl1', lat: 30, lng: 31 })
      prisma.claimRequest.findFirst.mockResolvedValue(null)
      prisma.claimRequest.count.mockResolvedValue(0)
      prisma.claimRequest.create.mockResolvedValue({ id: 'c1' })
      prisma.business.updateMany.mockResolvedValue({ count: 1 })
      storage.readHead.mockResolvedValue(Buffer.from('jpeg'))
      ;(readExifGps as jest.Mock).mockResolvedValue({ lat: 30.0001, lng: 31.0001 })
    })

    it('creates a PENDING ONLINE claim for the draft branch, sets PENDING (bumping version) and audits', async () => {
      const res = await service.submit(USER, 'b1', ev(), NOW)
      expect(res.data).toEqual({
        businessId: 'b1',
        claimRequestId: 'c1',
        placeId: 'pl1',
        status: 'DRAFT',
        verification: 'PENDING',
      })
      expect(lockBusiness).toHaveBeenCalledWith(prisma, 'b1')
      expect(prisma.claimRequest.create.mock.calls[0][0].data).toMatchObject({
        businessId: 'b1',
        placeId: 'pl1',
        claimantId: USER,
        channel: 'ONLINE',
        status: 'PENDING',
        photoKey: KEY,
        photoLat: 30,
        photoLng: 31,
        photoAccuracyM: 12,
        exifLat: 30.0001,
        exifLng: 31.0001,
        distanceM: 0,
        note: 'my shop',
      })
      expect(prisma.business.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'b1',
          status: 'DRAFT',
          verification: { in: ['UNVERIFIED', 'REJECTED'] },
        },
        data: { verification: 'PENDING', version: { increment: 1 } },
      })
      expect(prisma.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        action: 'business.draft_submitted',
        entityType: 'Business',
        entityId: 'b1',
        before: { verification: 'UNVERIFIED' },
        after: { verification: 'PENDING', claimRequestId: 'c1', distanceM: 0 },
      })
    })

    it('lets a rejected draft be fixed and submitted again', async () => {
      prisma.business.findUnique.mockResolvedValue({ status: 'DRAFT', verification: 'REJECTED' })
      await expect(service.submit(USER, 'b1', ev(), NOW)).resolves.toBeDefined()
      expect(prisma.claimRequest.create).toHaveBeenCalledTimes(1)
      expect(prisma.auditEvent.create.mock.calls[0][0].data.before).toEqual({ verification: 'REJECTED' })
    })

    it('refuses anyone who is not the active Owner with a 404, before touching storage', async () => {
      for (const m of [null, { role: 'ADMIN', status: 'ACTIVE' }, { role: 'OWNER', status: 'REMOVED' }]) {
        prisma.businessMembership.findUnique.mockResolvedValue(m)
        await expect(service.submit(USER, 'b1', ev(), NOW)).rejects.toBeInstanceOf(NotFoundException)
      }
      expect(storage.readHead).not.toHaveBeenCalled()
      expect(prisma.claimRequest.create).not.toHaveBeenCalled()
    })

    it('409s unless the business is a DRAFT that is UNVERIFIED or REJECTED', async () => {
      for (const b of [
        { status: 'DRAFT', verification: 'PENDING' },
        { status: 'DRAFT', verification: 'VERIFIED' },
        { status: 'ACTIVE', verification: 'UNVERIFIED' },
        { status: 'ARCHIVED', verification: 'UNVERIFIED' },
      ]) {
        prisma.business.findUnique.mockResolvedValue(b)
        await expect(service.submit(USER, 'b1', ev(), NOW)).rejects.toBeInstanceOf(ConflictException)
      }
      expect(prisma.claimRequest.create).not.toHaveBeenCalled()
    })

    it('409s when a concurrent change already moved the verification', async () => {
      prisma.business.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.submit(USER, 'b1', ev(), NOW)).rejects.toBeInstanceOf(ConflictException)
    })

    it('400s on a foreign key, a missing upload, and a stale or future photo time', async () => {
      await expect(service.submit(USER, 'b1', ev({ photoKey: 'evidence/other/x.jpg' }), NOW)).rejects.toBeInstanceOf(
        BadRequestException,
      )
      await expect(service.submit(USER, 'b1', ev({ photoTakenAt: hoursAgo(30) }), NOW)).rejects.toBeInstanceOf(
        BadRequestException,
      )
      await expect(
        service.submit(USER, 'b1', ev({ photoTakenAt: new Date(NOW.getTime() + 3_600_000) }), NOW),
      ).rejects.toBeInstanceOf(BadRequestException)
      storage.readHead.mockResolvedValue(null)
      await expect(service.submit(USER, 'b1', ev(), NOW)).rejects.toThrow('Upload the photo first')
    })

    it('409s on a reused photo and 429s past the daily limit shared with claims', async () => {
      prisma.claimRequest.findFirst.mockResolvedValue({ id: 'x' })
      await expect(service.submit(USER, 'b1', ev(), NOW)).rejects.toThrow('already used')
      prisma.claimRequest.findFirst.mockResolvedValue(null)
      prisma.claimRequest.count.mockResolvedValue(3)
      const err = await service.submit(USER, 'b1', ev(), NOW).catch((e) => e)
      expect(err).toBeInstanceOf(HttpException)
      expect(err.getStatus()).toBe(429)
    })

    it('stores the distance from the photo to the draft pin', async () => {
      await service.submit(USER, 'b1', ev({ photoLat: NEAR.lat, photoLng: NEAR.lng }), NOW)
      const { distanceM } = prisma.claimRequest.create.mock.calls[0][0].data
      expect(distanceM).toBeGreaterThan(100)
      expect(distanceM).toBeLessThan(120)
    })
  })
})

describe('DraftsController', () => {
  it('sits behind the ONLINE_CLAIMS flag, first, before authentication', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, DraftsController) as unknown[]
    expect(guards).toEqual([OnlineClaimsGuard, JwtAuthGuard, PermissionGuard])
  })

  it('answers 404 while the flag is off', () => {
    const saved = process.env.ONLINE_CLAIMS
    delete process.env.ONLINE_CLAIMS
    try {
      expect(() => new OnlineClaimsGuard().canActivate()).toThrow(NotFoundException)
    } finally {
      if (saved !== undefined) process.env.ONLINE_CLAIMS = saved
    }
  })

  it('passes the caller id through', async () => {
    const svc = {
      create: jest.fn().mockResolvedValue('c'),
      submit: jest.fn().mockResolvedValue('s'),
      duplicates: jest.fn().mockResolvedValue('d'),
    }
    const c = new DraftsController(svc as never)
    const req = { user: { sub: 'u9' } } as never
    await expect(c.create(req, { name: 'x' } as never)).resolves.toBe('c')
    await expect(c.submit(req, 'b1', {} as never)).resolves.toBe('s')
    await expect(c.duplicates({ name: 'x' } as never)).resolves.toBe('d')
    expect(svc.create).toHaveBeenCalledWith('u9', { name: 'x' })
    expect(svc.submit).toHaveBeenCalledWith('u9', 'b1', {})
  })

  it('is registered before BusinessesController so businesses/duplicates beats businesses/:id', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { BusinessModule } = require('./business.module') as { BusinessModule: object }
    const controllers = Reflect.getMetadata('controllers', BusinessModule) as { name: string }[]
    const names = controllers.map((c) => c.name)
    expect(names.indexOf('DraftsController')).toBeLessThan(names.indexOf('BusinessesController'))
  })
})
