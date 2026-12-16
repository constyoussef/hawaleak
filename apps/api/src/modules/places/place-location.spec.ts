import { ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { LocationSource, LocationStatus } from '@prisma/client'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { fakeAreaService } from '../area/testing'
import { CategoriesService } from '../categories/categories.service'
import { fakeCategoriesService } from '../categories/testing'
import { ChangesService } from '../changes/changes.service'
import { diffFields, isRevertible } from '../changes/change-diff'
import { fakeChangesService } from '../changes/testing'
import { CreatePlaceDto } from './dto/create-place.dto'
import { UpdatePlaceDto } from './dto/update-place.dto'
import { PlaceCategoryService } from './place-category.service'
import { PUBLIC_OMIT, withOpenStatus } from './place-response'
import { LocationService } from '../location/location.service'
import { PlacesService } from './places.service'

const pipe = new ValidationPipe({ whitelist: true, transform: true })
const through = (cls: new () => object, body: object) =>
  pipe.transform(body, { type: 'body', metatype: cls }) as Promise<Record<string, unknown>>

describe('Place location fields (BL1.4)', () => {
  describe('DTOs', () => {
    const base = { name: 'X', lat: 30.7, lng: 31.8 }

    it.each([
      ['street', 120],
      ['streetAr', 120],
      ['buildingNumber', 20],
      ['landmark', 120],
      ['landmarkAr', 120],
      ['accessNotes', 300],
      ['accessNotesAr', 300],
    ])('%s accepts %i characters and rejects one more (create and update)', async (field, max) => {
      for (const cls of [CreatePlaceDto, UpdatePlaceDto]) {
        const ok = plainToInstance(cls, { ...base, [field]: 'ع'.repeat(max) })
        expect(await validate(ok)).toHaveLength(0)
        const long = plainToInstance(cls, { ...base, [field]: 'ع'.repeat(max + 1) })
        expect((await validate(long)).length).toBeGreaterThan(0)
      }
    })

    it('trims, and turns an empty or blank string into null', async () => {
      const out = await through(CreatePlaceDto, {
        ...base,
        street: '  شارع النصر ',
        landmark: '',
        accessNotes: '   ',
        buildingNumber: ' 12 أ ',
      })
      expect(out).toMatchObject({ street: 'شارع النصر', landmark: null, accessNotes: null, buildingNumber: '12 أ' })
      const upd = await through(UpdatePlaceDto, { landmarkAr: '' })
      expect(upd.landmarkAr).toBeNull()
    })

    it('update keeps the fields optional and omitted ones absent', async () => {
      const out = await through(UpdatePlaceDto, { street: 'x' })
      expect(Object.keys(out)).toEqual(['street'])
    })

    it('accuracyM is an integer from 0 to 5000, numeric strings are accepted', async () => {
      for (const v of [0, 5, 5000, '12']) {
        expect(await validate(plainToInstance(CreatePlaceDto, { ...base, accuracyM: v }))).toHaveLength(0)
      }
      for (const v of [-1, 5001, 1.5, 'abc']) {
        expect((await validate(plainToInstance(CreatePlaceDto, { ...base, accuracyM: v }))).length).toBeGreaterThan(0)
      }
    })

    it('server-only location state is stripped from any body, even VERIFIED', async () => {
      const body = {
        ...base,
        locationStatus: 'VERIFIED',
        locationSource: 'FIELD_GPS',
        locationAccuracyM: 3,
        locationVerifiedAt: '2026-12-01T00:00:00Z',
        locationVerifiedById: 'u1',
        locationVersion: 99,
      }
      for (const cls of [CreatePlaceDto, UpdatePlaceDto]) {
        const out = await through(cls, body)
        for (const k of Object.keys(body).filter((k) => k.startsWith('location'))) expect(out).not.toHaveProperty(k)
      }
    })
  })

  describe('PlacesService writes', () => {
    const prisma = {
      $queryRaw: jest.fn(),
      business: { create: jest.fn() },
      place: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
      locationEvidence: { create: jest.fn() },
    }
    let service: PlacesService
    let changes = fakeChangesService()
    const staff = { sub: 'staff-1', role: 'DATA_ENTRY' as const, email: 's@x.com' }
    const body = { name: 'Pharmacy', type: 'PHARMACY', lat: 30.7, lng: 31.8 }
    const created = () => prisma.place.create.mock.calls[0][0].data
    const updated = () => prisma.place.update.mock.calls[0][0].data
    const stored = (over: object = {}) => ({
      id: 'p',
      categoryId: 'cat_pharmacy',
      attributes: {},
      lat: 30.7,
      lng: 31.8,
      street: null,
      landmark: null,
      locationSource: LocationSource.LEGACY,
      locationAccuracyM: null,
      locationStatus: LocationStatus.UNVERIFIED,
      locationVerifiedAt: null,
      locationVerifiedById: null,
      locationVersion: 0,
      hours: [],
      hoursExceptions: [],
      ...over,
    })

    beforeEach(async () => {
      jest.clearAllMocks()
      changes = fakeChangesService()
      ;(prisma as { $transaction?: unknown }).$transaction = jest.fn((cb: (tx: unknown) => unknown) => cb(prisma))
      prisma.business.create.mockResolvedValue({ id: 'b' })
      prisma.$queryRaw.mockResolvedValue([]) // no duplicate candidates
      prisma.place.create.mockResolvedValue({ id: 'n', hours: [], hoursExceptions: [] })
      prisma.place.findUnique.mockResolvedValue(stored())
      const moduleRef = await Test.createTestingModule({
        providers: [
          PlacesService,
          PlaceCategoryService,
          { provide: PrismaService, useValue: prisma },
          { provide: ChangesService, useValue: changes },
          { provide: AreaService, useValue: fakeAreaService() },
          { provide: LocationService, useValue: { submitEvidence: jest.fn() } },
          { provide: CategoriesService, useValue: fakeCategoriesService() },
        ],
      }).compile()
      service = moduleRef.get(PlacesService)
    })

    it('create: field collection with a GPS accuracy is FIELD_GPS and stores the accuracy', async () => {
      await service.create({ ...body, fieldCollected: true, accuracyM: 8, street: 'x' }, staff)
      expect(created()).toMatchObject({ locationSource: LocationSource.FIELD_GPS, locationAccuracyM: 8, street: 'x' })
      expect(created()).not.toHaveProperty('accuracyM')
      expect(created()).not.toHaveProperty('locationStatus')
      expect(created()).not.toHaveProperty('locationVersion')
    })

    it('create: field collection without an accuracy, or an admin entry, is ADMIN_PIN', async () => {
      await service.create({ ...body, fieldCollected: true }, staff)
      expect(created()).toMatchObject({ locationSource: LocationSource.ADMIN_PIN, locationAccuracyM: null })
      jest.clearAllMocks()
      await service.create({ ...body, accuracyM: 5 }, { ...staff, role: 'ADMIN' as const })
      expect(created()).toMatchObject({ locationSource: LocationSource.ADMIN_PIN, locationAccuracyM: 5 })
    })

    it('create: fieldCollected without a signed-in actor does not claim FIELD_GPS', async () => {
      await service.create({ ...body, fieldCollected: true, accuracyM: 5 }, undefined)
      expect(created().locationSource).toBe(LocationSource.ADMIN_PIN)
    })

    it('update with a moved pin: bumps the version, sets source and accuracy, unverifies a VERIFIED pin', async () => {
      prisma.place.findUnique.mockResolvedValue(
        stored({
          locationStatus: LocationStatus.VERIFIED,
          locationVerifiedAt: new Date(),
          locationVerifiedById: 'admin-1',
          locationVersion: 2,
        }),
      )
      await service.update('p', { lat: 30.71, fieldCollected: true, accuracyM: 6 })
      expect(updated()).toMatchObject({
        lat: 30.71,
        locationSource: LocationSource.FIELD_GPS,
        locationAccuracyM: 6,
        locationVersion: { increment: 1 },
        locationStatus: LocationStatus.UNVERIFIED,
        locationVerifiedAt: null,
        locationVerifiedById: null,
      })
      expect(updated()).not.toHaveProperty('accuracyM')
      // BL2a: the direct move is also ACCEPTED evidence from the field tool.
      expect(prisma.locationEvidence.create.mock.calls[0][0].data).toMatchObject({
        targetType: 'PLACE',
        placeId: 'p',
        kind: 'FIELD_GPS_AT_DOOR',
        source: 'COLLECTOR',
        accuracyM: 6,
        lat: 30.71,
        lng: 31.8,
        baseVersion: 2,
        status: 'ACCEPTED',
      })
    })

    it('update with a moved pin leaves a non-VERIFIED status alone and uses ADMIN_PIN without a field fix', async () => {
      prisma.place.findUnique.mockResolvedValue(stored({ locationStatus: LocationStatus.DISPUTED }))
      await service.update('p', { lng: 31.9 })
      expect(updated()).toMatchObject({
        locationSource: LocationSource.ADMIN_PIN,
        locationAccuracyM: null,
        locationVersion: { increment: 1 },
      })
      expect(updated()).not.toHaveProperty('locationStatus')
      expect(prisma.locationEvidence.create.mock.calls[0][0].data).toMatchObject({
        kind: 'ADMIN_CHECK',
        source: 'ADMIN',
        accuracyM: null,
        status: 'ACCEPTED',
      })
    })

    it('update that sends the same coordinates (or none) changes no location state, even with accuracyM', async () => {
      prisma.place.findUnique.mockResolvedValue(stored({ locationStatus: LocationStatus.VERIFIED }))
      await service.update('p', { lat: 30.7, lng: 31.8, accuracyM: 4, street: 'x' })
      expect(updated()).toEqual({ lat: 30.7, lng: 31.8, street: 'x' })
      expect(prisma.locationEvidence.create).not.toHaveBeenCalled()
      jest.clearAllMocks()
      await service.update('p', { name: 'Y', accuracyM: 4 })
      expect(updated()).toEqual({ name: 'Y' })
    })

    it('logs the new text fields in PlaceChange but never locationVersion', async () => {
      prisma.place.findUnique.mockResolvedValue(stored({ locationStatus: LocationStatus.VERIFIED, landmark: 'old' }))
      await service.update('p', { landmark: 'new', lat: 30.9, accuracyM: 3 })
      const logged = (changes.record.mock.calls[0][3] as { field: string; newValue: unknown }[]).map((c) => c.field)
      expect(logged).toEqual(expect.arrayContaining(['landmark', 'lat', 'locationSource', 'locationAccuracyM', 'locationStatus']))
      expect(logged).not.toContain('locationVersion')
    })
  })

  describe('change log', () => {
    it('diffFields logs every new text column and skips locationVersion', () => {
      const before = { street: null, streetAr: null, buildingNumber: null, landmark: null, landmarkAr: null, accessNotes: null, accessNotesAr: null }
      const data = { street: 'a', streetAr: 'ب', buildingNumber: '12 أ', landmark: 'l', landmarkAr: 'ل', accessNotes: 'n', accessNotesAr: 'م', locationVersion: { increment: 1 } }
      expect(diffFields(before, data).map((c) => c.field)).toEqual(Object.keys(before))
    })

    it('text fields are revertible; pin provenance and trust are not', () => {
      for (const f of ['street', 'buildingNumber', 'landmark', 'accessNotesAr']) expect(isRevertible(f)).toBe(true)
      for (const f of ['locationSource', 'locationAccuracyM', 'locationStatus', 'locationVerifiedAt', 'locationVerifiedById']) {
        expect(isRevertible(f)).toBe(false)
      }
    })
  })

  describe('public contract', () => {
    it('hides provenance internals publicly', () => {
      expect(PUBLIC_OMIT).toMatchObject({ locationSource: true, locationVerifiedById: true, locationVersion: true })
    })

    it('folds status, accuracy and verifiedAt into `location` and drops the flat columns', () => {
      const verifiedAt = new Date('2026-12-01T00:00:00Z')
      const out = withOpenStatus({
        hours: [],
        hoursExceptions: [],
        street: 's',
        locationStatus: 'VERIFIED',
        locationAccuracyM: 7,
        locationVerifiedAt: verifiedAt,
      }) as Record<string, unknown>
      expect(out.location).toEqual({ status: 'VERIFIED', accuracyM: 7, verifiedAt })
      expect(out).toMatchObject({ street: 's' })
      for (const k of ['locationStatus', 'locationAccuracyM', 'locationVerifiedAt']) expect(out).not.toHaveProperty(k)
    })

    it('an unverified legacy place reports nulls', () => {
      const out = withOpenStatus({ hours: [], hoursExceptions: [], locationStatus: 'UNVERIFIED' }) as Record<string, unknown>
      expect(out.location).toEqual({ status: 'UNVERIFIED', accuracyM: null, verifiedAt: null })
    })
  })
})
