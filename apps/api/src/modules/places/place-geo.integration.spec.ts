import { randomUUID } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { AreaStatus, PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { haversineKm } from './geo'

/**
 * Place.geo against a REAL Postgres with PostGIS (ADR-050, BL1.2). The unit
 * specs mock Prisma, so only this proves the generated column, its sync with
 * lat/lng and that ST_DWithin / `<->` agree with the app's haversine.
 *
 * Runs only when `TEST_DATABASE_URL` is set (CI sets it). Same guards as
 * usage.integration.spec.ts: a local throwaway database only (host
 * `localhost` or `127.0.0.1`, name containing `test`, never `DATABASE_URL`),
 * never reads `.env`. It only creates and deletes its own rows.
 */

const TEST_URL = process.env.TEST_DATABASE_URL
const REQUIRED = process.env.REQUIRE_INTEGRATION_DB === '1'

/** Throws unless `raw` is a throwaway local database. Returns the URL to use. */
function assertSafeTestDatabaseUrl(raw: string | undefined, shared: string | undefined = process.env.DATABASE_URL): string {
  if (!raw) throw new Error('TEST_DATABASE_URL is not set')
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('TEST_DATABASE_URL is not a URL')
  }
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

describe('place-geo test database guard (no database needed)', () => {
  it.each([
    ['unset', undefined],
    ['a remote host', 'postgresql://u:p@db.example.com:5432/hawaleak_test'],
    ['a ?host= override', 'postgresql://u:p@localhost/hawaleak_test?host=db.example.com'],
    ['a database name without "test"', 'postgresql://u:p@localhost:5432/hawaleak'],
  ])('refuses %s', (_name, raw) => {
    expect(() => assertSafeTestDatabaseUrl(raw as string | undefined, undefined)).toThrow()
  })

  it('refuses the URL in DATABASE_URL even when it looks local', () => {
    const u = 'postgresql://u:p@localhost:5432/hawaleak_test'
    expect(() => assertSafeTestDatabaseUrl(u, u)).toThrow('DATABASE_URL')
  })

  it('CI cannot silently skip the database suite', () => {
    if (REQUIRED) expect(TEST_URL).toBeTruthy()
  })
})

const suite = TEST_URL || REQUIRED ? describe : describe.skip

suite('Place.geo on a real Postgres with PostGIS', () => {
  jest.setTimeout(60_000)

  const suffix = randomUUID().slice(0, 8)
  let pool: Pool
  let prisma: PrismaClient
  let areaId: string | undefined
  let categoryId: string | undefined
  const placeIds: string[] = []

  const makePlace = async (name: string, lat: number, lng: number) => {
    const row = await prisma.place.create({
      data: { name: `${name} ${suffix}`, categoryId: categoryId as string, areaId: areaId as string, lat, lng },
      select: { id: true },
    })
    placeIds.push(row.id)
    return row.id
  }

  const geoText = async (id: string) => {
    const rows = await prisma.$queryRaw<{ wkt: string | null }[]>`SELECT ST_AsText("geo"::geometry) AS wkt FROM "Place" WHERE "id" = ${id}`
    return rows[0]?.wkt
  }

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    pool = new Pool({ connectionString: url, max: 2 })
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    areaId = (
      await prisma.area.create({
        data: { slug: `geo-${suffix}`, slugAr: `geo-ar-${suffix}`, nameAr: 'منطقة', nameEn: 'Area', lat: 30, lng: 31, radiusKm: 50, status: AreaStatus.LIVE },
        select: { id: true },
      })
    ).id
    categoryId = (
      await prisma.category.create({
        data: { slug: `geo-cat-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    ).id
  })

  afterAll(async () => {
    if (!prisma) return // the guard refused: nothing was created
    try {
      // Only by id, and only ids that exist: an undefined id in a Prisma filter means "no filter".
      await prisma.place.deleteMany({ where: { id: { in: placeIds } } })
      if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } })
      if (areaId) await prisma.area.deleteMany({ where: { id: areaId } })
    } finally {
      await prisma.$disconnect()
    }
  })

  it('generates geo as POINT(lng lat) on insert', async () => {
    const id = await makePlace('Point', 30.5, 31.25)
    expect(await geoText(id)).toBe('POINT(31.25 30.5)')
  })

  it('follows a lat/lng update', async () => {
    const id = await makePlace('Mover', 30, 31)
    await prisma.place.update({ where: { id }, data: { lat: 29.75, lng: 31.5 } })
    expect(await geoText(id)).toBe('POINT(31.5 29.75)')
  })

  it('ST_DWithin + <-> returns places nearest first, with metres close to haversineKm', async () => {
    const origin = { lat: 30, lng: 31 }
    // Deliberately inserted out of order. Offsets: ~1.1 km, ~5.5 km, ~11 km, and one ~55 km out.
    const far = await makePlace('Far', 30.5, 31)
    const mid = await makePlace('Mid', 30, 31.05)
    const near = await makePlace('Near', 30.01, 31)
    const edge = await makePlace('Edge', 30.1, 31)
    const mine = [far, mid, near, edge]

    const rows = await prisma.$queryRaw<{ id: string; lat: number; lng: number; meters: number }[]>`
      SELECT "id", "lat", "lng",
             ST_Distance("geo", ST_SetSRID(ST_MakePoint(${origin.lng}, ${origin.lat}), 4326)::geography) AS meters
      FROM "Place"
      WHERE "id" = ANY(${mine})
        AND ST_DWithin("geo", ST_SetSRID(ST_MakePoint(${origin.lng}, ${origin.lat}), 4326)::geography, ${20_000})
      ORDER BY "geo" <-> ST_SetSRID(ST_MakePoint(${origin.lng}, ${origin.lat}), 4326)::geography
    `

    // Far (~55 km) is outside the 20 km radius.
    expect(rows.map((r) => r.id)).toEqual([near, mid, edge])
    for (const r of rows) {
      const km = haversineKm(origin.lat, origin.lng, r.lat, r.lng)
      expect(Math.abs(r.meters / 1000 - km) / km).toBeLessThan(0.005)
    }
  })
})
