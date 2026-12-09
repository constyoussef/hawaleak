import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlaceSource } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { CategoriesService } from '../categories/categories.service';
import { fakeCategoriesService } from '../categories/testing';
import { AreaService } from '../area/area.service';
import { PUBLIC_OMIT, PlacesService } from './places.service';

const AREA = { id: 'faqous', name: 'Faqous', nameAr: 'فاقوس', lat: 30.7283, lng: 31.797, radiusKm: 12 };
const row = (o: object) => ({ name: 'n', rating: 4, lat: 30.73, lng: 31.8, hours: [], hoursExceptions: [], isOpen24Hours: false, ...o });

describe('PlacesService browse and QA', () => {
  let service: PlacesService;
  const prisma = {
    place: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn(), update: jest.fn() },
  };
  const area = { getConfig: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    area.getConfig.mockReturnValue(AREA);
    const moduleRef = await Test.createTestingModule({
      providers: [
        PlacesService,
        { provide: PrismaService, useValue: prisma },
        { provide: AreaService, useValue: area },
        { provide: CategoriesService, useValue: fakeCategoriesService() },
      ],
    }).compile();
    service = moduleRef.get(PlacesService);
  });

  describe('browse', () => {
    const q = { page: 1, pageSize: 20 };

    it('fetches public fields, capped, with type/delivery/q filters', async () => {
      prisma.place.findMany.mockResolvedValue([]);
      await service.browse({ ...q, type: 'PHARMACY' as never, delivery: true, q: ' ab ' });
      const arg = prisma.place.findMany.mock.calls[0][0];
      expect(arg).toMatchObject({ take: 1000, omit: PUBLIC_OMIT });
      expect(arg.where).toMatchObject({
        categoryId: 'cat_pharmacy', // legacy type maps to its category
        hasDelivery: true,
      });
      // Text matching happens in code (search.ts), so it needs the menu names.
      expect(arg.where.OR).toBeUndefined();
      expect(arg.include.menuItems).toEqual({ select: { name: true, nameAr: true } });
    });

    it('without q, menu items are not loaded', async () => {
      prisma.place.findMany.mockResolvedValue([]);
      await service.browse(q);
      expect(prisma.place.findMany.mock.calls[0][0].include.menuItems).toBeUndefined();
    });

    it('q: keeps matches only, strongest match first, tags match, never returns menu items', async () => {
      const base = { nameAr: null, district: null, cuisineType: null, offerings: null, menuItems: [] };
      prisma.place.findMany.mockResolvedValue([
        row({ ...base, id: 'offer', name: 'Mat3am El Sarayah', type: 'RESTAURANT', offerings: 'بيتزا، مشويات' }),
        row({ ...base, id: 'none', name: 'Koshary Hend', type: 'RESTAURANT' }),
        row({ ...base, id: 'name', name: 'Pizza King', type: 'RESTAURANT' }),
        row({ ...base, id: 'menu', name: 'Zad', type: 'RESTAURANT', menuItems: [{ name: 'Pizza Margherita', nameAr: null }] }),
      ]);
      const res = await service.browse({ ...q, q: 'pizza' });
      expect(res.items.map((p) => [p.id, p.match])).toEqual([
        ['name', 'name'],
        ['menu', 'offering'],
      ]);
      const ar = await service.browse({ ...q, q: 'بيتزا' });
      expect(ar.items.map((p) => p.id)).toEqual(['offer']);
      expect(ar.items[0]).not.toHaveProperty('menuItems');
    });

    it('excludes places outside the area radius', async () => {
      prisma.place.findMany.mockResolvedValue([row({ id: 'in' }), row({ id: 'out', lat: 30.3, lng: 31.8 })]);
      const res = await service.browse(q);
      expect(res.items.map((p) => p.id)).toEqual(['in']);
    });

    it('open24h: structured hours decide; the legacy flag only counts without hours', async () => {
      const full = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensMin: 0, closesMin: 1440 }));
      const evening = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensMin: 1200, closesMin: 180 }));
      prisma.place.findMany.mockResolvedValue([
        row({ id: 'flag', isOpen24Hours: true }),
        row({ id: 'hours', hours: full }),
        // Flag says 24 h but the real hours are 20:00–03:00: hours win.
        row({ id: 'stale-flag', isOpen24Hours: true, hours: evening }),
        row({ id: 'no' }),
      ]);
      const res = await service.browse({ ...q, open24h: true });
      expect(res.items.map((p) => p.id).sort()).toEqual(['flag', 'hours']);
    });

    it('usedLocation only when inside radius + 5 km; otherwise no distanceKm', async () => {
      prisma.place.findMany.mockResolvedValue([row({ id: 'a' })]);
      const near = await service.browse({ ...q, lat: 30.75, lng: 31.8 });
      expect(near.usedLocation).toBe(true);
      expect(near.items[0]).toHaveProperty('distanceKm');
      const far = await service.browse({ ...q, lat: 30.0444, lng: 31.2357 }); // Cairo
      expect(far.usedLocation).toBe(false);
      expect(far.items[0]).not.toHaveProperty('distanceKm');
    });

    it('400s when only one of lat/lng is sent', async () => {
      await expect(service.browse({ ...q, lat: 30.7 })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('QA', () => {
    it('summary counts exclude DEMO places in every where clause', async () => {
      prisma.place.count.mockResolvedValue(3);
      const res = await service.getQaSummary();
      expect(res).toEqual({ missingHours: 3, missingPhone: 3, unverified: 3, stale: 3, total: 3 });
      const wheres = prisma.place.count.mock.calls.map((c) => c[0].where);
      expect(wheres).toHaveLength(5);
      for (const w of wheres) expect(w.source).toEqual({ not: PlaceSource.DEMO });
      expect(wheres[0].hours).toEqual({ none: {} });
      expect(wheres[1].OR).toEqual([{ phone: null }, { phone: '' }]);
      expect(wheres[2].verifiedAt).toBeNull();
      expect(wheres[3].updatedAt.lt).toBeInstanceOf(Date);
    });

    it('list is oldest-updated first, excludes DEMO, includes hours and openStatus', async () => {
      prisma.place.findMany.mockResolvedValue([row({ id: 'a' })]);
      prisma.place.count.mockResolvedValue(1);
      const res = await service.getQaList({ issue: 'unverified', page: 2, pageSize: 10 });
      expect(prisma.place.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { source: { not: PlaceSource.DEMO }, verifiedAt: null },
          orderBy: { updatedAt: 'asc' },
          skip: 10,
          take: 10,
        }),
      );
      expect(res).toMatchObject({ total: 1, page: 2, pageSize: 10 });
      expect(res.items[0]).toHaveProperty('openStatus', null);
    });

    it('verify sets verifiedAt and returns the place', async () => {
      prisma.place.findUnique.mockResolvedValue({ id: 'p1', ...row({}) });
      await service.verify('p1');
      const data = prisma.place.update.mock.calls[0][0].data;
      expect(prisma.place.update.mock.calls[0][0].where).toEqual({ id: 'p1' });
      expect(data.verifiedAt).toBeInstanceOf(Date);
    });

    it('verify 404s for an unknown id', async () => {
      prisma.place.findUnique.mockResolvedValue(null);
      await expect(service.verify('nope')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.place.update).not.toHaveBeenCalled();
    });
  });
});
