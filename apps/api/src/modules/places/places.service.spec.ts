import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlaceType } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { CategoriesService } from '../categories/categories.service';
import { fakeCategoriesService } from '../categories/testing';
import { PlaceSource } from '@prisma/client';
import { AreaService, PUBLIC_PLACE, PUBLISHED_PLACE } from '../area/area.service';
import { FAQOUS_AREA, fakeAreaService } from '../area/testing';
import { LocationService } from '../location/location.service';
import { PlacesService } from './places.service';
import { PlacesDiscoveryService } from './places-discovery.service';
import { PlacesQaService } from './places-qa.service';
import { PlacesEngagementService } from './places-engagement.service';
import { PlaceCategoryService } from './place-category.service';
import { PUBLIC_OMIT } from './place-response';
import { haversineKm } from './geo';
import { ChangesService } from '../changes/changes.service';
import { fakeChangesService } from '../changes/testing';

/** Rows as findMany returns them with hoursInclude() (no structured hours). */
const withHours = <T extends object>(p: T) => ({ ...p, hours: [], hoursExceptions: [] });

describe('PlacesService (public discovery)', () => {
  let service: PlacesService;
  let discovery: PlacesDiscoveryService;
  let engagement: PlacesEngagementService;
  const prisma = {
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    placeHours: { deleteMany: jest.fn(), createMany: jest.fn() },
    placeHoursException: { deleteMany: jest.fn(), createMany: jest.fn() },
    business: { create: jest.fn() },
    place: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  let area = fakeAreaService();

  let changes = fakeChangesService();

  beforeEach(async () => {
    jest.resetAllMocks();
    changes = fakeChangesService();
    // Write paths run in an interactive transaction; the fake runs it on prisma itself.
    (prisma as { $transaction?: unknown }).$transaction = jest.fn((cb: (tx: unknown) => unknown) => cb(prisma));
    area = fakeAreaService();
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
    }).compile();
    service = moduleRef.get(PlacesService);
    discovery = moduleRef.get(PlacesDiscoveryService);
    engagement = moduleRef.get(PlacesEngagementService);
  });

  describe('published filter (P2.1)', () => {
    it('findAll with a search keeps the published filter and narrows to the spelling-folded ids', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
      prisma.place.findMany.mockResolvedValue([]);
      prisma.place.count.mockResolvedValue(2);
      await service.findAll(1, 20, undefined, undefined, 'صيدلية', false);
      const sql = prisma.$queryRaw.mock.calls[0][0];
      expect(sql.values).toContain('صيدليه');
      const { where } = prisma.place.findMany.mock.calls[0][0];
      expect(where.OR).toEqual(PUBLISHED_PLACE.OR);
      expect(where.branchStatus).toEqual(PUBLISHED_PLACE.branchStatus);
      expect(where.area).toEqual({ status: 'LIVE' });
      expect(where.id).toEqual({ in: ['p1', 'p2'] });
      // The count uses the same where, so totals match the page.
      expect(prisma.place.count).toHaveBeenCalledWith({ where });
    });

    it('findAll with a search that matches nothing returns an empty page, not everything', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      prisma.place.findMany.mockResolvedValue([]);
      prisma.place.count.mockResolvedValue(0);
      const res = await service.findAll(1, 20, undefined, undefined, 'zzz', true);
      expect(prisma.place.findMany.mock.calls[0][0].where.id).toEqual({ in: [] });
      expect(res.total).toBe(0);
    });

    it('findAll without a search does not run the search query', async () => {
      prisma.place.findMany.mockResolvedValue([]);
      prisma.place.count.mockResolvedValue(0);
      await service.findAll(1, 20, undefined, undefined, undefined, true);
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      expect(prisma.place.findMany.mock.calls[0][0].where.id).toBeUndefined();
    });

    it('findAll for staff has no published filter', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      prisma.place.findMany.mockResolvedValue([]);
      prisma.place.count.mockResolvedValue(0);
      await service.findAll(1, 20, undefined, undefined, 'cafe', true);
      const { where } = prisma.place.findMany.mock.calls[0][0];
      expect(where.branchStatus).toBeUndefined();
      expect(where.area).toBeUndefined();
      expect(where.OR).toBeUndefined();
    });

    it('findOne: an unpublished place is a 404 for the public, found for staff', async () => {
      prisma.place.findFirst.mockResolvedValue(null);
      prisma.place.findUnique.mockResolvedValue(withHours({ id: 'hidden' }));
      await expect(service.findOne('hidden', false)).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.place.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'hidden', ...PUBLISHED_PLACE } }),
      );
      expect(await service.findOne('hidden', true)).toMatchObject({ id: 'hidden' });
    });

    it('findNearby SQL has the branch and business filter for the public, not for staff', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      await discovery.findNearby({ lat: 30, lng: 31, radiusKm: 10, limit: 5 });
      await discovery.findNearby({ lat: 30, lng: 31, radiusKm: 10, limit: 5 }, false, true);
      const [pub, staff] = prisma.$queryRaw.mock.calls.map((c) => c[0].sql as string);
      expect(pub).toContain(`"branchStatus" IN ('ACTIVE', 'TEMPORARILY_CLOSED')`);
      expect(pub).toContain(`"hiddenAt" IS NULL`);
      expect(staff).not.toContain('branchStatus');
    });
  });

  describe('findNearby', () => {
    it('keeps the SQL distance order and attaches rounded distanceKm', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 'b', distanceKm: 0.24 },
        { id: 'a', distanceKm: 1.26 },
      ]);
      // findMany returns in arbitrary order — the service must reorder.
      prisma.place.findMany.mockResolvedValue([withHours({ id: 'a' }), withHours({ id: 'b' })]);

      const res = await discovery.findNearby({ lat: 30, lng: 31, radiusKm: 10, limit: 20 });

      expect(res.items).toEqual([
        { ...withHours({ id: 'b' }), openStatus: null, distanceKm: 0.2 },
        { ...withHours({ id: 'a' }), openStatus: null, distanceKm: 1.3 },
      ]);
      expect(prisma.place.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: { in: ['b', 'a'] } }, omit: PUBLIC_OMIT }),
      );
    });

    it('binds the point and radius as parameters (lng first), never as text', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      await discovery.findNearby({ lat: 30.73, lng: 31.8, radiusKm: 2, limit: 7 });
      const q = prisma.$queryRaw.mock.calls[0][0];
      expect(q.sql).toContain('ST_DWithin(geo,');
      expect(q.sql).toContain('ORDER BY geo <->');
      expect(q.sql).not.toMatch(/30\.73|31\.8/);
      // point (lng, lat) is bound twice-per-use; radius in metres; then the limit last.
      expect(q.values).toEqual(expect.arrayContaining([31.8, 30.73, 2000, 7]));
      expect(q.values.indexOf(31.8)).toBeLessThan(q.values.indexOf(30.73));
    });

    it('adds the category and legacy filters only when asked', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      await discovery.findNearby({ lat: 30, lng: 31, radiusKm: 1, limit: 5 }, true, true);
      const sql = prisma.$queryRaw.mock.calls[0][0].sql as string;
      expect(sql).toContain('type IS NOT NULL');
      expect(sql).not.toContain('"areaId" IN');
    });

    it('returns an empty list without a second query when nothing is in range', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      expect(await discovery.findNearby({ lat: 30, lng: 31, radiusKm: 1, limit: 5 })).toEqual({ items: [] });
      expect(prisma.place.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findInBounds', () => {
    const q = { bbox: '31.7,30.7,31.9,30.8', limit: 2 };

    it('reports truncated when more than limit matched, and returns only limit places', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      prisma.place.findMany.mockResolvedValue([withHours({ id: 'b' }), withHours({ id: 'a' })]);
      const res = await discovery.findInBounds(q);
      expect(res.truncated).toBe(true);
      expect(res.items.map((p) => p.id)).toEqual(['a', 'b']);
      expect(prisma.place.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: { in: ['a', 'b'] } }, omit: PUBLIC_OMIT }),
      );
      expect(res.items[0]).not.toHaveProperty('distanceKm');
    });

    it('is not truncated at exactly limit rows', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
      prisma.place.findMany.mockResolvedValue([withHours({ id: 'a' }), withHours({ id: 'b' })]);
      expect((await discovery.findInBounds(q)).truncated).toBe(false);
    });

    it('binds the box as parameters and asks for limit + 1', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      expect(await discovery.findInBounds(q)).toEqual({ items: [], truncated: false });
      const sql = prisma.$queryRaw.mock.calls[0][0];
      expect(sql.sql).toContain('ST_MakeEnvelope(');
      expect(sql.sql).not.toMatch(/31\.7|30\.7/);
      expect(sql.values).toEqual(expect.arrayContaining([31.7, 30.7, 31.9, 30.8, 3]));
    });

    it('public sees LIVE + published only; staff sees everything; legacy filter on request', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      await discovery.findInBounds(q);
      await discovery.findInBounds(q, true, true);
      const [pub, staff] = prisma.$queryRaw.mock.calls.map((c) => c[0].sql as string);
      expect(pub).toContain(`"branchStatus" IN ('ACTIVE', 'TEMPORARILY_CLOSED')`);
      expect(pub).toContain(`status = 'LIVE'`);
      expect(pub).not.toContain('type IS NOT NULL');
      expect(staff).not.toContain('branchStatus');
      expect(staff).toContain('type IS NOT NULL');
    });
  });

  it('findTrending orders by saves, then likes, then rating, with public fields only', async () => {
    prisma.place.findMany.mockResolvedValue([]);
    await discovery.findTrending({ type: PlaceType.CAFE, limit: 5 });
    expect(prisma.place.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        // Legacy type maps to its category; the public only sees LIVE areas (M1.3).
        where: { ...PUBLIC_PLACE, categoryId: 'cat_cafe' },
        orderBy: [{ saveCount: 'desc' }, { likeCount: 'desc' }, { rating: 'desc' }],
        take: 5,
        omit: PUBLIC_OMIT,
      }),
    );
  });

  describe('getReelsFeed', () => {
    it('only returns places with a video and paginates', async () => {
      prisma.place.findMany.mockResolvedValue([withHours({ id: 'r1', lat: 30, lng: 31 })]);
      prisma.place.count.mockResolvedValue(11);

      const res = await discovery.getReelsFeed({ page: 2, pageSize: 10 });

      expect(prisma.place.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { videoUrl: { not: null }, ...PUBLIC_PLACE }, skip: 10, take: 10, omit: PUBLIC_OMIT }),
      );
      expect(res).toEqual({
        items: [{ ...withHours({ id: 'r1', lat: 30, lng: 31 }), openStatus: null }],
        page: 2,
        pageSize: 10,
        hasMore: false,
      });
    });

    it('adds distanceKm only when a point is given, and returns no display strings', async () => {
      prisma.place.findMany.mockResolvedValue([withHours({ id: 'r1', lat: 30.01, lng: 31 })]);
      prisma.place.count.mockResolvedValue(1);

      const res = await discovery.getReelsFeed({ page: 1, pageSize: 10, lat: 30, lng: 31 });

      expect(res.items[0]).toEqual({ ...withHours({ id: 'r1', lat: 30.01, lng: 31 }), openStatus: null, distanceKm: 1.1 });
      expect(res.items[0]).not.toHaveProperty('distanceText');
      expect(res.items[0]).not.toHaveProperty('tags');
    });
  });

  describe('like / save counters', () => {
    beforeEach(() => {
      prisma.place.findUnique.mockResolvedValue({ id: 'p1' });
      prisma.place.findUniqueOrThrow.mockResolvedValue({ likeCount: 3, saveCount: 0 });
    });

    it('increments when turned on', async () => {
      const res = await engagement.setLiked('p1', true);
      expect(prisma.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { likeCount: { increment: 1 } } });
      expect(res).toEqual({ id: 'p1', on: true, count: 3 });
    });

    it('decrements only above zero (no negative counts)', async () => {
      const res = await engagement.setSaved('p1', false);
      expect(prisma.place.updateMany).toHaveBeenCalledWith({
        where: { id: 'p1', saveCount: { gt: 0 } },
        data: { saveCount: { decrement: 1 } },
      });
      expect(prisma.place.update).not.toHaveBeenCalled();
      expect(res).toEqual({ id: 'p1', on: false, count: 0 });
    });

    it('404s for an unknown place instead of inventing a count', async () => {
      prisma.place.findUnique.mockResolvedValue(null);
      await expect(engagement.setLiked('nope', true)).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.place.update).not.toHaveBeenCalled();
    });
  });

  describe('internal fields', () => {
    it('findOne strips internal fields for the public and keeps them for staff', async () => {
      prisma.place.findUnique.mockResolvedValue(withHours({ id: 'p1' }));
      prisma.place.findFirst.mockResolvedValue(withHours({ id: 'p1' }));
      await service.findOne('p1', false);
      expect(prisma.place.findFirst).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { id: 'p1', ...PUBLISHED_PLACE }, omit: PUBLIC_OMIT }),
      );
      await service.findOne('p1', true);
      expect(prisma.place.findUnique).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { id: 'p1' }, omit: undefined }),
      );
    });

    it('never exposes team notes, Wi-Fi SSID, entry status, collector or business publicly (owners are a relation, never included)', () => {
      expect(PUBLIC_OMIT).toEqual({
        notes: true,
        wifiSsid: true,
        entryStatus: true,
        collectedById: true,
        source: true,
        businessId: true,
        locationSource: true,
        locationVerifiedById: true,
        locationVersion: true,
        // BL1.5: the nested building / floor / unit / entrance objects replace them.
        buildingId: true,
        floorId: true,
        unitId: true,
        entranceId: true,
      });
    });
  });

  describe('field collection', () => {
    const staff = { sub: 'staff-1', role: 'DATA_ENTRY' as const, email: 's@x.com' };
    const body = { name: 'Pharmacy', type: 'PHARMACY', lat: 30.7, lng: 31.8 };

    beforeEach(() => {
      prisma.place.create.mockResolvedValue(withHours({ id: 'new' }));
      prisma.business.create.mockResolvedValue({ id: 'biz-new' });
      prisma.$queryRaw.mockResolvedValue([]); // no duplicate candidates
    });

    it('creates a business named like the place and links the place to it (P1.3)', async () => {
      await service.create({ ...body, nameAr: 'صيدلية' }, staff);
      expect(prisma.business.create).toHaveBeenCalledWith({
        data: { name: 'Pharmacy', nameAr: 'صيدلية', primaryCategoryId: expect.any(String) },
      });
      expect(prisma.place.create.mock.calls[0][0].data.businessId).toBe('biz-new');
    });

    it('records source, time and collector from the token when fieldCollected', async () => {
      await service.create({ ...body, fieldCollected: true }, staff);
      const data = prisma.place.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ source: PlaceSource.FIELD, collectedById: 'staff-1' });
      expect(data.collectedAt).toBeInstanceOf(Date);
      expect(data).not.toHaveProperty('fieldCollected');
    });

    it('ignores collector fields smuggled in the body', async () => {
      await service.create({ ...body, collectedById: 'someone-else', source: 'OWNER' } as never, undefined);
      const data = prisma.place.create.mock.calls[0][0].data;
      expect(data.collectedAt).toBeUndefined();
      expect(data).not.toMatchObject({ source: PlaceSource.FIELD });
    });

    it('creates the weekly hours and exceptions with the place', async () => {
      await service.create(
        {
          ...body,
          hours: {
            weekly: [{ weekday: 1, opensMin: 540, closesMin: 1320 }],
            exceptions: [{ startsOn: '2027-02-08', endsOn: '2027-03-09', closed: false, opensMin: 1200, closesMin: 120, label: 'رمضان' }],
          },
        },
        staff,
      );
      const data = prisma.place.create.mock.calls[0][0].data;
      expect(data.hours).toEqual({ create: [{ weekday: 1, opensMin: 540, closesMin: 1320 }] });
      expect(data.hoursExceptions.create[0]).toMatchObject({ closed: false, opensMin: 1200, closesMin: 120, label: 'رمضان' });
      expect(data.hoursExceptions.create[0].startsOn).toBeInstanceOf(Date);
    });
  });

  it('haversineKm matches an independently computed distance (Tahrir to Zamalek ≈ 2.54 km)', () => {
    expect(haversineKm(30.0444, 31.2357, 30.0626, 31.2197)).toBeCloseTo(2.54, 2);
  });
});
