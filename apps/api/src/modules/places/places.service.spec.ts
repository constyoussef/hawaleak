import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlaceType } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { PUBLIC_OMIT, PlacesService, haversineKm } from './places.service';

describe('PlacesService (public discovery)', () => {
  let service: PlacesService;
  const prisma = {
    $queryRaw: jest.fn(),
    place: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [PlacesService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(PlacesService);
  });

  describe('findNearby', () => {
    it('keeps the SQL distance order and attaches rounded distanceKm', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 'b', distanceKm: 0.24 },
        { id: 'a', distanceKm: 1.26 },
      ]);
      // findMany returns in arbitrary order — the service must reorder.
      prisma.place.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);

      const res = await service.findNearby({ lat: 30, lng: 31, radiusKm: 10, limit: 20 });

      expect(res.items).toEqual([
        { id: 'b', distanceKm: 0.2 },
        { id: 'a', distanceKm: 1.3 },
      ]);
      expect(prisma.place.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['b', 'a'] } },
        omit: PUBLIC_OMIT,
      });
    });

    it('returns an empty list without a second query when nothing is in range', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      expect(await service.findNearby({ lat: 30, lng: 31, radiusKm: 1, limit: 5 })).toEqual({ items: [] });
      expect(prisma.place.findMany).not.toHaveBeenCalled();
    });
  });

  it('findTrending orders by saves, then likes, then rating, with public fields only', async () => {
    prisma.place.findMany.mockResolvedValue([]);
    await service.findTrending({ type: PlaceType.CAFE, limit: 5 });
    expect(prisma.place.findMany).toHaveBeenCalledWith({
      where: { type: PlaceType.CAFE },
      orderBy: [{ saveCount: 'desc' }, { likeCount: 'desc' }, { rating: 'desc' }],
      take: 5,
      omit: PUBLIC_OMIT,
    });
  });

  describe('getReelsFeed', () => {
    it('only returns places with a video and paginates', async () => {
      prisma.place.findMany.mockResolvedValue([{ id: 'r1', lat: 30, lng: 31 }]);
      prisma.place.count.mockResolvedValue(11);

      const res = await service.getReelsFeed({ page: 2, pageSize: 10 });

      expect(prisma.place.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { videoUrl: { not: null } }, skip: 10, take: 10, omit: PUBLIC_OMIT }),
      );
      expect(res).toEqual({ items: [{ id: 'r1', lat: 30, lng: 31 }], page: 2, pageSize: 10, hasMore: false });
    });

    it('adds distanceKm only when a point is given, and returns no display strings', async () => {
      prisma.place.findMany.mockResolvedValue([{ id: 'r1', lat: 30.01, lng: 31 }]);
      prisma.place.count.mockResolvedValue(1);

      const res = await service.getReelsFeed({ page: 1, pageSize: 10, lat: 30, lng: 31 });

      expect(res.items[0]).toEqual({ id: 'r1', lat: 30.01, lng: 31, distanceKm: 1.1 });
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
      const res = await service.setLiked('p1', true);
      expect(prisma.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { likeCount: { increment: 1 } } });
      expect(res).toEqual({ id: 'p1', on: true, count: 3 });
    });

    it('decrements only above zero (no negative counts)', async () => {
      const res = await service.setSaved('p1', false);
      expect(prisma.place.updateMany).toHaveBeenCalledWith({
        where: { id: 'p1', saveCount: { gt: 0 } },
        data: { saveCount: { decrement: 1 } },
      });
      expect(prisma.place.update).not.toHaveBeenCalled();
      expect(res).toEqual({ id: 'p1', on: false, count: 0 });
    });

    it('404s for an unknown place instead of inventing a count', async () => {
      prisma.place.findUnique.mockResolvedValue(null);
      await expect(service.setLiked('nope', true)).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.place.update).not.toHaveBeenCalled();
    });
  });

  describe('internal fields', () => {
    it('findOne strips internal fields for the public and keeps them for staff', async () => {
      prisma.place.findUnique.mockResolvedValue({ id: 'p1' });
      await service.findOne('p1', false);
      expect(prisma.place.findUnique).toHaveBeenLastCalledWith({ where: { id: 'p1' }, omit: PUBLIC_OMIT });
      await service.findOne('p1', true);
      expect(prisma.place.findUnique).toHaveBeenLastCalledWith({ where: { id: 'p1' }, omit: undefined });
    });

    it('never exposes team notes, Wi-Fi SSID, entry status or owner publicly', () => {
      expect(PUBLIC_OMIT).toEqual({ notes: true, wifiSsid: true, entryStatus: true, ownerId: true });
    });
  });

  it('haversineKm matches an independently computed distance (Tahrir to Zamalek ≈ 2.54 km)', () => {
    expect(haversineKm(30.0444, 31.2357, 30.0626, 31.2197)).toBeCloseTo(2.54, 2);
  });
});
