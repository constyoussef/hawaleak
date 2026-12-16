import { randomUUID } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { AreaStatus, LocationSource, LocationStatus, PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { ChangesService } from '../changes/changes.service'
import { fakeAreaService } from '../area/testing'
import { LocationService } from '../location/location.service'
import { PlacesService } from './places.service'
import type { AreaService } from '../area/area.service'
import type { PlaceCategoryService } from './place-category.service'
import type { PrismaService } from '../../prisma.service'

/**
 * The BL1.4 location columns against a REAL Postgres with PostGIS: the
 * column defaults every existing row gets, the service's pin-move rules,
 * the change log, the public response shape and the SetNull foreign key.
 *
 * Runs only when `TEST_DATABASE_URL` is set (CI sets it). Same guards as
 * place-geo.integration.spec.ts: a local throwaway database only (host
 * `localhost` or `127.0.0.1`, name containing `test`, never `DATABASE_URL`),
 * never reads `.env`. It only creates and deletes its own rows.
 */

const TEST_URL = process.env.TEST_DATABASE_URL
const REQUIRED = process.env.REQUIRE_INTEGRATION_DB === '1'

function assertSafeTestDatabaseUrl(raw: string | undefined, shared: string | undefined = process.env.DATABASE_URL): string {
  if (!raw) throw new Error('TEST_DATABASE_URL is not set')
  const url = new URL(raw)
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') throw new Error('TEST_DATABASE_URL must be a postgres URL')
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('refusing to run: TEST_DATABASE_URL must point at localhost or 127.0.0.1')
  }
  for (const key of ['host', 'hostaddr', 'service']) {
    if (url.searchParams.has(key)) throw new Error(`refusing to run: TEST_DATABASE_URL has a "${key}" parameter`)
  }
  if (!/test/i.test(decodeURIComponent(url.pathname.slice(1)))) {
    throw new Error('refusing to run: the test database name must contain "test"')
  }
  if (shared && shared.trim() === raw.trim()) throw new Error('refusing to run: TEST_DATABASE_URL equals DATABASE_URL')
  return raw
}

const suite = TEST_URL || REQUIRED ? describe : describe.skip

