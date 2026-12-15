import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAreaDto, UpdateAreaDto } from './dto/area.dto';
import { ConfigService } from '@nestjs/config';
import { AreaStatus, PlaceType, UserRole, type Area } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { AreaService, PUBLISHED_PLACE } from './area.service';
import { containingArea, nearestArea, resolveArea } from './resolve';
import { FAQOUS_AREA } from './testing';

const area = (o: Partial<Area>): Area => ({ ...FAQOUS_AREA, ...o });
// Abu Hammad is ~16 km west of Faqous; with 10 km radii the two circles overlap.
const FAQOUS = FAQOUS_AREA;
const ABU_HAMMAD = area({ id: 'area_ah', slug: 'abu-hammad', slugAr: 'ابو-حماد', lat: 30.53, lng: 31.67, radiusKm: 10 });
const COLLECTING = area({ id: 'area_zag', slug: 'zagazig', slugAr: 'الزقازيق', lat: 30.587, lng: 31.502, radiusKm: 8, status: AreaStatus.COLLECTING, launchedAt: null });
const CAIRO = { lat: 30.0444, lng: 31.2357 };

describe('area lookup (resolve.ts)', () => {
  it('finds the area whose circle contains the point', () => {
    expect(containingArea([FAQOUS, ABU_HAMMAD], 30.73, 31.8)?.id).toBe(FAQOUS.id);
    expect(containingArea([FAQOUS, ABU_HAMMAD], CAIRO.lat, CAIRO.lng)).toBeNull();
  });

  it('on overlap, the nearest centre wins whatever the order', () => {
    const big = area({ id: 'big', lat: 30.7, lng: 31.7, radiusKm: 40 });
    expect(containingArea([big, FAQOUS], 30.73, 31.8)?.id).toBe(FAQOUS.id);
    expect(containingArea([FAQOUS, big], 30.7, 31.7)?.id).toBe('big');
  });

  it('measures how far the nearest edge is when outside', () => {
    const nearest = nearestArea([FAQOUS, ABU_HAMMAD], CAIRO.lat, CAIRO.lng)!;
    expect(nearest.area.id).toBe(ABU_HAMMAD.id);
    expect(nearest.distanceKm).toBeGreaterThan(40);
    expect(nearest.distanceKm).toBeLessThan(60);
  });

  it('resolve: inside, outside (nearest with distance), and no areas', () => {
    expect(resolveArea([FAQOUS], 30.73, 31.8)).toEqual({ area: FAQOUS, inside: true, distanceKm: 0 });
    const out = resolveArea([FAQOUS], CAIRO.lat, CAIRO.lng);
    expect(out).toMatchObject({ area: FAQOUS, inside: false });
    expect(out.distanceKm).toBeGreaterThan(50);
    expect(resolveArea([], 30.73, 31.8)).toEqual({ area: null, inside: false, distanceKm: null });
  });
});

