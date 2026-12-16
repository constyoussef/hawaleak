import 'reflect-metadata'
import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ClaimChannel, ClaimStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { isMember, lockPlaceBusiness } from '../business/memberships'
import { OPEN_CLAIM_STATUSES } from './claim-transitions'
import {
  CLAIMS_PER_USER_PER_DAY,
  ClaimantClaimsService,
  OPEN_CLAIMS_PER_BUSINESS,
  RECLAIM_AFTER_DAYS,
} from './claimant-claims.service'
import { ClaimantClaimsController } from './claimant-claims.controller'
import { EvidenceService } from './evidence.service'
import { readExifGps } from './claim-evidence'

jest.mock('../business/memberships', () => ({
  ...jest.requireActual('../business/memberships'),
  lockPlaceBusiness: jest.fn(),
  isMember: jest.fn(),
}))
jest.mock('./claim-evidence', () => ({
  ...jest.requireActual('./claim-evidence'),
  readExifGps: jest.fn(),
}))

const NOW = new Date('2026-12-10T12:00:00Z')
const USER = 'user-1'
const KEY = `evidence/${USER}/abc-123.jpg`
const NEW_KEY = `evidence/${USER}/def-456.jpg`
const PLACE = { lat: 30, lng: 31 }
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000)

const dto = (over: Record<string, unknown> = {}) =>
  ({
    placeId: 'p1',
    photoKey: KEY,
    photoLat: 30,
    photoLng: 31,
    photoAccuracyM: 12,
    photoTakenAt: hoursAgo(1),
    note: 'I run it',
    ...over,
  }) as never

const row = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  placeId: 'p1',
  channel: ClaimChannel.ONLINE,
  status: ClaimStatus.PENDING,
  infoRequest: null,
  reason: null,
  createdAt: NOW,
  decidedAt: null,
  place: { name: 'Shop', nameAr: 'محل' },
  ...over,
})