suite('BL1.4 place location fields on a real Postgres with PostGIS', () => {
  jest.setTimeout(60_000)

  const suffix = randomUUID().slice(0, 8)
  let pool: Pool
  let prisma: PrismaClient
  let service: PlacesService
  let areaId: string
  let categoryId: string
  let userId: string
  const placeIds: string[] = []

  const makePlace = async (extra: Record<string, unknown> = {}) => {
    const row = await prisma.place.create({
      data: { name: `Loc ${suffix}`, categoryId, areaId, lat: 30, lng: 31, ...extra },
      select: { id: true },
    })
    placeIds.push(row.id)
    return row.id
  }
  const geoText = async (id: string) =>
    (await prisma.$queryRaw<{ wkt: string }[]>`SELECT ST_AsText("geo"::geometry) AS wkt FROM "Place" WHERE "id" = ${id}`)[0]?.wkt

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    pool = new Pool({ connectionString: url, max: 2 })
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    areaId = (
      await prisma.area.create({
        data: { slug: `loc-${suffix}`, slugAr: `loc-ar-${suffix}`, nameAr: 'منطقة', nameEn: 'Area', lat: 30, lng: 31, radiusKm: 50, status: AreaStatus.LIVE },
        select: { id: true },
      })
    ).id
    categoryId = (
      await prisma.category.create({
        data: { slug: `loc-cat-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    ).id
    userId = (await prisma.user.create({ data: { email: `loc-${suffix}@example.test`, password: 'x', role: 'ADMIN' }, select: { id: true } })).id
    const areas = fakeAreaService()
    areas.containing.mockResolvedValue(areaId) // the point stays in the test area
    service = new PlacesService(
      prisma as unknown as PrismaService,
      areas as unknown as AreaService,
      {} as PlaceCategoryService,
      new ChangesService(prisma as unknown as PrismaService),
      new LocationService(
        prisma as unknown as PrismaService,
        new ChangesService(prisma as unknown as PrismaService),
        areas as unknown as AreaService,
      ),
    )
  })

  afterAll(async () => {
    if (!prisma) return // the guard refused: nothing was created
    try {
      await prisma.placeChange.deleteMany({ where: { placeId: { in: placeIds } } })
      await prisma.place.deleteMany({ where: { id: { in: placeIds } } })
      if (userId) await prisma.user.deleteMany({ where: { id: userId } })
      if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } })
      if (areaId) await prisma.area.deleteMany({ where: { id: areaId } })
    } finally {
      await prisma.$disconnect()
    }
  })

  it('a row inserted with none of the new columns (like every existing row) is LEGACY / UNVERIFIED / version 0', async () => {
    const id = `legacy-${suffix}`
    await prisma.$executeRaw`INSERT INTO "Place" ("id", "name", "categoryId", "areaId", "lat", "lng", "source", "updatedAt")
      VALUES (${id}, 'legacy', ${categoryId}, ${areaId}, 30, 31, 'FIELD', now())`
    placeIds.push(id)
    const p = await prisma.place.findUniqueOrThrow({ where: { id } })
    expect(p).toMatchObject({
      source: 'FIELD',
      locationSource: LocationSource.LEGACY,
      locationStatus: LocationStatus.UNVERIFIED,
      locationVersion: 0,
      locationAccuracyM: null,
      locationVerifiedAt: null,
      locationVerifiedById: null,
      street: null,
      landmark: null,
    })
  })

  it('moving a VERIFIED pin through the service bumps the version, resets trust, logs it, and geo follows', async () => {
    const id = await makePlace({
      locationStatus: LocationStatus.VERIFIED,
      locationVerifiedAt: new Date(),
      locationVerifiedById: userId,
      locationSource: LocationSource.OWNER_PIN,
      locationVersion: 4,
      landmark: 'old',
    })
    await service.update(id, { lat: 30.5, lng: 31.5, accuracyM: 9, landmark: 'جنب البنك', fieldCollected: true })
    const p = await prisma.place.findUniqueOrThrow({ where: { id } })
    expect(p).toMatchObject({
      lat: 30.5,
      lng: 31.5,
      locationSource: LocationSource.FIELD_GPS,
      locationAccuracyM: 9,
      locationVersion: 5,
      locationStatus: LocationStatus.UNVERIFIED,
      locationVerifiedAt: null,
      locationVerifiedById: null,
      landmark: 'جنب البنك',
    })
    expect(await geoText(id)).toBe('POINT(31.5 30.5)')
    const fields = (await prisma.placeChange.findMany({ where: { placeId: id } })).map((c) => c.field).sort()
    expect(fields).toEqual(['landmark', 'lat', 'lng', 'locationAccuracyM', 'locationSource', 'locationStatus', 'locationVerifiedAt', 'locationVerifiedById'].sort())
    expect(fields).not.toContain('locationVersion')
  })

  it('an update that does not move the pin changes no location state', async () => {
    const id = await makePlace({ locationStatus: LocationStatus.VERIFIED, locationVersion: 1 })
    await service.update(id, { lat: 30, lng: 31, accuracyM: 3, street: 'شارع' })
    const p = await prisma.place.findUniqueOrThrow({ where: { id } })
    expect(p).toMatchObject({ locationStatus: LocationStatus.VERIFIED, locationVersion: 1, locationSource: LocationSource.LEGACY, locationAccuracyM: null, street: 'شارع' })
  })

  it('the public view has `location` and the new text, and none of the private columns', async () => {
    const id = await makePlace({ street: 's', buildingNumber: '12 أ', locationAccuracyM: 6, locationSource: LocationSource.ADMIN_PIN, locationVersion: 3, locationVerifiedById: userId })
    const pub = (await service.findOne(id, false)) as unknown as Record<string, unknown>
    expect(pub).toMatchObject({ street: 's', buildingNumber: '12 أ', location: { status: 'UNVERIFIED', accuracyM: 6, verifiedAt: null } })
    for (const k of ['locationVerifiedById', 'locationVersion', 'locationSource', 'locationStatus', 'locationAccuracyM', 'locationVerifiedAt']) {
      expect(pub).not.toHaveProperty(k)
    }
    const staff = (await service.findOne(id, true)) as unknown as Record<string, unknown>
    expect(staff).toMatchObject({ locationSource: 'ADMIN_PIN', locationVersion: 3, locationVerifiedById: userId })
  })

  it('deleting the verifying user clears locationVerifiedById (SetNull) and keeps the place', async () => {
    const other = await prisma.user.create({ data: { email: `loc2-${suffix}@example.test`, password: 'x', role: 'ADMIN' }, select: { id: true } })
    const id = await makePlace({ locationStatus: LocationStatus.VERIFIED, locationVerifiedById: other.id })
    await prisma.user.delete({ where: { id: other.id } })
    const p = await prisma.place.findUniqueOrThrow({ where: { id } })
    expect(p.locationVerifiedById).toBeNull()
  })
})
