import { BadRequestException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { PlaceSource } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { CategoriesService } from '../categories/categories.service'
import { fakeCategoriesService } from '../categories/testing'
import { AreaService, PUBLISHED_PLACE } from '../area/area.service'
import { FAQOUS_AREA, fakeAreaService } from '../area/testing'
import { LocationService } from '../location/location.service'
import { PlacesService } from './places.service'
import { PlacesDiscoveryService } from './places-discovery.service'
import { PlacesQaService } from './places-qa.service'
import { PlacesEngagementService } from './places-engagement.service'
import { PlaceCategoryService } from './place-category.service'
import { PUBLIC_OMIT } from './place-response'
import { ChangesService } from '../changes/changes.service'
import { fakeChangesService } from '../changes/testing'

const AREA = FAQOUS_AREA
const row = (o: object) => ({
  name: 'n',
  rating: 4,
  lat: 30.73,
  lng: 31.8,
  hours: [],
  hoursExceptions: [],
  isOpen24Hours: false,
  ...o,
})

describe('PlacesService browse and QA', () => {
  let service: PlacesService
  let discovery: PlacesDiscoveryService
  let qa: PlacesQaService
  const prisma = {
    place: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
  }
  let area = fakeAreaService()

  let changes = fakeChangesService()

  beforeEach(async () => {
    jest.resetAllMocks()
    changes = fakeChangesService()
    // Write paths run in an interactive transaction; the fake runs it on prisma itself.
    ;(prisma as { $transaction?: unknown }).$transaction = jest.fn(
      (cb: (tx: unknown) => unknown) => cb(prisma),
    )
    area = fakeAreaService()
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
        { provide: CategoriesService, useValue: fakeCategoriesService() },
      ],
    }).compile()
    service = moduleRef.get(PlacesService)
    discovery = moduleRef.get(PlacesDiscoveryService)
    qa = moduleRef.get(PlacesQaService)
  })

  describe('browse', () => {
    const q = { page: 1, pageSize: 20 }

    it('fetches public fields, capped, with type/delivery/q filters', async () => {
      prisma.place.findMany.mockResolvedValue([])
      await discovery.browse({
        ...q,
        type: 'PHARMACY' as never,
        delivery: true,
        q: ' ab ',
      })
      const arg = prisma.place.findMany.mock.calls[0][0]
      expect(arg).toMatchObject({ take: 1000, omit: PUBLIC_OMIT })
      expect(arg.where).toMatchObject({
        categoryId: 'cat_pharmacy', // legacy type maps to its category
        hasDelivery: true,
      })
      // Text matching happens in code (search.ts), so it needs the menu names.
      expect(arg.where.OR).toEqual(PUBLISHED_PLACE.OR) // only the published filter's OR, no search OR
      expect(arg.where.branchStatus).toEqual(PUBLISHED_PLACE.branchStatus)
      expect(arg.include.menuItems).toEqual({
        select: { name: true, nameAr: true },
      })
    })

    it('without q, menu items are not loaded', async () => {
      prisma.place.findMany.mockResolvedValue([])
      await discovery.browse(q)
      expect(
        prisma.place.findMany.mock.calls[0][0].include.menuItems,
      ).toBeUndefined()
    })

    it('q: keeps matches only, strongest match first, tags match, never returns menu items', async () => {
      const base = {
        nameAr: null,
        district: null,
        cuisineType: null,
        offerings: null,
        menuItems: [],
      }
      prisma.place.findMany.mockResolvedValue([
        row({
          ...base,
          id: 'offer',
          name: 'Mat3am El Sarayah',
          type: 'RESTAURANT',
          offerings: 'بيتزا، مشويات',
        }),
        row({ ...base, id: 'none', name: 'Koshary Hend', type: 'RESTAURANT' }),
        row({ ...base, id: 'name', name: 'Pizza King', type: 'RESTAURANT' }),
        row({
          ...base,
          id: 'menu',
          name: 'Zad',
          type: 'RESTAURANT',
          menuItems: [{ name: 'Pizza Margherita', nameAr: null }],
        }),
      ])
      const res = await discovery.browse({ ...q, q: 'pizza' })
      expect(res.items.map((p) => [p.id, p.match])).toEqual([
        ['name', 'name'],
        ['menu', 'offering'],
      ])
      const ar = await discovery.browse({ ...q, q: 'بيتزا' })
      expect(ar.items.map((p) => p.id)).toEqual(['offer'])
      expect(ar.items[0]).not.toHaveProperty('menuItems')
    })

    it('lists one area by areaId: the default without ?area=, the requested one with it', async () => {
      prisma.place.findMany.mockResolvedValue([])
      await discovery.browse(q)
      expect(area.forQuery).toHaveBeenCalledWith(undefined, false)
      expect(prisma.place.findMany.mock.calls[0][0].where).toMatchObject({
        areaId: AREA.id,
      })
      await discovery.browse({ ...q, area: 'faqous' }, {}, false, true)
      expect(area.forQuery).toHaveBeenLastCalledWith('faqous', true)
    })

    it('returns nothing when there is no area at all', async () => {
      area.forQuery.mockResolvedValue(null)
      const res = await discovery.browse(q)
      expect(res.items).toEqual([])
      expect(prisma.place.findMany).not.toHaveBeenCalled()
    })

    it('open24h: structured hours decide; the legacy flag only counts without hours', async () => {
      const full = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        opensMin: 0,
        closesMin: 1440,
      }))
      const evening = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        opensMin: 1200,
        closesMin: 180,
      }))
      prisma.place.findMany.mockResolvedValue([
        row({ id: 'flag', isOpen24Hours: true }),
        row({ id: 'hours', hours: full }),
        // Flag says 24 h but the real hours are 20:00–03:00: hours win.
        row({ id: 'stale-flag', isOpen24Hours: true, hours: evening }),
        row({ id: 'no' }),
      ])
      const res = await discovery.browse({ ...q, open24h: true })
      expect(res.items.map((p) => p.id).sort()).toEqual(['flag', 'hours'])
    })

    it('usedLocation only when inside radius + 5 km; otherwise no distanceKm', async () => {
      prisma.place.findMany.mockResolvedValue([row({ id: 'a' })])
      const near = await discovery.browse({ ...q, lat: 30.75, lng: 31.8 })
      expect(near.usedLocation).toBe(true)
      expect(near.items[0]).toHaveProperty('distanceKm')
      const far = await discovery.browse({ ...q, lat: 30.0444, lng: 31.2357 }) // Cairo
      expect(far.usedLocation).toBe(false)
      expect(far.items[0]).not.toHaveProperty('distanceKm')
    })

    it('400s when only one of lat/lng is sent', async () => {
      await expect(
        discovery.browse({ ...q, lat: 30.7 }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
  })

  describe('QA', () => {
    it('summary counts exclude DEMO places in every where clause', async () => {
      prisma.place.count.mockResolvedValue(3)
      const res = await qa.getSummary()
      expect(res).toEqual({
        missingHours: 3,
        missingPhone: 3,
        unverified: 3,
        stale: 3,
        total: 3,
      })
      const wheres = prisma.place.count.mock.calls.map((c) => c[0].where)
      expect(wheres).toHaveLength(5)
      for (const w of wheres)
        expect(w.source).toEqual({ not: PlaceSource.DEMO })
      expect(wheres[0].hours).toEqual({ none: {} })
      expect(wheres[1].OR).toEqual([{ phone: null }, { phone: '' }])
      expect(wheres[2].verifiedAt).toBeNull()
      expect(wheres[3].updatedAt.lt).toBeInstanceOf(Date)
    })

    it('list is oldest-updated first, excludes DEMO, includes hours and openStatus', async () => {
      prisma.place.findMany.mockResolvedValue([row({ id: 'a' })])
      prisma.place.count.mockResolvedValue(1)
      const res = await qa.getList({
        issue: 'unverified',
        page: 2,
        pageSize: 10,
      })
      expect(prisma.place.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { source: { not: PlaceSource.DEMO }, verifiedAt: null },
          orderBy: { updatedAt: 'asc' },
          skip: 10,
          take: 10,
        }),
      )
      expect(res).toMatchObject({ total: 1, page: 2, pageSize: 10 })
      expect(res.items[0]).toHaveProperty('openStatus', null)
    })

    it('verify sets verifiedAt and returns the place', async () => {
      prisma.place.findUnique.mockResolvedValue({ id: 'p1', ...row({}) })
      await service.verify('p1')
      const data = prisma.place.update.mock.calls[0][0].data
      expect(prisma.place.update.mock.calls[0][0].where).toEqual({ id: 'p1' })
      expect(data.verifiedAt).toBeInstanceOf(Date)
    })

    it('verify 404s for an unknown id', async () => {
      prisma.place.findUnique.mockResolvedValue(null)
      await expect(service.verify('nope')).rejects.toBeInstanceOf(
        NotFoundException,
      )
      expect(prisma.place.update).not.toHaveBeenCalled()
    })
  })
})
