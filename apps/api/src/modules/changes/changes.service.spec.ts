import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ChangeSource, Prisma, UserRole } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { ownerActor, staffActor } from './change-diff'
import { ChangesService } from './changes.service'

const ADMIN = { sub: 'admin1', role: UserRole.ADMIN }

const change = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  placeId: 'p1',
  actorId: 'o1',
  actorRole: UserRole.PLACE_OWNER,
  source: ChangeSource.OWNER,
  field: 'phone',
  oldValue: '01000000000',
  newValue: '01111111111',
  createdAt: new Date('2026-12-11T10:00:00Z'),
  revertedAt: null,
  revertedById: null,
  needsReview: true,
  reviewedAt: null,
  reviewedById: null,
  ...over,
})

describe('ChangesService (M1.4)', () => {
  let service: ChangesService
  const prisma = {
    $transaction: jest.fn(),
    place: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn() },
    placeHours: { deleteMany: jest.fn(), createMany: jest.fn() },
    placeHoursException: { deleteMany: jest.fn(), createMany: jest.fn() },
    placeChange: {
      createMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
  }

  beforeEach(async () => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma))
    prisma.placeChange.update.mockImplementation(async ({ data }) => ({ ...change(), ...data }))
    const moduleRef = await Test.createTestingModule({
      providers: [ChangesService, { provide: PrismaService, useValue: prisma }],
    }).compile()
    service = moduleRef.get(ChangesService)
  })

  describe('record', () => {
    it('one row per field; owner phone changes need review, staff ones do not', async () => {
      await service.record(prisma as never, 'p1', ownerActor('o1'), [
        { field: 'phone', oldValue: null, newValue: '0100' },
        { field: 'menuUrl', oldValue: 'a', newValue: 'b' },
      ])
      const rows = prisma.placeChange.createMany.mock.calls[0][0].data
      expect(rows).toMatchObject([
        { placeId: 'p1', actorId: 'o1', source: 'OWNER', field: 'phone', newValue: '0100', needsReview: true },
        { field: 'menuUrl', oldValue: 'a', needsReview: false },
      ])
      // An empty old value is stored as SQL NULL.
      expect(rows[0].oldValue).toBe(Prisma.DbNull)

      await service.record(prisma as never, 'p1', staffActor(ADMIN), [
        { field: 'phone', oldValue: '0100', newValue: '0111' },
      ])
      expect(prisma.placeChange.createMany.mock.calls[1][0].data[0]).toMatchObject({
        source: 'STAFF',
        needsReview: false,
      })
    })

    it('writes nothing when nothing changed', async () => {
      await service.record(prisma as never, 'p1', ownerActor('o1'), [])
      expect(prisma.placeChange.createMany).not.toHaveBeenCalled()
    })
  })

  describe('revert', () => {
    it('restores the old value, logs a SYSTEM change by the admin and closes the review', async () => {
      prisma.placeChange.findUnique.mockResolvedValue(change())
      prisma.placeChange.findFirst.mockResolvedValue(null)
      const res = await service.revert('c1', ADMIN)
      expect(prisma.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { phone: '01000000000' },
      })
      expect(prisma.placeChange.createMany.mock.calls[0][0].data[0]).toMatchObject({
        placeId: 'p1',
        actorId: 'admin1',
        actorRole: 'ADMIN',
        source: 'SYSTEM',
        field: 'phone',
        oldValue: '01111111111',
        newValue: '01000000000',
        needsReview: false,
      })
      expect(prisma.placeChange.update.mock.calls[0][0].data).toMatchObject({
        revertedById: 'admin1',
        needsReview: false,
        reviewedById: 'admin1',
      })
      expect(res.revertible).toBe(false)
    })

    it('409 when the field changed again since, or the change was already reverted', async () => {
      prisma.placeChange.findUnique.mockResolvedValue(change())
      prisma.placeChange.findFirst.mockResolvedValue({ id: 'c2' })
      await expect(service.revert('c1', ADMIN)).rejects.toBeInstanceOf(ConflictException)
      prisma.placeChange.findUnique.mockResolvedValue(change({ revertedAt: new Date() }))
      await expect(service.revert('c1', ADMIN)).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.place.update).not.toHaveBeenCalled()
    })

    it('400 for fields that are not revertible, 404 for an unknown change', async () => {
      prisma.placeChange.findUnique.mockResolvedValue(change({ field: 'categoryId' }))
      await expect(service.revert('c1', ADMIN)).rejects.toBeInstanceOf(BadRequestException)
      prisma.placeChange.findUnique.mockResolvedValue(null)
      await expect(service.revert('nope', ADMIN)).rejects.toBeInstanceOf(NotFoundException)
    })

    it('an attribute revert puts the key back (or removes it) and resyncs legacy columns', async () => {
      prisma.placeChange.findUnique.mockResolvedValue(
        change({ field: 'attributes.hasFreeWifi', oldValue: null, newValue: true }),
      )
      prisma.placeChange.findFirst.mockResolvedValue(null)
      prisma.place.findUniqueOrThrow.mockResolvedValue({
        type: 'CAFE',
        attributes: { hasFreeWifi: true, noiseLevel: 'quiet' },
      })
      await service.revert('c1', ADMIN)
      const data = prisma.place.update.mock.calls[0][0].data
      expect(data.attributes).toEqual({ noiseLevel: 'quiet' })
      expect(data.hasFreeWifi).toBe(false)
    })

    it('an hours revert replaces the schedule with the old one', async () => {
      const old = {
        weekly: [{ weekday: 1, opensMin: 600, closesMin: 900 }],
        exceptions: [
          { startsOn: '2027-03-01', endsOn: '2027-03-30', closed: true, opensMin: null, closesMin: null, label: null },
        ],
      }
      prisma.placeChange.findUnique.mockResolvedValue(change({ field: 'hours', oldValue: old, newValue: null }))
      prisma.placeChange.findFirst.mockResolvedValue(null)
      await service.revert('c1', ADMIN)
      expect(prisma.placeHours.deleteMany).toHaveBeenCalledWith({ where: { placeId: 'p1' } })
      expect(prisma.placeHours.createMany).toHaveBeenCalledWith({
        data: [{ weekday: 1, opensMin: 600, closesMin: 900, placeId: 'p1' }],
      })
      expect(prisma.placeHoursException.createMany.mock.calls[0][0].data[0]).toMatchObject({
        startsOn: new Date('2027-03-01'),
        closed: true,
        placeId: 'p1',
      })
    })
  })

  it('ack closes the review without touching the place', async () => {
    prisma.placeChange.findUnique.mockResolvedValue(change())
    const res = await service.ack('c1', ADMIN)
    expect(prisma.placeChange.update.mock.calls[0][0].data).toMatchObject({
      needsReview: false,
      reviewedById: 'admin1',
    })
    expect(res.needsReview).toBe(false)
    expect(prisma.place.update).not.toHaveBeenCalled()
  })

  it('list filters by needsReview and paginates', async () => {
    prisma.placeChange.findMany.mockResolvedValue([change()])
    prisma.placeChange.count.mockResolvedValue(1)
    const res = await service.list({ needsReview: true, page: 2, pageSize: 10 })
    expect(prisma.placeChange.findMany.mock.calls[0][0]).toMatchObject({
      where: { needsReview: true },
      skip: 10,
      take: 10,
    })
    expect(res).toMatchObject({ total: 1, page: 2, pageSize: 10 })
    expect(res.items[0].revertible).toBe(true)
  })
})
