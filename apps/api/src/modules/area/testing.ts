import { AreaStatus, type Area } from '@prisma/client'

/** The pilot area as the migration creates it. */
export const FAQOUS_AREA: Area = {
  id: 'area_faqous',
  slug: 'faqous',
  slugAr: 'فاقوس',
  nameAr: 'فاقوس',
  nameEn: 'Faqous',
  governorateAr: null,
  governorateEn: null,
  cityAr: null,
  cityEn: null,
  lat: 30.7283,
  lng: 31.797,
  radiusKm: 12,
  status: AreaStatus.LIVE,
  launchedAt: new Date('2026-12-10T00:00:00Z'),
  sort: 1,
  createdAt: new Date('2026-12-10T00:00:00Z'),
  updatedAt: new Date('2026-12-10T00:00:00Z'),
}

/** An AreaService stand-in for other modules' tests: one LIVE area, Faqous. */
export function fakeAreaService(areas: Area[] = [FAQOUS_AREA]) {
  return {
    all: jest.fn(async () => areas),
    live: jest.fn(async () =>
      areas.filter((a) => a.status === AreaStatus.LIVE),
    ),
    defaultArea: jest.fn(async (): Promise<Area | null> => areas[0] ?? null),
    forQuery: jest.fn(async (): Promise<Area | null> => areas[0] ?? null),
    ofPlace: jest.fn(async (): Promise<Area | null> => areas[0] ?? null),
    areaForPlace: jest.fn(async () => areas[0].id),
    containing: jest.fn(async (): Promise<string | null> => areas[0]?.id ?? null),
  }
}