describe('AreaService', () => {
  const prisma = {
    area: { findMany: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    place: { groupBy: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    category: { findMany: jest.fn() },
  };
  let env: Record<string, string>;
  let service: AreaService;

  beforeEach(async () => {
    jest.resetAllMocks();
    env = {};
    prisma.area.findMany.mockResolvedValue([FAQOUS, ABU_HAMMAD, COLLECTING]);
    prisma.place.groupBy.mockResolvedValue([]);
    prisma.category.findMany.mockResolvedValue([
      { id: 'cat_pharmacy', slug: 'pharmacy' },
      { id: 'cat_clinic', slug: 'clinic' },
      { id: 'cat_bakery', slug: 'bakery' },
    ]);
    const moduleRef = await Test.createTestingModule({
      providers: [
        AreaService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: (k: string) => env[k] } },
      ],
    }).compile();
    service = moduleRef.get(AreaService);
  });

  describe('resolve (public)', () => {
    it('only considers LIVE areas', async () => {
      // A point inside the COLLECTING area resolves to the nearest LIVE one instead.
      const res = await service.resolve(COLLECTING.lat, COLLECTING.lng);
      expect(res.inside).toBe(false);
      expect(res.area?.id).toBe(ABU_HAMMAD.id);
      expect(res.area).not.toHaveProperty('status');
    });

    it('returns no area when none is LIVE', async () => {
      prisma.area.findMany.mockResolvedValue([COLLECTING]);
      expect(await service.resolve(30.73, 31.8)).toEqual({ area: null, inside: false, distanceKm: null });
    });
  });

  describe('list', () => {
    beforeEach(() => {
      prisma.place.groupBy.mockResolvedValue([
        { areaId: FAQOUS.id, categoryId: 'cat_pharmacy', type: PlaceType.PHARMACY, _count: { _all: 3 } },
        { areaId: FAQOUS.id, categoryId: 'cat_bakery', type: null, _count: { _all: 1 } },
        { areaId: COLLECTING.id, categoryId: 'cat_clinic', type: PlaceType.CLINIC, _count: { _all: 2 } },
      ]);
    });

    it('public: LIVE areas only, no status, with counts per category', async () => {
      const res = await service.list(false);
      expect(res.map((a) => a.slug)).toEqual(['faqous', 'abu-hammad']);
      expect(res[0]).not.toHaveProperty('status');
      expect(res[0].categories).toEqual([
        { slug: 'bakery', count: 1 },
        { slug: 'pharmacy', count: 3 },
      ]);
      expect(res[1].categories).toEqual([]);
    });

    it('staff: every area, with status', async () => {
      const res = await service.list(true);
      expect(res.map((a) => [a.slug, 'status' in a && a.status])).toEqual([
        ['faqous', 'LIVE'],
        ['abu-hammad', 'LIVE'],
        ['zagazig', 'COLLECTING'],
      ]);
      expect(res[2].categories).toEqual([{ slug: 'clinic', count: 2 }]);
    });
  });

  describe('forQuery (which area a list is for)', () => {
    it('defaults to PILOT_AREA_ID (faqous unless set)', async () => {
      expect((await service.forQuery(undefined, false))?.id).toBe(FAQOUS.id);
      env.PILOT_AREA_ID = 'abu-hammad';
      expect((await service.defaultArea())?.id).toBe(ABU_HAMMAD.id);
    });

    it('falls back to the first LIVE area when the default slug is missing', async () => {
      prisma.area.findMany.mockResolvedValue([COLLECTING, ABU_HAMMAD]);
      expect((await service.defaultArea())?.id).toBe(ABU_HAMMAD.id);
    });

    it('COLLECTING areas are staff only; unknown slugs are a 404', async () => {
      await expect(service.forQuery('zagazig', false)).rejects.toThrow(NotFoundException);
      expect((await service.forQuery('zagazig', true))?.id).toBe(COLLECTING.id);
      await expect(service.forQuery('nowhere', true)).rejects.toThrow(NotFoundException);
    });
  });

  describe('ofPlace (lists scoped to one place)', () => {
    it("returns the place's area; COLLECTING only for staff; null when unknown", async () => {
      prisma.place.findUnique.mockResolvedValue({ areaId: COLLECTING.id });
      expect(await service.ofPlace('p1', false)).toBeNull();
      expect((await service.ofPlace('p1', true))?.id).toBe(COLLECTING.id);
      prisma.place.findUnique.mockResolvedValue({ areaId: ABU_HAMMAD.id });
      expect((await service.ofPlace('p1', false))?.id).toBe(ABU_HAMMAD.id);
      prisma.place.findUnique.mockResolvedValue(null);
      expect(await service.ofPlace('nope', true)).toBeNull();
    });
  });

  describe('areaForPlace (create)', () => {
    it('takes the containing area from the point', async () => {
      expect(await service.areaForPlace({ lat: 30.73, lng: 31.8 }, undefined, UserRole.DATA_ENTRY)).toBe(FAQOUS.id);
    });

    it('COLLECTING areas count: staff collect there before launch', async () => {
      expect(await service.areaForPlace(COLLECTING, undefined, UserRole.DATA_ENTRY)).toBe(COLLECTING.id);
    });

    it('outside every area: 400 for data entry, and for an admin without an explicit area', async () => {
      await expect(service.areaForPlace(CAIRO, undefined, UserRole.DATA_ENTRY)).rejects.toThrow('Outside every area');
      await expect(service.areaForPlace(CAIRO, FAQOUS.id, UserRole.DATA_ENTRY)).rejects.toThrow('Outside every area');
      await expect(service.areaForPlace(CAIRO, undefined, UserRole.ADMIN)).rejects.toThrow(BadRequestException);
    });

    it('outside every area: an admin may save with an explicit area', async () => {
      expect(await service.areaForPlace(CAIRO, FAQOUS.id, UserRole.ADMIN)).toBe(FAQOUS.id);
    });

    it('an explicit area overrides the point when the point is in some area; unknown ids are rejected', async () => {
      expect(await service.areaForPlace({ lat: 30.73, lng: 31.8 }, ABU_HAMMAD.id, UserRole.DATA_ENTRY)).toBe(ABU_HAMMAD.id);
      await expect(service.areaForPlace({ lat: 30.73, lng: 31.8 }, 'nope', UserRole.ADMIN)).rejects.toThrow('Unknown area');
    });
  });

  describe('legacy /area', () => {
    it('keeps the old shape: slug as id, nameEn as name, per-type and per-category counts', async () => {
      prisma.place.groupBy.mockResolvedValue([
        { areaId: FAQOUS.id, categoryId: 'cat_pharmacy', type: PlaceType.PHARMACY, _count: { _all: 2 } },
        { areaId: FAQOUS.id, categoryId: 'cat_clinic', type: PlaceType.CLINIC, _count: { _all: 1 } },
        { areaId: FAQOUS.id, categoryId: 'cat_bakery', type: null, _count: { _all: 4 } },
      ]);
      const res = await service.legacyArea();
      expect(res).toEqual({
        id: 'faqous',
        name: 'Faqous',
        nameAr: 'فاقوس',
        lat: 30.7283,
        lng: 31.797,
        radiusKm: 12,
        types: [
          { type: 'CLINIC', count: 1 },
          { type: 'PHARMACY', count: 2 },
        ],
        categories: [
          { slug: 'bakery', count: 4 },
          { slug: 'clinic', count: 1 },
          { slug: 'pharmacy', count: 2 },
        ],
      });
      expect(prisma.place.groupBy.mock.calls[0][0].where).toEqual({ areaId: { in: [FAQOUS.id] }, ...PUBLISHED_PLACE });
    });
  });

  describe('create and update', () => {
    const dto = { slug: 'kafr-saqr', slugAr: 'كفر-صقر', nameAr: 'كفر صقر', nameEn: 'Kafr Saqr', lat: 30.79, lng: 31.63, radiusKm: 8 };

    it('creates COLLECTING by default, without launchedAt', async () => {
      prisma.area.create.mockImplementation(async ({ data }) => ({ id: 'n', ...data }));
      await service.create(dto);
      expect(prisma.area.create.mock.calls[0][0].data).toMatchObject({ status: 'COLLECTING', launchedAt: null });
    });

    it('rejects a duplicate slug', async () => {
      prisma.area.findFirst.mockResolvedValue({ id: 'x' });
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    it('going LIVE the first time sets launchedAt; going back keeps it', async () => {
      prisma.area.findUnique.mockResolvedValue(COLLECTING);
      prisma.area.update.mockResolvedValue({});
      await service.update(COLLECTING.id, { status: AreaStatus.LIVE });
      expect(prisma.area.update.mock.calls[0][0].data.launchedAt).toBeInstanceOf(Date);

      prisma.area.findUnique.mockResolvedValue(FAQOUS);
      await service.update(FAQOUS.id, { status: AreaStatus.COLLECTING });
      expect(prisma.area.update.mock.calls[1][0].data).toEqual({ status: 'COLLECTING' });
    });

    it('a write clears the cache', async () => {
      await service.all();
      await service.all();
      expect(prisma.area.findMany).toHaveBeenCalledTimes(1);
      prisma.area.findUnique.mockResolvedValue(FAQOUS);
      await service.update(FAQOUS.id, { sort: 2 });
      await service.all();
      expect(prisma.area.findMany).toHaveBeenCalledTimes(2);
    });

    it('stores the optional governorate and city names (BL1.4), and clears one with null', async () => {
      prisma.area.create.mockImplementation(async ({ data }) => ({ id: 'n', ...data }));
      await service.create({ ...dto, governorateAr: 'الشرقية', governorateEn: 'Sharqia', cityAr: 'فاقوس', cityEn: 'Faqous' });
      expect(prisma.area.create.mock.calls[0][0].data).toMatchObject({
        governorateAr: 'الشرقية',
        governorateEn: 'Sharqia',
        cityAr: 'فاقوس',
        cityEn: 'Faqous',
      });
      prisma.area.findUnique.mockResolvedValue(FAQOUS);
      prisma.area.update.mockResolvedValue({});
      await service.update(FAQOUS.id, { cityEn: null });
      expect(prisma.area.update.mock.calls[0][0].data).toEqual({ cityEn: null });
    });

    it('the DTOs trim, turn blank into null, cap at 60 and are all optional', async () => {
      const pipe = new ValidationPipe({ whitelist: true, transform: true });
      const out = (await pipe.transform(
        { governorateAr: ' الشرقية ', cityEn: '   ', bogus: 1 },
        { type: 'body', metatype: UpdateAreaDto },
      )) as Record<string, unknown>;
      expect({ ...out }).toEqual({ governorateAr: 'الشرقية', cityEn: null });
      expect(await validate(plainToInstance(UpdateAreaDto, {}))).toHaveLength(0);
      expect((await validate(plainToInstance(UpdateAreaDto, { cityAr: 'x'.repeat(61) }))).length).toBeGreaterThan(0);
      expect(await validate(plainToInstance(CreateAreaDto, { ...dto, governorateEn: 'x'.repeat(60) }))).toHaveLength(0);
    });

    it('the public shape (resolve and list) carries the new names', async () => {
      const named = area({ governorateAr: 'الشرقية', governorateEn: 'Sharqia', cityAr: 'فاقوس', cityEn: 'Faqous' });
      prisma.area.findMany.mockResolvedValue([named]);
      const res = await service.resolve(named.lat, named.lng);
      expect(res.area).toMatchObject({ governorateAr: 'الشرقية', governorateEn: 'Sharqia', cityAr: 'فاقوس', cityEn: 'Faqous' });
      expect(res.area).not.toHaveProperty('status');
      const [item] = (await service.list(false)) as unknown as Record<string, unknown>[];
      expect(item).toMatchObject({ governorateAr: 'الشرقية', cityEn: 'Faqous' });
    });

    it('404 for an unknown area', async () => {
      prisma.area.findUnique.mockResolvedValue(null);
      await expect(service.update('nope', { sort: 1 })).rejects.toThrow(NotFoundException);
      await expect(service.coverage('nope')).rejects.toThrow(NotFoundException);
    });
  });

  it('coverage: per category, in category order, with totals', async () => {
    prisma.area.findUnique.mockResolvedValue(FAQOUS);
    const pharmacy = { slug: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy', sort: 1 };
    const clinic = { slug: 'clinic', nameAr: 'عيادة', nameEn: 'Clinic', sort: 2 };
    prisma.place.findMany.mockResolvedValue([
      { category: clinic, verifiedAt: null, phone: '010', _count: { hours: 0 } },
      { category: pharmacy, verifiedAt: new Date(), phone: '011', _count: { hours: 7 } },
      { category: pharmacy, verifiedAt: null, phone: '  ', _count: { hours: 0 } },
    ]);
    const res = await service.coverage(FAQOUS.id);
    expect(res.categories).toEqual([
      { slug: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy', places: 2, verified: 1, withHours: 1, withPhone: 1 },
      { slug: 'clinic', nameAr: 'عيادة', nameEn: 'Clinic', places: 1, verified: 0, withHours: 0, withPhone: 1 },
    ]);
    expect(res.total).toEqual({ places: 3, verified: 1, withHours: 1, withPhone: 2 });
    expect(res.area).toMatchObject({ slug: 'faqous', status: 'LIVE' });
  });
});
