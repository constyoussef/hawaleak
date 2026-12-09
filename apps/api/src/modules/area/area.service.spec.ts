import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PlaceType } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { AreaService } from './area.service';

describe('AreaService', () => {
  const prisma = { place: { findMany: jest.fn() } };
  let env: Record<string, string>;
  let service: AreaService;

  beforeEach(async () => {
    jest.resetAllMocks();
    env = {};
    const moduleRef = await Test.createTestingModule({
      providers: [
        AreaService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: (k: string) => env[k] } },
      ],
    }).compile();
    service = moduleRef.get(AreaService);
  });

  it('uses the Faqous defaults when env is empty', () => {
    expect(service.getConfig()).toEqual({
      id: 'faqous',
      name: 'Faqous',
      nameAr: 'فاقوس',
      lat: 30.7283,
      lng: 31.797,
      radiusKm: 12,
    });
  });

  it('reads overrides from env', () => {
    env = { PILOT_AREA_ID: 'x', PILOT_AREA_LAT: '30', PILOT_AREA_LNG: '31', PILOT_AREA_RADIUS_KM: '3' };
    expect(service.getConfig()).toMatchObject({ id: 'x', lat: 30, lng: 31, radiusKm: 3 });
  });

  it('counts per type only places inside the radius', async () => {
    prisma.place.findMany.mockResolvedValue([
      { type: PlaceType.PHARMACY, category: { slug: 'pharmacy' }, lat: 30.73, lng: 31.8 },
      { type: PlaceType.PHARMACY, category: { slug: 'pharmacy' }, lat: 30.74, lng: 31.79 },
      { type: PlaceType.CLINIC, category: { slug: 'clinic' }, lat: 30.72, lng: 31.8 },
      { type: PlaceType.CAFE, category: { slug: 'cafe' }, lat: 30.0444, lng: 31.2357 }, // Cairo, far outside
    ]);
    const res = await service.getArea();
    expect(res.types).toEqual([
      { type: 'CLINIC', count: 1 },
      { type: 'PHARMACY', count: 2 },
    ]);
    expect(res.categories).toEqual([
      { slug: 'clinic', count: 1 },
      { slug: 'pharmacy', count: 2 },
    ]);
    expect(res).toMatchObject({ id: 'faqous', radiusKm: 12 });
  });

  it('counts places in new categories by slug only (they have no legacy type)', async () => {
    prisma.place.findMany.mockResolvedValue([
      { type: null, category: { slug: 'bakery' }, lat: 30.73, lng: 31.8 },
      { type: PlaceType.PHARMACY, category: { slug: 'pharmacy' }, lat: 30.73, lng: 31.8 },
    ]);
    const res = await service.getArea();
    expect(res.types).toEqual([{ type: 'PHARMACY', count: 1 }]);
    expect(res.categories).toEqual([
      { slug: 'bakery', count: 1 },
      { slug: 'pharmacy', count: 1 },
    ]);
  });
});
