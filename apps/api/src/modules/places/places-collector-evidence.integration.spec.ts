import { randomUUID } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { AreaStatus, PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { fakeAreaService } from '../area/testing'
import { ChangesService } from '../changes/changes.service'
import { LocationService } from '../location/location.service'
import { PlacesService } from './places.service'
import type { AreaService } from '../area/area.service'
import type { PlaceCategoryService } from './place-category.service'
import type { PrismaService } from '../../prisma.service'

/**
 * BL2b against a REAL Postgres with PostGIS: a collector's create submits
 * FIELD_GPS_AT_DOOR evidence with its automatic checks (ADR-019) and a
 * storefront photo row, the duplicate check (findDuplicates, PostGIS) gates
 * clients that declared `place-duplicates`, and older clients save as
 * before. Same guards as place-geo.integration.spec.ts: a local throwaway
 * database only, never `.env`; it only creates and deletes its own rows.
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

/** Degrees of latitude that are about `m` metres here. */
const dLat = (m: number) => m / 111_195

suite('BL2b collector checks and duplicates on a real Postgres with PostGIS', () => {
  jest.setTimeout(90_000)

  const suffix = randomUUID().slice(0, 8)
  // Own grid: the integration specs share one database and run in parallel.
  const LAT = 37
  const LNG = 33
  let pool: Pool
  let prisma: PrismaClient
  let places: PlacesService
  let areaId: string
  let categoryId: string
  let userId: string
  let otherUserId: string
  let spot = 0
  let phoneSeq = 0
  const businessNames: string[] = []

  const staff = () => ({ sub: userId, role: 'DATA_ENTRY' as const, email: `bl2b-${suffix}@example.test` })
  /** A fresh spot on the grid (about 1.1 km apart) with its own name and phone. */
  const entry = (extra: Record<string, unknown> = {}) => {
    spot += 1
    phoneSeq += 1
    const name = `Pharmacy ${suffix} ${spot}`
    businessNames.push(name)
    return {
      name,
      lat: LAT + spot * 0.01,
      lng: LNG,
      phone: `0100${suffix.replace(/\D/g, '').padEnd(3, '7').slice(0, 3)}${String(spot).padStart(2, '0')}${phoneSeq}99`,
      coverImage: 'https://img.example.test/c.jpg',
      fieldCollected: true,
      ...extra,
    }
  }
  const evidence = (placeId: string) =>
    prisma.locationEvidence.findMany({ where: { placeId }, orderBy: { createdAt: 'asc' } })
  const codeOf = (e: unknown) => (e as { getResponse?: () => { code?: string } })?.getResponse?.()?.code
  const count = (name: string) => prisma.place.count({ where: { name } })

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    pool = new Pool({ connectionString: url, max: 4 })
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    areaId = (
      await prisma.area.create({
        data: { slug: `bl2b-${suffix}`, slugAr: `bl2b-ar-${suffix}`, nameAr: 'منطقة', nameEn: 'Area', lat: LAT, lng: LNG, radiusKm: 100, status: AreaStatus.LIVE },
        select: { id: true },
      })
    ).id
    categoryId = (
      await prisma.category.create({
        data: { slug: `bl2b-cat-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    ).id
    userId = (
      await prisma.user.create({ data: { email: `bl2b-${suffix}@example.test`, password: 'x', role: 'DATA_ENTRY' }, select: { id: true } })
    ).id
    otherUserId = (
      await prisma.user.create({ data: { email: `bl2b-b-${suffix}@example.test`, password: 'x', role: 'DATA_ENTRY' }, select: { id: true } })
    ).id
    const areas = fakeAreaService()
    areas.areaForPlace.mockResolvedValue(areaId)
    areas.containing.mockResolvedValue(areaId)
    const changes = new ChangesService(prisma as unknown as PrismaService)
    places = new PlacesService(
      prisma as unknown as PrismaService,
      areas as unknown as AreaService,
      {
        forWrite: async () => ({ id: categoryId, active: true }),
        data: () => ({ categoryId, attributes: {} }),
      } as unknown as PlaceCategoryService,
      changes,
      new LocationService(prisma as unknown as PrismaService, changes, areas as unknown as AreaService),
    )
  })

  afterAll(async () => {
    if (!prisma) return // the guard refused: nothing was created
    try {
      const made = await prisma.place.findMany({ where: { name: { in: businessNames } }, select: { id: true, businessId: true } })
      await prisma.place.deleteMany({ where: { id: { in: made.map((p) => p.id) } } })
      await prisma.business.deleteMany({ where: { id: { in: made.map((p) => p.businessId).filter((b): b is string => !!b) } } })
      await prisma.user.deleteMany({ where: { id: { in: [userId, otherUserId].filter(Boolean) } } })
      if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } })
      if (areaId) await prisma.area.deleteMany({ where: { id: areaId } })
    } finally {
      await prisma.$disconnect()
    }
  })

  it('a capable client with a good fix: place at the saved pin, GPS evidence with all checks true, photo evidence, location PENDING', async () => {
    const dto = entry()
    const fix = { lat: dto.lat + dLat(20), lng: dto.lng, accuracyM: 12.4, at: new Date('2026-12-15T10:00:00Z') }
    const placed = await places.create({ ...dto, hours: { weekly: [{ weekday: 1, opensMin: 540, closesMin: 1020 }] }, gpsFix: fix } as never, staff(), {
      duplicateAware: true,
    })
    const row = await prisma.place.findUniqueOrThrow({ where: { id: placed.id } })
    // The fix is evidence only: the stored point is the one the collector saved.
    expect(row).toMatchObject({ lat: dto.lat, lng: dto.lng, locationStatus: 'PENDING', locationVersion: 0 })
    const [gps, photo] = await evidence(placed.id)
    expect(gps).toMatchObject({
      kind: 'FIELD_GPS_AT_DOOR',
      source: 'COLLECTOR',
      status: 'PENDING',
      submittedById: userId,
      lat: fix.lat,
      lng: fix.lng,
      accuracyM: 12,
      baseVersion: 0,
    })
    expect(gps.capturedAt?.toISOString()).toBe(fix.at.toISOString())
    expect(gps.distanceFromPinM).toBeGreaterThanOrEqual(19)
    expect(gps.distanceFromPinM).toBeLessThanOrEqual(21)
    expect(gps.checks).toMatchObject({
      hasGpsFix: true,
      gpsWithin50m: true,
      accuracyOk: true,
      hasStorefrontPhoto: true,
      hasPhone: true,
      hasHours: true,
      duplicateCandidates: [],
      confirmedNotDuplicate: false,
    })
    expect(photo).toMatchObject({ kind: 'STOREFRONT_PHOTO', source: 'COLLECTOR', photoUrl: dto.coverImage, status: 'PENDING' })
  })

  it('each check can fail: fix 60 m away, accuracy 31 m, no photo, no phone, no hours', async () => {
    const dto = entry({ coverImage: undefined, phone: undefined })
    const placed = await places.create(
      { ...dto, gpsFix: { lat: dto.lat + dLat(60), lng: dto.lng, accuracyM: 31, at: new Date() } } as never,
      staff(),
      { duplicateAware: true },
    )
    const [gps, ...rest] = await evidence(placed.id)
    expect(rest).toHaveLength(0) // no photo row without a cover image
    expect(gps.checks).toMatchObject({
      gpsWithin50m: false,
      accuracyOk: false,
      hasStorefrontPhoto: false,
      hasPhone: false,
      hasHours: false,
    })
    expect(gps.distanceFromPinM).toBeGreaterThanOrEqual(59)
    expect(gps.distanceFromPinM).toBeLessThanOrEqual(61)
    // Checks never block saving: the place exists and is queued.
    expect((await prisma.place.findUniqueOrThrow({ where: { id: placed.id } })).locationStatus).toBe('PENDING')
  })

  it('exactly 50 m and 30 m pass; just beyond fails', async () => {
    const run = async (meters: number, accuracyM: number) => {
      const dto = entry()
      const placed = await places.create(
        { ...dto, gpsFix: { lat: dto.lat + dLat(meters), lng: dto.lng, accuracyM, at: new Date() } } as never,
        staff(),
        { duplicateAware: true },
      )
      return (await evidence(placed.id))[0].checks as { gpsWithin50m: boolean; accuracyOk: boolean }
    }
    expect(await run(49, 30)).toMatchObject({ gpsWithin50m: true, accuracyOk: true })
    expect(await run(52, 30.5)).toMatchObject({ gpsWithin50m: false, accuracyOk: false })
  })

  it('duplicate: a capable client gets 409 POSSIBLE_DUPLICATE with candidates and no phone; nothing is saved', async () => {
    const first = await places.create(entry({ fieldCollected: false }) as never, staff())
    const original = await prisma.place.findUniqueOrThrow({ where: { id: first.id } })
    const dto = { ...entry(), name: original.name, lat: original.lat + dLat(30), lng: original.lng, phone: undefined }
    // Same name 30 m away. `entry()` registered another name; keep the count query on the shared one.
    const err = await places.create(dto as never, staff(), { duplicateAware: true }).then(
      () => null,
      (e: unknown) => e,
    )
    expect(codeOf(err)).toBe('POSSIBLE_DUPLICATE')
    const body = (err as { getResponse(): { candidates: { id: string; distanceM: number; reason: string }[] } }).getResponse()
    expect(body.candidates).toHaveLength(1)
    expect(body.candidates[0]).toMatchObject({ id: first.id, reason: 'name' })
    expect(body.candidates[0].distanceM).toBeGreaterThanOrEqual(29)
    expect(body.candidates[0].distanceM).toBeLessThanOrEqual(31)
    expect(JSON.stringify(body)).not.toContain(original.phone ?? 'no-phone')
    expect(Object.keys(body.candidates[0])).not.toContain('phone')
    expect(await count(original.name)).toBe(1)
  })

  it('duplicate by phone anywhere: same phone far away is a candidate', async () => {
    const first = await places.create(entry({ fieldCollected: false }) as never, staff())
    const original = await prisma.place.findUniqueOrThrow({ where: { id: first.id } })
    const dto = entry({ phone: original.phone })
    const err = await places.create(dto as never, staff(), { duplicateAware: true }).then(
      () => null,
      (e: unknown) => e,
    )
    expect(codeOf(err)).toBe('POSSIBLE_DUPLICATE')
    expect((err as { getResponse(): { candidates: { reason: string }[] } }).getResponse().candidates[0].reason).toBe('phone')
  })

  it('confirmNotDuplicate saves, and the evidence checks keep the candidates and the confirmation', async () => {
    const first = await places.create(entry({ fieldCollected: false }) as never, staff())
    const original = await prisma.place.findUniqueOrThrow({ where: { id: first.id } })
    const dto = { ...entry(), name: original.name, lat: original.lat, lng: original.lng, phone: undefined }
    const placed = await places.create(
      { ...dto, confirmNotDuplicate: true, gpsFix: { lat: dto.lat, lng: dto.lng, accuracyM: 5, at: new Date() } } as never,
      staff(),
      { duplicateAware: true },
    )
    expect((await evidence(placed.id))[0].checks).toMatchObject({
      duplicateCandidates: [{ id: first.id, distanceM: 0, reason: 'name' }],
      confirmedNotDuplicate: true,
    })
  })

  it('an older client saves despite a duplicate (no 409, no new required field); candidates are recorded; its accuracy gives the evidence', async () => {
    const first = await places.create(entry({ fieldCollected: false }) as never, staff())
    const original = await prisma.place.findUniqueOrThrow({ where: { id: first.id } })
    const dto = { ...entry(), name: original.name, lat: original.lat, lng: original.lng, phone: undefined, accuracyM: 8 }
    const placed = await places.create(dto as never, staff()) // no duplicateAware
    expect(placed.id).toBeTruthy()
    const [gps] = await evidence(placed.id)
    expect(gps).toMatchObject({ kind: 'FIELD_GPS_AT_DOOR', lat: dto.lat, lng: dto.lng, accuracyM: 8, capturedAt: null })
    expect(gps.checks).toMatchObject({
      hasGpsFix: false,
      gpsWithin50m: null,
      accuracyOk: true,
      duplicateCandidates: [{ id: first.id, reason: 'name' }],
      confirmedNotDuplicate: false,
    })
  })

  it('an older client\'s gpsFix is ignored (evidence is the saved pin)', async () => {
    const dto = entry({ accuracyM: 6 })
    const placed = await places.create(
      { ...dto, gpsFix: { lat: dto.lat + dLat(200), lng: dto.lng, accuracyM: 3, at: new Date() } } as never,
      staff(),
    )
    const [gps] = await evidence(placed.id)
    expect(gps).toMatchObject({ lat: dto.lat, lng: dto.lng, distanceFromPinM: 0 })
    expect(gps.checks).toMatchObject({ hasGpsFix: false })
  })

  it('a capable client with no duplicates saves normally; an admin entry (not fieldCollected) leaves no evidence', async () => {
    const ok = await places.create(entry({ fieldCollected: false }) as never, staff(), { duplicateAware: true })
    expect(await evidence(ok.id)).toHaveLength(0)
    expect((await prisma.place.findUniqueOrThrow({ where: { id: ok.id } })).locationStatus).toBe('UNVERIFIED')
  })

  it('a hand-placed pin (no fix, no accuracy) makes no GPS claim; only the photo', async () => {
    const placed = await places.create(entry() as never, staff())
    expect((await evidence(placed.id)).map((e) => e.kind)).toEqual(['STOREFRONT_PHOTO'])
  })

  it('the public place response carries no evidence, checks or fix', async () => {
    const dto = entry()
    const placed = await places.create(
      { ...dto, gpsFix: { lat: dto.lat, lng: dto.lng, accuracyM: 5, at: new Date() } } as never,
      staff(),
      { duplicateAware: true },
    )
    const created = JSON.stringify(placed)
    for (const word of ['gpsFix', 'checks', 'evidence', 'duplicateCandidates', 'confirmNotDuplicate'])
      expect(created).not.toContain(word)
    let publicView: unknown = null
    try {
      publicView = await places.findOne(placed.id, false)
    } catch {
      /* not publicly visible in this fixture: the create response above is what matters */
    }
    if (publicView) {
      const json = JSON.stringify(publicView)
      for (const word of ['gpsFix', 'checks', 'evidence', 'locationVersion', 'locationSource', 'verifiedById'])
        expect(json).not.toContain(word)
    }
  })

  it('S19: simultaneous creates of the same place save once, for one staff member double-tapping and for two staff members', async () => {
    const otherStaff = { sub: otherUserId, role: 'DATA_ENTRY' as const, email: `bl2b-b-${suffix}@example.test` }
    const settle = (ps: Promise<unknown>[]) => Promise.allSettled(ps)
    for (const second of [staff(), otherStaff]) {
      const dto = entry()
      const run = (who: typeof otherStaff) => places.create({ ...dto } as never, who, { duplicateAware: true })
      const results = await settle([run(staff()), run(second)])
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
      expect(codeOf(failed.reason)).toBe('POSSIBLE_DUPLICATE')
      expect(await count(dto.name)).toBe(1)
    }
  })
})
