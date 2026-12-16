import { ConfigService } from '@nestjs/config'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { validate } from 'class-validator'
import { plainToInstance } from 'class-transformer'
import { UserRole } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { PERMISSION_KEY } from '../auth/permission.decorator'
import { roleHas } from '../auth/permissions'
import { DoctorsService } from '../doctors/doctors.service'
import { PlacesService } from '../places/places.service'
import { UploadsController } from '../uploads/uploads.controller'
import { OwnerController } from './owner.controller'
import { OwnerUpdatePlaceDto } from './dto/owner.dto'
import { OwnerService } from './owner.service'
import { ChangesService } from '../changes/changes.service'
import { fakeChangesService } from '../changes/testing'
import { ownerActor } from '../changes/change-diff'
import { BusinessAccess } from '../business/business-access.service'

describe('OwnerService', () => {
  const R2 = 'https://photos.hawaleak.com'
  const config = {
    get: jest.fn((key: string) =>
      key === 'R2_PUBLIC_BASE_URL' ? `${R2}/` : undefined,
    ),
  }
  let service: OwnerService
  const prisma = {
    place: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
    },
    businessMembership: { findUnique: jest.fn(), findMany: jest.fn() },
    doctorPractice: { findUnique: jest.fn() },
  }
  const places = { setHours: jest.fn() }
  const doctors = { upsertPractice: jest.fn(), findOne: jest.fn() }
  const row = {
    id: 'p1',
    hours: [],
    hoursExceptions: [],
    statusOverride: null,
    overrideUntil: null,
  }

  let changes = fakeChangesService()

  beforeEach(async () => {
    jest.clearAllMocks()
    changes = fakeChangesService()
    // Write paths run in an interactive transaction; the fake runs it on prisma itself.
    ;(prisma as { $transaction?: unknown }).$transaction = jest.fn(
      (cb: (tx: unknown) => unknown) => cb(prisma),
    )
    prisma.place.findUniqueOrThrow.mockResolvedValue(row)
    const moduleRef = await Test.createTestingModule({
      providers: [
        OwnerService,
        { provide: PrismaService, useValue: prisma },
        { provide: ChangesService, useValue: changes },
        { provide: PlacesService, useValue: places },
        { provide: DoctorsService, useValue: doctors },
        { provide: ConfigService, useValue: config },
        BusinessAccess,
      ],
    }).compile()
    service = moduleRef.get(OwnerService)
  })

  // The real BusinessAccess runs on the prisma fake: place p1 is in business b1.
  const member = (role: string, placeIds: string[] = [], status = 'ACTIVE') => {
    prisma.place.findUnique.mockResolvedValue({ businessId: 'b1' })
    prisma.businessMembership.findUnique.mockResolvedValue({
      id: 'm1',
      businessId: 'b1',
      userId: 'me',
      role,
      status,
      version: 0,
      branches: placeIds.map((placeId) => ({ placeId })),
      business: { status: 'ACTIVE' },
    })
  }
  const owns = () => member('OWNER')

  describe('ownership (P1.4: memberships)', () => {
    it("checks the caller's membership of the place's business", async () => {
      owns()
      await service.assertOwns('p1', 'me')
      expect(prisma.place.findUnique).toHaveBeenCalledWith({
        where: { id: 'p1' },
        select: { businessId: true },
      })
      expect(prisma.businessMembership.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { businessId_userId: { businessId: 'b1', userId: 'me' } },
        }),
      )
    })

    it.each([
      ['OWNER', []],
      ['ADMIN', []],
      ['BRANCH_MANAGER', ['p1']],
      ['EDITOR', []],
    ])('lets a %s with branches %j edit the place', async (role, placeIds) => {
      member(role, placeIds)
      await expect(service.assertOwns('p1', 'me')).resolves.toBeUndefined()
    })

    it.each([
      ['a STAFF member', () => member('STAFF')],
      ['a VIEWER', () => member('VIEWER')],
      ['an EDITOR limited to another branch', () => member('EDITOR', ['p2'])],
      ['a removed member', () => member('OWNER', [], 'REMOVED')],
      ['a suspended member', () => member('OWNER', [], 'SUSPENDED')],
      ['a place without a business', () => prisma.place.findUnique.mockResolvedValue({ businessId: null })],
    ])('404s for %s', async (_n, setup) => {
      setup()
      await expect(service.assertOwns('p1', 'me')).rejects.toBeInstanceOf(NotFoundException)
    })

    it.each([
      ['a non-owner (or a removed owner)', null],
      ['a missing place', null],
    ])('404s for %s on every route', async (_n, found) => {
      prisma.place.findUnique.mockResolvedValue({ businessId: 'b1' })
      prisma.businessMembership.findUnique.mockResolvedValue(found)
      const calls = [
        service.findOne('p1', 'me'),
        service.update('p1', 'me', { phone: '1' }),
        service.setHours('p1', 'me', { weekly: [] }),
        service.setStatus('p1', 'me', { status: null }),
        service.setPractice('p1', 'd1', 'me', {}),
      ]
      for (const c of calls)
        await expect(c).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.place.update).not.toHaveBeenCalled()
      expect(places.setHours).not.toHaveBeenCalled()
      expect(doctors.upsertPractice).not.toHaveBeenCalled()
    })

    it("lists the places the caller's memberships may see, STAFF and VIEWER included", async () => {
      prisma.businessMembership.findMany.mockResolvedValue([
        { businessId: 'b1', role: 'OWNER', status: 'ACTIVE', branches: [], business: { status: 'ACTIVE' } },
        { businessId: 'b2', role: 'EDITOR', status: 'ACTIVE', branches: [{ placeId: 'p7' }], business: { status: 'ACTIVE' } },
        { businessId: 'b3', role: 'VIEWER', status: 'ACTIVE', branches: [], business: { status: 'ACTIVE' } },
      ])
      prisma.place.findMany.mockResolvedValue([row])
      const res = await service.list('me')
      expect(prisma.businessMembership.findMany.mock.calls[0][0].where).toEqual({
        userId: 'me',
        status: 'ACTIVE',
      })
      expect(prisma.place.findMany.mock.calls[0][0].where).toEqual({
        OR: [{ businessId: 'b1' }, { businessId: 'b2', id: { in: ['p7'] } }, { businessId: 'b3' }],
      })
      expect(res.items[0]).toMatchObject({
        id: 'p1',
        statusOverride: null,
        overrideUntil: null,
        openStatus: null,
      })
    })

    it('returns businessId (not omitted) so clients can group branches by business', async () => {
      prisma.businessMembership.findMany.mockResolvedValue([
        { businessId: 'b1', role: 'OWNER', status: 'ACTIVE', branches: [], business: { status: 'ACTIVE' } },
      ])
      prisma.place.findMany.mockResolvedValue([{ ...row, businessId: 'b1' }])
      const res = await service.list('me')
      const omit = prisma.place.findMany.mock.calls[0][0].omit
      expect(omit.businessId).toBe(false)
      expect(omit.notes).toBe(true)
      expect(res.items[0]).toMatchObject({ id: 'p1', businessId: 'b1' })
    })

    it.each(['STAFF', 'VIEWER'])('a %s sees their branches, limited to the ones they are on', async (role) => {
      prisma.businessMembership.findMany.mockResolvedValue([
        { businessId: 'b3', role, status: 'ACTIVE', branches: [{ placeId: 'p1' }], business: { status: 'ACTIVE' } },
      ])
      prisma.place.findMany.mockResolvedValue([row])
      const res = await service.list('me')
      expect(prisma.place.findMany.mock.calls[0][0].where).toEqual({
        OR: [{ businessId: 'b3', id: { in: ['p1'] } }],
      })
      expect(res.items).toHaveLength(1)
    })

    it('lists nothing, without a place query, for a user with no active membership', async () => {
      prisma.businessMembership.findMany.mockResolvedValue([])
      await expect(service.list('me')).resolves.toEqual({ items: [] })
      expect(prisma.place.findMany).not.toHaveBeenCalled()
    })

    it.each(['STAFF', 'VIEWER'])('a %s can open a branch but every write 404s and writes nothing', async (role) => {
      member(role)
      await expect(service.findOne('p1', 'me')).resolves.toMatchObject({ id: 'p1' })
      member(role)
      await expect(service.update('p1', 'me', { phone: '1' })).rejects.toBeInstanceOf(NotFoundException)
      member(role)
      await expect(service.setHours('p1', 'me', { weekly: [] })).rejects.toBeInstanceOf(NotFoundException)
      member(role)
      await expect(service.setStatus('p1', 'me', { status: null })).rejects.toBeInstanceOf(NotFoundException)
      member(role)
      await expect(service.setPractice('p1', 'd1', 'me', {})).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.place.update).not.toHaveBeenCalled()
      expect(places.setHours).not.toHaveBeenCalled()
      expect(doctors.upsertPractice).not.toHaveBeenCalled()
    })
  })

  describe('update', () => {
    it('writes only whitelisted fields, even if the object carries more', async () => {
      owns()
      const dirty = {
        phone: '0101',
        offerings: 'x',
        hasDelivery: true,
        name: 'Hacked',
        ownerId: 'evil',
        type: 'PHARMACY',
        lat: 1,
        notes: 'n',
        statusOverride: 'OPEN',
      } as unknown as OwnerUpdatePlaceDto
      await service.update('p1', 'me', dirty)
      expect(prisma.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { phone: '0101', offerings: 'x', hasDelivery: true },
      })
    })

    it('logs each changed field with the owner as actor (M1.4)', async () => {
      owns()
      prisma.place.findUniqueOrThrow.mockResolvedValue({
        ...row,
        phone: '01000000000',
        hasDelivery: false,
      })
      await service.update('p1', 'me', {
        phone: '01111111111',
        hasDelivery: false,
      })
      expect(changes.record).toHaveBeenCalledWith(
        expect.anything(),
        'p1',
        ownerActor('me'),
        [{ field: 'phone', oldValue: '01000000000', newValue: '01111111111' }],
      )
    })

    it('accepts photos from our own uploads and clears with null', async () => {
      owns()
      await service.update('p1', 'me', {
        coverImage: `${R2}/places/a.jpg`,
        images: [`${R2}/places/b.jpg`],
        menuUrl: 'https://facebook.com/x/menu',
      } as OwnerUpdatePlaceDto)
      expect(prisma.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: {
          coverImage: `${R2}/places/a.jpg`,
          images: [`${R2}/places/b.jpg`],
          menuUrl: 'https://facebook.com/x/menu',
        },
      })
      owns()
      await service.update('p1', 'me', {
        coverImage: null,
      } as OwnerUpdatePlaceDto)
      expect(prisma.place.update).toHaveBeenLastCalledWith({
        where: { id: 'p1' },
        data: { coverImage: null },
      })
    })

    it('rejects photo URLs that are not our uploads, writing nothing', async () => {
      prisma.place.update.mockClear()
      for (const bad of [
        { coverImage: 'https://evil.example.com/places/a.jpg' },
        { coverImage: `${R2}.evil.com/places/a.jpg` },
        { images: [`${R2}/places/ok.jpg`, 'https://evil.example.com/x.jpg'] },
      ]) {
        owns()
        await expect(
          service.update('p1', 'me', bad as OwnerUpdatePlaceDto),
        ).rejects.toThrow('Photos must be uploaded through the app')
      }
      expect(prisma.place.update).not.toHaveBeenCalled()
    })

    it('owners set landmark and access notes directly, logged as OWNER (BL1.4)', async () => {
      owns()
      prisma.place.findUniqueOrThrow.mockResolvedValue({
        ...row,
        landmark: null,
        accessNotes: null,
      })
      await service.update('p1', 'me', {
        landmark: 'جنب بنك مصر',
        landmarkAr: 'جنب بنك مصر',
        accessNotes: 'second floor',
        accessNotesAr: 'الدور التاني',
      })
      expect(prisma.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: {
          landmark: 'جنب بنك مصر',
          landmarkAr: 'جنب بنك مصر',
          accessNotes: 'second floor',
          accessNotesAr: 'الدور التاني',
        },
      })
      const changed = changes.record.mock.calls[0][3] as { field: string }[]
      expect(changed.map((c) => c.field).sort()).toEqual([
        'accessNotes',
        'accessNotesAr',
        'landmark',
        'landmarkAr',
      ])
      expect(changes.record.mock.calls[0][2]).toEqual(ownerActor('me'))
    })

    it('a user who is not a member of the place gets 404 and nothing is written', async () => {
      prisma.place.findUnique.mockResolvedValue({ businessId: 'b1' })
      prisma.businessMembership.findUnique.mockResolvedValue(null)
      await expect(
        service.update('p1', 'stranger', { landmark: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.place.update).not.toHaveBeenCalled()
    })

    it('street, building number and the pin stay staff-only: the whitelist strips them', async () => {
      const { ValidationPipe } = await import('@nestjs/common')
      const pipe = new ValidationPipe({ whitelist: true, transform: true })
      const out = await pipe.transform(
        {
          landmark: '  جنب البنك ',
          street: 's',
          streetAr: 's',
          buildingNumber: '12',
          lat: 1,
          lng: 2,
          accuracyM: 5,
          locationStatus: 'VERIFIED',
        },
        { type: 'body', metatype: OwnerUpdatePlaceDto },
      )
      expect({ ...out }).toEqual({ landmark: 'جنب البنك' })
      // the service copies fields one by one, so even a smuggled object writes none of them
      owns()
      await service.update('p1', 'me', {
        street: 's',
        buildingNumber: '12',
        lat: 1,
        lng: 2,
      } as unknown as OwnerUpdatePlaceDto)
      expect(prisma.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: {},
      })
    })

    it('landmark and access notes: blank clears, lengths are capped', async () => {
      const blank = plainToInstance(OwnerUpdatePlaceDto, { landmark: '   ' })
      expect(blank.landmark).toBeNull()
      expect(await validate(blank)).toHaveLength(0)
      for (const [field, max] of [
        ['landmark', 120],
        ['landmarkAr', 120],
        ['accessNotes', 300],
        ['accessNotesAr', 300],
      ] as const) {
        const ok = plainToInstance(OwnerUpdatePlaceDto, { [field]: 'x'.repeat(max) })
        expect(await validate(ok)).toHaveLength(0)
        const long = plainToInstance(OwnerUpdatePlaceDto, { [field]: 'x'.repeat(max + 1) })
        expect((await validate(long)).length).toBeGreaterThan(0)
      }
    })

    it('the DTO strips unknown fields under the global whitelist pipe and caps images', async () => {
      const { ValidationPipe } = await import('@nestjs/common')
      const pipe = new ValidationPipe({ whitelist: true, transform: true })
      const out = await pipe.transform(
        { name: 'x', ownerId: 'evil', phone: '010' },
        { type: 'body', metatype: OwnerUpdatePlaceDto },
      )
      expect({ ...out }).toEqual({ phone: '010' })

      const tooMany = plainToInstance(OwnerUpdatePlaceDto, {
        images: Array.from(
          { length: 11 },
          () => 'https://cdn.example.com/a.jpg',
        ),
      })
      expect((await validate(tooMany)).length).toBeGreaterThan(0)
      const bad = plainToInstance(OwnerUpdatePlaceDto, {
        images: ['not a url'],
      })
      expect((await validate(bad)).length).toBeGreaterThan(0)
      const long = plainToInstance(OwnerUpdatePlaceDto, {
        offerings: 'x'.repeat(301),
      })
      expect((await validate(long)).length).toBeGreaterThan(0)
    })
  })

  describe('setStatus', () => {
    const now = new Date('2027-01-04T10:00:00Z')
    const hours = (h: number) =>
      new Date(now.getTime() + h * 3_600_000).toISOString()

    it('rejects a missing until', async () => {
      owns()
      await expect(
        service.setStatus('p1', 'me', { status: 'CLOSED' as any }, now),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
    it('rejects a past until', async () => {
      owns()
      await expect(
        service.setStatus(
          'p1',
          'me',
          { status: 'CLOSED' as any, until: hours(-1) },
          now,
        ),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
    it('rejects more than 24 hours ahead', async () => {
      owns()
      await expect(
        service.setStatus(
          'p1',
          'me',
          { status: 'OPEN' as any, until: hours(24.5) },
          now,
        ),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(prisma.place.update).not.toHaveBeenCalled()
    })
    it('stores a valid override', async () => {
      owns()
      await service.setStatus(
        'p1',
        'me',
        { status: 'CLOSED' as any, until: hours(24) },
        now,
      )
      expect(prisma.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { statusOverride: 'CLOSED', overrideUntil: new Date(hours(24)) },
      })
    })
    it('null clears both fields', async () => {
      owns()
      await service.setStatus('p1', 'me', { status: null }, now)
      expect(prisma.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { statusOverride: null, overrideUntil: null },
      })
    })
  })

  describe('hours and doctors', () => {
    it('reuses PlacesService.setHours', async () => {
      owns()
      await service.setHours('p1', 'me', { weekly: [] })
      expect(places.setHours).toHaveBeenCalledWith(
        'p1',
        { weekly: [] },
        ownerActor('me'),
      )
    })

    it('404s for a doctor without a practice at the place', async () => {
      owns()
      prisma.doctorPractice.findUnique.mockResolvedValue(null)
      await expect(
        service.setPractice('p1', 'd1', 'me', { fee: 100 }),
      ).rejects.toBeInstanceOf(NotFoundException)
      expect(doctors.upsertPractice).not.toHaveBeenCalled()
    })

    it('updates an existing practice and returns the public doctor view', async () => {
      owns()
      prisma.doctorPractice.findUnique.mockResolvedValue({ id: 'pr1' })
      doctors.findOne.mockResolvedValue({ id: 'd1' })
      const res = await service.setPractice('p1', 'd1', 'me', { fee: 100 })
      expect(doctors.upsertPractice).toHaveBeenCalledWith(
        'd1',
        'p1',
        { fee: 100 },
        ownerActor('me'),
      )
      expect(doctors.findOne).toHaveBeenCalledWith('d1', false)
      expect(res).toEqual({ id: 'd1' })
    })
  })
})

describe('permission metadata', () => {
  it('owner routes need owner.places, which only PLACE_OWNER holds', () => {
    expect(Reflect.getMetadata(PERMISSION_KEY, OwnerController)).toBe('owner.places')
    for (const role of Object.values(UserRole))
      expect(roleHas(role, 'owner.places')).toBe(role === UserRole.PLACE_OWNER)
  })
  it('presign admits staff and place owners, not plain users', () => {
    expect(Reflect.getMetadata(PERMISSION_KEY, UploadsController)).toBe('uploads.presign')
    expect(roleHas(UserRole.ADMIN, 'uploads.presign')).toBe(true)
    expect(roleHas(UserRole.DATA_ENTRY, 'uploads.presign')).toBe(true)
    expect(roleHas(UserRole.PLACE_OWNER, 'uploads.presign')).toBe(true)
    expect(roleHas(UserRole.USER, 'uploads.presign')).toBe(false)
  })
})