describe('ClaimantClaimsService', () => {
  const prisma = {
    place: { findFirst: jest.fn() },
    claimRequest: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    business: { updateMany: jest.fn() },
    auditEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  }
  const storage = { presignUpload: jest.fn(), readHead: jest.fn(), delete: jest.fn() }
  let service: ClaimantClaimsService

  beforeEach(async () => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma))
    prisma.place.findFirst.mockResolvedValue(PLACE)
    prisma.claimRequest.findFirst.mockResolvedValue(null)
    prisma.claimRequest.count.mockResolvedValue(0)
    prisma.claimRequest.create.mockResolvedValue(row())
    prisma.claimRequest.findUniqueOrThrow.mockResolvedValue(row())
    ;(lockPlaceBusiness as jest.Mock).mockResolvedValue('b1')
    ;(isMember as jest.Mock).mockResolvedValue(false)
    storage.readHead.mockResolvedValue(Buffer.from('jpeg'))
    ;(readExifGps as jest.Mock).mockResolvedValue({ lat: 30.0001, lng: 31.0001 })
    const mod = await Test.createTestingModule({
      providers: [
        ClaimantClaimsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EvidenceService, useValue: storage },
      ],
    }).compile()
    service = mod.get(ClaimantClaimsService)
  })

  it('exports the documented limits', () => {
    expect([CLAIMS_PER_USER_PER_DAY, OPEN_CLAIMS_PER_BUSINESS, RECLAIM_AFTER_DAYS]).toEqual([3, 5, 7])
  })

  describe('presign', () => {
    it('presigns for the caller and wraps in data', async () => {
      storage.presignUpload.mockResolvedValue({ uploadUrl: 'u', key: 'k', expiresIn: 300 })
      await expect(service.presign(USER, 100)).resolves.toEqual({
        data: { uploadUrl: 'u', key: 'k', expiresIn: 300 },
      })
      expect(storage.presignUpload).toHaveBeenCalledWith(USER, 100)
    })
  })

  describe('submit', () => {
    it('creates a PENDING ONLINE claim with EXIF and distance, audits it, takes the user lock', async () => {
      const res = await service.submit(USER, dto(), NOW)
      expect(res.data).toMatchObject({ id: 'c1', placeName: 'Shop', placeNameAr: 'محل', status: 'PENDING' })
      expect(res.data).not.toHaveProperty('photoKey')
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1)
      expect(lockPlaceBusiness).toHaveBeenCalledWith(prisma, 'p1')
      const data = prisma.claimRequest.create.mock.calls[0][0].data
      expect(data).toMatchObject({
        businessId: 'b1',
        placeId: 'p1',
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
        note: 'I run it',
      })
      const audit = prisma.auditEvent.create.mock.calls[0][0].data
      expect(audit).toMatchObject({
        actorId: USER,
        actorDomain: 'business',
        action: 'claim.submitted',
        entityType: 'ClaimRequest',
        entityId: 'c1',
      })
      expect(audit.after).toEqual({ status: 'PENDING', placeId: 'p1', businessId: 'b1', distanceM: 0 })
      expect(JSON.stringify(audit)).not.toContain('photoLat')
    })

    it('reads the photo before the transaction starts', async () => {
      await service.submit(USER, dto(), NOW)
      expect(storage.readHead.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.$transaction.mock.invocationCallOrder[0],
      )
    })

    it('stores null EXIF when the photo has none, and the gps distance still', async () => {
      ;(readExifGps as jest.Mock).mockResolvedValue(null)
      await service.submit(USER, dto({ photoLat: 30.001 }), NOW)
      const data = prisma.claimRequest.create.mock.calls[0][0].data
      expect(data.exifLat).toBeNull()
      expect(data.exifLng).toBeNull()
      expect(data.distanceM).toBeGreaterThan(100)
    })

    it('stores no note when it is empty', async () => {
      await service.submit(USER, dto({ note: undefined }), NOW)
      expect(prisma.claimRequest.create.mock.calls[0][0].data.note).toBeNull()
    })

    it('does not block a claim on a business that already has an Owner', async () => {
      prisma.claimRequest.count.mockResolvedValue(0)
      await expect(service.submit(USER, dto(), NOW)).resolves.toBeDefined()
    })

    it('404s for a place that is not public, before any storage call', async () => {
      prisma.place.findFirst.mockResolvedValue(null)
      await expect(service.submit(USER, dto(), NOW)).rejects.toBeInstanceOf(NotFoundException)
      expect(storage.readHead).not.toHaveBeenCalled()
      expect(prisma.place.findFirst.mock.calls[0][0].where).toMatchObject({ id: 'p1' })
    })

    it('404s when the place stops being public under the lock', async () => {
      prisma.place.findFirst.mockResolvedValueOnce(PLACE).mockResolvedValueOnce(null)
      await expect(service.submit(USER, dto(), NOW)).rejects.toBeInstanceOf(NotFoundException)
    })

    it('404s when the place has no business to lock', async () => {
      ;(lockPlaceBusiness as jest.Mock).mockResolvedValue(null)
      await expect(service.submit(USER, dto(), NOW)).rejects.toBeInstanceOf(NotFoundException)
    })

    it.each([`evidence/other/abc.jpg`, 'evidence/user-1/../x.jpg', 'places/a.jpg', 'evidence/user-1/a.png'])(
      '400s for the key %s',
      async (photoKey) => {
        await expect(service.submit(USER, dto({ photoKey }), NOW)).rejects.toBeInstanceOf(BadRequestException)
        expect(storage.readHead).not.toHaveBeenCalled()
      },
    )

    it('400s when the photo was never uploaded', async () => {
      storage.readHead.mockResolvedValue(null)
      await expect(service.submit(USER, dto(), NOW)).rejects.toThrow('Upload the photo first')
      expect(prisma.claimRequest.create).not.toHaveBeenCalled()
    })

    it('409s when the key is already on a claim', async () => {
      prisma.claimRequest.findFirst.mockImplementation(async ({ where }) =>
        where.photoKey ? { id: 'other' } : null,
      )
      await expect(service.submit(USER, dto(), NOW)).rejects.toThrow('already used')
    })

    it('409s for an existing active member', async () => {
      ;(isMember as jest.Mock).mockResolvedValue(true)
      await expect(service.submit(USER, dto(), NOW)).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.claimRequest.create).not.toHaveBeenCalled()
    })

    it('409s when the user already has an open claim on the business', async () => {
      prisma.claimRequest.findFirst.mockImplementation(async ({ where }) =>
        where.status?.in === OPEN_CLAIM_STATUSES ? { id: 'open' } : null,
      )
      await expect(service.submit(USER, dto(), NOW)).rejects.toThrow('open claim')
    })

    describe('re-claim after a rejection', () => {
      it('409s inside 7 days and says when to try again', async () => {
        prisma.claimRequest.findFirst.mockImplementation(async ({ where }) =>
          where.status === ClaimStatus.REJECTED ? { decidedAt: new Date(NOW.getTime() - 2 * 86_400_000) } : null,
        )
        await expect(service.submit(USER, dto(), NOW)).rejects.toThrow(
          `after ${new Date(NOW.getTime() + 5 * 86_400_000).toISOString()}`,
        )
      })

      it('asks only for rejections decided inside the window, and allows later ones', async () => {
        await service.submit(USER, dto(), NOW)
        const q = prisma.claimRequest.findFirst.mock.calls
          .map((c) => c[0].where)
          .find((w) => w.status === ClaimStatus.REJECTED)
        expect(q.decidedAt.gt).toEqual(new Date(NOW.getTime() - 7 * 86_400_000))
        expect(prisma.claimRequest.create).toHaveBeenCalled()
      })
    })

    it('429s at 3 online claims in 24 hours', async () => {
      prisma.claimRequest.count.mockImplementation(async ({ where }) => (where.claimantId ? 3 : 0))
      const err = await service.submit(USER, dto(), NOW).catch((e) => e)
      expect(err).toBeInstanceOf(HttpException)
      expect(err.getStatus()).toBe(429)
      const where = prisma.claimRequest.count.mock.calls[0][0].where
      expect(where).toMatchObject({ claimantId: USER, channel: 'ONLINE' })
      expect(where.createdAt.gte).toEqual(hoursAgo(24))
    })

    it('allows the 3rd claim of the day (2 before)', async () => {
      prisma.claimRequest.count.mockImplementation(async ({ where }) => (where.claimantId ? 2 : 0))
      await expect(service.submit(USER, dto(), NOW)).resolves.toBeDefined()
    })

    it('409s at 5 open claims on the business, allows 4', async () => {
      prisma.claimRequest.count.mockImplementation(async ({ where }) => (where.businessId ? 5 : 0))
      await expect(service.submit(USER, dto(), NOW)).rejects.toBeInstanceOf(ConflictException)
      prisma.claimRequest.count.mockImplementation(async ({ where }) => (where.businessId ? 4 : 0))
      await expect(service.submit(USER, dto(), NOW)).resolves.toBeDefined()
    })

    it.each([
      ['6 minutes in the future', new Date(NOW.getTime() + 6 * 60_000)],
      ['25 hours old', hoursAgo(25)],
    ])('400s for a photo time %s', async (_n, photoTakenAt) => {
      await expect(service.submit(USER, dto({ photoTakenAt }), NOW)).rejects.toBeInstanceOf(BadRequestException)
      expect(storage.readHead).not.toHaveBeenCalled()
    })

    it.each([
      ['4 minutes ahead', new Date(NOW.getTime() + 4 * 60_000)],
      ['23 hours old', hoursAgo(23)],
    ])('accepts a photo time %s', async (_n, photoTakenAt) => {
      await expect(service.submit(USER, dto({ photoTakenAt }), NOW)).resolves.toBeDefined()
    })
  })

  describe('mine', () => {
    it('lists the caller newest first, max 50, without evidence', async () => {
      prisma.claimRequest.findMany.mockResolvedValue([row()])
      const res = await service.mine(USER)
      const q = prisma.claimRequest.findMany.mock.calls[0][0]
      expect(q.where).toEqual({ claimantId: USER })
      expect(q.orderBy).toEqual({ createdAt: 'desc' })
      expect(q.take).toBe(50)
      for (const k of ['photoKey', 'exifLat', 'distanceM', 'photoLat', 'note']) expect(q.select).not.toHaveProperty(k)
      expect(res.data[0]).toEqual({
        id: 'c1',
        placeId: 'p1',
        placeName: 'Shop',
        placeNameAr: 'محل',
        channel: 'ONLINE',
        status: 'PENDING',
        infoRequest: null,
        reason: null,
        createdAt: NOW,
        decidedAt: null,
      })
    })
  })

  describe('withdraw', () => {
    it("404s for another user's claim (and an unknown one)", async () => {
      await expect(service.withdraw(USER, 'c1', NOW)).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.claimRequest.findFirst.mock.calls[0][0].where).toEqual({ id: 'c1', claimantId: USER })
    })

    it.each([ClaimStatus.APPROVED, ClaimStatus.REJECTED, ClaimStatus.WITHDRAWN])('409s from %s', async (status) => {
      prisma.claimRequest.findFirst.mockResolvedValue({ status })
      await expect(service.withdraw(USER, 'c1', NOW)).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
    })

    it.each(OPEN_CLAIM_STATUSES)('withdraws from %s with reason claimant and audits it', async (status) => {
      prisma.claimRequest.findFirst.mockResolvedValue({ status, businessId: 'b1' })
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 1 })
      prisma.claimRequest.findUniqueOrThrow.mockResolvedValue(row({ status: 'WITHDRAWN', reason: 'claimant' }))
      const res = await service.withdraw(USER, 'c1', NOW)
      expect(res.data.status).toBe('WITHDRAWN')
      // A draft with no other open claim goes back to UNVERIFIED so it can be sent again.
      expect(prisma.business.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ id: 'b1', status: 'DRAFT', verification: 'PENDING' }),
        data: { verification: 'UNVERIFIED', version: { increment: 1 } },
      })
      const u = prisma.claimRequest.updateMany.mock.calls[0][0]
      expect(u.where).toEqual({ id: 'c1', claimantId: USER, status: { in: OPEN_CLAIM_STATUSES } })
      expect(u.data).toEqual({ status: 'WITHDRAWN', reason: 'claimant', decidedAt: NOW })
      expect(prisma.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        actorId: USER,
        actorDomain: 'business',
        action: 'claim.withdrawn',
        entityId: 'c1',
        reason: 'claimant',
      })
    })

    it('409s and writes no audit when a decision won the race (count 0)', async () => {
      prisma.claimRequest.findFirst.mockResolvedValue({ status: ClaimStatus.PENDING })
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.withdraw(USER, 'c1', NOW)).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })
  })

  describe('answer', () => {
    const PHOTO = {
      photoKey: NEW_KEY,
      photoLat: 30,
      photoLng: 31,
      photoAccuracyM: 8,
      photoTakenAt: hoursAgo(1),
    }
    const waiting = (over: Record<string, unknown> = {}) => ({
      status: ClaimStatus.MORE_INFO_REQUIRED,
      note: 'first message',
      photoKey: KEY,
      place: PLACE,
      ...over,
    })
    beforeEach(() => {
      prisma.claimRequest.findFirst.mockImplementation(async ({ where }) =>
        where.id === 'c1' ? waiting() : null,
      )
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 1 })
      prisma.claimRequest.findUniqueOrThrow.mockResolvedValue(row({ status: 'UNDER_REVIEW' }))
    })

    it("404s for another user's claim", async () => {
      prisma.claimRequest.findFirst.mockResolvedValue(null)
      await expect(service.answer(USER, 'c1', { note: 'x' }, NOW)).rejects.toBeInstanceOf(NotFoundException)
    })

    it.each([ClaimStatus.PENDING, ClaimStatus.UNDER_REVIEW, ClaimStatus.APPROVED, ClaimStatus.WITHDRAWN])(
      '409s from %s',
      async (status) => {
        prisma.claimRequest.findFirst.mockResolvedValue(waiting({ status }))
        await expect(service.answer(USER, 'c1', { note: 'x' }, NOW)).rejects.toBeInstanceOf(ConflictException)
      },
    )

    it('appends the note, keeps the earlier text, moves to UNDER_REVIEW, touches no photo', async () => {
      const res = await service.answer(USER, 'c1', { note: 'here is more' }, NOW)
      expect(res.data.status).toBe('UNDER_REVIEW')
      const u = prisma.claimRequest.updateMany.mock.calls[0][0]
      expect(u.where).toEqual({ id: 'c1', claimantId: USER, status: 'MORE_INFO_REQUIRED' })
      expect(u.data.status).toBe('UNDER_REVIEW')
      expect(u.data.note).toMatch(/^first message\n\n--- Answer, .+ ---\nhere is more$/)
      expect(u.data).not.toHaveProperty('photoKey')
      expect(u.data).not.toHaveProperty('infoRequest')
      expect(storage.readHead).not.toHaveBeenCalled()
      expect(storage.delete).not.toHaveBeenCalled()
      expect(prisma.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        actorId: USER,
        actorDomain: 'business',
        action: 'claim.info_answered',
        entityId: 'c1',
      })
    })

    it('starts the note with the marker when there was none', async () => {
      prisma.claimRequest.findFirst.mockResolvedValue(waiting({ note: null }))
      await service.answer(USER, 'c1', { note: 'hi' }, NOW)
      expect(prisma.claimRequest.updateMany.mock.calls[0][0].data.note).toMatch(/^--- Answer, .+ ---\nhi$/)
    })

    it('with a new photo: recomputes EXIF and distance, then deletes the old object after commit', async () => {
      const res = await service.answer(USER, 'c1', { note: 'n', ...PHOTO }, NOW)
      expect(res.data.status).toBe('UNDER_REVIEW')
      const data = prisma.claimRequest.updateMany.mock.calls[0][0].data
      expect(data).toMatchObject({ ...PHOTO, exifLat: 30.0001, exifLng: 31.0001, distanceM: 0 })
      expect(storage.readHead).toHaveBeenCalledWith(NEW_KEY)
      expect(storage.delete).toHaveBeenCalledWith(KEY)
      expect(storage.delete.mock.invocationCallOrder[0]).toBeGreaterThan(
        prisma.$transaction.mock.invocationCallOrder[0],
      )
    })

    it('does not delete the old photo when the update lost the race', async () => {
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.answer(USER, 'c1', { note: 'n', ...PHOTO }, NOW)).rejects.toBeInstanceOf(
        ConflictException,
      )
      expect(storage.delete).not.toHaveBeenCalled()
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })

    it('still succeeds when deleting the old photo fails', async () => {
      storage.delete.mockRejectedValue(new Error('r2 down'))
      await expect(service.answer(USER, 'c1', { note: 'n', ...PHOTO }, NOW)).resolves.toBeDefined()
    })

    it('409s when the conditional update loses a race (count 0)', async () => {
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.answer(USER, 'c1', { note: 'x' }, NOW)).rejects.toBeInstanceOf(ConflictException)
    })

    it('400s on a partial photo', async () => {
      await expect(
        service.answer(USER, 'c1', { note: 'n', photoKey: NEW_KEY, photoLat: 30 }, NOW),
      ).rejects.toBeInstanceOf(BadRequestException)
    })

    it('400s on a foreign key, a missing upload and a stale photo time', async () => {
      await expect(
        service.answer(USER, 'c1', { note: 'n', ...PHOTO, photoKey: 'evidence/other/x.jpg' }, NOW),
      ).rejects.toBeInstanceOf(BadRequestException)
      storage.readHead.mockResolvedValue(null)
      await expect(service.answer(USER, 'c1', { note: 'n', ...PHOTO }, NOW)).rejects.toThrow('Upload the photo first')
      await expect(
        service.answer(USER, 'c1', { note: 'n', ...PHOTO, photoTakenAt: hoursAgo(30) }, NOW),
      ).rejects.toBeInstanceOf(BadRequestException)
    })

    it('409s when the new key is already on a claim (including this one)', async () => {
      prisma.claimRequest.findFirst.mockImplementation(async ({ where }) =>
        where.photoKey ? { id: 'x' } : where.id === 'c1' ? waiting() : null,
      )
      await expect(service.answer(USER, 'c1', { note: 'n', ...PHOTO }, NOW)).rejects.toThrow('already used')
    })
  })
})

describe('ClaimantClaimsController', () => {
  it('wraps nothing twice and passes the caller id through', async () => {
    const svc = { presign: jest.fn().mockResolvedValue('a'), mine: jest.fn().mockResolvedValue('b') }
    const c = new ClaimantClaimsController(svc as never)
    const req = { user: { sub: 'u9' } } as never
    await expect(c.presign(req, { sizeBytes: 5 })).resolves.toBe('a')
    await expect(c.mine(req)).resolves.toBe('b')
    expect(svc.presign).toHaveBeenCalledWith('u9', 5)
    expect(svc.mine).toHaveBeenCalledWith('u9')
  })
})
