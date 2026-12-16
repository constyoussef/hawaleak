import { BadRequestException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { FAQOUS_AREA, fakeAreaService } from '../area/testing'
import {
  CategoriesService,
  type CategoryWithAttributes,
} from '../categories/categories.service'
import { builtInCategories, fakeCategoriesService } from '../categories/testing'
import { attributeFilters } from './places.controller'
import { LocationService } from '../location/location.service'
import { PlacesService } from './places.service'
import { PlacesDiscoveryService } from './places-discovery.service'
import { PlacesQaService } from './places-qa.service'
import { PlacesEngagementService } from './places-engagement.service'
import { PlaceCategoryService } from './place-category.service'
import { ChangesService } from '../changes/changes.service'
import { fakeChangesService } from '../changes/testing'

/** A new category (no legacy type) with two attributes, as an admin would add it. */
function bakery(): CategoryWithAttributes {
  const cafe = builtInCategories().find((c) => c.slug === 'cafe')!
  return {
    ...cafe,
    id: 'cat_bakery',
    slug: 'bakery',
    legacyType: null,
    supportsDoctors: false,
    attributes: [
      {
        ...cafe.attributes[0],
        id: 'b1',
        categoryId: 'cat_bakery',
        key: 'glutenFree',
        type: 'BOOL',
        options: [],
        filterable: true,
      },
      {
        ...cafe.attributes[0],
        id: 'b2',
        categoryId: 'cat_bakery',
        key: 'bread',
        type: 'MULTI_CHOICE',
        options: [
          { value: 'baladi', labelAr: 'بلدي', labelEn: 'Baladi', keywords: [] },
          { value: 'fino', labelAr: 'فينو', labelEn: 'Fino', keywords: [] },
        ],
        filterable: true,
      },
    ],
  }
}

describe('PlacesService categories (M1.2)', () => {
  let service: PlacesService
  let discovery: PlacesDiscoveryService
  const prisma = {
    business: { create: jest.fn().mockResolvedValue({ id: 'biz-1' }) },
    place: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  }
  let area = fakeAreaService()

  let changes = fakeChangesService()

  beforeEach(async () => {
    jest.clearAllMocks()
    changes = fakeChangesService()
    // Write paths run in an interactive transaction; the fake runs it on prisma itself.
    ;(prisma as { $transaction?: unknown }).$transaction = jest.fn(
      (cb: (tx: unknown) => unknown) => cb(prisma),
    )
    const moduleRef = await Test.createTestingModule({
      providers: [
        PlacesService,
        PlacesDiscoveryService,
        PlacesQaService,
        PlacesEngagementService,
        PlaceCategoryService,
        { provide: PrismaService, useValue: prisma },
        { provide: ChangesService, useValue: changes },
        { provide: AreaService, useValue: area },
        { provide: LocationService, useValue: { submitEvidence: jest.fn() } },
        {
          provide: CategoriesService,
          useValue: fakeCategoriesService([...builtInCategories(), bakery()]),
        },
      ],
    }).compile()
    service = moduleRef.get(PlacesService)
    discovery = moduleRef.get(PlacesDiscoveryService)
    prisma.place.create.mockResolvedValue({
      id: 'n',
      hours: [],
      hoursExceptions: [],
    })
    prisma.place.findUnique.mockResolvedValue({
      id: 'p',
      categoryId: 'cat_restaurant',
      attributes: {},
      hours: [],
      hoursExceptions: [],
    })
  })

  const base = { name: 'X', lat: 30.73, lng: 31.8 }
  const createData = () => prisma.place.create.mock.calls[0][0].data
  const updateData = () => prisma.place.update.mock.calls[0][0].data

  describe('create', () => {
    it('legacy body (old app): type + type-specific columns become category + attributes, columns stay in sync', async () => {
      await service.create({
        ...base,
        type: 'RESTAURANT',
        cuisineType: 'إيطالي',
        hasTableReservation: true,
      })
      const data = createData()
      expect(data).toMatchObject({
        categoryId: 'cat_restaurant',
        type: 'RESTAURANT',
        attributes: { cuisine: 'italian', tableReservation: true },
        cuisineType: 'إيطالي',
        hasTableReservation: true,
        hasOutdoorSeating: false,
      })
    })

    it('new body: categoryId + attributes, legacy columns derived for a built-in category', async () => {
      await service.create({
        ...base,
        categoryId: 'cat_gym',
        attributes: { activities: ['cardio', 'yoga'], pool: true },
      })
      expect(createData()).toMatchObject({
        categoryId: 'cat_gym',
        type: 'GYM',
        attributes: { activities: ['cardio', 'yoga'], pool: true },
        activities: 'كارديو,يوغا',
        hasPool: true,
      })
    })

    it('a new category has no legacy type and writes no legacy columns', async () => {
      await service.create({
        ...base,
        categoryId: 'cat_bakery',
        attributes: { bread: ['fino'] },
      })
      const data = createData()
      expect(data).toMatchObject({
        categoryId: 'cat_bakery',
        type: null,
        attributes: { bread: ['fino'] },
      })
      expect(data).not.toHaveProperty('cuisineType')
    })

    it('legacy columns for another type are never stored directly', async () => {
      await service.create({ ...base, type: 'PHARMACY', cuisineType: 'مصري' })
      expect(createData().cuisineType).toBeUndefined()
    })

    it('rejects unknown attributes, unknown categories, unknown types and a missing category', async () => {
      await expect(
        service.create({
          ...base,
          categoryId: 'cat_bakery',
          attributes: { nope: 1 },
        }),
      ).rejects.toBeInstanceOf(BadRequestException)
      await expect(
        service.create({ ...base, categoryId: 'cat_nope' }),
      ).rejects.toBeInstanceOf(BadRequestException)
      await expect(
        service.create({ ...base, type: 'MALL' }),
      ).rejects.toBeInstanceOf(BadRequestException)
      await expect(service.create({ ...base })).rejects.toBeInstanceOf(
        BadRequestException,
      )
      expect(prisma.place.create).not.toHaveBeenCalled()
    })
  })

  describe('update', () => {
    it('a plain field update leaves category and attributes alone', async () => {
      await service.update('p', { name: 'Y' })
      expect(updateData()).toEqual({ name: 'Y' })
    })

    it('merges attribute changes into the stored ones (null removes)', async () => {
      prisma.place.findUnique.mockResolvedValueOnce({
        categoryId: 'cat_restaurant',
        attributes: { cuisine: 'italian', mealPrice: 'under100' },
      })
      await service.update('p', {
        attributes: { mealPrice: null, outdoorSeating: true },
      })
      expect(updateData()).toMatchObject({
        attributes: { cuisine: 'italian', outdoorSeating: true },
        avgMealPrice: null,
        cuisineType: 'إيطالي',
        hasOutdoorSeating: true,
      })
    })

    it('an old app editing a legacy column updates the attribute', async () => {
      prisma.place.findUnique.mockResolvedValueOnce({
        categoryId: 'cat_restaurant',
        attributes: { cuisine: 'italian' },
      })
      await service.update('p', { cuisineType: 'مشويات' })
      expect(updateData()).toMatchObject({
        attributes: { cuisine: 'grills' },
        cuisineType: 'مشويات',
      })
    })

    it('moving to another category drops values it does not define', async () => {
      prisma.place.findUnique.mockResolvedValueOnce({
        categoryId: 'cat_cafe',
        attributes: { freeWifi: true, noiseLevel: 'quiet' },
      })
      await service.update('p', {
        categoryId: 'cat_bakery',
        attributes: { glutenFree: true },
      })
      expect(updateData()).toMatchObject({
        categoryId: 'cat_bakery',
        type: null,
        attributes: { glutenFree: true },
      })
    })
  })

  describe('browse filters', () => {
    beforeEach(() => prisma.place.findMany.mockResolvedValue([]))
    const q = { page: 1, pageSize: 20 }

    it('category slug + attr filters become JSON path conditions', async () => {
      await discovery.browse(
        { ...q, category: 'bakery' },
        { glutenFree: 'true', bread: 'fino' },
      )
      expect(prisma.place.findMany.mock.calls[0][0].where).toMatchObject({
        categoryId: 'cat_bakery',
        AND: [
          { attributes: { path: ['glutenFree'], equals: true } },
          { attributes: { path: ['bread'], array_contains: ['fino'] } },
        ],
      })
    })

    it('legacy clients only get places from the six built-in categories', async () => {
      await discovery.browse(q, {}, true)
      expect(prisma.place.findMany.mock.calls[0][0].where).toMatchObject({
        type: { not: null },
      })
      prisma.place.findMany.mockClear()
      await discovery.browse(q, {}, false)
      expect(prisma.place.findMany.mock.calls[0][0].where).not.toHaveProperty(
        'type',
      )
    })

    it('an unknown category slug returns nothing without querying', async () => {
      const res = await discovery.browse({ ...q, category: 'nope' })
      expect(res.items).toEqual([])
      expect(prisma.place.findMany).not.toHaveBeenCalled()
    })

    it.each([
      ['no category', {}, { glutenFree: 'true' }],
      ['unknown key', { category: 'bakery' }, { nope: 'x' }],
      ['bad BOOL', { category: 'bakery' }, { glutenFree: 'yes' }],
      ['not an option', { category: 'bakery' }, { bread: 'croissant' }],
    ])('rejects %s', async (_, extra, filters) => {
      await expect(
        discovery.browse({ ...q, ...extra }, filters),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
  })
})

describe('attributeFilters (controller)', () => {
  it('reads attr.* keys only', () => {
    expect(
      attributeFilters({ 'attr.pool': 'true', page: '2', category: 'gym' }),
    ).toEqual({ pool: 'true' })
  })

  it('rejects repeated keys and bad names', () => {
    expect(() => attributeFilters({ 'attr.pool': ['true', 'false'] })).toThrow(
      BadRequestException,
    )
    expect(() => attributeFilters({ 'attr.Bad-Key': 'x' })).toThrow(
      BadRequestException,
    )
  })
})
