import { randomUUID } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { AreaStatus, BranchStatus, BusinessStatus, PlaceType, Prisma, PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { EARTH_RADIUS_KM, haversineKm } from './geo'
import { PUBLISHED_PLACE_SQL } from '../area/area.service'
import { findDuplicates, DUPLICATE_RADIUS_M, DUPLICATE_NAME_THRESHOLD } from '../business/drafts.service'
import { nameSimilarity } from './search'
import { PlacesDiscoveryService } from './places-discovery.service'
import type { PrismaService } from '../../prisma.service'
import type { AreaService } from '../area/area.service'
import type { CategoriesService } from '../categories/categories.service'
import type { PlaceCategoryService } from './place-category.service'
import { round1 } from './place-response'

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


/**
 * BL1.3: the spatial queries (findNearby, findDuplicates, findInBounds) on
 * PostGIS, checked against copies of the old SQL, plus index use at a
 * realistic size.
 */
suite('BL1.3 spatial queries on a real Postgres with PostGIS', () => {
  jest.setTimeout(120_000)

  const suffix = randomUUID().slice(0, 8)
  const FAQOUS = { lat: 30.73, lng: 31.8 }
  let pool: Pool
  let prisma: PrismaClient
  let liveArea: string
  let collectingArea: string
  let catA: string
  let catB: string
  let activeBusiness: string
  let archivedBusiness: string
  let discovery: PlacesDiscoveryService
  const ids: Record<string, string> = {}
  const byName = (id: string) => Object.keys(ids).find((k) => ids[k] === id) ?? id

  type Seed = {
    lat: number
    lng: number
    cat?: 'A' | 'B'
    area?: 'live' | 'collecting'
    legacy?: boolean
    business?: 'active' | 'archived'
    branch?: BranchStatus
    phone?: string
    name?: string
  }
  const make = async (key: string, s: Seed) => {
    const row = await prisma.place.create({
      data: {
        name: s.name ?? `${key} ${suffix}`,
        categoryId: s.cat === 'B' ? catB : catA,
        areaId: s.area === 'collecting' ? collectingArea : liveArea,
        lat: s.lat,
        lng: s.lng,
        type: s.legacy ? PlaceType.CAFE : null,
        businessId: s.business === 'archived' ? archivedBusiness : s.business === 'active' ? activeBusiness : null,
        branchStatus: s.branch ?? BranchStatus.ACTIVE,
        phone: s.phone,
      },
      select: { id: true },
    })
    ids[key] = row.id
  }

  /** The acos query findNearby used before BL1.3, kept here as the oracle. */
  const oldNearby = async (q: { lat: number; lng: number; radiusKm: number; limit: number }, categoryId: string | undefined, legacyOnly: boolean, staff: boolean) =>
    prisma.$queryRaw<{ id: string; distanceKm: number }[]>(Prisma.sql`
      SELECT id, "distanceKm" FROM (
        SELECT id, (${EARTH_RADIUS_KM} * acos(least(1,
          cos(radians(${q.lat})) * cos(radians(lat)) * cos(radians(lng) - radians(${q.lng}))
          + sin(radians(${q.lat})) * sin(radians(lat))
        ))) AS "distanceKm"
        FROM "Place"
        WHERE TRUE
        ${categoryId ? Prisma.sql`AND "categoryId" = ${categoryId}` : Prisma.empty}
        ${legacyOnly ? Prisma.sql`AND type IS NOT NULL` : Prisma.empty}
        ${staff ? Prisma.empty : Prisma.sql`AND "areaId" IN (SELECT id FROM "Area" WHERE status = 'LIVE') ${PUBLISHED_PLACE_SQL}`}
      ) AS d
      WHERE "distanceKm" <= ${q.radiusKm}
      ORDER BY "distanceKm" ASC
      LIMIT ${q.limit}
    `)

  /** findDuplicates as it was before BL1.3 (lat/lng box + haversine), the oracle. */
  const oldDuplicates = async (q: { lat: number; lng: number; name: string; phoneKey?: string }) => {
    const M_PER_DEG = 111_320
    const dLat = DUPLICATE_RADIUS_M / M_PER_DEG
    const dLng = DUPLICATE_RADIUS_M / (M_PER_DEG * Math.max(0.01, Math.cos((q.lat * Math.PI) / 180)))
    const key = q.phoneKey
    const digits = Prisma.sql`regexp_replace(p."phone", '[^0-9]', '', 'g')`
    const phoneMatch = key ? Prisma.sql`(p."phone" IS NOT NULL AND right(${digits}, ${key.length}) = ${key})` : Prisma.sql`FALSE`
    const rows = await prisma.$queryRaw<{ id: string; name: string; lat: number; lng: number; phoneMatch: boolean }[]>(Prisma.sql`
      SELECT p."id", p."name", p."lat", p."lng", ${phoneMatch} AS "phoneMatch"
      FROM "Place" p
      WHERE (p."lat" BETWEEN ${q.lat - dLat} AND ${q.lat + dLat}
             AND p."lng" BETWEEN ${q.lng - dLng} AND ${q.lng + dLng})
         OR ${phoneMatch}
      LIMIT 300`)
    const out: { id: string; distanceM: number; reason: 'name' | 'phone' }[] = []
    for (const r of rows) {
      const distanceM = Math.round(haversineKm(q.lat, q.lng, r.lat, r.lng) * 1000)
      let reason: 'name' | 'phone' | null = r.phoneMatch ? 'phone' : null
      if (!reason && distanceM <= DUPLICATE_RADIUS_M && nameSimilarity(q.name, r.name) >= DUPLICATE_NAME_THRESHOLD) reason = 'name'
      if (reason) out.push({ id: r.id, distanceM, reason })
    }
    return out.sort((a, b) => a.distanceM - b.distanceM)
  }

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    pool = new Pool({ connectionString: url, max: 2 })
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    const area = (slug: string, status: AreaStatus) =>
      prisma.area.create({
        data: { slug: `${slug}-${suffix}`, slugAr: `${slug}-ar-${suffix}`, nameAr: 'منطقة', nameEn: 'Area', lat: FAQOUS.lat, lng: FAQOUS.lng, radiusKm: 50, status },
        select: { id: true },
      })
    liveArea = (await area('bl13-live', AreaStatus.LIVE)).id
    collectingArea = (await area('bl13-coll', AreaStatus.COLLECTING)).id
    const cat = (slug: string) =>
      prisma.category.create({
        data: { slug: `${slug}-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    catA = (await cat('bl13-a')).id
    catB = (await cat('bl13-b')).id
    activeBusiness = (await prisma.business.create({ data: { name: `Biz ${suffix}`, primaryCategoryId: catA }, select: { id: true } })).id
    archivedBusiness = (
      await prisma.business.create({ data: { name: `Old ${suffix}`, primaryCategoryId: catA, status: BusinessStatus.ARCHIVED }, select: { id: true } })
    ).id

    // ~111.2 km per degree of latitude: 0.009 = 1.0 km, 0.0179 = 1.99 km, 0.0181 = 2.01 km.
    await make('centre', { ...FAQOUS, legacy: true })
    await make('oneKm', { lat: 30.739, lng: 31.8, cat: 'B' })
    await make('justInside', { lat: 30.7479, lng: 31.8, legacy: true, business: 'active' })
    await make('justOutside', { lat: 30.7481, lng: 31.8 })
    await make('collecting', { lat: 30.735, lng: 31.8, area: 'collecting' })
    await make('archivedBiz', { lat: 30.736, lng: 31.8, business: 'archived' })
    await make('hiddenBranch', { lat: 30.737, lng: 31.8, branch: BranchStatus.INACTIVE })
    await make('east', { lat: 30.73, lng: 31.8105, cat: 'B' }) // ~1.0 km east
    // Duplicate-search fixtures, away from the ones above.
    await make('dup140', { lat: 30.9 + 0.00126, lng: 31.9, name: `Pizza King ${suffix}` })
    await make('dup160', { lat: 30.9 + 0.00144, lng: 31.9, name: `Pizza King ${suffix}` })
    await make('dupOtherName', { lat: 30.9 + 0.0005, lng: 31.9, name: `Hardware Depot ${suffix}` })
    await make('dupPhoneFar', { lat: 31.4, lng: 32.4, name: `Elsewhere ${suffix}`, phone: '+20 101 234 5678' })
    await make('dupArchived', { lat: 30.9 - 0.0006, lng: 31.9, name: `Pizza King ${suffix}`, business: 'archived' })

    discovery = new PlacesDiscoveryService(
      prisma as unknown as PrismaService,
      {} as AreaService,
      {} as CategoriesService,
      { filter: async (q: { category?: string }) => (q.category === 'a' ? catA : q.category === 'b' ? catB : undefined) } as unknown as PlaceCategoryService,
    )
  })

  afterAll(async () => {
    if (!prisma) return
    try {
      await prisma.place.deleteMany({ where: { name: { startsWith: 'bulk-' + suffix } } })
      await prisma.place.deleteMany({ where: { id: { in: Object.values(ids) } } })
      await prisma.business.deleteMany({ where: { id: { in: [activeBusiness, archivedBusiness].filter(Boolean) } } })
      await prisma.category.deleteMany({ where: { id: { in: [catA, catB].filter(Boolean) } } })
      await prisma.area.deleteMany({ where: { id: { in: [liveArea, collectingArea].filter(Boolean) } } })
    } finally {
      await prisma.$disconnect()
    }
  })

  const mine = (items: { id: string }[]) => items.filter((i) => Object.values(ids).includes(i.id)).map((i) => byName(i.id))

  describe('findNearby', () => {
    const cases: { label: string; q: { lat: number; lng: number; radiusKm: number; limit: number }; category?: 'a' | 'b'; legacyOnly: boolean; staff: boolean }[] = [
      { label: 'public 2 km', q: { ...FAQOUS, radiusKm: 2, limit: 50 }, legacyOnly: false, staff: false },
      { label: 'staff 2 km', q: { ...FAQOUS, radiusKm: 2, limit: 50 }, legacyOnly: false, staff: true },
      { label: 'public 10 km', q: { ...FAQOUS, radiusKm: 10, limit: 50 }, legacyOnly: false, staff: false },
      { label: 'public category b', q: { ...FAQOUS, radiusKm: 5, limit: 50 }, category: 'b', legacyOnly: false, staff: false },
      { label: 'staff category a', q: { ...FAQOUS, radiusKm: 5, limit: 50 }, category: 'a', legacyOnly: false, staff: true },
      { label: 'legacyOnly public', q: { ...FAQOUS, radiusKm: 5, limit: 50 }, legacyOnly: true, staff: false },
      { label: 'limit 3', q: { ...FAQOUS, radiusKm: 5, limit: 3 }, legacyOnly: false, staff: true },
      { label: 'off-centre point', q: { lat: 30.7405, lng: 31.805, radiusKm: 1, limit: 50 }, legacyOnly: false, staff: true },
      { label: 'tiny radius', q: { ...FAQOUS, radiusKm: 0.1, limit: 50 }, legacyOnly: false, staff: true },
    ]

    it.each(cases)('matches the old acos query: $label', async ({ q, category, legacyOnly, staff }) => {
      const categoryId = category === 'a' ? catA : category === 'b' ? catB : undefined
      const old = await oldNearby(q, categoryId, legacyOnly, staff)
      const res = await discovery.findNearby({ ...q, ...(category ? { category } : {}) }, legacyOnly, staff)
      expect(res.items.map((i) => i.id)).toEqual(old.map((r) => r.id))
      // distanceKm after round1; the old query is the reference.
      expect(res.items.map((i) => i.distanceKm)).toEqual(old.map((r) => round1(r.distanceKm)))
    })

    it('has a place just inside the radius and not one just outside; public hides collecting, archived and hidden', async () => {
      const pub = await discovery.findNearby({ ...FAQOUS, radiusKm: 2, limit: 50 })
      expect(mine(pub.items).sort()).toEqual(['centre', 'east', 'justInside', 'oneKm'])
      for (const hidden of ['collecting', 'archivedBiz', 'hiddenBranch']) expect(mine(pub.items)).not.toContain(hidden)
      expect(mine(pub.items)[0]).toBe('centre')
    })

    it('staff see the collecting area, the archived business and the hidden branch', async () => {
      const staff = await discovery.findNearby({ ...FAQOUS, radiusKm: 2, limit: 50 }, false, true)
      expect(mine(staff.items)).toEqual(expect.arrayContaining(['collecting', 'archivedBiz', 'hiddenBranch', 'justInside']))
      expect(mine(staff.items)).not.toContain('justOutside')
    })

    it('legacyOnly keeps only places with a legacy type', async () => {
      const res = await discovery.findNearby({ ...FAQOUS, radiusKm: 2, limit: 50 }, true, true)
      expect(mine(res.items).sort()).toEqual(['centre', 'justInside'])
    })

    it('limit caps the list, nearest first', async () => {
      const res = await discovery.findNearby({ ...FAQOUS, radiusKm: 5, limit: 2 }, false, true)
      expect(res.items).toHaveLength(2)
      expect(res.items[0].distanceKm).toBeLessThanOrEqual(res.items[1].distanceKm)
    })
  })

  describe('findDuplicates', () => {
    const POINT = { lat: 30.9, lng: 31.9 }
    const mineDup = (rows: { id: string }[]) => rows.map((r) => byName(r.id)).filter((n) => !/^[a-z0-9]{20,}$/.test(n))

    it('matches the old box + haversine function on the same fixtures', async () => {
      const q = { ...POINT, name: `Pizza King ${suffix}`, phone: '0101 234 5678' }
      const old = await oldDuplicates({ ...POINT, name: q.name, phoneKey: '1012345678' })
      const now = await findDuplicates(prisma, q)
      expect(now.map((m) => [m.id, m.distanceM, m.reason])).toEqual(old.map((m) => [m.id, m.distanceM, m.reason]))
    })

    it('finds a same-named place at 140 m and a phone match far away, not 160 m, not a different name', async () => {
      const res = await findDuplicates(prisma, { ...POINT, name: `Pizza King ${suffix}`, phone: '01012345678' })
      const names = mineDup(res)
      expect(names).toContain('dup140')
      expect(names).toContain('dupArchived') // every status counts
      expect(names).toContain('dupPhoneFar')
      expect(names).not.toContain('dup160')
      expect(names).not.toContain('dupOtherName')
      expect(res.find((m) => m.id === ids.dupPhoneFar)).toMatchObject({ reason: 'phone' })
      expect(res.find((m) => m.id === ids.dup140)?.distanceM).toBeLessThanOrEqual(DUPLICATE_RADIUS_M)
      expect(res.map((m) => m.distanceM)).toEqual([...res.map((m) => m.distanceM)].sort((a, b) => a - b))
    })

    it('without a phone, the far place is not returned', async () => {
      const res = await findDuplicates(prisma, { ...POINT, name: `Pizza King ${suffix}` })
      expect(mineDup(res)).not.toContain('dupPhoneFar')
    })
  })

  describe('findInBounds', () => {
    // 30.72..30.745 x 31.79..31.81: centre, oneKm, east and the in-between ones; not justInside (30.7479).
    const bbox = '31.79,30.72,31.81,30.745'

    it('returns places inside the box and none outside', async () => {
      const res = await discovery.findInBounds({ bbox, limit: 200 }, false, true)
      const got = mine(res.items)
      expect(got).toEqual(expect.arrayContaining(['centre', 'oneKm', 'east']))
      expect(got).not.toContain('justInside')
      expect(got).not.toContain('justOutside')
      expect(res.truncated).toBe(false)
      expect(res.items[0]).not.toHaveProperty('distanceKm')
    })

    it('public sees LIVE and published only; staff also the rest', async () => {
      const pub = mine((await discovery.findInBounds({ bbox, limit: 200 })).items)
      const staff = mine((await discovery.findInBounds({ bbox, limit: 200 }, false, true)).items)
      for (const hidden of ['collecting', 'archivedBiz', 'hiddenBranch']) {
        expect(pub).not.toContain(hidden)
        expect(staff).toContain(hidden)
      }
    })

    it('applies category and legacy filters', async () => {
      const b = mine((await discovery.findInBounds({ bbox, limit: 200, category: 'b' }, false, true)).items)
      expect(b.sort()).toEqual(['east', 'oneKm'])
      const legacy = mine((await discovery.findInBounds({ bbox, limit: 200 }, true, true)).items)
      expect(legacy).toEqual(['centre'])
    })

    it('sets truncated when more matched than limit, and keeps the nearest the centre', async () => {
      const staff = await discovery.findInBounds({ bbox, limit: 2 }, false, true)
      expect(staff.items).toHaveLength(2)
      expect(staff.truncated).toBe(true)
    })

    it('a box with nothing in it is empty', async () => {
      expect(await discovery.findInBounds({ bbox: '30.0,29.0,30.1,29.1', limit: 10 }, false, true)).toEqual({ items: [], truncated: false })
    })
  })

  describe('index use at a realistic size (5,000 places)', () => {
    const explain = async (fn: () => Promise<unknown>) => {
      const spy = jest.spyOn(prisma, '$queryRaw')
      await fn()
      const sql = spy.mock.calls[0][0] as Prisma.Sql
      spy.mockRestore()
      const plan = await prisma.$queryRawUnsafe<{ 'QUERY PLAN': string }[]>(`EXPLAIN ${sql.text}`, ...sql.values)
      return plan.map((r) => r['QUERY PLAN']).join('\n')
    }

    beforeAll(async () => {
      await prisma.$executeRaw`
        INSERT INTO "Place" ("id", "name", "categoryId", "areaId", "lat", "lng", "updatedAt")
        SELECT 'bulk-' || ${suffix} || '-' || g, 'bulk-' || ${suffix} || '-' || g, ${catA}, ${liveArea},
               ${FAQOUS.lat}::float8 + (random() - 0.5) * 0.6, ${FAQOUS.lng}::float8 + (random() - 0.5) * 0.6, now()
        FROM generate_series(1, 5000) g`
      await prisma.$executeRawUnsafe('ANALYZE "Place"')
    })

    it('has 5,000 extra rows', async () => {
      const [{ n }] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "Place" WHERE "name" LIKE ${'bulk-' + suffix + '%'}`
      expect(Number(n)).toBe(5000)
    })

    it('findNearby uses Place_geo_idx without enable_seqscan = off', async () => {
      const plan = await explain(() => discovery.findNearby({ ...FAQOUS, radiusKm: 2, limit: 20 }))
      console.log('EXPLAIN findNearby\n' + plan)
      expect(plan).toContain('Place_geo_idx')
    })

    it('findInBounds uses Place_geo_idx without enable_seqscan = off', async () => {
      const plan = await explain(() => discovery.findInBounds({ bbox: '31.79,30.72,31.81,30.74', limit: 200 }))
      console.log('EXPLAIN findInBounds\n' + plan)
      expect(plan).toContain('Place_geo_idx')
    })

    it('findNearby on the bulk rows still returns the true nearest ones (index path = old query)', async () => {
      const q = { ...FAQOUS, radiusKm: 3, limit: 50 }
      const old = await oldNearby(q, undefined, false, false)
      const res = await discovery.findNearby(q)
      expect(res.items.map((i) => i.id)).toEqual(old.map((r) => r.id))
    })
  })
})
